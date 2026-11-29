import { useState } from 'react'
import { tel } from '../statistiek'

export interface DagTaken { id: string; datum: string; waar: string; verzamelen: string; begeleiding: string; fruit: string; rijden: string }

// Bovenaan Programma: per komende (zaal)dag waar en hoe laat verzamelen, en wie fruit, begeleiding en rijden doet.
// Geen losse wedstrijden. Delen als platte tekst (deelmenu van de telefoon, anders kopiëren).
export function wieDoetWatTekst(titel: string | undefined, dagen: DagTaken[]): string {
  const regels = [`${titel ? titel + ' · ' : ''}wie doet wat`]
  for (const d of dagen) {
    regels.push('', `${d.datum} · ${d.waar}${d.verzamelen ? ` · verzamelen ${d.verzamelen}` : ''}`)
    regels.push(`🍎 Fruit: ${d.fruit || '–'}`, `🏑 Begeleiding: ${d.begeleiding}`)
    if (d.rijden) regels.push(`🚗 Rijden: ${d.rijden}`)
  }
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
        <span>Wie doet wat</span><span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && <>
        {dagen.map(d => (
          <div key={d.id} className="prog-wdw-dag">
            <div className="prog-wdw-datum">{d.datum} · {d.waar}</div>
            {d.verzamelen && <div className="prog-regel"><span aria-hidden="true">⏰</span><span>verzamelen {d.verzamelen}</span></div>}
            <div className="prog-regel"><span aria-hidden="true">🍎</span><span>{d.fruit || '–'}</span></div>
            <div className="prog-regel"><span aria-hidden="true">🏑</span><span>{d.begeleiding}</span></div>
            {d.rijden && <div className="prog-regel"><span aria-hidden="true">🚗</span><span>{d.rijden}</span></div>}
          </div>
        ))}
        <button className="btn btn-secondary" onClick={delen}>Delen</button>
        {melding && <p className="prog-uitleg">{melding}</p>}
        {tekst && <textarea className="modal-input prog-wdw-tekst" readOnly value={tekst} rows={8} onFocus={e => e.currentTarget.select()} />}
      </>}
    </section>
  )
}
