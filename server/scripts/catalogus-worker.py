#!/usr/bin/env python3
"""Verwerk openbare importverzoeken voor uitsluitend de gekozen omgeving.
Geen rechtstreeks schrijven naar sqlite, geen productiecredentials.
"""
import argparse
import fcntl
import importlib.util
import json
from pathlib import Path
import subprocess
import sqlite3
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--clubs', action='store_true', help='Controleer eenmalig de openbare clublijst')
parser.add_argument('--omgeving', choices=['test', 'productie'], required=True)
parser.add_argument('--nu', action='store_true', help='Eigen verzoek: geregistreerde poules nu vers ophalen, zonder dagregel of dagbudget')
parser.add_argument('--poule', help='Met --nu: alleen deze poule (seizoen:Veld|Zaal:pouleId of alleen het poule-id)')
args = parser.parse_args()
container = 'hockey-pocketbase-test' if args.omgeving == 'test' else 'hockey-pocketbase'
lock = open(ROOT / ('.catalogus-' + args.omgeving + '.lock'), 'w')
try:
    # Een eigen verzoek wacht op een lopende automatische ronde in plaats van stil te stoppen.
    fcntl.flock(lock, fcntl.LOCK_EX | (0 if args.nu else fcntl.LOCK_NB))
except BlockingIOError:
    raise SystemExit(0)

spec = importlib.util.spec_from_file_location('catalogus_meldingen', ROOT / 'scripts' / 'catalogus-meldingen.py')
notificaties = importlib.util.module_from_spec(spec)
spec.loader.exec_module(notificaties)
spec = importlib.util.spec_from_file_location('catalogus_pilot', ROOT / 'scripts' / 'catalogus-pilot.py')
pilot_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot_module)
pilot_pad = ROOT / 'planning_documenten' / 'catalogus-pilot.db'
basis = ROOT / 'planning_documenten' / args.omgeving
spec = importlib.util.spec_from_file_location('catalogus_aanvulling', ROOT / 'scripts' / 'catalogus-aanvulling.py')
aanvulling_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(aanvulling_module)
aanvulconfig = aanvulling_module.configuratie(basis)
aanvulling = (aanvulling_module.Aanvulling(ROOT / 'planning_documenten' / 'catalogus-aanvulling.db', args.omgeving, aanvulconfig)
              if aanvulconfig else None)
# Alleen de expliciet aangevraagde vijfminutenronde krijgt dit eigen budget.
# Het is geen bekend KNHB-quotum. Zonder actieve ronde blijft de pilot op 24.
dagbudget = 288 if aanvulling and aanvulling.actief else 24
pilot = pilot_module.Pilot(pilot_pad, args.omgeving, dagbudget=dagbudget) if (basis / 'catalogus-pilot.actief').is_file() and not args.clubs else None
# Test en productie bezoeken nooit tegelijkertijd de wedstrijdbron.
(ROOT / 'planning_documenten').mkdir(parents=True, exist_ok=True, mode=0o700)
bron_lock = open(ROOT / 'planning_documenten' / '.catalogus-bron.lock', 'a')
try:
    fcntl.flock(bron_lock, fcntl.LOCK_EX | (0 if args.nu else fcntl.LOCK_NB))
except BlockingIOError:
    raise SystemExit(0)
bron_pad = ROOT / ('pb_test_data' if args.omgeving == 'test' else 'pb_data') / 'data.db'
spec = importlib.util.spec_from_file_location('catalogus_clubs', ROOT / 'scripts' / 'catalogus-clubs.py')
club_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(club_module)
spec = importlib.util.spec_from_file_location('catalogus_bron', ROOT / 'scripts' / 'catalogus-bron.py')
bron_module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bron_module)
meting_pad = ROOT / 'planning_documenten' / 'catalogus-bronmetingen.db'
# Oude productie-images blijven het oude protocol gebruiken tot de migratie expliciet is uitgerold.
club_schema = club_module.beschikbaar(bron_pad)
limiter = pilot or (pilot_module.Pilot(pilot_pad, args.omgeving, dagbudget=dagbudget) if club_schema and args.clubs and (basis / 'catalogus-pilot.actief').is_file() else None)
club_herstel = limiter is not None and club_schema
# Expliciet per omgeving én alleen met gedeelde bronbegrenzing activeren.
sessie_opties = bron_module.sessie_opties(basis) if limiter else []
def publiceer_status():
    if club_herstel:
        club_module.publiceer(basis / 'catalogus-status.json', limiter.volgende_poging())
    if aanvulling:
        aanvulling.publiceer(basis / 'catalogus-aanvulling-status.json')
publiceer_status()
meldingen = (notificaties.Meldingen(ROOT / 'planning_documenten' / args.omgeving / 'catalogus-mails.db', args.omgeving)
             if (ROOT / 'planning_documenten' / args.omgeving / 'catalogus-mails.actief').is_file() else None)

def controleer_meldingen():
    # Een restart na een geslaagde import mag geen update verliezen. Vergelijk ook
    # zonder nieuwe taken de duurzame vorige snapshot met de huidige catalogus.
    if meldingen:
        meldingen.controleer(notificaties.lees_catalogus(bron_pad))
        for taak in notificaties.lees_bronstatus(bron_pad):
            meldingen.bronresultaat(taak, 'Broncontrole mislukt' if taak['status'] == 'fout' else None)

controleer_meldingen()

def pb(*cmd):
    # PocketBase leest de bestaande sleutel zelf uit de containeromgeving.
    vlaggen = ['--encryptionEnv=PB_ENCRYPTION_KEY'] if args.omgeving == 'productie' else []
    return subprocess.run(['docker', 'exec', container, '/pb/pocketbase', *cmd, *vlaggen], check=True, capture_output=True, text=True).stdout

# CLI kan bootstrapmeldingen bevatten; alleen de JSON-lijst uitlezen.
regels = pb('catalogus-taken').splitlines()
taken = next((json.loads(r[r.index('['):]) for r in reversed(regels) if '[' in r), [])
if pilot:
    # Expliciet aangevraagde clubmetadata blijft beschikbaar voor aanmelden.
    # Alleen automatisch wedstrijdprogramma's van gekoppelde poules ophalen.
    clubs = [{**t,'sleutel':'club:'+t['clubBronId'],'slot':'expliciet:'+t['id']}
             for t in taken if not t['teamBronId'] and t['clubBronId']]
    if club_herstel:
        clubs = club_module.taken(bron_pad)
    taken = pilot.taken(pilot_module.geregistreerd(bron_pad)) + clubs[:1]
    if args.nu:
        taken = [{**t,'slot':'handmatig:'+time.strftime('%Y-%m-%d')} for t in pilot_module.geregistreerd(bron_pad)
                 if not args.poule or args.poule in (t['sleutel'], t['pouleId'])]
        print('Eigen verzoek:', ', '.join(t['sleutel'] for t in taken) or 'geen geregistreerde poule gevonden')
    if not taken and sessie_opties and aanvulling:
        taken = aanvulling.taken(pilot)
    elif not taken and sessie_opties and (basis / 'catalogus-clubopbouw.actief').is_file():
        taken = bron_module.opbouw_taken(bron_pad, pilot, meting_pad)
if args.clubs:
    taken = [{'id': '', 'clubBronId': '', 'teamBronId': '', 'pouleId': '', 'sleutel': 'clublijst', 'slot': 'expliciet-clublijst'}]
for taak in taken:
    data = taak.get('cacheData')
    if data is None and not (taak.get('opbouw') or taak.get('aanvulling') or args.nu):
        data = limiter.cache(taak) if limiter else None
    if club_herstel and data is None and taak['id'] and not taak['teamBronId']:
        vanaf = limiter.club_vanaf(taak['sleutel'])
        if vanaf > time.time():
            pb('catalogus-taakstatus', taak['id'], 'fout', club_module.iso(vanaf))
            continue
    if limiter and data is None and args.nu and not limiter.mag_ophalen(handmatig=True):
        # Eigen verzoek: alleen de korte rust afwachten; een bronpauze (401/403/429) niet omzeilen.
        wacht = limiter.volgende_poging(handmatig=True) - time.time()
        if wacht > 10:
            print('Bron gepauzeerd tot', time.strftime('%d-%m %H:%M', time.localtime(limiter.volgende_poging(handmatig=True))), '- overgeslagen:', taak['sleutel'])
            continue
        time.sleep(max(wacht, 0))
    if limiter and data is None and not limiter.mag_ophalen(handmatig=args.nu):
        continue
    meting = limiter.begin(taak, 'cache' if data is not None else 'browser') if limiter else None
    if taak['id']:
        pb('catalogus-taakstatus', taak['id'], 'bezig')
    bron_bezocht, bron_meting, bron_status = False, {}, 'fout'
    try:
        with tempfile.TemporaryDirectory(prefix='hockey-catalogus-') as d:
            Path(d).chmod(0o777)
            p = Path(d) / 'catalogus.json'
            if data is None:
                browser_herstel = (['-e', 'HOCKEY_BRON_BROWSER_HERSTEL=1']
                                   if pilot or (basis / 'catalogus-browser-herstel.actief').is_file() else [])
                bron_bezocht = True
                browser_naam = 'hockey-catalogus-bron-' + args.omgeving
                try:
                    subprocess.run(['docker', 'run', '--rm', *(['--name', browser_naam] if sessie_opties else []), '--network', 'host', '--cap-drop=ALL', '--security-opt=no-new-privileges:true', *browser_herstel, *sessie_opties, '-v', f'{ROOT / "scripts"}:/scripts:ro', '-v', f'{d}:/resultaat', 'zenika/alpine-chrome:with-puppeteer', 'node', '/scripts/catalogus-lees.cjs', taak['clubBronId'], taak['teamBronId'], taak['pouleId'], taak.get('seizoen', '')], check=True, timeout=150, capture_output=True)
                except subprocess.TimeoutExpired:
                    # Een afgebroken docker-client mag geen Chrome met het vaste profiel achterlaten.
                    if sessie_opties:
                        subprocess.run(['docker', 'rm', '-f', browser_naam], timeout=15, capture_output=True)
                    raise
                finally:
                    if sessie_opties:
                        bron_meting = bron_module.lees_meting(Path(d) / 'bronmeting.json')
                bron_module.controleer_meting(bron_meting)
                data = json.loads(p.read_text())
            if taak.get('aanvulling'):
                aanvulling.valideer(taak, data, bron_pad)
            aantal = pilot_module.wijzigingen(bron_pad, data) if pilot else 0
            data.pop('taakId', None)
            if taak['id']:
                data['taakId'] = taak['id']
            p.write_text(json.dumps(data))
            subprocess.run(['docker', 'exec', '-i', container, 'sh', '-c', 'cat > /tmp/catalogus.json'], input=p.read_bytes(), check=True, capture_output=True)
            resultaat = pb('catalogus-import', '/tmp/catalogus.json')
            if 'Catalogus bijgewerkt:' not in resultaat:
                raise ValueError('Import niet bevestigd: ' + resultaat[-500:])
            print(resultaat.strip())
            if meldingen:
                meldingen.bronresultaat(taak)
            if limiter:
                limiter.resultaat(meting, taak, data=data, aantal=aantal)
            if taak.get('aanvulling'):
                aanvulling.resultaat(taak, data=data)
            bron_status = 'klaar'
    except (subprocess.SubprocessError, ValueError, OSError, sqlite3.Error) as exc:
        print('Openbare import mislukt; bestaande gegevens blijven behouden:', str(exc))
        if isinstance(exc, subprocess.CalledProcessError) and exc.stderr:
            print(exc.stderr.decode(errors='replace')[-500:] if isinstance(exc.stderr, bytes) else exc.stderr[-500:])
        fout = getattr(exc, 'stderr', '') or ''
        if isinstance(fout, bytes):
            fout = fout.decode(errors='replace')
        if isinstance(exc, ValueError) and str(exc).startswith('Bron HTTP '):
            fout = str(exc)
        if meldingen:
            meldingen.bronresultaat(taak, fout or type(exc).__name__)
        if limiter:
            limiter.resultaat(meting, taak, fout=fout or type(exc).__name__)
        if taak.get('aanvulling'):
            aanvulling.resultaat(taak, fout=fout or type(exc).__name__, bron_vanaf=limiter.volgende_poging())
        if taak['id']:
            if club_herstel and not taak['teamBronId']:
                opnieuw = club_module.herpoging(taak.get('pogingen', 0) + 1, fout, limiter.volgende_poging())
                limiter.wacht_club(taak['sleutel'], club_module.timestamp(opnieuw))
                pb('catalogus-taakstatus', taak['id'], 'fout', opnieuw)
            else:
                pb('catalogus-taakstatus', taak['id'], 'fout')
    finally:
        if bron_bezocht and sessie_opties:
            soort = 'opbouw' if taak.get('opbouw') else 'poule' if taak['teamBronId'] else 'club' if taak['clubBronId'] else 'clublijst'
            try:
                bron_module.bewaar_meting(meting_pad, soort, bron_status, bron_meting, omgeving=args.omgeving)
            except (OSError, sqlite3.Error) as exc:
                print('Bronmeting niet opgeslagen:', type(exc).__name__)
        publiceer_status()

controleer_meldingen()
try:
    if meldingen:
        if aanvulling:
            aanvulling.meld_gereed(meldingen, bron_pad)
        pilot_module.plan_evaluatie(meldingen, basis, pilot_pad, bron_pad=bron_pad)
        bron_module.plan_lichte_evaluatie(meldingen, basis, meting_pad)
        notificaties.verzend_geconfigureerd(meldingen)
except (OSError, ValueError, KeyError, sqlite3.Error, subprocess.SubprocessError) as exc:
    # Mailconfig/SMTP-uitval mag geslaagde imports niet ongedaan maken; de
    # duurzame wachtrij wordt bij de volgende minuut opnieuw afgehandeld.
    print('Catalogusmeldingen wachten:', type(exc).__name__)
