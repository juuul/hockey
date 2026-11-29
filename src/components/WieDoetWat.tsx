import { useState } from 'react'
import { tel } from '../statistiek'

export interface DagTaken { id: string; datum: string; waar: string; verzamelen: string }

// Bovenaan Programma: per komende (zaal)dag alleen waar en hoe laat verzamelen; geen rollen en geen losse wedstrijden.
// Delen als platte tekst (deelmenu van de telefoon, anders kopiëren).
export function wieDoetWatTekst(titel: string | undefined, dagen: DagTaken[]): string {
  // Eén regel per dag, zoals een gedeeld rooster: datum · waar · verzamelen
  const regels = [`${titel ? titel + ' · ' : ''}programma`, '']
  for (const d of dagen) regels.push([d.datum, d.waar, d.verzamelen ? `verzamelen ${d.verzamelen}` : 'verzamelen –'].join(' · '))
  return regels.join('\n')
}

export default function WieDoetWat({ titel, dagen }: { titel?: string; dagen: DagTaken[] }) {
  const [open, setOpen] = useState(true)
  const [melding, setMelding] = useState('')
  const [tekst, setTekst] = useState('')

  const delen = async () => {
    const inhoud = wieDoetWatTekst(titel, dagen)
    tel('wie-doet-wat-gedeeld')
    setMelding(''); setTekst('')
    if (navigator.share) {
      try { await navigator.share({ text: inhoud }); return }
      catch (err) { if ((err as Error).name === 'AbortError') return }
    }
    try {
      await navigator.clipboard.writeText(inhoud)
      setMelding('Overzicht gekopieerd. Plak het in een app-bericht of mail.')
    } catch {
      setTekst(inhoud)
      setMelding('Kopieer het overzicht hieronder:')
    }
  }

  return (
    <section className="prog-wdw">
      <button className="prog-wdw-kop" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>Waar en hoe laat</span><span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && <>
        <div className="prog-wdw-rooster">
          {dagen.map(d => (
            <div key={d.id} className="prog-wdw-dag">
              <span className="prog-wdw-datum">{d.datum}</span>
              <span className="prog-wdw-waar">{d.waar}</span>
              <span className="prog-wdw-tijd">{d.verzamelen || '–'}</span>
            </div>
          ))}
        </div>
        <button className="btn btn-secondary" onClick={delen}>Delen</button>
        {melding && <p className="prog-uitleg">{melding}</p>}
        {tekst && <textarea className="modal-input prog-wdw-tekst" readOnly value={tekst} rows={8} onFocus={e => e.currentTarget.select()} />}
      </>}
    </section>
  )
}
