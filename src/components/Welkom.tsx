import { tel } from '../statistiek'
import { OPSLAG, schrijf } from '../opslag'

export type WelkomKeuze = 'ouder' | 'beheerder' | 'rondkijken'
export const WELKOM_SLEUTEL = 'welkom_gezien'

// Eerste keer openen zonder account: wat wil je? Ouder → aansluiten bij een team, beheerder → inloggen/team starten,
// rondkijken → het voorbeeld (met de balk "Voorbeeld"). Eenmalig per telefoon; links uit mails slaan dit over
export default function Welkom({ kies }: { kies: (keuze: WelkomKeuze) => void }) {
  const kiezen = (keuze: WelkomKeuze) => { schrijf(OPSLAG, WELKOM_SLEUTEL, true); tel(`welkom-${keuze}`); kies(keuze) }
  return (
    <div className="welkom">
      <h1 className="welkom-titel">Welkom bij de wissel-app</h1>
      <p className="welkom-uitleg">Wat wil je doen?</p>
      <button className="btn btn-primary" onClick={() => kiezen('ouder')}>Ik ben ouder<small>Aansluiten bij het team van mijn kind</small></button>
      <button className="btn btn-secondary" onClick={() => kiezen('beheerder')}>Ik beheer een team<small>Inloggen of een team starten</small></button>
      <button className="btn btn-secondary" onClick={() => kiezen('rondkijken')}>Eerst rondkijken<small>Met voorbeeldspelers, alleen op deze telefoon</small></button>
    </div>
  )
}
