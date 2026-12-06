import { useHockey } from '../context/HockeyContext'
import { POSITIE_LABEL, Position, veldPosities, heeftKeeper } from '../types'
import { tel } from '../statistiek'
import { opAlfabet } from '../opstelling'
import { liniePositie, LINIE_NAAM, LINIES } from '../speeltijd'
import './Positions.css'

const KEUZE_NAAM = ['1e keuze', '2e keuze']

export default function Positions() {
  const { spelers, vastePosities, setVastePositie, opstelling, spelvorm, magBeheren: magBewerken } = useHockey()
  // Ook de keeper: haal je haar uit het doel, dan is haar voorkeur er nog
  const fieldPlayers = opAlfabet(spelers)
  const posities: Position[] = [...veldPosities(opstelling), ...(heeftKeeper(spelvorm) ? ['K' as Position] : [])]

  const handleSetPosition = (spelerId: string, keuze: number, positie: Position | null) => {
    setVastePositie(spelerId, keuze, positie)
    tel('voorkeur')
  }

  return (
    <div className="positions-screen">
      <h2>Voorkeursposities</h2>
      <p className="help-text">{heeftKeeper(spelvorm) && 'De keeper wordt gekozen op voorkeur: eerst de 1e, dan de 2e keuze. Bij gelijke voorkeur wordt geloot. '}Voor de veldplekken wordt geloot wie begint, zo mogelijk op de 1e of 2e voorkeurspositie.</p>

      <div className="positions-list">
        {fieldPlayers.map(player => (
          // Wie niet meedoet blijft staan (voorkeur blijft bewaard), maar wordt niet opgesteld
          <div key={player.id} className={`position-item ${player.meedoen ? '' : 'doet-niet-mee'}`}>
            <div className="player-name">
              {player.naam}
              {!player.meedoen && <div className="niet-mee">Speelt niet mee</div>}
              {player.meedoen && player.isKeeper && <div className="niet-mee">Staat nu op doel</div>}
            </div>
            <div className="position-buttons">
              {[0, 1].map(keuze => {
                const waarde = (vastePosities[player.id]?.[keuze] ?? '') as Position | ''
                return (
                  <label key={keuze} className={`keuze ${waarde ? 'gekozen' : ''}`}>
                    <span className="keuze-tekst">
                      {waarde ? `${keuze + 1}. ${POSITIE_LABEL[waarde]}` : KEUZE_NAAM[keuze]}
                    </span>
                    <select
                      disabled={!magBewerken}
                      className="keuze-select"
                      aria-label={`${KEUZE_NAAM[keuze]} voor ${player.naam}`}
                      value={waarde}
                      onChange={(e) => handleSetPosition(player.id, keuze, e.target.value ? (e.target.value as Position) : null)}
                    >
                      <option value="">Geen {KEUZE_NAAM[keuze]}</option>
                      {waarde === 'K' && !heeftKeeper(spelvorm) && <option value="K" disabled>keeper (bewaard, deze spelvorm heeft geen keeper)</option>}
                      {LINIES.map(linie => {
                        const groep = posities.filter(pos => liniePositie(pos) === linie)
                        if (!groep.length) return null
                        return (
                          <optgroup key={linie} label={LINIE_NAAM[linie]}>
                            {groep.map(pos => {
                              const ook = fieldPlayers.filter(p => p.id !== player.id && vastePosities[p.id]?.includes(pos)).map(p => p.naam)
                              return (
                                <option key={pos} value={pos}>
                                  {POSITIE_LABEL[pos]}{ook.length ? ` (ook ${ook.join(', ')})` : ''}
                                </option>
                              )
                            })}
                          </optgroup>
                        )
                      })}
                    </select>
                  </label>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
