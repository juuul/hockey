import React, { createContext, useContext, useState, useEffect, useRef } from 'react'
import { indeling, klokMs, klokTerug, logBij, SpeeltijdMoment, speeltijden } from '../speeltijd'
import { Club, GespeeldeWedstrijd, ProgrammaItem, isOpstelling, leesOpstelling, OpstellingNaam, OPSTELLINGEN_PER_SPELVORM, Player, Position, Shootout, Spelvorm, spelvormVan, veldPosities, heeftKeeper, isZaal, Wissel, WedstrijdInfo } from '../types'
import { nieuweOpstelling as lootOpstelling, resetTellers, stempelInkomers, haalUitVeld, zetMeedoen as zetMeedoenIn, plaatsIn as plaatsInOpstelling, pasOpstellingAan, pasSpelvormAan, naamBezet, verplaatsSpelers, wisselGroep, WisselPaar } from '../opstelling'
import { vandaag, vindClub, volgendeProgrammaWedstrijd } from '../historie'
import { lees, OPSLAG, schrijf, teamOpslag } from '../opslag'
import { Alles, GEEN_VERWIJDERD, Lokaal, naarRecords, nieuweIds, pbId, perSoort, Soort, spelersToepassen, Verwijderd, voorkeurenUit } from '../sync'
import { SyncStatus, useTeamSync } from './useTeamSync'
import { LiveStand, LiveStatus, useLiveStand } from './useLiveStand'
import { Stand, spelersMetStand, spelersStand } from '../live'
import { schemaVoor, wedstrijdDuur } from '../speelduur'
import { DEMO_CLUBS, DEMO_SPELERS, DEMO_VOORKEUR, demoProgramma, demoWedstrijden } from '../demo'

// Starttijdstip + opgebouwde tijd i.p.v. een teller: zo klopt de tijd ook na verversen of een vergrendeld scherm
export interface TimerStand {
  gestartOp: number | null
  opgebouwd: number
}

export interface Score {
  wij: number
  zij: number
}

// Aangepaste stand van een opgeslagen wedstrijd: 'wij' volgt uit het aantal doelpunten
export interface OpgeslagenStand {
  zij: number
  doelpunten: GespeeldeWedstrijd['doelpunten']
}

interface HockeyContextType {
  doelpuntenBijhouden: boolean
  speeltijdBijhouden: boolean
  spelers: Player[]
  wisselingen: Wissel[]
  vastePosities: Record<string, string[]>
  addSpeler: (naam: string) => void
  deleteSpeler: (id: string) => void
  wisVoorbeeldSpelers: () => void
  zetMeedoen: (id: string, meedoen: boolean) => void
  plaatsIn: (id: string, positie: Position) => void
  wissel: (uitId: string, inId: string, positie: string) => void
  wisselGroep: (paren: WisselPaar[]) => void
  resetWissels: () => void
  resetWedstrijd: () => void
  nieuweOpstelling: () => void
  verplaats: (idA: string, idB: string) => void
  undo: () => void
  canUndo: boolean
  score: Score
  scoor: (team: keyof Score, verschil: 1 | -1, scorerId?: string | null) => void
  haalDoelpuntWeg: (scorerId: string | null) => void
  doelpunten: (string | null)[]
  shootouts: Shootout[]
  neemShootout: (spelerId: string) => void
  haalShootoutWeg: () => void
  spelvorm: Spelvorm
  timer: TimerStand
  startTimer: () => void
  pauzeTimer: () => void
  stopTimer: () => void
  zetKlok: (ms: number, starten?: boolean) => void
  allesResetten: () => void
  opstelling: OpstellingNaam
  kiesOpstelling: (opstelling: OpstellingNaam) => void
  resetScore: () => void
  resetTeamRegistratie: (soort: 'goals' | 'speeltijd') => void
  setVastePositie: (spelerId: string, keuze: number, positie: string | null) => void
  clubs: Club[]
  clubToevoegen: (naam: string) => string
  hernoemClub: (id: string, naam: string) => void
  verwijderClub: (id: string) => void
  wedstrijd: WedstrijdInfo
  zetWedstrijd: (info: WedstrijdInfo) => void
  wedstrijden: GespeeldeWedstrijd[]
  programma: ProgrammaItem[]
  bewaarProgramma: (item: ProgrammaItem) => void
  verwijderProgramma: (id: string) => void
  wedstrijdAfsluiten: (info: WedstrijdInfo, tegenstander: string) => void
  speeltijdLog: SpeeltijdMoment[] // wie in welke linie stond, per moment op de wedstrijdklok
  afgesloten: GespeeldeWedstrijd | null // afgesloten wedstrijd waarvan de uitslag nog op het Dashboard staat
  weerOpenen: () => void
  nieuweWedstrijd: () => void
  // Stand van de lopende wedstrijd: klaar (niet begonnen) → bezig (klok of stand) → afgelopen (beëindigd of klok aan het eind)
  begonnen: boolean
  afgelopen: boolean
  wedstrijdBeeindigen: () => void
  verderSpelen: () => void
  wijzigWedstrijd: (id: string, info: WedstrijdInfo, tegenstander: string, stand?: OpgeslagenStand) => void
  verwijderWedstrijd: (id: string) => void
  teamId: string | null
  magBewerken: boolean // de lopende wedstrijd bijhouden (Dashboard); niet als die is afgesloten
  magBeheren: boolean // spelers, voorkeuren, programma en historie wijzigen
  demo: boolean
  sync: SyncStatus | null
  live: LiveStatus | null
  nuSynchroniseren: () => Promise<unknown>
  overnemenVraag: { spelers: number; clubs: number; wedstrijden: number } | null
  overnemen: (ja: boolean) => void
}

const LEGE_WEDSTRIJD: WedstrijdInfo = { datum: null, clubId: null, thuis: true }

const HockeyContext = createContext<HockeyContextType | undefined>(undefined)


interface ProviderProps {
  doelpuntenBijhouden?: boolean
  speeltijdBijhouden?: boolean
  children: React.ReactNode
  teamId?: string | null
  magBewerken?: boolean
  demo?: boolean // niet ingelogd: alles werkt, alleen op deze telefoon; een lege telefoon begint met voorbeeldgegevens
  standaard?: Spelvorm | null // spelvorm bij het gekoppelde officiële team (leeftijd en veld/zaal)
}

// Met een team: eigen opslag per team en synchroniseren met de server. Zonder team: alleen deze telefoon
export function HockeyProvider({ children, teamId = null, magBewerken = true, demo = false, doelpuntenBijhouden = false, speeltijdBijhouden = true, standaard = null }: ProviderProps) {
  const P = teamOpslag(teamId)
  // Niet ingelogd en nog niets op deze telefoon: beginnen met de voorbeeldgegevens (daarna gewoon zelf aan te passen)
  const leesOfVoorbeeld = <T,>(sleutel: string, voorbeeld: () => T, leeg: T): T =>
    demo && localStorage.getItem(`${P}_${sleutel}`) === null ? voorbeeld() : lees(P, sleutel, leeg)

  const [spelers, zetSpelersRuw] = useState<Player[]>(() => {
    const saved = localStorage.getItem(`${P}_spelers`)
    // Oudere versies kenden 'meedoen' nog niet
    if (!saved) return teamId ? [] : DEMO_SPELERS
    const lijst: Player[] = JSON.parse(saved).map((sp: Player) => ({ ...sp, meedoen: sp.meedoen ?? true }))
    // Voorbeeld: namen zijn daar niet te wijzigen, dus altijd die uit de vaste lijst (ook na een nieuwe versie)
    return lijst
  })

  const [wisselingen, setWisselingen] = useState<Wissel[]>(() => {
    const saved = localStorage.getItem(`${P}_wisselingen`)
    return saved ? JSON.parse(saved) : []
  })

  const [vastePosities, setVastePositiesState] = useState<Record<string, string[]>>(() => {
    const saved = localStorage.getItem(`${P}_vaste_posities`)
    if (demo && saved === null) return DEMO_VOORKEUR
    const parsed: Record<string, string | string[]> = saved ? JSON.parse(saved) : {}
    // Oudere versie bewaarde één positie per speler als string
    return Object.fromEntries(Object.entries(parsed).map(([id, v]) => [id, typeof v === 'string' ? [v, ''] : v]))
  })

  const [score, setScore] = useState<Score>(() => {
    const saved = localStorage.getItem(`${P}_score`)
    return saved ? JSON.parse(saved) : { wij: 0, zij: 0 }
  })

  // Alleen een echte wissel maakt een nieuwe invalkleur; opstelling en beheer doen dat niet.
  const setSpelers = (nieuw: Player[], echteWissel = false) => zetSpelersRuw(stempelInkomers(spelers, nieuw, echteWissel))

  // Scorers van onze doelpunten, in volgorde; null = onbekend
  const [doelpunten, setDoelpunten] = useState<(string | null)[]>(() => {
    const saved = localStorage.getItem(`${P}_doelpunten`)
    return saved ? JSON.parse(saved) : []
  })

  // Shoot-outs na de wedstrijd (O10 en O9), in volgorde
  const [shootouts, setShootouts] = useState<Shootout[]>(() => lees(P, 'shootouts', []))
  useEffect(() => { schrijf(P, 'shootouts', shootouts) }, [shootouts])

  // Speeltijd: bij elke verandering in de indeling (wissel, verplaatsen, afmelden) de klokstand en de linie per speler
  const [speeltijdLog, setSpeeltijdLog] = useState<SpeeltijdMoment[]>(() => lees(P, 'speeltijd', []))
  useEffect(() => { schrijf(P, 'speeltijd', speeltijdLog) }, [speeltijdLog])

  const [opstelling, setOpstelling] = useState<OpstellingNaam>(() => {
    const saved = lees<unknown>(P, 'opstelling', null)
    const bekend = leesOpstelling(saved)
    if (bekend) return bekend
    // Vorige versie bewaarde alleen de spelvorm (9 of 6)
    const oudeSpelvorm = localStorage.getItem(`${P}_spelvorm`)
    return OPSTELLINGEN_PER_SPELVORM[oudeSpelvorm ? (JSON.parse(oudeSpelvorm) as Spelvorm) : standaard ?? 11][0]
  })
  const spelvorm = spelvormVan(opstelling)
  const posities = veldPosities(opstelling)

  // Een veldspeler op een plek die in deze opstelling niet (meer) bestaat (bv. een vervallen opstelling
  // of een oude stand van een ander toestel): naar een vrije plek schuiven
  useEffect(() => {
    if (!heeftKeeper(spelvorm) && spelers.some(s => s.isKeeper)) {
      zetSpelersRuw(huidig => pasSpelvormAan(huidig, opstelling))
      return
    }
    if (spelers.some(s => s.inVeld && !s.isKeeper && !posities.includes(s.positie))) {
      zetSpelersRuw(huidig => pasOpstellingAan(huidig, posities))
    }
  }, [spelers, opstelling])

  useEffect(() => {
    localStorage.setItem(`${P}_opstelling`, JSON.stringify(opstelling))
  }, [opstelling])

  const [timer, setTimer] = useState<TimerStand>(() => {
    try {
      const saved = localStorage.getItem(`${P}_timer`)
      if (saved) return JSON.parse(saved)
    } catch {
      // kapotte of geblokkeerde opslag: begin gewoon op 0
    }
    return { gestartOp: null, opgebouwd: 0 }
  })

  useEffect(() => {
    localStorage.setItem(`${P}_timer`, JSON.stringify(timer))
  }, [timer])

  const startTimer = () => setTimer({ ...timer, gestartOp: Date.now() })
  const pauzeTimer = () => setTimer({ gestartOp: null, opgebouwd: timer.opgebouwd + (timer.gestartOp !== null ? Date.now() - timer.gestartOp : 0) })
  const stopTimer = () => setTimer({ gestartOp: null, opgebouwd: 0 })
  // Tijd bijstellen of een deel 'nu' laten beginnen; loopt de klok (of starten), dan telt hij vanaf nu verder
  const zetKlok = (ms: number, starten = false) =>
    setTimer(t => ({ gestartOp: starten || t.gestartOp !== null ? Date.now() : null, opgebouwd: Math.max(0, ms) }))

  // Na afloop (einde van het laatste kwart of de laatste helft, per categorie) stopt de klok vanzelf op de eindtijd
  useEffect(() => {
    if (timer.gestartOp === null || !magBewerken) return
    const eind = wedstrijdDuur(schemaVoor(spelvorm))
    const stop = () => setTimer(t => (t.gestartOp === null ? t : { gestartOp: null, opgebouwd: eind }))
    const rest = eind - (timer.opgebouwd + Date.now() - timer.gestartOp)
    if (rest <= 0) return stop()
    const id = setTimeout(stop, rest)
    return () => clearTimeout(id)
  }, [timer, spelvorm, magBewerken])

  const [clubs, setClubs] = useState<Club[]>(() => leesOfVoorbeeld('clubs', () => DEMO_CLUBS, []))
  const [wedstrijd, zetWedstrijd] = useState<WedstrijdInfo>(() => lees(P, 'wedstrijd', LEGE_WEDSTRIJD))
  // Alleen het toestel dat bijhoudt legt vast (de rest krijgt het via de live stand); niet na afsluiten
  const indelingNu = JSON.stringify(indeling(spelers))
  // Klok teruggezet: speeltijdlog niet laten 'vooruitlopen' (anders blijft een nieuwe wisselbeurt op 0:00 staan).
  useEffect(() => {
    if (!magBewerken) return
    const k = klokMs(timer)
    setSpeeltijdLog(l => klokTerug(l, k))
  }, [timer, magBewerken])
  useEffect(() => {
    if (!magBewerken || wedstrijd.afgesloten) return
    // Een leeg moment sluit de lopende meting af, zonder eerder gemeten tijd te wissen.
    setSpeeltijdLog(l => logBij(l, klokMs(timer), speeltijdBijhouden ? JSON.parse(indelingNu) : {}))
  }, [indelingNu, magBewerken, wedstrijd.afgesloten, speeltijdBijhouden])

  const [wedstrijden, setWedstrijden] = useState<GespeeldeWedstrijd[]>(() => leesOfVoorbeeld<GespeeldeWedstrijd[]>('wedstrijden', demoWedstrijden, []))
  // Wat op dit toestel expliciet is verwijderd en nog naar de server moet (alleen dat wordt daar gewist)
  const [programma, setProgramma] = useState<ProgrammaItem[]>(() => leesOfVoorbeeld('programma', demoProgramma, []))
  useEffect(() => { schrijf(P, 'programma', programma) }, [programma])
  const [verwijderd, setVerwijderd] = useState<Verwijderd>(() => ({ ...GEEN_VERWIJDERD, ...lees<Partial<Verwijderd>>(P, 'verwijderd', {}) }))
  useEffect(() => { schrijf(P, 'verwijderd', verwijderd) }, [verwijderd])
  const markeerVerwijderd = (soort: Soort, id: string) =>
    setVerwijderd(v => ((v[soort] ?? []).includes(id) ? v : { ...v, [soort]: [...(v[soort] ?? []), id] }))

  // Programma: toevoegen of bijwerken (zelfde id), en verwijderen
  const bewaarProgramma = (item: ProgrammaItem) =>
    setProgramma(huidig => (huidig.some(p => p.id === item.id) ? huidig.map(p => (p.id === item.id ? item : p)) : [...huidig, item]))
  const verwijderProgramma = (id: string) => {
    setProgramma(huidig => huidig.filter(p => p.id !== id))
    markeerVerwijderd('programma', id)
  }

  useEffect(() => {
    localStorage.setItem(`${P}_clubs`, JSON.stringify(clubs))
  }, [clubs])

  useEffect(() => {
    localStorage.setItem(`${P}_wedstrijd`, JSON.stringify(wedstrijd))
  }, [wedstrijd])

  useEffect(() => {
    localStorage.setItem(`${P}_wedstrijden`, JSON.stringify(wedstrijden))
  }, [wedstrijden])

  const [history, setHistory] = useState<{ opstelling: OpstellingNaam; spelers: Player[]; wisselingen: Wissel[]; score: Score; doelpunten: (string | null)[]; shootouts: Shootout[] }[]>([])

  const remember = () => {
    setHistory(h => [...h, { opstelling, spelers, wisselingen, score, doelpunten, shootouts }])
  }

  const undo = () => {
    const last = history[history.length - 1]
    if (!last || (spelvormVan(last.opstelling) !== spelvorm && (timer.gestartOp !== null || timer.opgebouwd > 0))) return
    setOpstelling(last.opstelling)
    zetSpelersRuw(last.spelers)
    setWisselingen(last.wisselingen)
    setScore(last.score)
    setDoelpunten(last.doelpunten)
    setShootouts(last.shootouts)
    setHistory(history.slice(0, -1))
  }

  useEffect(() => {
    localStorage.setItem(`${P}_spelers`, JSON.stringify(spelers))
  }, [spelers])

  useEffect(() => {
    localStorage.setItem(`${P}_wisselingen`, JSON.stringify(wisselingen))
  }, [wisselingen])

  useEffect(() => {
    localStorage.setItem(`${P}_score`, JSON.stringify(score))
  }, [score])

  useEffect(() => {
    localStorage.setItem(`${P}_doelpunten`, JSON.stringify(doelpunten))
  }, [doelpunten])

  useEffect(() => {
    localStorage.setItem(`${P}_vaste_posities`, JSON.stringify(vastePosities))
  }, [vastePosities])

  const addSpeler = (naam: string) => {
    // Dubbele naam in het team: niet toevoegen (het venster meldt dit al; dit is de vangrail)
    if (naamBezet(spelers.map(s => s.naam), naam)) return
    remember()
    const newId = pbId()
    const newSpeler: Player = {
      id: newId,
      naam: naam.trim().replace(/\s+/g, ' '),
      positie: 'LW',
      inVeld: false,
      meedoen: true,
      wisselCount: 0,
      isKeeper: false,
    }
    setSpelers([...spelers, newSpeler])
  }

  const deleteSpeler = (id: string) => {
    remember()
    setSpelers(haalUitVeld(spelers, id).filter(s => s.id !== id))
    markeerVerwijderd('spelers', id)
  }

  // Zonder account: alle voorbeeldspelers in één keer weg, om met een eigen lijst te beginnen
  const wisVoorbeeldSpelers = () => {
    remember()
    setSpelers([])
    setWisselingen([])
  }

  const zetMeedoen = (id: string, meedoen: boolean) => {
    remember()
    setSpelers(zetMeedoenIn(spelers, id, meedoen, posities))
  }

  const plaatsIn = (id: string, positie: Position) => {
    remember()
    setSpelers(plaatsInOpstelling(spelers, id, positie))
  }


  const wissel = (uitId: string, inId: string, positie: string) => {
    const uit = spelers.find(s => s.id === uitId)
    const invaller = spelers.find(s => s.id === inId)
    // Geen tellerverandering zonder echte veld/bank-wissel (bv. een dubbele tik).
    if (!uit?.inVeld || !invaller?.meedoen || invaller.inVeld || uitId === inId) return
    remember()
    // Teller en invalkleur veranderen alleen als de klok loopt; stilstaand/pauze is wel wisselen, maar telt niet.
    const telt = timer.gestartOp !== null
    setSpelers(spelers.map(s => {
      if (s.id === inId) {
        return { ...s, inVeld: true, positie: positie as Player['positie'] }
      }
      if (s.id === uitId) {
        return { ...s, inVeld: false, wisselCount: s.wisselCount + (telt ? 1 : 0) }
      }
      return s
    }), telt)

    const newWissel: Wissel = {
      id: Date.now().toString(),
      tijdstip: new Date(),
      inSpeler: inId,
      uitSpeler: uitId,
      positie: positie as any,
      ...(telt ? { klok: klokMs(timer) } : {}),
    }
    setWisselingen([...wisselingen, newWissel])
  }

  // Groepswissel: één Undo, één invalvolgnummer, per paar een regel in wisselingen met dezelfde klok.
  const wisselGroepUit = (paren: WisselPaar[]) => {
    const telt = timer.gestartOp !== null
    const uitkomst = wisselGroep(spelers, paren, telt)
    if (uitkomst.paren.length === 0) return
    remember()
    setSpelers(uitkomst.spelers, telt)
    const nu = Date.now()
    const klok = telt ? klokMs(timer) : undefined
    setWisselingen([...wisselingen, ...uitkomst.paren.map((p, i): Wissel => ({
      id: `${nu}-${i}`,
      tijdstip: new Date(nu),
      inSpeler: p.inId,
      uitSpeler: p.uitId,
      positie: spelers.find(s => s.id === p.uitId)!.positie,
      ...(klok !== undefined ? { klok } : {}),
    }))])
  }

  const verplaats = (idA: string, idB: string) => {
    if (!spelers.some(s => s.id === idA) || !spelers.some(s => s.id === idB)) return
    remember()
    // Niet via setSpelers: een verplaatste invaller is geen nieuwe invaller (geen rood)
    zetSpelersRuw(verplaatsSpelers(spelers, idA, idB))
  }

  const resetWissels = () => {
    remember()
    setSpelers(resetTellers(spelers))
    setWisselingen([])
  }

  // Alles van de lopende wedstrijd terug naar het begin; opstelling, spelers en gekozen tegenstander blijven staan
  const resetWedstrijd = () => {
    remember()
    setSpelers(resetTellers(spelers))
    setWisselingen([])
    setScore({ wij: 0, zij: 0 })
    setDoelpunten([])
    setShootouts([])
    setSpeeltijdLog([])
    stopTimer()
  }

  const nieuweOpstelling = () => {
    remember()
    zetSpelersRuw(lootOpstelling(spelers, vastePosities, posities, heeftKeeper(spelvorm)).map(s => ({ ...s, inVolgorde: 0 })))
  }

  // Veld- of zaalvorm past niet bij het officiële team (bv. een nieuw zaalteam op het 11-tal): zolang er geen
  // wedstrijd loopt vanzelf de standaard voor die leeftijd kiezen. Een bewuste keuze binnen veld of zaal blijft staan.
  useEffect(() => {
    if (!standaard || !magBewerken || wedstrijd.afgesloten || isZaal(spelvorm) === isZaal(standaard)) return
    if (timer.gestartOp !== null || timer.opgebouwd > 0 || score.wij + score.zij > 0) return
    kiesOpstelling(OPSTELLINGEN_PER_SPELVORM[standaard][0])
  }, [standaard, spelvorm, magBewerken, wedstrijd.afgesloten, timer, score])

  const kiesOpstelling = (nieuw: OpstellingNaam) => {
    if (nieuw === opstelling) return
    if (spelvormVan(nieuw) !== spelvorm && (timer.gestartOp !== null || timer.opgebouwd > 0)) return
    remember()
    setOpstelling(nieuw)
    setSpelers(pasSpelvormAan(spelers, nieuw))
  }

  // Nieuwe wedstrijd: opnieuw loten, tellers, score en timer terug. Spelers, aanwezigheid, voorkeuren en opstelling blijven
  const allesResetten = () => {
    remember()
    zetSpelersRuw(resetTellers(lootOpstelling(spelers, vastePosities, posities, heeftKeeper(spelvorm)).map(s => ({ ...s, inVolgorde: 0 }))))
    setWisselingen([])
    setScore({ wij: 0, zij: 0 })
    setDoelpunten([])
    setShootouts([])
    setSpeeltijdLog([])
    stopTimer()
  }

  // Bestaat de naam al (hoofdletters maken niet uit), dan die club
  const clubToevoegen = (naam: string) => {
    const bestaand = vindClub(clubs, naam)
    if (bestaand) return bestaand.id
    const club: Club = { id: pbId(), naam: naam.trim(), laatstGebruikt: Date.now() }
    setClubs(c => [...c, club])
    return club.id
  }

  const hernoemClub = (id: string, naam: string) =>
    setClubs(clubs.map(c => (c.id === id ? { ...c, naam: naam.trim() } : c)))

  // Oude wedstrijden houden de naam die bij het opslaan gold
  const verwijderClub = (id: string) => {
    setClubs(clubs.filter(c => c.id !== id))
    markeerVerwijderd('clubs', id)
    if (wedstrijd.clubId === id) zetWedstrijd({ ...wedstrijd, clubId: null })
  }

  // Bewaart de wedstrijd. De uitslag (stand, scorers, opstelling) blijft op het Dashboard staan tot er een nieuwe
  // wedstrijd begint (klaarzetten, Nieuwe wedstrijd of de volgende dag). Weer geopend: overschrijft dezelfde wedstrijd.
  // De naam gaat mee omdat een net toegevoegde club nog niet in 'clubs' staat
  const wedstrijdAfsluiten = (info: WedstrijdInfo, tegenstander: string) => {
    if (!info.clubId) return
    const clubId = info.clubId
    const tijden = speeltijden(logBij(speeltijdLog, klokMs(timer), speeltijdBijhouden ? indeling(spelers) : {}), klokMs(timer))
    const gespeeld: GespeeldeWedstrijd = {
      id: wedstrijd.bewerkt || pbId(),
      datum: info.datum ?? vandaag(),
      clubId,
      tegenstander,
      thuis: info.thuis,
      wij: score.wij,
      zij: score.zij,
      scoreNietBijgehouden: false,
      doelpunten: doelpunten.map(id => ({ spelerId: id, naam: spelers.find(s => s.id === id)?.naam ?? 'Onbekend' })),
      spelers: spelers.filter(s => s.meedoen).map(s => ({ id: s.id, naam: s.naam, wissels: s.wisselCount, ...(tijden[s.id] ? { tijd: tijden[s.id] } : {}) })),
      opstelling,
      opgeslagenOp: Date.now(),
      ...(shootouts.length ? { shootouts: shootouts.map(s => ({ spelerId: s.spelerId, naam: spelers.find(x => x.id === s.spelerId)?.naam ?? 'Onbekend' })) } : {}),
    }
    setWedstrijden(w => (w.some(x => x.id === gespeeld.id) ? w.map(x => (x.id === gespeeld.id ? gespeeld : x)) : [...w, gespeeld]))
    setClubs(c => c.map(club => (club.id === clubId ? { ...club, laatstGebruikt: Date.now() } : club)))
    pauzeTimer()
    zetWedstrijd({ ...info, datum: gespeeld.datum, programmaId: wedstrijd.programmaId, afgesloten: gespeeld.id, bewerkt: undefined, beeindigd: undefined })
    setHistory([])
  }

  // Afgesloten wedstrijd weer bijhouden (zelfde dag); opnieuw afsluiten overschrijft de opgeslagen versie
  const begonnen = score.wij + score.zij > 0 || timer.opgebouwd > 0 || timer.gestartOp !== null
  const afgelopen = !!wedstrijd.beeindigd || (timer.gestartOp === null && timer.opgebouwd >= wedstrijdDuur(schemaVoor(spelvorm)))
  const wedstrijdBeeindigen = () => {
    if (timer.gestartOp !== null) pauzeTimer()
    zetWedstrijd({ ...wedstrijd, beeindigd: true })
  }
  const verderSpelen = () => zetWedstrijd({ ...wedstrijd, beeindigd: undefined })

  const weerOpenen = () => {
    if (!wedstrijd.afgesloten) return
    zetWedstrijd({ ...wedstrijd, afgesloten: undefined, bewerkt: wedstrijd.afgesloten })
  }

  // Na een afgesloten wedstrijd: alles terug (zoals Alles resetten) en een lege 'Deze wedstrijd'
  const nieuweWedstrijd = () => {
    allesResetten()
    zetWedstrijd({ ...LEGE_WEDSTRIJD, thuis: wedstrijd.thuis })
    setHistory([])
  }

  const afgesloten = wedstrijd.afgesloten ? wedstrijden.find(w => w.id === wedstrijd.afgesloten) ?? null : null
  // Een dag later begint een beheerder vanzelf een nieuwe wedstrijd (op de datum van de wedstrijd zelf, niet op de
  // opgeslagen lijst: die kan op een ander toestel nog onderweg zijn)
  useEffect(() => {
    if (wedstrijd.afgesloten && magBewerken && wedstrijd.datum && wedstrijd.datum < vandaag()) nieuweWedstrijd()
  }, [wedstrijd.afgesloten, wedstrijd.datum, magBewerken])

  // Herstel: staat er een lege wedstrijd met precies de stand van een vandaag opgeslagen wedstrijd, dan is de afgesloten-markering
  // verloren gegaan (bv. een ander toestel schreef een oude stand terug). Zet hem terug, zodat de uitslag vandaag blijft staan.
  useEffect(() => {
    if (!magBewerken || wedstrijd.afgesloten || wedstrijd.bewerkt || wedstrijd.clubId || wedstrijd.datum) return
    if (score.wij + score.zij === 0) return
    const dag = vandaag()
    const w = wedstrijden.find(x => x.datum === dag && x.wij === score.wij && x.zij === score.zij && !x.scoreNietBijgehouden)
    if (!w) return
    const uitProgramma = programma.find(p => p.datum === w.datum && p.clubId === w.clubId)
    zetWedstrijd({ datum: w.datum, clubId: w.clubId, thuis: w.thuis, programmaId: uitProgramma?.id ?? '', afgesloten: w.id })
  }, [wedstrijd, score, wedstrijden, programma, magBewerken])

  // Een dag later wordt een wedstrijd waar iets op staat (stand of klok) maar die niet is afgesloten vanzelf opgeslagen
  // (beheerders); daarna begint hij hierboven als nieuwe wedstrijd en komt de volgende klaar te staan. Zonder tegenstander
  // kan hij niet worden opgeslagen en blijft hij staan.
  useEffect(() => {
    if (!magBewerken || wedstrijd.afgesloten || !wedstrijd.datum || wedstrijd.datum >= vandaag() || !wedstrijd.clubId) return
    if (score.wij + score.zij === 0 && timer.opgebouwd === 0 && timer.gestartOp === null) return
    const club = clubs.find(c => c.id === wedstrijd.clubId)
    if (club) wedstrijdAfsluiten(wedstrijd, club.naam)
  }, [wedstrijd, score, timer, clubs, magBewerken])

  // De eerstvolgende programmawedstrijd staat vanzelf klaar als 'Deze wedstrijd' (beheerders). Alleen een lege of verlopen
  // klaargezette wedstrijd wordt vervangen; een open wedstrijd, een handmatig ingevulde of een bewust gekozen latere
  // wedstrijd (Op het veld zetten) blijft staan.
  useEffect(() => {
    if (!magBewerken || wedstrijd.afgesloten || wedstrijd.bewerkt) return
    if (score.wij + score.zij > 0 || timer.opgebouwd > 0 || timer.gestartOp !== null) return
    const volgende = volgendeProgrammaWedstrijd(programma, wedstrijden, vandaag())
    if (!volgende || volgende.id === wedstrijd.programmaId) return
    const leeg = !wedstrijd.programmaId && !wedstrijd.clubId && !wedstrijd.datum
    const huidig = wedstrijd.programmaId ? programma.find(p => p.id === wedstrijd.programmaId) : undefined
    const verlopen = !!wedstrijd.programmaId && (!huidig || volgendeProgrammaWedstrijd([huidig], wedstrijden, vandaag()) === undefined)
    if (!leeg && !verlopen) return
    zetWedstrijd({ datum: volgende.datum, clubId: volgende.clubId || null, thuis: volgende.thuis, programmaId: volgende.id })
  }, [programma, wedstrijden, wedstrijd, score, timer, magBewerken])

  const wijzigWedstrijd = (id: string, info: WedstrijdInfo, tegenstander: string, stand?: OpgeslagenStand) =>
    setWedstrijden(wedstrijden.map(w => (w.id === id && info.clubId
      ? {
          ...w,
          datum: info.datum ?? w.datum,
          clubId: info.clubId,
          tegenstander,
          thuis: info.thuis,
          ...(stand ? { wij: stand.doelpunten.length, zij: stand.zij, doelpunten: stand.doelpunten,
            scoreNietBijgehouden: !!w.scoreNietBijgehouden && stand.zij === w.zij && JSON.stringify(stand.doelpunten) === JSON.stringify(w.doelpunten) } : {}),
        }
      : w)))

  const verwijderWedstrijd = (id: string) => {
    setWedstrijden(wedstrijden.filter(w => w.id !== id))
    markeerVerwijderd('wedstrijden', id)
    // De uitslag die nog op het Dashboard stond, is weg: nieuwe wedstrijd
    if (wedstrijd.afgesloten === id) nieuweWedstrijd()
  }

  const resetScore = () => {
    remember()
    setScore({ wij: 0, zij: 0 })
    setDoelpunten([])
  }

  // Teamreset: alleen na expliciete bevestiging; niet hetzelfde als Score 0–0
  // voor één lopende wedstrijd. Historie behouden, alleen de gekozen registratie wissen.
  const resetTeamRegistratie = (soort: 'goals' | 'speeltijd') => {
    if (!magBewerken) throw new Error('Alleen beheerders mogen teamgegevens resetten.')
    if (teamId && (!sync.geladen || sync.offline || sync.fout || sync.wachtend || !live.verbonden || live.wachtend)) {
      throw new Error('Wacht tot alles is bijgewerkt voordat je reset.')
    }
    if (soort === 'goals') {
      setScore({ wij: 0, zij: 0 })
      setDoelpunten([])
      setWedstrijden(ws => ws.map(w => ({ ...w, wij: 0, zij: 0, doelpunten: [], scoreNietBijgehouden: true })))
    } else {
      setSpeeltijdLog(wedstrijd.afgesloten ? [] : [{ t: klokMs(timer), g: speeltijdBijhouden ? indeling(spelers) : {} }])
      setWedstrijden(ws => ws.map(w => ({ ...w, spelers: w.spelers.map(({ tijd: _tijd, ...speler }) => speler) })))
    }
    // Undo mag gewiste registratie niet uit een oude wedstrijdsnapshot terughalen.
    setHistory([])
  }

  // Eén doelpunt van ons weg bij deze scorer (de laatste van hem/haar); onbekend in de lijst → het laatste doelpunt
  const haalDoelpuntWeg = (scorerId: string | null) => {
    if (score.wij === 0) return
    remember()
    setScore({ ...score, wij: score.wij - 1 })
    const i = doelpunten.lastIndexOf(scorerId)
    setDoelpunten(doelpunten.filter((_, j) => j !== (i >= 0 ? i : doelpunten.length - 1)))
  }

  const neemShootout = (spelerId: string) => {
    remember()
    setShootouts([...shootouts, { spelerId }])
  }

  const haalShootoutWeg = () => {
    if (!shootouts.length) return
    remember()
    setShootouts(shootouts.slice(0, -1))
  }

  const scoor = (team: keyof Score, verschil: 1 | -1, scorerId: string | null = null) => {
    if (score[team] + verschil < 0) return
    remember()
    setScore({ ...score, [team]: score[team] + verschil })
    if (team === 'wij') setDoelpunten(verschil === 1 ? [...doelpunten, doelpuntenBijhouden ? scorerId : null] : doelpunten.slice(0, -1))
  }




  const setVastePositie = (spelerId: string, keuze: number, positie: string | null) => {
    const keuzes = [...(vastePosities[spelerId] ?? ['', ''])]
    keuzes[keuze] = positie ?? ''
    const newVaste = { ...vastePosities }
    if (keuzes.every(k => !k)) delete newVaste[spelerId]
    else newVaste[spelerId] = keuzes
    setVastePositiesState(newVaste)
  }


  // ── Synchroniseren met het team op de server ──
  const records = naarRecords(spelers, vastePosities, clubs, wedstrijden, programma)
  const toepassen = (nieuw: Alles) => {
    const oud = naarRecords(spelers, vastePosities, clubs, wedstrijden, programma)
    if (JSON.stringify(nieuw.programma) !== JSON.stringify(oud.programma)) setProgramma(Object.values(nieuw.programma) as unknown as ProgrammaItem[])
    if (JSON.stringify(nieuw.spelers) !== JSON.stringify(oud.spelers)) {
      zetSpelersRuw(huidig => {
        const bijgewerkt = spelersToepassen(huidig, nieuw.spelers, haalUitVeld)
        // Net binnengekomen spelers: hun plek (veld/bank, wissels) staat misschien al in de live stand van het team
        const bekendeStand = liveRef.current?.bekend()?.spelers ?? {}
        return bijgewerkt.map(sp => (huidig.some(h => h.id === sp.id) || !bekendeStand[sp.id] ? sp : { ...sp, ...bekendeStand[sp.id] }))
      })
      setVastePositiesState(voorkeurenUit(nieuw.spelers))
    }
    if (JSON.stringify(nieuw.clubs) !== JSON.stringify(oud.clubs)) setClubs(Object.values(nieuw.clubs) as unknown as Club[])
    if (JSON.stringify(nieuw.wedstrijden) !== JSON.stringify(oud.wedstrijden)) setWedstrijden(Object.values(nieuw.wedstrijden) as unknown as GespeeldeWedstrijd[])
  }
  const liveRef = useRef<LiveStand | null>(null)
  // Door de server verwerkte verwijderingen uit de lijst halen
  const verwijderdVerwerkt = (verwerkt: Verwijderd) =>
    setVerwijderd(v => perSoort(so => (v[so] ?? []).filter(id => !verwerkt[so].includes(id))))
  const { status: sync, nuSynchroniseren: syncTeam } = useTeamSync({ teamId, prefix: P, records, toepassen, verwijderd, verwijderdVerwerkt })
  const nuSynchroniseren = () => Promise.all([syncTeam(), liveRef.current?.ververs()])

  // ── Lopende wedstrijd live delen met het team ──
  const stand: Stand = { spelers: spelersStand(spelers), wisselingen, score, doelpunten, opstelling, timer, wedstrijd, shootouts, speeltijd: speeltijdLog, wisselsAltijdTellen: true }
  const standToepassen = (st: Stand) => {
    zetSpelersRuw(huidig => spelersMetStand(huidig, st.spelers))
    setWisselingen(st.wisselingen)
    setScore(st.score)
    setDoelpunten(st.doelpunten)
    setShootouts(st.shootouts ?? [])
    // Oudere versies sturen geen speeltijd mee: dan de eigen indeling houden
    if (st.speeltijd) setSpeeltijdLog(st.speeltijd)
    const ontvangen = leesOpstelling(st.opstelling)
    if (ontvangen) setOpstelling(ontvangen)
    setTimer(st.timer)
    zetWedstrijd(st.wedstrijd)
    // Undo van een ander toestel terugdraaien zou verwarrend zijn
    setHistory([])
  }
  const liveStand = useLiveStand({ teamId, prefix: P, stand, toepassen: standToepassen, magBewerken })
  liveRef.current = liveStand
  const live = liveStand.status

  // Eerste keer in een leeg team: aanbieden om wat op deze telefoon staat mee te nemen
  const [gevraagd, setGevraagd] = useState(() => lees(P, 'overnemen_gevraagd', false))
  const lokaalAantal = teamId && !gevraagd ? {
    spelers: lees<Player[]>(OPSLAG, 'spelers', []).length,
    clubs: lees<Club[]>(OPSLAG, 'clubs', []).length,
    wedstrijden: lees<GespeeldeWedstrijd[]>(OPSLAG, 'wedstrijden', []).length,
  } : null
  const overnemenVraag = teamId && !gevraagd && sync.geladen && sync.serverLeeg && sync.wachtend === 0
    && spelers.length === 0 && clubs.length === 0 && wedstrijden.length === 0
    && lokaalAantal && lokaalAantal.spelers + lokaalAantal.clubs + lokaalAantal.wedstrijden > 0
    ? lokaalAantal : null

  const overnemen = (ja: boolean) => {
    schrijf(P, 'overnemen_gevraagd', true)
    setGevraagd(true)
    if (!ja) return
    const d: Lokaal = nieuweIds({
      spelers: lees<Player[]>(OPSLAG, 'spelers', []).map(sp => ({ ...sp, meedoen: sp.meedoen ?? true })),
      wisselingen: lees(OPSLAG, 'wisselingen', []),
      vastePosities: lees(OPSLAG, 'vaste_posities', {}),
      doelpunten: lees(OPSLAG, 'doelpunten', []),
      clubs: lees(OPSLAG, 'clubs', []),
      wedstrijd: lees(OPSLAG, 'wedstrijd', LEGE_WEDSTRIJD),
      wedstrijden: lees(OPSLAG, 'wedstrijden', []),
    })
    zetSpelersRuw(d.spelers)
    setWisselingen(d.wisselingen)
    setVastePositiesState(d.vastePosities)
    setDoelpunten(d.doelpunten)
    setClubs(d.clubs)
    zetWedstrijd(d.wedstrijd)
    setWedstrijden(d.wedstrijden)
    setScore(lees(OPSLAG, 'score', { wij: 0, zij: 0 }))
    const oudeOpstelling = lees<unknown>(OPSLAG, 'opstelling', opstelling)
    if (isOpstelling(oudeOpstelling)) setOpstelling(oudeOpstelling)
    setTimer(lees(OPSLAG, 'timer', { gestartOp: null, opgebouwd: 0 }))
    setHistory([])
  }

  return (
    <HockeyContext.Provider value={{ doelpuntenBijhouden, speeltijdBijhouden, spelers, wisselingen, vastePosities, addSpeler, deleteSpeler, wisVoorbeeldSpelers, zetMeedoen, plaatsIn, wissel, wisselGroep: wisselGroepUit, resetWissels, resetWedstrijd, nieuweOpstelling, verplaats, undo, canUndo: history.length > 0 && !(spelvormVan(history[history.length - 1].opstelling) !== spelvorm && (timer.gestartOp !== null || timer.opgebouwd > 0)), setVastePositie, score, scoor, haalDoelpuntWeg, resetScore, resetTeamRegistratie, doelpunten, shootouts, neemShootout, haalShootoutWeg, spelvorm, opstelling, kiesOpstelling, timer, startTimer, pauzeTimer, stopTimer, zetKlok, allesResetten, clubs, clubToevoegen, hernoemClub, verwijderClub, wedstrijd, zetWedstrijd, wedstrijden, wedstrijdAfsluiten, speeltijdLog, afgesloten, weerOpenen, nieuweWedstrijd, begonnen, afgelopen, wedstrijdBeeindigen, verderSpelen, wijzigWedstrijd, verwijderWedstrijd, programma, bewaarProgramma, verwijderProgramma, teamId, magBewerken: magBewerken && !wedstrijd.afgesloten, magBeheren: magBewerken, demo, sync: teamId ? sync : null, live: teamId ? live : null, nuSynchroniseren, overnemenVraag, overnemen }}>
      {children}
    </HockeyContext.Provider>
  )
}

export function useHockey() {
  const context = useContext(HockeyContext)
  if (!context) {
    throw new Error('useHockey must be used within HockeyProvider')
  }
  return context
}
