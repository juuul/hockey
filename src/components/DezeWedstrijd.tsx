import ProgrammaTijd from './ProgrammaTijd'
import { useState } from 'react'
import { useHockey } from '../context/HockeyContext'
import { datumTekst, komendeWedstrijden, vandaag } from '../historie'
import type { ProgrammaItem } from '../types'
import { tel } from '../statistiek'
import WedstrijdModal from './WedstrijdModal'
import './DezeWedstrijd.css'

// De lopende wedstrijd (tabblad Historie), compact: tegenstander (tik = wijzigen), stand en afsluiten
export default function DezeWedstrijd() {
  const { score, clubs, wedstrijd, zetWedstrijd, weerOpenen, magBeheren: magBewerken, programma, bewaarProgramma } = useHockey()
  const isAfgesloten = !!wedstrijd.afgesloten
  const uitProgramma = programma.find(p => p.id === wedstrijd.programmaId)
  const [vraag, setVraag] = useState<'gegevens' | null>(null)
  const tegenstander = clubs.find(c => c.id === wedstrijd.clubId)?.naam

  return (
    <section className="deze-wedstrijd">
      <button className="wedstrijd-kaart" onClick={() => setVraag('gegevens')} disabled={!magBewerken || isAfgesloten}>
        <span className="wedstrijd-kaart-info">{isAfgesloten ? 'Deze wedstrijd · afgesloten' : 'Deze wedstrijd'}</span>
        <span className="wedstrijd-kaart-club">{tegenstander ? `Tegen ${tegenstander}` : magBewerken ? 'Kies tegenstander' : 'Tegenstander nog niet gekozen'}</span>
        <span className="wedstrijd-kaart-info">{wedstrijd.thuis ? 'Thuis' : 'Uit'} · {wedstrijd.datum ? datumTekst(wedstrijd.datum) : 'vandaag'}</span>
      </button>
      {uitProgramma && <ProgrammaTijd item={uitProgramma} bewaar={bewaarProgramma} bewerkbaar={magBewerken && !isAfgesloten} />}
      {/* Stand met de knop ernaast: afsluiten, of na afsluiten weer openen */}
      <div className="deze-wedstrijd-rij">
        <span className="deze-wedstrijd-getal" aria-label={`Stand ${score.wij} tegen ${score.zij}`}>{score.wij} – {score.zij}</span>
        {magBewerken && !isAfgesloten && <WedstrijdAfsluitenKnop kort />}
        {magBewerken && isAfgesloten && <button className="btn btn-secondary" onClick={() => { weerOpenen(); tel('wedstrijd-heropend') }}>Weer openen</button>}
      </div>

      {vraag === 'gegevens' && (
        <WedstrijdModal
          titel="Wedstrijd"
          start={wedstrijd}
          bevestig="Opslaan"
          onOpslaan={info => { zetWedstrijd({ ...info, programmaId: wedstrijd.programmaId }); tel('wedstrijd-gegevens'); setVraag(null) }}
          onClose={() => setVraag(null)}
        />
      )}
    </section>
  )
}

// Wedstrijd afsluiten (beheerders): op het Dashboard (onder de vouw) en bij Historie → Deze wedstrijd
export function WedstrijdAfsluitenKnop({ kort = false }: { kort?: boolean }) {
  const { score, clubs, wedstrijd, wedstrijdAfsluiten, nieuweWedstrijd, programma, wedstrijden, zetWedstrijd, timer } = useHockey()
  const [vraag, setVraag] = useState<'afsluiten' | null>(null)
  const tegenstander = clubs.find(c => c.id === wedstrijd.clubId)?.naam
  // Bladeren door de komende, nog niet gespeelde programmawedstrijden; alleen zolang deze wedstrijd niet begonnen is
  const komend = komendeWedstrijden(programma, wedstrijden, vandaag())
  const plek = komend.findIndex(p => p.id === wedstrijd.programmaId)
  const begonnen = score.wij + score.zij > 0 || timer.opgebouwd > 0 || timer.gestartOp !== null
  const kies = (p: ProgrammaItem | undefined) => {
    if (!p) return
    zetWedstrijd({ datum: p.datum, clubId: p.clubId || null, thuis: p.thuis, programmaId: p.id })
    tel('wedstrijd-gebladerd')
  }
  const knop = <button className="btn btn-primary" onClick={() => setVraag('afsluiten')}>{wedstrijd.bewerkt ? 'Opnieuw afsluiten' : kort ? 'Afsluiten' : 'Wedstrijd opslaan'}</button>
  return (
    <>
      {!kort && wedstrijd.datum && <span className="wedstrijd-kaart-info afsluiten-tegenstander">
        {datumTekst(wedstrijd.datum)}{komend[plek]?.spelen ? ` · ${komend[plek].spelen}` : ''}
      </span>}
      {kort ? knop : <div className="afsluiten-rij">
        <button className="btn btn-secondary afsluiten-blader" aria-label="Vorige wedstrijd" title="Vorige wedstrijd"
          disabled={begonnen || plek <= 0} onClick={() => kies(komend[plek - 1])}>◀</button>
        {knop}
        <button className="btn btn-secondary afsluiten-blader" aria-label="Volgende wedstrijd" title="Volgende wedstrijd"
          disabled={begonnen || plek >= komend.length - 1} onClick={() => kies(komend[plek + 1])}>▶</button>
      </div>}
      {!kort && <span className="wedstrijd-kaart-info afsluiten-tegenstander">{tegenstander ? `Tegen ${tegenstander}` : 'Tegenstander nog niet gekozen'}</span>}
      {vraag === 'afsluiten' && (
        <WedstrijdModal
          titel={`${wedstrijd.bewerkt ? 'Opnieuw afsluiten' : 'Afsluiten'}: ${score.wij} – ${score.zij}`}
          start={wedstrijd}
          bevestig="Opslaan"
          clubVerplicht
          uitleg={wedstrijd.bewerkt
            ? 'Overschrijft de wedstrijd die je eerder afsloot. Daarna staat de volgende wedstrijd klaar.'
            : 'De wedstrijd wordt opgeslagen. Daarna staat meteen de volgende wedstrijd klaar.'}
          // Na opslaan direct door naar de volgende wedstrijd uit het programma
          onOpslaan={(info, naam) => { wedstrijdAfsluiten(info, naam); nieuweWedstrijd(); tel('wedstrijd-afgesloten'); setVraag(null) }}
          onClose={() => setVraag(null)}
        />
      )}
    </>
  )
}
