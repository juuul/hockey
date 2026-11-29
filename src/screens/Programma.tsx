import ProgrammaTijd from '../components/ProgrammaTijd'
import TijdenVelden from '../components/TijdenVelden'
import { useVerzameltijd } from '../components/useVerzameltijd'
import { tijdenGeldig, tijdWaarde } from '../tijdinvoer'
import { verzamelKeuze } from '../verzamelkeuze'
import DatumTijdKiezer from '../components/DatumTijdKiezer'
import { autoPlekken, rijdenTekst } from '../rijden'
import WieDoetWat, { type DagTaken } from '../components/WieDoetWat'
import { thuisUitBekend, thuisUitTekst } from '../programmaLocatie'
import { programmaBronLink, programmaAfwijkingen } from '../programmaBron'
import { begeleidingProfiel, begeleidingStandaard, begeleidingPlekken, kiesTaak } from '../begeleiding'
import { useEffect, useState } from 'react'
import VerzameltijdBerekenen from '../components/VerzameltijdBerekenen'
import WedstrijdLocatie from '../components/WedstrijdLocatie'
import Speeldagen from '../components/Speeldagen'
import { useHockey } from '../context/HockeyContext'
import { useAccount } from '../context/AccountContext'
import { begeleidingTekst, isZaal, NIET_NODIG, ProgrammaItem } from '../types'
import { eigenHal, opDatumEnTijd, perDag, plaats, postcode, taakItem } from '../zaaldag'
import { foutTekst, pb, type TeamInstellingen } from '../server'
import { datumTekst, vandaag } from '../historie'
import { pbId } from '../sync'
import { tel } from '../statistiek'
import ResetModal from '../components/ResetModal'
import '../components/Modal.css'
import '../components/WedstrijdModal.css'
import './Players.css'
import './Programma.css'
import { useTerug } from '../terug'

const LEEG_ITEM = (inst: TeamInstellingen, profiel: string): ProgrammaItem => {
  const [begeleider1, begeleider2] = begeleidingPlekken({ thuis: true, begeleider1: '', begeleider2: '' }, profiel, inst)
  return {
  id: pbId(), datum: vandaag(), tot: '', soort: 'wedstrijd', clubId: '', tegenstander: '', thuis: true,
  verzamelModus: 'automatisch', verzamelen: '', verzamelDatum: '', reisMinuten: null, locatieAdres: '', spelen: '', fruit: '', begeleider1, begeleider2, notitie: '', handmatig: true,
  }
}

// Tabblad Programma: wedstrijden met tijden, fruit en spelbegeleiding. Beurten van je eigen kind(eren) vallen op
export default function Programma({ naarDashboard }: { naarDashboard: () => void }) {
  const { programma, bewaarProgramma, spelers, clubs, magBeheren: magBewerken, wedstrijd, zetWedstrijd, allesResetten, score, timer, wedstrijden, afgesloten, spelvorm } = useHockey()
  const { mijnKinderen, zetMijnKinderen, teamInstellingen, actiefTeam } = useAccount()
  const profiel = begeleidingProfiel(spelvorm, actiefTeam?.naam, actiefTeam?.expand?.officieelTeam?.spelvorm)
  // Zaal: wedstrijden per dag op één kaart; taken volgen de hal (eigen hal of elders), niet thuis/uit
  const zaal = isZaal(spelvorm) || actiefTeam?.expand?.officieelTeam?.spelvorm === 'Zaal'
  const clubPostcode = useClubPostcode(zaal ? actiefTeam?.expand?.officieelTeam?.clubBronId : undefined)
  const taak = (p: ProgrammaItem) => (zaal ? taakItem(p, clubPostcode) : p)
  const metBegeleiding = (p: ProgrammaItem) => { const [begeleider1, begeleider2] = begeleidingPlekken(taak(p), profiel, teamInstellingen); return { ...p, begeleider1, begeleider2 } }
  const [planningOpen, setPlanningOpen] = useState(false)
  const [bewerk, setBewerk] = useState<ProgrammaItem | null>(null)
  const [standaardOpen, setStandaardOpen] = useState(false)
  const [klaarVraag, setKlaarVraag] = useState<ProgrammaItem | null>(null)

  // 'Op het veld zetten': de gegevens van deze datum worden 'Deze wedstrijd', daarna naar het Dashboard voor de opstelling.
  // Staat er nog een wedstrijd open (stand of timer), dan eerst vragen: dan begint er een nieuwe
  // Na afsluiten staat alleen de uitslag nog op het Dashboard: dan zonder vraag een nieuwe wedstrijd beginnen
  const openWedstrijd = !wedstrijd.afgesloten && (score.wij + score.zij > 0 || timer.opgebouwd > 0 || timer.gestartOp !== null)
  const klaarzetten = (p: ProgrammaItem, nieuw: boolean) => {
    if (nieuw) allesResetten()
    zetWedstrijd({ datum: p.datum, clubId: p.clubId || null, thuis: p.thuis, programmaId: p.id })
    tel('wedstrijd-klaargezet')
    setKlaarVraag(null)
    naarDashboard()
  }
  const opVeld = (p: ProgrammaItem) => (openWedstrijd ? setKlaarVraag(p) : klaarzetten(p, !!wedstrijd.afgesloten))
  const [kiesKind, setKiesKind] = useState(false)
  const [alleenMijn, setAlleenMijn] = useState(false)
  // Standaard alleen wat nog komt; voorbije datums pas op verzoek
  const [toonGeweest, setToonGeweest] = useState(false)

  const naam = (id: string) => spelers.find(s => s.id === id)?.naam ?? ''
  const clubNaam = (p: ProgrammaItem) => clubs.find(c => c.id === p.clubId)?.naam ?? p.tegenstander
  const beurten = (p: ProgrammaItem) => {
    const uit: string[] = []
    if (p.soort !== 'wedstrijd') return uit
    if (mijnKinderen.includes(p.fruit)) uit.push('fruit')
    if (mijnKinderen.includes(p.begeleider1) || mijnKinderen.includes(p.begeleider2)) uit.push('begeleiding')
    if (autoPlekken(taak(p), spelers.length).some(id => mijnKinderen.includes(id))) uit.push('rijden')
    return uit
  }

  const vandaagStr = vandaag()
  const gesorteerd = [...programma].sort(opDatumEnTijd)
  const komend = gesorteerd.filter(p => (p.tot || p.datum) >= vandaagStr)
  const geweest = gesorteerd.filter(p => (p.tot || p.datum) < vandaagStr).reverse()
  // Al gespeeld (afgesloten): de wedstrijd die net is afgesloten, of een opgeslagen wedstrijd op die datum tegen die club
  const gespeeld = (p: ProgrammaItem) =>
    p.soort !== 'wedstrijd' ? undefined
    : (afgesloten && p.id === wedstrijd.programmaId ? afgesloten : undefined)
      ?? (p.clubId ? wedstrijden.find(w => w.datum === p.datum && w.clubId === p.clubId) : undefined)
  const bronLink = programmaBronLink(actiefTeam?.expand?.officieelTeam)
  const volgendeId = komend.find(p => p.soort === 'wedstrijd' && !gespeeld(p))?.id
  const zichtbaar = (lijst: ProgrammaItem[]) => (alleenMijn ? lijst.filter(p => beurten(p).length > 0) : lijst)

  // Onderin elk kaartje (beheerders): Wijzigen, en bij komende wedstrijden Op het veld zetten
  const knoppen = (p: ProgrammaItem, isGeweest: boolean) => (
    <div className="prog-knoppenrij">
      <button className="btn btn-secondary" onClick={() => setBewerk(p)}>✏️ Wijzigen</button>
      {p.soort === 'wedstrijd' && !isGeweest && p.id !== wedstrijd.programmaId && !gespeeld(p) && (
        <button className={`btn ${p.id === volgendeId ? 'btn-primary' : 'btn-secondary'}`} onClick={() => opVeld(p)}>🏑 Op het veld zetten</button>
      )}
    </div>
  )

  const kaart = (p: ProgrammaItem, isGeweest = false, dag: ProgrammaItem[] = [p]) => {
    const mijn = beurten(p)
    const hal = zaal ? eigenHal(p, clubPostcode) : null
    const datum = p.tot ? `${datumTekst(p.datum)} – ${datumTekst(p.tot)}` : datumTekst(p.datum)
    const inhoud = p.soort === 'vrij' ? (
      <>
        <div className="prog-kop">
          <span className="prog-datum">{datum}</span>
        </div>
        <div className="prog-vrij">{p.notitie || 'Geen wedstrijd'}</div>
        {magBewerken && knoppen(p, isGeweest)}
      </>
    ) : (
      <>
        <div className="prog-kop">
          <span className="prog-datum">{datum}</span>
          {zaal
            ? hal !== null && <span className={`prog-waar ${hal ? 'thuis' : 'uit'}`}>{hal ? 'Eigen hal' : 'Elders'}</span>
            : <span className={`prog-waar ${thuisUitBekend(p) ? p.thuis ? 'thuis' : 'uit' : 'onbekend'}`}>{thuisUitTekst(p)}</span>}
          {dag.some(x => x.id === volgendeId) && <span className="prog-label volgende">Volgende</span>}
        </div>
        {zaal ? <>
          <ProgrammaTijd item={p} bewaar={bewaarProgramma} bewerkbaar={magBewerken} />
          {dag.map(w => <div key={w.id} className="prog-zaalwedstrijd">
            <div className={`prog-tegen ${clubNaam(w) ? '' : 'onbekend'}`}>{w.spelen ? `${w.spelen} · ` : ''}{clubNaam(w) || 'Tegenstander nog niet bekend'}</div>
            {gespeeld(w)
              ? <div className="prog-klaar">✅ Gespeeld {gespeeld(w)!.wij} – {gespeeld(w)!.zij}</div>
              : w.id === wedstrijd.programmaId && <div className="prog-klaar">✅ Staat nu klaar onder 🏑</div>}
            {magBewerken && dag.length > 1 && knoppen(w, isGeweest)}
          </div>)}
        </> : <>
          {gespeeld(p)
            ? <div className="prog-klaar">✅ Gespeeld {gespeeld(p)!.wij} – {gespeeld(p)!.zij}</div>
            : p.id === wedstrijd.programmaId && <div className="prog-klaar">✅ Staat nu klaar onder 🏑</div>}
          <div className={`prog-tegen ${clubNaam(p) ? '' : 'onbekend'}`}>{clubNaam(p) || 'Tegenstander nog niet bekend'}</div>
          <ProgrammaTijd item={p} bewaar={bewaarProgramma} bewerkbaar={magBewerken} />
        </>}
        <div className={`prog-regel ${mijn.includes('fruit') ? 'mijn' : ''}`}>
          <span aria-hidden="true">🍎</span><span>fruit: {naam(p.fruit) || '–'}</span>
        </div>
        <div className={`prog-regel ${mijn.includes('begeleiding') ? 'mijn' : ''}`}>
          <span aria-hidden="true">🏑</span>
          <span>begeleiding: {!taak(p).thuis && metBegeleiding(p).begeleider1 === NIET_NODIG && metBegeleiding(p).begeleider2 === NIET_NODIG
            ? profiel === 'o11' ? 'n.v.t.' : ['o9', 'o78'].includes(profiel) ? 'de thuisclub regelt dit' : begeleidingTekst(metBegeleiding(p), naam)
            : begeleidingTekst(metBegeleiding(p), naam)}</span>
        </div>
        {!taak(p).thuis && <div className={`prog-regel ${mijn.includes('rijden') ? 'mijn' : ''}`}>
          <span aria-hidden="true">🚗</span><span>rijden: {rijdenTekst(autoPlekken(taak(p), spelers.length), naam)}</span>
        </div>}
        {p.bronPlanning && !p.bronId && <div className="prog-regel">{p.bronPlanning.spelvorm} · {p.bronPlanning.status === 'reserve' ? 'Reservedag — alleen als nodig' : p.bronPlanning.status === 'slotdag' ? 'Voorlopige slotdag' : p.bronPlanning.spelvorm === 'Zaal' ? 'Mogelijke zaal-speeldag' : 'Voorlopige speeldag'} {p.bronPlanning.omschrijving && !/^\d+$/.test(p.bronPlanning.omschrijving) ? ` · ${p.bronPlanning.omschrijving}` : ''}</div>}
        <WedstrijdLocatie locatie={p.locatie} adres={p.locatieAdres} />
        {p.bronStatus && /cancel/i.test(p.bronStatus) && <div className="prog-regel">Afgelast volgens de officiële bron</div>}
        {programmaAfwijkingen(p).map(verschil => <div key={verschil.veld} className="prog-regel prog-bronverschil">{verschil.tekst}</div>)}
        {p.notitie && <div className="prog-regel notitie">{p.notitie}</div>}
        {mijn.length > 0 && (
          <div className="prog-labels">{mijn.map(b => <span key={b} className="prog-label mijn">Jij: {b}</span>)}</div>
        )}
        {magBewerken && (zaal && dag.length > 1
          ? <div className="prog-knoppenrij"><button className="btn btn-secondary" onClick={() => setBewerk(p)}>✏️ Taken en tijden van deze dag</button></div>
          : knoppen(p, isGeweest))}
      </>
    )
    const klasse = `prog-kaart ${p.soort} ${mijn.length ? 'mijn' : ''} ${isGeweest ? 'geweest' : ''} ${dag.some(x => x.id === volgendeId) ? 'volgende' : ''}`
    return <div key={p.id} className={klasse}>{inhoud}</div>
  }

  // Bovenaan: per (zaal)dag waar, verzamelen en wie fruit, begeleiding en rijden doet; ook als tekst te delen
  const takenPerDag: DagTaken[] = (zaal ? perDag(komend) : komend.map(p => [p]))
    .filter(dag => dag[0].soort === 'wedstrijd' && !dag.every(w => gespeeld(w)))
    .map(dag => {
      const p = dag[0], t = taak(p)
      const hal = zaal ? eigenHal(p, clubPostcode) : null
      const thuis = hal ?? (thuisUitBekend(p) ? p.thuis : null)
      return {
        id: p.id,
        datum: new Date(`${p.datum}T12:00:00`).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' }),
        waar: thuis ? 'Thuis' : plaats(p.locatieAdres) || (thuis === false ? 'Uit' : 'Nog niet bekend'),
        verzamelen: p.verzamelen ? (p.verzamelDatum && p.verzamelDatum !== p.datum ? `${datumTekst(p.verzamelDatum)} ${p.verzamelen}` : p.verzamelen) : '',
        begeleiding: begeleidingTekst(metBegeleiding(p), naam),
        fruit: naam(p.fruit),
        rijden: t.thuis ? '' : rijdenTekst(autoPlekken(t, spelers.length), naam),
      }
    })

  return (
    <div className="programma">
      <section className="prog-kind">
        <div className="prog-kind-kop">
          <span className="prog-kind-titel">Mijn kind</span>
          {mijnKinderen.filter(naam).map(id => <span key={id} className="prog-chip">{naam(id)}</span>)}
          <button className="prog-kind-kies" onClick={() => setKiesKind(true)}>{mijnKinderen.length ? 'Wijzig' : 'Kies'}</button>
        </div>
        {mijnKinderen.length > 0 ? (
          <button className={`prog-filter ${alleenMijn ? 'actief' : ''}`} onClick={() => setAlleenMijn(!alleenMijn)} aria-pressed={alleenMijn}>
            {alleenMijn ? '✓ Alleen mijn beurten' : 'Alleen mijn beurten'}
          </button>
        ) : (
          <p className="prog-uitleg">Kies je kind: dan zie je wanneer jij fruit meeneemt, begeleidt of rijdt.</p>
        )}
      </section>

      {!toonGeweest && takenPerDag.length > 0 && <WieDoetWat titel={actiefTeam?.naam} dagen={takenPerDag} />}
      {bronLink && <div className="prog-filters"><a className="btn btn-secondary" href={bronLink} target="_blank" rel="noreferrer">Wedstrijdprogramma</a></div>}
      <div className="prog-filters">
        <button className={`prog-filter ${toonGeweest ? 'actief' : ''}`} onClick={() => setToonGeweest(!toonGeweest)} aria-pressed={toonGeweest}>
          ⇄ {toonGeweest ? 'Geweest' : 'Nog te spelen'}
        </button>
        {magBewerken && <button className="prog-filter" onClick={() => setStandaardOpen(true)}>Begeleiding</button>}
      </div>
      {magBewerken && actiefTeam?.officieelTeam && <button className="btn btn-secondary" onClick={() => setPlanningOpen(true)}>Speeldagen plannen · veld en zaal</button>}
      {planningOpen && <Speeldagen dicht={() => setPlanningOpen(false)} />}
      {magBewerken && <button className="btn btn-primary prog-toevoegen" onClick={() => setBewerk(LEEG_ITEM(teamInstellingen, profiel))}>+ Datum toevoegen</button>}

      {programma.length === 0 && <p className="prog-uitleg midden">Nog geen programma.{magBewerken ? ' Voeg de eerste datum toe.' : ''}</p>}
      {programma.length > 0 && <h2 className="section-title">{toonGeweest ? 'Geweest (nieuwste eerst)' : 'Nog te spelen'}</h2>}
      {zaal
        ? perDag(toonGeweest ? zichtbaar(geweest) : zichtbaar(komend)).map(dag => [...dag].sort(opDatumEnTijd)).map(dag => kaart(dag[0], toonGeweest, dag))
        : (toonGeweest ? zichtbaar(geweest) : zichtbaar(komend)).map(p => kaart(p, toonGeweest))}
      {programma.length > 0 && (toonGeweest ? zichtbaar(geweest) : zichtbaar(komend)).length === 0 && (
        <p className="prog-uitleg midden">
          {alleenMijn ? (toonGeweest ? 'Geen eerdere beurten van jouw kind.' : 'Geen beurten meer voor jouw kind.') : toonGeweest ? 'Nog niets geweest.' : 'Alles is gespeeld.'}
        </p>
      )}

      {kiesKind && <KindKiezen gekozen={mijnKinderen} onKlaar={ids => { zetMijnKinderen(ids); tel('kind-gekozen'); setKiesKind(false) }} onClose={() => setKiesKind(false)} />}
      {bewerk && <ProgrammaModal start={bewerk} clubPostcode={zaal ? clubPostcode : null} onClose={() => setBewerk(null)} />}
      {standaardOpen && <StandaardBegeleiding onClose={() => setStandaardOpen(false)} />}
      {klaarVraag && (
        <ResetModal
          titel="Nieuwe wedstrijd op het veld zetten?"
          regels={[
            { icoon: '🏑', tekst: 'Er staat nog een wedstrijd op het veld. Sluit die eerst af in Historie als je hem wilt bewaren.' },
            { icoon: '🔀', tekst: 'De nieuwe wedstrijd begint met een geloote opstelling; wissels, score en timer op 0' },
          ]}
          bevestig="Ja, op het veld zetten"
          onConfirm={() => klaarzetten(klaarVraag, true)}
          onCancel={() => setKlaarVraag(null)}
        />
      )}
    </div>
  )
}

function KindKiezen({ gekozen, onKlaar, onClose }: { gekozen: string[]; onKlaar: (ids: string[]) => void; onClose: () => void }) {
  useTerug(true, onClose)
  const { spelers } = useHockey()
  const [ids, setIds] = useState(gekozen)
  const wissel = (id: string) => setIds(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])
  return (
    <div className="modal show">
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-title">Mijn kind</div>
        <div className="modal-subtitle">Je kunt er meer kiezen.</div>
        <div className="modal-options">
          {[...spelers].sort((a, b) => a.naam.localeCompare(b.naam)).map(s => (
            <button key={s.id} className={`modal-option ${ids.includes(s.id) ? 'selected' : ''}`} onClick={() => wissel(s.id)} aria-pressed={ids.includes(s.id)}>
              <span className="modal-option-name">{s.naam}</span>
              {ids.includes(s.id) && <span className="modal-option-place">✓</span>}
            </button>
          ))}
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onClose}>Annuleren</button>
          <button className="btn btn-primary" onClick={() => onKlaar(ids)}>Klaar</button>
        </div>
      </div>
    </div>
  )
}

const NIEUWE_CLUB = '__nieuw__'

// Postcode van de eigen club (openbare catalogus), om bij zaal de eigen hal te herkennen
function useClubPostcode(clubBronId?: string) {
  const [code, setCode] = useState('')
  useEffect(() => {
    if (!clubBronId) return
    let actief = true
    pb.collection('catalogus_clubs').getFirstListItem<{ adres?: string }>(pb.filter('bronId = {:b}', { b: clubBronId }), { fields: 'adres' })
      .then(c => { if (actief) setCode(postcode(c.adres)) })
      .catch(() => {})
    return () => { actief = false }
  }, [clubBronId])
  return code
}

function ProgrammaModal({ start, clubPostcode = null, onClose }: { start: ProgrammaItem; clubPostcode?: string | null; onClose: () => void }) {
  useTerug(true, onClose)
  const { spelers, clubs, programma, clubToevoegen, bewaarProgramma, verwijderProgramma, spelvorm } = useHockey()
  const { teamInstellingen, actiefTeam } = useAccount()
  const profiel = begeleidingProfiel(spelvorm, actiefTeam?.naam, actiefTeam?.expand?.officieelTeam?.spelvorm)
  const fluitLabel = ['o78', 'o9', 'o10', 'o11', 'zaal-o8'].includes(profiel) ? '🏑 Spelbegeleiding' : '🏑 Scheidsrechter'
  // Zaal: taken volgen de hal (eigen hal of elders); het opgeslagen thuis/uit uit de bron blijft ongewijzigd
  const taak = (x: ProgrammaItem) => (clubPostcode === null ? x : taakItem(x, clubPostcode))
  const [p, setP] = useState<ProgrammaItem>(() => {
    const [begeleider1, begeleider2] = begeleidingPlekken(taak(start), profiel, teamInstellingen)
    return { ...start, begeleider1, begeleider2 }
  })
  // Thuis/uit omzetten: begeleidingsplekken zonder gekozen ouder volgen de standaard van het team
  const zetThuis = (thuis: boolean) => {
    const vrij = (id: string) => id === NIET_NODIG ? '' : id
    const [begeleider1, begeleider2] = begeleidingPlekken({ thuis: taak({ ...p, thuis, locatieAdres: '' }).thuis, begeleider1: vrij(p.begeleider1), begeleider2: vrij(p.begeleider2) }, profiel, teamInstellingen)
    setP({ ...p, thuis, locatieAdres: '', begeleider1, begeleider2 })
  }
  const [bronFout, setBronFout] = useState('')
  const [herstellen, setHerstellen] = useState(false)
  const [nieuweClub, setNieuweClub] = useState<string | null>(null)
  const [wegVraag, setWegVraag] = useState(false)
  useTerug(wegVraag, () => setWegVraag(false))
  const bestaat = programma.some(x => x.id === start.id)
  const zet = (velden: Partial<ProgrammaItem>) => setP(huidig => ({ ...huidig, ...velden }))
  const berekening = useVerzameltijd({ item: p, zet })
  const spelerKeuzes = [...spelers].sort((a, b) => a.naam.localeCompare(b.naam))

  const opslaan = () => {
    if (!tijdenGeldig(p)) return
    let item = { ...p, spelen: tijdWaarde(p.spelen) || '', ...verzamelKeuze(p, berekening.voorstel), reisMinuten: null, rijders: autoPlekken(taak(p), spelers.length) }
    if (p.soort === 'wedstrijd' && nieuweClub !== null && nieuweClub.trim()) {
      const id = clubToevoegen(nieuweClub)
      item = { ...item, clubId: id, tegenstander: nieuweClub.trim() }
    } else if (p.soort === 'wedstrijd') {
      item = { ...item, tegenstander: clubs.find(c => c.id === p.clubId)?.naam ?? (p.bronId ? p.tegenstander : '') }
    }
    if (item.soort === 'vrij') item = { ...item, clubId: '', tegenstander: '', verzamelen: '', verzamelDatum: '', reisMinuten: null, locatieAdres: '', spelen: '', fruit: '', begeleider1: '', begeleider2: '' }
    else item = { ...item, tot: '' }
    if (item.tot && item.tot < item.datum) item = { ...item, tot: '' }
    bewaarProgramma(item)
    tel(bestaat ? 'programma-gewijzigd' : 'programma-toegevoegd')
    onClose()
  }

  // Hoe vaak iemand dit seizoen al fruit heeft / begeleidt (geweest en gepland, zonder deze datum)
  const anderen = programma.filter(x => x.id !== p.id && x.soort === 'wedstrijd')
  const telFruit = (id: string) => anderen.filter(x => x.fruit === id).length
  const telBegeleiding = (id: string) => anderen.filter(x => x.begeleider1 === id || x.begeleider2 === id).length
  const telRijden = (id: string) => anderen.reduce((n, x) => n + autoPlekken(x, spelers.length).filter(ouder => ouder === id).length, 0)

  const spelerSelect = (label: string, veld: 'fruit' | 'begeleider1' | 'begeleider2') => {
    const fruit = veld === 'fruit'
    const tel = fruit ? telFruit : telBegeleiding
    // Wie het minst aan de beurt was bovenaan
    const keuzes = [...spelerKeuzes].sort((a, b) => tel(a.id) - tel(b.id) || a.naam.localeCompare(b.naam))
    return (
      <label className="prog-veld">
        {label}
        <select className="modal-input" value={p[veld]} onChange={e => setP({ ...kiesTaak(taak(p), veld, e.target.value, profiel, teamInstellingen, spelers.length), thuis: p.thuis })}>
          {fruit ? (
            <option value="">Nog niemand</option>
          ) : (
            <>
              <option value="">Nog te bepalen</option>
              <option value={NIET_NODIG}>Niet nodig</option>
            </>
          )}
          {keuzes.map(s => (
            <option key={s.id} value={s.id}>
              {fruit ? s.naam : `Ouder van ${s.naam}`} · {fruit ? '🍎' : '🏑'} {tel(s.id)}×
            </option>
          ))}
          {p[veld] && p[veld] !== NIET_NODIG && !spelers.some(s => s.id === p[veld]) && <option value={p[veld]}>Eerder gekozen {fruit ? 'speler' : 'ouder'} (niet meer in team)</option>}
        </select>
      </label>
    )
  }

  return (
    <div className="modal show" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-title">{bestaat ? 'Datum wijzigen' : 'Datum toevoegen'}</div>
        <div className="prog-velden">
          <label className="prog-veld">
            Datum
            <DatumTijdKiezer soort="date" waarde={p.datum} onChange={datum => zet({ datum })} />
          </label>
          {p.soort === 'wedstrijd' && <TijdenVelden item={p} zet={zet} berekening={berekening} />}
          <div className="keuze-knoppen" role="radiogroup" aria-label="Soort">
            {(['wedstrijd', 'vrij'] as const).map(s => (
              <button key={s} role="radio" aria-checked={p.soort === s} className={`keuze-knop ${p.soort === s ? 'actief' : ''}`} onClick={() => zet({ soort: s })}>
                {s === 'wedstrijd' ? 'Wedstrijd' : 'Geen wedstrijd'}
              </button>
            ))}
          </div>

          {p.soort === 'vrij' ? (
            <>
              <label className="prog-veld">
                Omschrijving
                <input className="modal-input" placeholder="bijv. Herfstvakantie" value={p.notitie} onChange={e => zet({ notitie: e.target.value })} />
              </label>
              <label className="prog-veld">
                Tot en met (bij een periode)
                <DatumTijdKiezer soort="date" waarde={p.tot} onChange={tot => zet({ tot })} optioneel />
              </label>
            </>
          ) : (
            <>
              <label className="prog-veld">
                Tegenstander
                <select
                  className="modal-input"
                  value={nieuweClub !== null ? NIEUWE_CLUB : p.clubId}
                  onChange={e => { if (e.target.value === NIEUWE_CLUB) setNieuweClub(''); else { setNieuweClub(null); zet({ clubId: e.target.value, tegenstander: clubs.find(c => c.id === e.target.value)?.naam || '', locatieAdres: '' }) } }}
                >
                  <option value="">{p.bronId && !p.clubId ? p.tegenstander : 'Nog niet bekend'}</option>
                  {[...clubs].sort((a, b) => a.naam.localeCompare(b.naam)).map(c => <option key={c.id} value={c.id}>{c.naam}</option>)}
                  <option value={NIEUWE_CLUB}>+ Nieuwe club…</option>
                </select>
              </label>
              {nieuweClub !== null && (
                <input className="modal-input" placeholder="Naam van de club" value={nieuweClub} onChange={e => setNieuweClub(e.target.value)} autoFocus />
              )}
              <div className="keuze-knoppen" role="radiogroup" aria-label="Thuis of uit">
                {[true, false].map(t => (
                  <button key={String(t)} role="radio" aria-checked={p.thuis === t} className={`keuze-knop ${p.thuis === t ? 'actief' : ''}`} onClick={() => zetThuis(t)}>
                    {t ? 'Thuis' : 'Uit'}
                  </button>
                ))}
              </div>
              <label className="prog-veld">Locatie
                <input className="modal-input" maxLength={200} value={p.locatie || ''} onChange={e => zet({ locatie: e.target.value })} />
              </label>
              <VerzameltijdBerekenen item={p} zet={zet} berekening={berekening} />
              {p.bronStatus && /cancel/i.test(p.bronStatus) && <p className="account-uitleg">Deze wedstrijd is volgens de officiële bron afgelast.</p>}
              {spelerSelect('🍎 Fruit', 'fruit')}
              {spelerSelect(`${fluitLabel} 1`, 'begeleider1')}
              {spelerSelect(`${fluitLabel} 2`, 'begeleider2')}
              {!taak(p).thuis && <>
                {autoPlekken(taak(p), spelers.length).map((id, i) => <label className="prog-veld" key={i}>
                  🚗 Auto {i + 1}
                  <select className="modal-input" value={id} onChange={e => setP({ ...kiesTaak(taak(p), i, e.target.value, profiel, teamInstellingen, spelers.length), thuis: p.thuis })}>
                    <option value="">Nog te bepalen</option>
                    {[...spelerKeuzes].sort((a, b) => telRijden(a.id) - telRijden(b.id) || a.naam.localeCompare(b.naam)).map(s => <option key={s.id} value={s.id} disabled={s.id !== id && autoPlekken(taak(p), spelers.length).includes(s.id)}>Ouder van {s.naam} · 🚗 {telRijden(s.id)}×</option>)}
                    {id && id !== NIET_NODIG && !spelers.some(s => s.id === id) && <option value={id}>Eerder gekozen ouder (niet meer in team)</option>}
                  </select>
                </label>)}
              </>}
              <label className="prog-veld">
                Opmerking (mag leeg)
                <input className="modal-input" value={p.notitie} onChange={e => zet({ notitie: e.target.value })} />
              </label>
            </>
          )}
          {p.bronId && <p className="account-uitleg">Je eigen afspraken en taken blijven staan als hockey.nl iets wijzigt.</p>}
          {programmaAfwijkingen(p).filter(({ veld }) => veld !== 'spelen').map(({ veld, tekst }) => <div key={veld}>
            <p className="account-uitleg">{tekst}</p>
            <button className="btn btn-secondary" onClick={async () => {
              try {
                await pb.send(`/api/hockey/catalogus/programma/${p.id}/herstel`, { method: 'POST', body: { veld } })
                // Sluit de editor zodat de herstelde serverstand via sync wordt opgehaald.
                onClose()
              } catch (e) { setBronFout(foutTekst(e)) }
            }}>Gebruik officiële waarde</button>
          </div>)}
          {bronFout && <p className="account-melding fout" role="alert">{bronFout}</p>}
          {bestaat && p.soort === 'wedstrijd' && (p.bronId || p.bronPlanning) && <button className="btn btn-secondary" disabled={herstellen} onClick={async () => {
            setBronFout('')
            setHerstellen(true)
            try {
              await pb.send(`/api/hockey/catalogus/programma/${p.id}/herstel`, { method: 'POST', body: { veld: 'alles' } })
              onClose()
            } catch (e) { setBronFout(foutTekst(e)) }
            finally { setHerstellen(false) }
          }}>{herstellen ? 'Herstellen…' : 'Herstel brongegevens'}</button>}
          {bestaat && <button className="btn btn-gevaar" onClick={() => setWegVraag(true)}>Verwijderen</button>}
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onClose}>Annuleren</button>
          <button className="btn btn-primary" onClick={opslaan} disabled={!tijdenGeldig(p)}>Opslaan</button>
        </div>

        {wegVraag && (
          <div className="modal show">
            <div className="modal-content">
              <div className="modal-title">Datum verwijderen?</div>
              <div className="modal-subtitle">{datumTekst(p.datum)} verdwijnt uit het programma.</div>
              <div className="modal-actions">
                <button className="btn btn-secondary" onClick={() => setWegVraag(false)}>Annuleren</button>
                <button className="btn btn-primary knop-rood" onClick={() => { verwijderProgramma(p.id); tel('programma-verwijderd'); onClose() }}>Verwijderen</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// Eigen aantallen naast de bevestigde leeftijds-/veld-/zaalstandaard.
function StandaardBegeleiding({ onClose }: { onClose: () => void }) {
  useTerug(true, onClose)
  const { teamInstellingen: inst, zetTeamInstellingen, actiefTeam } = useAccount()
  const { spelvorm } = useHockey()
  const profiel = begeleidingProfiel(spelvorm, actiefTeam?.naam, actiefTeam?.expand?.officieelTeam?.spelvorm)
  const zaal = actiefTeam?.expand?.officieelTeam?.spelvorm === 'Zaal' || String(spelvorm).startsWith('zaal')
  const keuze = (thuis: boolean) => {
    const sleutel = thuis ? 'begeleidingThuis' : 'begeleidingUit'
    const oud = thuis ? 'thuisGeenBegeleiding' : 'uitGeenBegeleiding'
    const standaard = begeleidingStandaard(profiel, thuis, inst.begeleidingVeldjes ?? 1)
    return <label className="prog-veld">
      {thuis ? 'Eigen begeleiders bij thuis' : 'Eigen begeleiders bij uit'}
      <select className="modal-input" value={inst[sleutel] ?? (inst[oud] ? 0 : 'auto')} onChange={e => zetTeamInstellingen({ ...inst, [oud]: false, [sleutel]: e.target.value === 'auto' ? null : Number(e.target.value) })}>
        <option value="auto">{standaard === null ? 'Nog te bepalen (2 plekken)' : `${profiel === 'o11' ? 'Teamstandaard' : 'Volgens KNHB'}: ${standaard}`}</option>
        {[0, 1, 2].map(n => <option key={n} value={n}>{n === 0 ? 'Geen' : n === 1 ? '1 begeleider' : '2 begeleiders'}</option>)}
      </select>
    </label>
  }
  return <div className="modal show"><div className="modal-content" role="dialog" aria-label="Standaard spelbegeleiding">
    <h2 className="modal-title">Spelbegeleiding</h2>
    <div className="prog-velden">
      {profiel === 'o78' && <label className="prog-veld">Aantal veldjes tegelijk
        <select className="modal-input" value={inst.begeleidingVeldjes ?? 1} onChange={e => zetTeamInstellingen({ ...inst, begeleidingVeldjes: Number(e.target.value) as 1 | 2 })}>
          <option value={1}>1 veldje</option><option value={2}>2 veldjes</option>
        </select>
      </label>}
      {keuze(true)}{keuze(false)}
      <a href={profiel === 'o11' ? 'https://www.knhb.nl/app/uploads/2025/01/Spelregels-en-veldindeling-9x9-O11.pdf' : zaal ? ['o9', 'o10', 'zaal-o8'].includes(profiel) ? 'https://www.knhb.nl/competitie/zaalcompetitie/competitieaanbod/jongste-jeugd' : 'https://www.knhb.nl/competitie/zaalcompetitie/regelgeving/spelregels' : 'https://www.knhb.nl/competitie/veldcompetitie/competitieaanbod/jongste-jeugd'} target="_blank" rel="noreferrer">KNHB-regels</a>
    </div>
    <div className="modal-actions"><button className="btn btn-primary" onClick={onClose}>Klaar</button></div>
  </div></div>
}
