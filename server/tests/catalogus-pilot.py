import importlib.util
from datetime import datetime
from pathlib import Path
import json
import sqlite3
import tempfile
import unittest


def module(naam, bestand):
    spec=importlib.util.spec_from_file_location(naam,Path(__file__).parents[1]/'scripts'/bestand)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

m=module('pilot','catalogus-pilot.py')
n=module('meldingen','catalogus-meldingen.py')


def tijd(dag='2026-10-17', uur='20:00'):
    return datetime.fromisoformat(dag+'T'+uur+':00').replace(tzinfo=m.ZONE).timestamp()


def poule(key='2026-2027:Veld:123', wedstrijd=False):
    return {'sleutel':key,'wedstrijdVandaag':wedstrijd,'seizoen':'2026-2027','teamBronId':'1','pouleId':'123'}


class PilotTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.pad=self.root/'pilot.db'
        self.p=m.Pilot(self.pad,'test');self.addCleanup(self.p.c.close)

    def run_ok(self, taak, nu, bron='browser'):
        ident=self.p.begin(taak,bron,nu)
        self.p.resultaat(ident,taak,data={'clubs':[],'teams':[],'wedstrijden':[],'taakId':'niet-delen'},nu=nu+1)

    def test_every_round_all_poules_oldest_first_no_day_limit(self):
        a,b=poule('a'),poule('b')
        self.run_ok({**a,'slot':'x'},tijd(uur='10:00'))
        taken=self.p.taken([a,b],tijd(uur='10:01'))
        self.assertEqual([t['sleutel'] for t in taken],['b','a'])
        self.assertEqual(taken[0]['slot'],'dag:2026-10-17')
        self.run_ok(taken[0],tijd(uur='10:01'));self.run_ok(taken[1],tijd(uur='10:02'))
        # Ook dezelfde dag, 's nachts en direct na een fout: gewoon weer aan de beurt.
        self.assertEqual(len(self.p.taken([a,b],tijd(uur='10:03'))),2)
        self.assertEqual(len(self.p.taken([a,b],tijd('2026-10-18','00:05'))),2)
        ident=self.p.begin(taken[0],'browser',tijd(uur='11:00'))
        self.p.resultaat(ident,taken[0],fout='Bron HTTP 500',nu=tijd(uur='11:01'))
        self.assertEqual(len(self.p.taken([a,b],tijd(uur='11:02'))),2)

    def test_cache_only_for_test_and_at_most_ten_minutes(self):
        t={**poule(),'slot':'eerste'};now=tijd()
        prod=m.Pilot(self.pad,'productie');self.addCleanup(prod.c.close)
        ident=prod.begin(t,'browser',now)
        prod.resultaat(ident,t,data={'clubs':[],'teams':[],'wedstrijden':[],'taakId':'niet-delen'},nu=now+1)
        self.assertIsNone(prod.cache(t,now+2),'Productie haalt altijd vers op')
        self.assertNotIn('taakId',self.p.cache(t,now+100))
        self.assertIsNotNone(self.p.cache(t,now+600))
        self.assertIsNone(self.p.cache(t,now+602))
        self.run_ok(t,now+300,bron='cache')
        self.assertIsNone(self.p.cache(t,now+602),'Een cache-import verlengt de leeftijd niet')
        self.assertIsNone(self.p.cache({**t,'sleutel':'2027-2028:Veld:123'},now+100))

    def test_global_gap_and_cooldown(self):
        t={**poule(),'slot':'eerste'};now=tijd()
        self.assertTrue(self.p.mag_ophalen(now))
        ident=self.p.begin(t,'browser',now)
        self.assertFalse(self.p.mag_ophalen(now+4.99))
        self.p.resultaat(ident,t,fout='Bron HTTP 429; bronWachtTot='+str(int(now+50000)),nu=now+1)
        other=m.Pilot(self.pad,'productie');self.addCleanup(other.c.close)
        self.assertFalse(other.mag_ophalen(now+30000))
        self.assertTrue(other.mag_ophalen(now+50001))

    def test_five_seconds_rest_after_completion_shared_between_environments(self):
        t={**poule(),'slot':'eerste'};now=tijd()
        ident=self.p.begin(t,'browser',now)
        self.p.resultaat(ident,t,data={'wedstrijden':[]},nu=now+30)
        other=m.Pilot(self.pad,'productie');self.addCleanup(other.c.close)
        self.assertFalse(other.mag_ophalen(now+34.99))
        self.assertTrue(other.mag_ophalen(now+35))
        # Cache-imports zijn geen bronbezoeken en verlengen de rust niet.
        self.run_ok(t,now+36,bron='cache')
        self.assertTrue(other.mag_ophalen(now+37))

    def test_no_daily_budget(self):
        now=tijd(uur='10:00');t={**poule(),'slot':'dag'}
        for i in range(400):self.run_ok(t,now+i*6)
        self.assertTrue(self.p.mag_ophalen(now+400*6+6))

    def test_report_requires_real_experience(self):
        t={**poule(),'slot':'eerste'};now=tijd()
        self.assertIn('Geen pilotmetingen',self.p.rapport(now,now+100))
        for i in range(6):self.run_ok(t,now+i,bron='cache')
        self.assertIn('Nog niet uitbreiden',self.p.rapport(now,now+100))

        for i in range(5):self.run_ok(t,now+10+i)
        self.assertIn('kleine uitbreiding',self.p.rapport(now,now+100))
        self.assertIn('Nog niet uitbreiden',self.p.rapport(now,now+100,verwacht=['andere-poule']))
        ident=self.p.begin(t,'browser',now+20);self.p.resultaat(ident,t,fout='Bron HTTP 429',nu=now+21)
        self.assertIn('Nog niet uitbreiden',self.p.rapport(now,now+100))

    def test_clublist_is_not_counted_as_registered_poule(self):
        now=tijd();self.run_ok({'sleutel':'clublijst','slot':'aanvulling:ronde'},now)
        self.assertIn('Geen pilotmetingen',self.p.rapport(now,now+100))
        self.assertIn('Geobserveerde geregistreerde poules in deze omgeving: 0',self.p.rapport(now,now+100))

    def test_registered_only_deduplicated_and_readonly(self):
        bron=self.root/'bron.db'
        with sqlite3.connect(bron) as c:
            c.executescript('''CREATE TABLE teams(officieelTeam TEXT);
            CREATE TABLE catalogus_teams(id TEXT,bronId TEXT,clubBronId TEXT,seizoen TEXT,pouleId TEXT,spelvorm TEXT);
            CREATE TABLE catalogus_taken(id TEXT,sleutel TEXT);
            CREATE TABLE catalogus_wedstrijden(seizoen TEXT,thuisBronId TEXT,uitBronId TEXT,datum TEXT);
            INSERT INTO teams VALUES('a');INSERT INTO teams VALUES('a');INSERT INTO teams VALUES('b');
            INSERT INTO catalogus_teams VALUES('a','1','ABC1234','2026-2027','123','Veld');
            INSERT INTO catalogus_teams VALUES('b','2','ABC1234','2026-2027','123','Veld');
            INSERT INTO catalogus_teams VALUES('c','3','ABC1234','2026-2027','999','Veld');
            INSERT INTO catalogus_wedstrijden VALUES('2026-2027','2','3','2026-10-17');''')
        vooraf=bron.read_bytes();rows=m.geregistreerd(bron)
        self.assertEqual(len(rows),1);self.assertEqual(rows[0]['pouleId'],'123')
        self.assertEqual(vooraf,bron.read_bytes())

    def test_one_evaluation_mail_at_due_date_with_copyable_metrics(self):
        basis=self.root/'productie';basis.mkdir()
        conf={'id':'week','vanaf':'2026-10-17T13:00:00+02:00','op':'2026-10-24T20:00:00+02:00'}
        (basis/'catalogus-evaluatie.json').write_text(json.dumps(conf))
        meld=n.Meldingen(basis/'mails.db','productie');self.addCleanup(meld.c.close)
        due=datetime.fromisoformat(conf['op']).timestamp()
        m.plan_evaluatie(meld,basis,self.pad,nu=due-1)
        self.assertEqual(meld.c.execute('SELECT count(*) FROM mails').fetchone()[0],0)
        m.plan_evaluatie(meld,basis,self.pad,nu=due)
        m.plan_evaluatie(meld,basis,self.pad,nu=due+100)
        mails=meld.c.execute('SELECT html FROM mails').fetchall();self.assertEqual(len(mails),1)
        self.assertIn('Geen pilotmetingen',mails[0][0])
        prompt=mails[0][0].split('<pre style="white-space:pre-wrap">')[1]
        self.assertIn('Meetperiode:',prompt);self.assertIn('Geen pilotmetingen',prompt)
        self.assertIn('geen SCHC-site zonder mijn expliciete toestemming',prompt)

    def test_delayed_evaluation_uses_same_actual_period_in_mail_and_prompt(self):
        basis=self.root/'productie';basis.mkdir()
        conf={'id':'vertraagd','vanaf':'2026-10-17T13:00:00+02:00','op':'2026-10-24T20:00:00+02:00'}
        (basis/'catalogus-evaluatie.json').write_text(json.dumps(conf))
        meld=n.Meldingen(basis/'mails.db','productie');self.addCleanup(meld.c.close)
        nu=datetime.fromisoformat(conf['op']).timestamp()+3600
        m.plan_evaluatie(meld,basis,self.pad,nu=nu)
        inhoud=meld.c.execute('SELECT html FROM mails').fetchone()[0]
        einde=datetime.fromtimestamp(nu,m.ZONE).isoformat()
        self.assertEqual(inhoud.count('tot '+einde),2, 'Mail en kopieerbare opdracht moeten dezelfde gemeten periode benoemen')


if __name__=='__main__':unittest.main()
