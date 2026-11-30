import { useState } from 'react'
import { useHockey } from '../context/HockeyContext'
import { useAccount } from '../context/AccountContext'
import { lees, OPSLAG, schrijf } from '../opslag'
import { tel } from '../statistiek'

export type StartScherm = 'players' | 'programma' | 'dashboard'

// Programma eenmaal bekeken (per team, op deze telefoon): voor de checklist van een nieuwe beheerder
export const programmaGezien = (teamId: string | null) => { if (teamId) schrijf(OPSLAG, `programma_gezien_${teamId}`, true) }

// Bovenaan Instellingen voor beheerders: wat een nieuw team nog nodig heeft. Verdwijnt als alles gedaan is of na Verbergen
export default function StartChecklist({ naar }: { naar: (scherm: StartScherm) => void }) {
  const { spelers, wedstrijd, wedstrijden, teamId } = useHockey()
  const { actiefTeam } = useAccount()
  const [verborgen, setVerborgen] = useState<boolean>(() => !!teamId && lees(OPSLAG, `checklist_weg_${teamId}`, false))
  if (!teamId || !actiefTeam || verborgen) return null
  const stappen: { tekst: string; klaar: boolean; actie?: { tekst: string; scherm: StartScherm } }[] = [
    { tekst: 'Spelers toevoegen', klaar: spelers.length > 0, actie: { tekst: 'Naar Spelers', scherm: 'players' } },
    { tekst: 'Teamlink delen met ouders (knop hieronder)', klaar: (actiefTeam.kijkers?.length ?? 0) > 0 || lees(OPSLAG, `teamlink_gedeeld_${teamId}`, false) },
    { tekst: 'Programma controleren', klaar: lees(OPSLAG, `programma_gezien_${teamId}`, false), actie: { tekst: 'Naar Programma', scherm: 'programma' } },
    { tekst: 'Eerste wedstrijd klaarzetten', klaar: !!wedstrijd.programmaId || wedstrijden.length > 0, actie: { tekst: 'Naar Programma', scherm: 'programma' } },
  ]
  if (stappen.every(s => s.klaar)) return null
  const verberg = () => { schrijf(OPSLAG, `checklist_weg_${teamId}`, true); setVerborgen(true); tel('checklist-verborgen') }
  return (
    <section className="start-checklist" aria-label="Aan de slag">
      <div className="start-checklist-titel">Aan de slag</div>
      {stappen.map(s => (
        <div key={s.tekst} className={`start-checklist-stap ${s.klaar ? 'klaar' : ''}`}>
          <span aria-hidden="true">{s.klaar ? '✅' : '☐'}</span>
          <span className="start-checklist-tekst">{s.tekst}</span>
          {!s.klaar && s.actie && <button className="btn btn-secondary start-checklist-knop" onClick={() => naar(s.actie!.scherm)}>{s.actie.tekst}</button>}
        </div>
      ))}
      <button className="start-checklist-weg" onClick={verberg}>Verbergen</button>
    </section>
  )
}
