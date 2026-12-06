import { useState } from 'react'
import { useHockey } from '../context/HockeyContext'
import { speelduurTekst } from '../speelduur'
import { SPELREGELS } from '../spelregels'
import { CATEGORIE, OPSTELLINGEN_PER_SPELVORM, SPELVORMEN, isZaal, heeftKeeper, aantalSpelers, opstellingTekst, Player } from '../types'
import AddPlayerModal from '../components/AddPlayerModal'
import DeletePlayerModal from '../components/DeletePlayerModal'
import { tel } from '../statistiek'
import { opAlfabet } from '../opstelling'
import { DEMO_SPELERS } from '../demo'
import './Players.css'

export default function Players() {
  const { doelpuntenBijhouden } = useHockey()
  const { spelers, addSpeler, deleteSpeler, wisVoorbeeldSpelers, demo, zetMeedoen, doelpunten, spelvorm, opstelling, kiesOpstelling, timer, magBeheren: magBewerken } = useHockey()
  const [showAddModal, setShowAddModal] = useState(false)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [wisAlles, setWisAlles] = useState(false)
  const [playerToDelete, setPlayerToDelete] = useState<{ id: string; naam: string } | null>(null)

  // Alleen zolang er nog uitsluitend de voorbeeldspelers staan (zonder account)
  const alleenVoorbeeld = demo && spelers.length > 0 && spelers.every(s => DEMO_SPELERS.some(d => d.id === s.id && d.naam === s.naam))
  const aantalMee = spelers.filter(s => s.meedoen).length
  const wedstrijdBegonnen = timer.gestartOp !== null || timer.opgebouwd > 0
  const opgeslagenSeconden = Math.floor(timer.opgebouwd / 1000)
  const opgeslagenTijd = `${Math.floor(opgeslagenSeconden / 60)}:${String(opgeslagenSeconden % 60).padStart(2, '0')}`

  const handleDelete = (id: string, naam: string) => {
    setPlayerToDelete({ id, naam })
    setShowDeleteModal(true)
  }

  const confirmDelete = () => {
    if (playerToDelete) {
      deleteSpeler(playerToDelete.id)
      tel('speler-verwijderd')
      setShowDeleteModal(false)
      setPlayerToDelete(null)
    }
  }

  const handleAddPlayer = (naam: string) => {
    addSpeler(naam)
    tel('speler-toegevoegd')
    setShowAddModal(false)
  }

  const schakel = (player: Player) => {
    zetMeedoen(player.id, !player.meedoen)
    tel(player.meedoen ? 'afgemeld' : 'aangemeld')
  }

  return (
    <div className="players-screen">
      <div className="spelvorm-kop">Spelinstellingen</div>
      {(!magBewerken || wedstrijdBegonnen) && <p id="categorie-blokkade" className="spelvorm-blokkade">
        {!magBewerken ? 'Alleen teambeheerders kunnen de categorie wijzigen.'
          : timer.gestartOp !== null ? 'De wedstrijdklok loopt. Categorie en veld/zaal staan vast voor deze wedstrijd.'
          : `De klok staat stil, maar bevat nog ${opgeslagenTijd} wedstrijdtijd. Categorie en veld/zaal staan daarom vast.`}
        {magBewerken && ' Kies de categorie vóór de start van een nieuwe wedstrijd.'}
      </p>}
      <div className="spelvorm" role="radiogroup" aria-label="Veld of zaal" aria-describedby={!magBewerken || wedstrijdBegonnen ? 'categorie-blokkade' : undefined}>
        {([false,true] as const).map(zaal => <button key={String(zaal)} className={`spelvorm-knop ${isZaal(spelvorm) === zaal ? 'actief' : ''}`} role="radio" aria-checked={isZaal(spelvorm) === zaal} disabled={!magBewerken || wedstrijdBegonnen} onClick={() => kiesOpstelling(OPSTELLINGEN_PER_SPELVORM[zaal ? 'zaal6' : 11][0])}>{zaal ? 'Zaal' : 'Veld'}</button>)}
      </div>
      <div className="spelvorm-kop">Categorie</div>
      <div className="spelvorm spelvorm-categorie" role="radiogroup" aria-label="Categorie" aria-describedby={!magBewerken || wedstrijdBegonnen ? 'categorie-blokkade' : undefined}>
        {SPELVORMEN.filter(v => isZaal(v) === isZaal(spelvorm)).map(v => (
          <button
            key={v}
            role="radio"
            aria-checked={spelvorm === v}
            className={`spelvorm-knop ${spelvorm === v ? 'actief' : ''}`}
            onClick={() => { if (v !== spelvorm) { kiesOpstelling(OPSTELLINGEN_PER_SPELVORM[v][0]); tel(`spelvorm-${v}`) } }}
            disabled={!magBewerken || wedstrijdBegonnen}
          >
            {CATEGORIE[v]}
          </button>
        ))}
      </div>
      {['mini3','zaalmini3','zaalmini4','hockey5'].includes(String(spelvorm)) && <p className="spelvorm-uitleg">Wedstrijdduur kan per district of toernooi verschillen; dit is de gekozen standaard.</p>}
      <div className="spelvorm-uitleg">{aantalSpelers(spelvorm)} spelers {heeftKeeper(spelvorm) ? 'met keeper' : 'zonder keeper'} · {speelduurTekst(spelvorm)}</div>
      <nav className="spelregels-links" aria-label="Spelregels van deze categorie">
        {SPELREGELS[spelvorm].map(regel => <a key={regel.url} href={regel.url} target="_blank" rel="noopener noreferrer">{regel.tekst} ↗</a>)}
      </nav>
      <div className="spelvorm opstelling-keuze" role="radiogroup" aria-label="Opstelling">
        {OPSTELLINGEN_PER_SPELVORM[spelvorm].map(naam => (
          <button
            key={naam}
            role="radio"
            aria-checked={opstelling === naam}
            className={`spelvorm-knop ${opstelling === naam ? 'actief' : ''}`}
            onClick={() => { kiesOpstelling(naam); tel(`opstelling-${naam}`) }}
            disabled={!magBewerken}
          >
            {opstellingTekst(naam)}
          </button>
        ))}
      </div>

      <div className="section-header">
        <div className="section-title">Wie doet mee?</div>
        {magBewerken && <button className="btn-icon" onClick={() => setShowAddModal(true)}>+ Speler</button>}
      </div>
      <p className="players-uitleg">{magBewerken
        ? 'Tik op een speler om aan of af te melden. Wie niet meedoet, komt niet in de opstelling en niet bij de wissels.'
        : 'Alleen beheerders kunnen aan- en afmelden.'}</p>

      {magBewerken && alleenVoorbeeld && (
        <button className="btn btn-secondary" onClick={() => setWisAlles(true)}>Alle voorbeeldspelers weghalen</button>
      )}

      <div className="players-list">
        {opAlfabet(spelers).map(player => (
          <div key={player.id} className={`player-card ${player.meedoen ? 'doet-mee' : 'doet-niet-mee'}`}>
            <button
              className="meedoen-knop"
              role="switch"
              aria-checked={player.meedoen}
              onClick={() => schakel(player)}
              disabled={!magBewerken}
            >
              <span className="player-info">
                <span className="player-naamregel">
                  <span className="player-name">{player.naam}</span>
                  {doelpuntenBijhouden && doelpunten.includes(player.id) && (
                    <span className="player-goals" aria-label={`${doelpunten.filter(d => d === player.id).length} doelpunten`}>
                      ⚽ {doelpunten.filter(d => d === player.id).length}
                    </span>
                  )}
                </span>
                <span className="player-status">{player.meedoen ? 'Doet mee' : 'Doet niet mee'}</span>
              </span>
              <span className={`player-toggle ${player.meedoen ? 'on' : ''}`} aria-hidden="true" />
            </button>
            {magBewerken && <button
              className="delete-btn"
              onClick={() => handleDelete(player.id, player.naam)}
              aria-label={`${player.naam} verwijderen`}
            >
              ✕
            </button>}
          </div>
        ))}
      </div>

      <div className="stats-row">
        <div className="stat">
          <div className="stat-value">{aantalMee}</div>
          <div className="stat-label">Doen mee</div>
        </div>
        <div className="stat">
          <div className="stat-value">{spelers.length - aantalMee}</div>
          <div className="stat-label">Doen niet mee</div>
        </div>
      </div>

      {showAddModal && (
        <AddPlayerModal
          bestaandeNamen={spelers.map(s => s.naam)}
          onAdd={handleAddPlayer}
          onClose={() => setShowAddModal(false)}
        />
      )}

      {wisAlles && (
        <DeletePlayerModal
          playerName=""
          titel="Voorbeeldspelers weghalen"
          bericht={<>Alle {spelers.length} voorbeeldspelers weghalen? Daarna voeg je zelf je spelers toe.</>}
          onConfirm={() => { wisVoorbeeldSpelers(); tel('voorbeeldspelers-weg'); setWisAlles(false) }}
          onCancel={() => setWisAlles(false)}
        />
      )}

      {showDeleteModal && playerToDelete && (
        <DeletePlayerModal
          playerName={playerToDelete.naam}
          onConfirm={confirmDelete}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </div>
  )
}
