import { useState } from 'react'
import { useHockey } from '../context/HockeyContext'
import { useTerug } from '../terug'
import './Modal.css'

// Kind(eren) van deze ouder kiezen; bewaard per team op het account (of op de telefoon zonder account)
export default function KindKiezen({ gekozen, onKlaar, onClose, titel = 'Mijn kind', annuleer = 'Annuleren' }: { gekozen: string[]; onKlaar: (ids: string[]) => void; onClose: () => void; titel?: string; annuleer?: string }) {
  useTerug(true, onClose)
  const { spelers } = useHockey()
  const [ids, setIds] = useState(gekozen)
  const wissel = (id: string) => setIds(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])
  return (
    <div className="modal show">
      <div className="modal-content" onClick={e => e.stopPropagation()}>
        <div className="modal-title">{titel}</div>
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
          <button className="btn btn-secondary" onClick={onClose}>{annuleer}</button>
          <button className="btn btn-primary" onClick={() => onKlaar(ids)}>Klaar</button>
        </div>
      </div>
    </div>
  )
}
