import React, { useEffect, useRef, useState } from 'react'
import { useHockey } from '../context/HockeyContext'
import { useAccount } from '../context/AccountContext'
import { OPSTELLINGEN, heeftKeeper, Position, POSITIE_LABEL } from '../types'
import { useTerug } from '../terug'
import ResetModal from '../components/ResetModal'
import Timer, { KlokRegel } from '../components/Timer'
import ScorerModal from '../components/ScorerModal'
import { WedstrijdAfsluitenKnop } from '../components/DezeWedstrijd'
import KiesDoelpuntWeg, { scorersVan } from '../components/KiesDoelpuntWeg'
import { tel } from '../statistiek'
import { lees, OPSLAG, schrijf } from '../opslag'
import { sorteerWissels, veldKleuren, voorstelGroep } from '../opstelling'
import { GroepKeuze, compleetParen, gekozenIds, haalPaarWeg, isLeeg, leegKeuze, nummerVan, ontbrekend, parenNrs, ruilInvallers, ruilPartner, tikSpeler, vulParen } from '../groepparen'
import { klokMs, wisselbeurt } from '../speeltijd'
import './Dashboard.css'

// Eigen ringkleur per paar (geen groen/oranje/rood, die zijn voor de invalvolgorde); vanaf paar 6 dezelfde kleuren met streeplijn
const PAARKLEUREN = [
  { pc: '#3b82f6', ct: '#fff' }, { pc: '#a855f7', ct: '#fff' }, { pc: '#ec4899', ct: '#fff' },
  { pc: '#22d3ee', ct: '#083344' }, { pc: '#ffffff', ct: '#111', pcb: 'var(--tekst)', ctb: 'var(--vlak)' },
]
const paarStijl = (k: number): React.CSSProperties => {
  const c = PAARKLEUREN[k % PAARKLEUREN.length]
  return { '--pc': c.pc, '--ct': c.ct, '--pcb': c.pcb ?? c.pc, '--ctb': c.ctb ?? c.ct } as React.CSSProperties
}

export default function Dashboard({ naarInstellingen }: { naarInstellingen: () => void }) {
  const { gebruiker } = useAccount()
  const { doelpuntenBijhouden, speeltijdBijhouden } = useHockey()
  const { spelers, wisselingen, wissel, wisselGroep, resetWedstrijd, nieuweOpstelling, verplaats, plaatsIn, score, scoor, haalDoelpuntWeg, resetScore, doelpunten, spelvorm, opstelling, magBewerken, magBeheren, afgesloten, wedstrijd, clubs, weerOpenen, speeltijdLog, timer } = useHockey()
  // Eenmalige tip voor beheerders: Wedstrijd opslaan staat bewust onder de vouw. Weg na scrollen of tikken
  const [tipGezien, setTipGezien] = useState(() => lees(OPSLAG, 'tip_opslaan_gezien', false))
  const tip = !!gebruiker && magBeheren && !tipGezien
  const tipWeg = () => { schrijf(OPSLAG, 'tip_opslaan_gezien', true); setTipGezien(true) }
  // Uitnodiging om in te loggen (zonder account): weg te klikken met het kruisje, per telefoon onthouden
  const [inlogWeg, setInlogWeg] = useState(() => lees(OPSLAG, 'inlogtip_weg', false))
  const inlogTipWeg = () => { schrijf(OPSLAG, 'inlogtip_weg', true); setInlogWeg(true) }
  useEffect(() => {
    if (!tip) return
    const vak = document.querySelector('.content')
    const scroll = () => { if (vak && vak.scrollTop > 60) tipWeg() }
    vak?.addEventListener('scroll', scroll, { passive: true })
    return () => vak?.removeEventListener('scroll', scroll)
  }, [tip])
  const [modus, setModus] = useState<'wissel' | 'verplaats' | 'groep'>('wissel')
  // Groepswissel: paar k = (uit[k], erin[k]); nummer en ringkleur blijven vast tot het paar weg is (src/groepparen.ts)
  const [groep, setGroep] = useState<GroepKeuze>(leegKeuze)
  const [groepN, setGroepN] = useState(2)
  const groepLeeg = () => setGroep(leegKeuze())
  const groepGekozen = !isLeeg(groep)
  useTerug(groepGekozen, groepLeeg)
  // Een sync of andere beheerder maakt de groepskeuze ongeldig zodra een gekozen speler niet meer klopt.
  useEffect(() => {
    if (!groepGekozen) return
    const klopt = (id: string | null, inVeld: boolean) => !id || spelers.some(s => s.id === id && s.meedoen && !s.isKeeper && s.inVeld === inVeld)
    if (!magBewerken || !groep.uit.every(id => klopt(id, true)) || !groep.erin.every(id => klopt(id, false))) groepLeeg()
  }, [spelers, magBewerken, groep])
  const groepNr = (id: string) => nummerVan(groep, id)
  const groepStijl = (nr: number) => nr > 0 ? paarStijl(nr - 1) : undefined
  const groepTik = (id?: string) => {
    const speler = spelers.find(s => s.id === id && s.meedoen && !s.isKeeper)
    if (!speler) return
    setGroep(g => tikSpeler(g, speler.inVeld ? 'uit' : 'erin', speler.id))
  }
  const groepParen = compleetParen(groep)
  const voerGroepUit = () => {
    if (!groepParen) return
    wisselGroep(groepParen)
    tel('wissel-groep')
    groepLeeg()
  }
  const maxGroep = Math.min(spelers.filter(s => s.inVeld && !s.isKeeper).length, spelers.filter(s => !s.inVeld && s.meedoen && !s.isKeeper).length)
  const aantalN = Math.max(1, Math.min(groepN, maxGroep))
  const volgendeGroep = () => {
    const bezet = new Set(gekozenIds(groep))
    const vrij = spelers.filter(s => !bezet.has(s.id))
    const k = Math.min(vrij.filter(s => s.inVeld && !s.isKeeper).length, vrij.filter(s => !s.inVeld && s.meedoen && !s.isKeeper).length)
    const v = k > 0 ? voorstelGroep(vrij, wisselingen, k, OPSTELLINGEN[opstelling]) : null
    if (!v) return
    setGroep(vulParen(groep, aantalN, v.uit, v.erin))
    tel(`groep-voorstel-${aantalN}`)
  }
  type Selectie = { id: string; positie: Position; inVeld: boolean } | { leeg: Position }
  const [selectie, setSelectie] = useState<Selectie | null>(null)
  const selectieRef = useRef<Selectie | null>(null)
  const kies = (waarde: Selectie | null) => { selectieRef.current = waarde; setSelectie(waarde) }
  useTerug(!!selectie, () => kies(null))
  // Wis een keuze zodra een andere beheerder de gekozen speler of lege plek wijzigt.
  useEffect(() => {
    const gekozen = selectieRef.current
    if (!gekozen) return
    const geldig = 'leeg' in gekozen
      ? !spelers.some(s => s.inVeld && s.positie === gekozen.leeg)
      : spelers.some(s => s.id === gekozen.id && s.meedoen && s.inVeld === gekozen.inVeld && s.positie === gekozen.positie)
    if (!geldig || !magBewerken) kies(null)
  }, [spelers, magBewerken])
  const [vraag, setVraag] = useState<'wedstrijd' | 'opstelling' | null>(null)
  const [kiesScorer, setKiesScorer] = useState(false)
  const [kiesWeg, setKiesWeg] = useState(false)
  const huidigeScorers = scorersVan(doelpunten.map(id => ({ spelerId: id, naam: spelers.find(s => s.id === id)?.naam ?? 'Onbekend' })))
  // − bij Wij: bij één scorer meteen weg, anders kiezen bij wie
  const wijEraf = () => {
    if (!doelpuntenBijhouden) { scoor('wij', -1); return }
    if (huidigeScorers.length > 1) return setKiesWeg(true)
    haalDoelpuntWeg(huidigeScorers[0]?.id ?? null)
    tel('score-wij-min')
  }

  const fieldPlayers = spelers.filter(s => s.inVeld && !s.isKeeper)
  const keeper = spelers.find(s => s.isKeeper)
  const kleuren = veldKleuren(fieldPlayers, spelvorm === 6 ? 1 : 2)
  const substitutes = sorteerWissels(spelers.filter(s => !s.inVeld && s.meedoen), wisselingen)
  // Eén regel wissels past in beeld; de rest staat onder de vouw, bereikbaar door de pagina te scrollen
  const wisselsInBeeld = substitutes.slice(0, 2)
  const wisselsEronder = substitutes.slice(2)
  // Tijd in de huidige wisselbeurt op de wisseltegels (m:ss, elke beurt vanaf 0); elke seconde bijwerken zolang de klok loopt
  const [, setTik] = useState(0)
  useEffect(() => {
    if (timer.gestartOp === null) return
    const id = setInterval(() => setTik(t => t + 1), 1000)
    return () => clearInterval(id)
  }, [timer.gestartOp])
  const klok = klokMs(timer)
  // 1 minuut wedstrijdtijd lang zien met wie de invaller gewisseld heeft; alleen voor wissels die telden (klok liep)
  const WISSELLABEL_MS = 60 * 1000
  const wisselLabel = (id: string) => {
    const w = [...wisselingen].reverse().find(x => x.inSpeler === id)
    if (!w || w.klok === undefined || klok < w.klok || klok - w.klok >= WISSELLABEL_MS) return null
    const uit = spelers.find(x => x.id === w.uitSpeler)
    return uit ? { naam: uit.naam, rest: (WISSELLABEL_MS - (klok - w.klok)) / WISSELLABEL_MS } : null
  }
  const wisselTegel = (sub: typeof substitutes[number]) => (
    <button key={sub.id} type="button"
      className={`substitute-item ${(selectie && 'id' in selectie && selectie.id === sub.id) || groepNr(sub.id) ? 'geselecteerd' : ''}`}
      data-nr={groepNr(sub.id) || undefined}
      data-streep={groepNr(sub.id) > 5 || undefined}
      style={groepStijl(groepNr(sub.id))}
      aria-pressed={(!!selectie && 'id' in selectie && selectie.id === sub.id) || groepNr(sub.id) > 0}
      disabled={!magBewerken} onClick={() => tik(sub.id)}>

      <span className="name">
        {sub.naam}
        {speeltijdBijhouden && (() => {
          const sec = wisselbeurt(speeltijdLog, sub.id, klok)
          return sec !== null && <span className="speeltijd" aria-label={`${Math.floor(sec / 60)} minuten en ${sec % 60} seconden op de bank`}>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</span>
        })()}
      </span>
      <span className="count">{sub.wisselCount}×</span>
    </button>
  )

  const getPlayerByPosition = (pos: Position) =>
    pos === 'K' ? keeper : fieldPlayers.find(p => p.positie === pos)

  const tik = (id?: string, leeg?: Position) => {
    if (!magBewerken) return
    if (modus === 'groep') return groepTik(id)
    const gekozen = selectieRef.current
    const speler = spelers.find(s => s.id === id && s.meedoen)
    if (!gekozen) {
      if (speler) kies({ id: speler.id, positie: speler.positie, inVeld: speler.inVeld })
      else if (leeg) kies({ leeg })
      return
    }
    if ('leeg' in gekozen) {
      kies(null)
      if (speler) { plaatsIn(speler.id, gekozen.leeg); setModus('wissel'); tel('lege-plek-gevuld') }
      return
    }
    const bron = spelers.find(s => s.id === gekozen.id && s.meedoen && s.inVeld === gekozen.inVeld && s.positie === gekozen.positie)
    kies(null)
    if (!bron || bron.id === speler?.id) return
    if (!speler) {
      if (leeg) { plaatsIn(bron.id, leeg); setModus('wissel'); tel('lege-plek-gevuld') }
      return
    }
    // Twee reserves kiezen verandert alleen de selectie, nooit de opstelling.
    if (!bron.inVeld && !speler.inVeld) {
      kies({ id: speler.id, positie: speler.positie, inVeld: false })
      return
    }
    if (modus === 'wissel' && bron.inVeld !== speler.inVeld && !bron.isKeeper && !speler.isKeeper) {
      const uit = bron.inVeld ? bron : speler
      const invaller = bron.inVeld ? speler : bron
      wissel(uit.id, invaller.id, uit.positie)
      tel('wissel')
    } else {
      verplaats(bron.id, speler.id)
      tel(bron.isKeeper || speler.isKeeper ? 'keeper-verplaatst' : 'verplaats')
    }
    setModus('wissel')
  }

  const bevestigVraag = () => {
    if (vraag === 'wedstrijd') resetWedstrijd()
    else nieuweOpstelling()
    tel(vraag === 'wedstrijd' ? 'reset-wedstrijd' : 'nieuwe-opstelling')
    setVraag(null)
  }

  const slot = (pos: Position) => {
    const player = getPlayerByPosition(pos)
    return (
      <button
        key={pos}
        className={`player-slot ${pos === 'K' ? 'keeper' : ''} ${player ? kleuren[player.id] ?? '' : 'leeg'} ${(selectie && ('id' in selectie ? selectie.id === player?.id : selectie.leeg === pos)) || (player && groepNr(player.id)) ? 'geselecteerd' : ''}`}
        data-nr={(player && groepNr(player.id)) || undefined}
        data-streep={(player && groepNr(player.id) > 5) || undefined}
        style={player ? groepStijl(groepNr(player.id)) : undefined}
        onClick={() => tik(player?.id, player ? undefined : pos)}
        aria-pressed={(!!selectie && ('id' in selectie ? selectie.id === player?.id : selectie.leeg === pos)) || (!!player && groepNr(player.id) > 0)}
        disabled={!magBewerken}
        aria-label={player ? `${player.naam}, ${player.wisselCount} keer gewisseld` : `Lege plek ${POSITIE_LABEL[pos]}: iemand erin zetten`}
      >
        {player ? (
          <>
            <div className="name">{player.naam}</div>
            <div className="count">{player.wisselCount}×</div>
            {(() => { const l = wisselLabel(player.id); return l && (
              <span className="wissel-label">↔ {l.naam}<i style={{ width: `${l.rest * 100}%` }} /></span>
            ) })()}
          </>
        ) : (
          <div className="name">+</div>
        )}
      </button>
    )
  }

  // Balk voor groep wisselen; staat ook onder de vouw bij de overige bankspelers
  const ontb = ontbrekend(groep)
  const gaTekst = groepParen ? `Wissel ${groepParen.length} ↔ ${groepParen.length}`
    : !groepGekozen ? 'Kies spelers'
    : `Kies nog ${[ontb.veld ? `${ontb.veld} veld` : '', ontb.bank ? `${ontb.bank} bank` : ''].filter(Boolean).join(' + ')}`
  const groepBalk = magBewerken && modus === 'groep' && (
    <div className="groep-balk">
      <button type="button" className="btn btn-secondary" disabled={aantalN <= 1} onClick={() => setGroepN(aantalN - 1)} aria-label="Eén paar minder">−</button>
      <button type="button" className="btn btn-secondary groep-vul" disabled={maxGroep < 1} onClick={volgendeGroep}>Volgende {aantalN}</button>
      <button type="button" className="btn btn-secondary" disabled={aantalN >= maxGroep} onClick={() => setGroepN(aantalN + 1)} aria-label="Eén paar meer">+</button>
      <button type="button" className="btn btn-secondary" disabled={!groepGekozen} onClick={groepLeeg} aria-label="Groepskeuze wissen">✕</button>
      <button type="button" className="btn btn-primary groep-wissel" disabled={!groepParen} onClick={voerGroepUit}>{gaTekst}</button>
    </div>
  )
  // Lijst Uit → In: per paar een rij; ⇅ ruilt de invallers van twee rijen, ✕ haalt het paar weg
  const naamVan = (id: string | null) => spelers.find(s => s.id === id)?.naam ?? '— kies'
  const groepLijst = magBewerken && modus === 'groep' && groepGekozen && (
    <div className="groep-lijst">
      <h2>Uit → In</h2>
      {parenNrs(groep).map(k => {
        const u = groep.uit[k], e = groep.erin[k], buur = ruilPartner(groep, k)
        return (
          <div key={k} className="groep-rij">
            <div className={`groep-par ${u && e ? '' : 'half'}`} data-streep={k > 4 || undefined} style={paarStijl(k)}>
              <span className="groep-nr">{k + 1}</span>
              <span className="groep-tekst"><span className={u ? '' : 'leeg'}>{naamVan(u)}</span> → <span className={e ? '' : 'leeg'}>{naamVan(e)}</span></span>
            </div>
            <button type="button" className="btn btn-secondary groep-knop" disabled={buur === null}
              onClick={() => buur !== null && setGroep(ruilInvallers(groep, k, buur))}
              aria-label={buur === null ? 'Geen volgend paar om mee te ruilen' : `Ruil invallers van paar ${k + 1} en ${buur + 1}`}>⇅</button>
            <button type="button" className="btn btn-secondary groep-knop" onClick={() => setGroep(haalPaarWeg(groep, k))} aria-label={`Paar ${k + 1} weghalen`}>✕</button>
          </div>
        )
      })}
    </div>
  )

  return (
    <>
    <div className="dashboard">
      {/* Alleen zonder account: uitnodiging om in te loggen voor extra statistieken (tabblad Instellingen), weg te klikken */}
      {!gebruiker && !inlogWeg && (
        <div className="inlog-uitnodiging">
          <button type="button" className="inlog-tekst" onClick={naarInstellingen}>
            <span aria-hidden="true">📊</span> Inloggen voor extra statistieken
          </button>
          <button type="button" className="inlog-kruis" onClick={inlogTipWeg} aria-label="Melding sluiten">✕</button>
        </div>
      )}
      <div className="score-regel">
        <button className="score-min" onClick={wijEraf} disabled={!magBewerken || score.wij === 0} aria-label="Doelpunt wij eraf">−</button>
        <button className="score-team wij" onClick={() => { if (doelpuntenBijhouden) setKiesScorer(true); else { scoor('wij', 1); tel('score-wij') } }} disabled={!magBewerken} aria-label={`Wij ${score.wij}, doelpunt erbij`}>
          <span className="score-naam">Wij</span>
          <span className="score-getal">{score.wij}</span>
        </button>
        <button className="score-team zij" onClick={() => { scoor('zij', 1); tel('score-zij') }} disabled={!magBewerken} aria-label={`Zij ${score.zij}, doelpunt erbij`}>
          <span className="score-getal">{score.zij}</span>
          <span className="score-naam">Zij</span>
        </button>
        <button className="score-min" onClick={() => { scoor('zij', -1); tel('score-zij-min') }} disabled={!magBewerken || score.zij === 0} aria-label="Doelpunt zij eraf">−</button>
      </div>
      {/* Afgesloten: de uitslag blijft staan (voor iedereen) tot er een nieuwe wedstrijd begint */}
      {wedstrijd.afgesloten ? (
        <div className="afgelopen-regel">
          <span className="afgelopen-kop">🏁 Afgelopen{afgesloten?.tegenstander || clubs.find(c => c.id === wedstrijd.clubId)?.naam ? ` · tegen ${afgesloten?.tegenstander || clubs.find(c => c.id === wedstrijd.clubId)?.naam}` : ''}</span>
          {doelpuntenBijhouden && huidigeScorers.length > 0 && (
            <span className="afgelopen-scorers">{huidigeScorers.map(s => `⚽ ${s.naam}${s.aantal > 1 ? ` ${s.aantal}` : ''}`).join(' · ')}</span>
          )}
        </div>
      ) : <KlokRegel />}

      <div className="field-container">
        <svg className="field-lines" viewBox="0 0 320 400" preserveAspectRatio="none" aria-hidden="true">
          <rect x="8" y="8" width="304" height="384" rx="2" />
          <path d="M8 200h304M8 106h304M8 294h304M70 8a90 86 0 0 0 180 0M70 392a90 86 0 0 1 180 0M138 8V3h44v5M138 392v5h44v-5" />
        </svg>
        {/* Rondjes schalen mee met de breedste rij en het aantal rijen (11 spelers: rijen van 4 en een laatste man) */}
        <div
          className="field"
          style={{
            '--breedste': Math.max(3, ...OPSTELLINGEN[opstelling].map(r => r.length)),
            '--rijen': Math.max(4, OPSTELLINGEN[opstelling].length + 1),
          } as React.CSSProperties}
        >
          {OPSTELLINGEN[opstelling].map(rij => (
            <div key={rij.join()} className={`field-row rij-${rij.length}`} style={{ '--kolommen': rij.length } as React.CSSProperties}>{rij.map(slot)}</div>
          ))}
          {heeftKeeper(spelvorm) && <div className="field-row single">{slot('K')}</div>}
        </div>
      </div>

      {/* Wisselspelers */}
      {(wisselsInBeeld.length > 0 || magBewerken) && (
        <div className="substitutes-section">
          <div className={`substitutes-list ${magBewerken ? 'met-modus' : ''}`}>
            {wisselsInBeeld.map(wisselTegel)}
            {magBewerken && <button type="button" className="wissel-modus-icoon" data-modus={modus}
              aria-pressed={modus !== 'wissel'}
              aria-label={modus === 'verplaats' ? 'Alleen verplaatsen actief, tik voor wisselen' : modus === 'groep' ? 'Groep wisselen actief, tik voor één keer verplaatsen' : 'Wisselen actief, tik voor groep wisselen'}
              title={modus === 'verplaats' ? 'Alleen verplaatsen (eenmalig)' : modus === 'groep' ? 'Groep wisselen (meerdere paren tegelijk)' : 'Wisselen; tik voor groep of verplaatsen'}
              onClick={() => { setModus(modus === 'wissel' ? 'groep' : modus === 'groep' ? 'verplaats' : 'wissel'); kies(null); groepLeeg() }}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {modus === 'wissel'
                  ? <path d="m3 8 4-4 4 4M7 4v16m6-4 4 4 4-4M17 20V4" />
                  : modus === 'groep'
                    ? <path d="M3 6h8M3 12h8M3 18h8M14 8l3-3 3 3M17 5v7M14 16l3 3 3-3M17 19v-7" />
                    : <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />}
              </svg>
            </button>}
          </div>
          {groepBalk}
        </div>
      )}

    </div>

    {/* Bewust onder de vouw: alleen bereikbaar door te scrollen, zodat je er niet per ongeluk op tikt */}
    {(wisselsEronder.length > 0 || groepLijst) && (
      <div className="wissels-eronder-blok">
        {wisselsEronder.length > 0 && (
          <>
            <div className="substitutes-list wissels-eronder">{wisselsEronder.map(wisselTegel)}</div>
            {groepBalk}
          </>
        )}
        {groepLijst}
      </div>
    )}

    {tip && <button className="dashboard-tip" onClick={tipWeg}>⬇ Scrol omlaag voor Start, Beëindigen en Opslaan</button>}
    <div className="dashboard-knoppen">
      {wedstrijd.afgesloten && magBeheren && (
        <>
          <p className="kijker-melding">De wedstrijd is afgesloten en opgeslagen. De uitslag blijft vandaag hier staan.</p>
          <button className="btn btn-secondary" onClick={() => { weerOpenen(); tel('wedstrijd-heropend') }}>Wedstrijd weer openen</button>
        </>
      )}
      {!magBeheren && <p className="kijker-melding">Je kijkt live mee. Alleen beheerders kunnen de wedstrijd bijhouden.</p>}
      {magBewerken && <WedstrijdAfsluitenKnop />}
      {magBewerken && (
        <>
          <button className="btn btn-secondary" onClick={() => setVraag('opstelling')}>Nieuwe opstelling</button>
          <button className="btn btn-secondary" onClick={() => setVraag('wedstrijd')}>Reset wedstrijd</button>
          <button className="btn btn-secondary" onClick={() => { resetScore(); tel('score-reset') }} disabled={score.wij === 0 && score.zij === 0}>Score 0 – 0</button>
        </>
      )}
      <Timer />

      {doelpuntenBijhouden && kiesWeg && (
        <KiesDoelpuntWeg
          scorers={huidigeScorers}
          onKies={id => { haalDoelpuntWeg(id); tel('score-wij-min-gekozen'); setKiesWeg(false) }}
          onClose={() => setKiesWeg(false)}
        />
      )}

      {doelpuntenBijhouden && kiesScorer && (
        <ScorerModal
          spelers={spelers}
          doelpunten={doelpunten}
          onKies={id => { scoor('wij', 1, id); tel(id ? 'score-wij' : 'score-wij-onbekend'); setKiesScorer(false) }}
          onClose={() => setKiesScorer(false)}
        />
      )}

      {vraag === 'wedstrijd' && (
        <ResetModal
          titel="Wedstrijd resetten?"
          regels={[
            { icoon: '↺', tekst: 'Alle wisseltellers op 0 en kleuren weer groen' },
            { icoon: '⚽', tekst: 'Score 0 – 0, doelpunten en shoot-outs weg' },
            { icoon: '⏱', tekst: 'Klok op 0:00 en speeltijd gewist' },
            { icoon: '📍', tekst: 'Opstelling en tegenstander blijven staan' },
          ]}
          bevestig="Ja, reset wedstrijd"
          onConfirm={bevestigVraag}
          onCancel={() => setVraag(null)}
        />
      )}

      {vraag === 'opstelling' && (
        <ResetModal
          titel="Nieuwe opstelling?"
          regels={[
            { icoon: '🔀', tekst: heeftKeeper(spelvorm) ? 'Keeper op voorkeur, daarna loten om de veldplekken' : 'Loten wie begint, daarna gelden de voorkeuren' },
            { icoon: '🔢', tekst: 'Wissels blijven staan' },
          ]}
          bevestig="Ja, nieuwe opstelling"
          onConfirm={bevestigVraag}
          onCancel={() => setVraag(null)}
        />
      )}
    </div>
    </>
  )
}
