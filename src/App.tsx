import { useEffect, useRef, useState } from 'react'
import { HockeyProvider } from './context/HockeyContext'
import { AccountProvider, useAccount } from './context/AccountContext'
import { useHockey } from './context/HockeyContext'
import ResetModal from './components/ResetModal'
import Instellingen, { AccountStart, LinkSoort } from './screens/Instellingen'
import Dashboard from './screens/Dashboard'
import Players from './screens/Players'
import Positions from './screens/Positions'
import Historie from './screens/Historie'
import Programma from './screens/Programma'
import Shootout from './screens/Shootout'
import Verversen from './components/Verversen'
import { lees, OPSLAG, schrijf } from './opslag'
import Welkom, { WELKOM_SLEUTEL } from './components/Welkom'
import KindKiezen from './components/KindKiezen'
import { tel } from './statistiek'
import { useTerug } from './terug'
import { heeftShootouts, standaardSpelvorm } from './types'
import './App.css'
import { automatischVerversen, herstelScrollNaUpdate, verversAppVersie } from './appVerversen'

type Scherm = 'dashboard' | 'shootout' | 'players' | 'positions' | 'programma' | 'historie' | 'instellingen'

// Zes namen passen niet naast elkaar op een smalle telefoon: iconen even breed; alleen het actieve tabblad toont
// zijn naam eronder (die mag uitlopen onder de lege plek van de buren; aan de randen uitgelijnd met de schermrand)
const TABS: { id: Scherm; icoon: string; naam: string }[] = [
  { id: 'dashboard', icoon: '🏑', naam: 'Wedstrijd' },
  { id: 'shootout', icoon: '🎯', naam: 'Shoot-out' }, // alleen bij O10 en O9
  { id: 'players', icoon: '👥', naam: 'Spelers' },
  { id: 'positions', icoon: '⭐', naam: 'Voorkeur' },
  { id: 'programma', icoon: '📅', naam: 'Programma' },
  { id: 'historie', icoon: '📊', naam: 'Historie' },
  { id: 'instellingen', icoon: '⚙️', naam: 'Instellingen' },
]

interface Navigatie {
  screen: Scherm
  setScreen: (s: Scherm) => void
  start: AccountStart
  startGebruikt: () => void
  naarAanmelden: (keuze: 'bestaand' | 'nieuw') => void
}

// Echte gegevens van deze app op de telefoon (spelers, programma, wedstrijden … of teamgegevens): dan is het geen eerste keer.
// Technische sleutels die bij het opstarten worden gezet (toestel, backend) tellen niet mee
function heeftAppGegevens(): boolean {
  try {
    return ['spelers', 'programma', 'wedstrijden', 'clubs', 'opstelling', 'score', 'timer', 'wedstrijd'].some(k => localStorage.getItem(`${OPSLAG}_${k}`) !== null)
      || Object.keys(localStorage).some(k => k.startsWith(`${OPSLAG}_t_`))
  } catch { return false }
}

// Ouders (kijkers) zien alleen wat voor hen werkt: meekijken, programma, historie en instellingen
const KIJKER_TABS: Scherm[] = ['dashboard', 'programma', 'historie', 'instellingen']

function AppContent({ screen, setScreen, start, startGebruikt, naarAanmelden }: Navigatie) {
  const scrollVak = useRef<HTMLDivElement>(null)
  useEffect(() => scrollVak.current ? herstelScrollNaUpdate(scrollVak.current) : undefined, [])
  const { sync, live, demo, clubs, wedstrijd, spelvorm, timer, nuSynchroniseren, spelers } = useHockey()
  const { gebruiker, actiefTeam, actiefTeamId, magBewerken: beheert, mijnKinderen, zetMijnKinderen } = useAccount()
  // Pas kijker als het team (met rollen) bekend is; tijdens het laden niet even de beheertabbladen weghalen
  const kijker = !!gebruiker && !!actiefTeam && !beheert
  // Eerste keer openen zonder account (en niet via een link uit een mail): eerst kiezen wat je wilt
  // Alleen op een echt nieuwe telefoon: wie al gegevens van de app heeft (zonder account), krijgt dit niet alsnog
  const [welkom, setWelkom] = useState(() => demo && !start && !location.hash && !lees(OPSLAG, WELKOM_SLEUTEL, false) && !heeftAppGegevens())
  // Na aansluiten als ouder: één keer vragen wie je kind is (per team, op deze telefoon)
  const kindSleutel = `kind_gevraagd_${actiefTeamId}`
  const [kindVraag, setKindVraag] = useState(false)
  useEffect(() => {
    if (kijker && spelers.length > 0 && mijnKinderen.length === 0 && !lees(OPSLAG, kindSleutel, false)) setKindVraag(true)
  }, [kijker, spelers.length, mijnKinderen.length, kindSleutel])
  const kindKlaar = (ids?: string[]) => {
    if (ids) { zetMijnKinderen(ids); tel('kind-gekozen') }
    schrijf(OPSLAG, kindSleutel, true)
    setKindVraag(false)
  }
  // Shoot-out alleen bij O10 en O9; bij een andere categorie terug naar het Dashboard
  const tabs = TABS.filter(t => (t.id !== 'shootout' || heeftShootouts(spelvorm)) && (!kijker || KIJKER_TABS.includes(t.id)))
  if (!tabs.some(t => t.id === screen)) screen = 'dashboard'
  // Terugknop van de telefoon: van een ander tabblad naar het Dashboard
  useTerug(screen !== 'dashboard', () => setScreen('dashboard'))
  // Het eerste tabblad heet naar de tegenstander van de wedstrijd die klaarstaat (anders 'Wedstrijd')
  const tegenstander = clubs.find(c => c.id === wedstrijd.clubId)?.naam
  const tabNaam = (tab: { id: Scherm; naam: string }) => (tab.id === 'dashboard' && tegenstander ? tegenstander : tab.naam)
  const syncProbleem = !!((sync && (sync.offline || sync.fout)) || (live && !live.verbonden))
  // Open aanvragen (toegang tot een team, nieuwe teams): aantal op het tandwiel
  const { aanvragen, teamsLaden, aanvragenLaden } = useAccount()
  const aantalAanvragen = aanvragen.toegang.length + aanvragen.teams.length
  const verversRef = useRef(() => Promise.resolve<unknown>(undefined))
  verversRef.current = () => Promise.all([nuSynchroniseren(), teamsLaden(), aanvragenLaden()])
  const veiligRef = useRef(false)
  veiligRef.current = !start && !location.hash && timer.gestartOp === null
    && (!sync || (sync.geladen && !sync.wachtend && !sync.offline && !sync.fout))
    && (!live || (live.verbonden && !live.wachtend))
  useEffect(() => scrollVak.current ? automatischVerversen(scrollVak.current, () => verversRef.current(), () => veiligRef.current) : undefined, [])

  if (welkom) return (
    <div className="mobile-frame">
      <div className="content" ref={scrollVak}>
        <Welkom kies={keuze => {
          setWelkom(false)
          if (keuze === 'ouder') naarAanmelden('bestaand')
          else if (keuze === 'beheerder') setScreen('instellingen')
        }} />
      </div>
    </div>
  )

  return (
    <div className="mobile-frame">
      <nav className="tabs">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`tab-btn ${screen === tab.id ? 'active' : ''}`}
            onClick={() => setScreen(tab.id)}
            aria-label={tabNaam(tab)}
            title={tabNaam(tab)}
            aria-current={screen === tab.id ? 'page' : undefined}
          >
            <span className="tab-icoon" aria-hidden="true">{tab.icoon}</span>
            {screen === tab.id && <span className="tab-naam" aria-hidden="true">{tabNaam(tab)}</span>}
            {tab.id === 'instellingen' && syncProbleem && <span className="tab-waarschuwing" aria-label="geen verbinding met de server">⚠</span>}
            {tab.id === 'instellingen' && !syncProbleem && aantalAanvragen > 0 && <span className="tab-teller" aria-label={`${aantalAanvragen} aanvragen`}>{aantalAanvragen}</span>}
          </button>
        ))}
      </nav>

      <div className="content" ref={scrollVak}>
        {/* Niet ingelogd: alles werkt, maar alleen op deze telefoon; de weg naar inloggen */}
        {demo && screen !== 'dashboard' && screen !== 'instellingen' && (
          <div className="demo-kop">
            <button className="inlog-balk" onClick={() => setScreen('instellingen')}>
              <span aria-hidden="true">👤</span> Inloggen
            </button>
            <p className="demo-uitleg">Zonder account staat alles alleen op deze telefoon. Log in om het met je team te delen.</p>
          </div>
        )}
        {screen === 'dashboard' && <Dashboard naarInstellingen={() => setScreen('instellingen')} />}
        {screen === 'shootout' && <Shootout />}
        {screen === 'players' && <Players />}
        {screen === 'positions' && <Positions />}
        {screen === 'programma' && <Programma naarDashboard={() => setScreen('dashboard')} />}
        {screen === 'historie' && <Historie />}
        {screen === 'instellingen' && <Instellingen start={start} startGebruikt={startGebruikt} naarDashboard={() => setScreen('dashboard')} naar={s => setScreen(s)} />}
      </div>
      <Verversen scrollVak={scrollVak} onVervers={async () => {
        const gegevens = Promise.allSettled([nuSynchroniseren(), teamsLaden(), aanvragenLaden()])
        await Promise.allSettled([gegevens, scrollVak.current ? verversAppVersie(scrollVak.current, gegevens, () => veiligRef.current) : undefined])
      }} />
      <OvernemenVraag />
      {kindVraag && <KindKiezen titel="Wie is je kind?" annuleer="Later" gekozen={[]} onKlaar={ids => kindKlaar(ids)} onClose={() => kindKlaar()} />}
    </div>
  )
}

// Eerste keer in een leeg team: meenemen wat op deze telefoon staat?
function OvernemenVraag() {
  const { overnemenVraag, overnemen } = useHockey()
  const { actiefTeam } = useAccount()
  if (!overnemenVraag) return null
  const { spelers, clubs, wedstrijden } = overnemenVraag
  return (
    <ResetModal
      titel={`Gegevens naar ${actiefTeam?.naam ?? 'het team'}?`}
      regels={[
        { icoon: '👥', tekst: `${spelers} spelers met voorkeuren` },
        { icoon: '🏟', tekst: `${clubs} clubs` },
        { icoon: '📊', tekst: `${wedstrijden} wedstrijden` },
        { icoon: '📱', tekst: 'Wat nu op deze telefoon staat, komt in het team' },
      ]}
      bevestig="Ja, meenemen"
      annuleer="Nee, leeg beginnen"
      onConfirm={() => overnemen(true)}
      onCancel={() => overnemen(false)}
      terugSluit={false}
    />
  )
}

// Per team een eigen set gegevens: bij een ander team begint de app-state opnieuw (key).
// Het gekozen tabblad staat hierboven, zodat je na inloggen of van team wisselen op dezelfde plek blijft
function MetTeam() {
  const { gebruiker, actiefTeamId, actiefTeam, magBewerken, teamInstellingen } = useAccount()
  const demo = !gebruiker
  // Na verversen op hetzelfde tabblad blijven (per browsertabblad; een nieuwe keer openen begint op het Dashboard)
  const [screen, zetScreen] = useState<Scherm>(() => {
    try {
      const t = sessionStorage.getItem(`${OPSLAG}_tabblad`)
      return TABS.some(x => x.id === t) ? (t as Scherm) : 'dashboard'
    } catch {
      return 'dashboard'
    }
  })
  const setScreen = (s: Scherm) => {
    zetScreen(s)
    try { sessionStorage.setItem(`${OPSLAG}_tabblad`, s) } catch { /* geen opslag */ }
  }
  const [start, setStart] = useState<AccountStart>(null)

  // Links uit mail of app: #uitnodiging=…, #wachtwoord=…, #aanmelding=… of #kijk=… (meekijklink). Daarna het # weghalen, zodat verversen het niet opnieuw opent
  useEffect(() => {
    const m = window.location.hash.match(/^#(uitnodiging|wachtwoord|aanmelding|kijk|aanvraag|toegang|bevestigen)=(.+)$/)
    if (!m) return
    setStart({ soort: m[1] as LinkSoort, token: decodeURIComponent(m[2]) })
    setScreen('instellingen')
    history.replaceState(null, '', window.location.pathname + window.location.search)
  }, [])

  return (
    <HockeyProvider key={demo ? 'demo' : actiefTeamId ?? 'lokaal'} teamId={demo ? null : actiefTeamId} magBewerken={magBewerken} demo={demo} doelpuntenBijhouden={teamInstellingen.doelpuntenBijhouden} speeltijdBijhouden={teamInstellingen.speeltijdBijhouden} standaard={demo ? null : standaardSpelvorm(actiefTeam?.expand?.officieelTeam?.leeftijd, actiefTeam?.expand?.officieelTeam?.spelvorm)}>
      <AppContent screen={screen} setScreen={setScreen} start={start} startGebruikt={() => setStart(null)}
        naarAanmelden={keuze => { setStart({ soort: 'aanmelden', keuze }); setScreen('instellingen') }} />
    </HockeyProvider>
  )
}

export default function App() {
  return (
    <AccountProvider>
      <MetTeam />
    </AccountProvider>
  )
}
