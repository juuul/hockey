import assert from 'node:assert/strict'
import { stempelInkomers, veldKleuren, wisselGroep, voorstelGroep } from '../../src/opstelling'
import { compleetParen, haalPaarWeg, leegKeuze, nummerVan, ontbrekend, parenNrs, ruilInvallers, ruilPartner, tikSpeler, vrijePlek, vulParen } from '../../src/groepparen'
import { OPSTELLINGEN } from '../../src/types'
import type { Player, Wissel } from '../../src/types'

// 3-4-3: 10 veldspelers + keeper (K), 4 bankspelers (b0..b3)
const posities = OPSTELLINGEN['3-4-3'].flat()
const maak = (): Player[] => [
  { id: 'k', naam: 'Keeper', positie: 'K', inVeld: true, isKeeper: true, meedoen: true, wisselCount: 0, inVolgorde: 0 },
  ...posities.map((p, i): Player => ({ id: `v${i}`, naam: `V${i}`, positie: p, inVeld: true, isKeeper: false, meedoen: true, wisselCount: 1, inVolgorde: 0 })),
  ...[0, 1, 2, 3].map((i): Player => ({ id: `b${i}`, naam: `B${i}`, positie: 'LW', inVeld: false, isKeeper: false, meedoen: true, wisselCount: i, inVolgorde: 0 })),
]
const spelers = maak()
const get = (l: Player[], id: string) => l.find(s => s.id === id)!
const kleuren = (l: Player[], per = 2) => veldKleuren(l.filter(s => s.inVeld && !s.isKeeper), per)
const paren = [{ uitId: 'v0', inId: 'b0' }, { uitId: 'v1', inId: 'b1' }, { uitId: 'v2', inId: 'b2' }]

// Lopende klok: teller +1, positie overgenomen, één invalvolgnummer voor de hele groep
const lopend = wisselGroep(spelers, paren, true)
assert.equal(lopend.paren.length, 3)
const geteld = stempelInkomers(spelers, lopend.spelers, true)
assert.equal(get(geteld, 'v0').wisselCount, 2)
assert.equal(get(geteld, 'v0').inVeld, false)
assert.equal(get(geteld, 'b0').positie, get(spelers, 'v0').positie)
assert.equal(get(geteld, 'b1').positie, get(spelers, 'v1').positie)
const nummers = ['b0', 'b1', 'b2'].map(id => get(geteld, id).inVolgorde)
assert.ok(nummers[0]! > 0 && nummers.every(n => n === nummers[0]), 'één invalvolgnummer')
assert.equal(get(geteld, 'b3').inVeld, false)
assert.equal(get(geteld, 'b3').wisselCount, 3)
// Groepje wordt nooit gesplitst: 3 spelers rood bij perKleur 2
const k = kleuren(geteld)
assert.deepEqual(['b0', 'b1', 'b2'].map(id => k[id]), ['rood', 'rood', 'rood'])
assert.equal(k['v3'], 'groen')

// Stilstaande/gepauzeerde klok: wel wisselen, teller en kleur gelijk
const stil = stempelInkomers(spelers, wisselGroep(spelers, paren, false).spelers, false)
assert.ok(['b0', 'b1', 'b2'].every(id => get(stil, id).inVeld && get(stil, id).inVolgorde === 0))
assert.deepEqual(stil.map(s => s.wisselCount), spelers.map(s => s.wisselCount))
assert.ok(Object.values(kleuren(stil)).every(x => x === 'groen'))

// Keeper en ongeldige paren worden overgeslagen
const rest = wisselGroep(spelers, [
  { uitId: 'k', inId: 'b0' },        // keeper
  { uitId: 'v0', inId: 'v1' },       // invaller staat al in veld
  { uitId: 'b1', inId: 'b2' },       // uit staat op de bank
  { uitId: 'v2', inId: 'nergens' },  // onbekend
  { uitId: 'v3', inId: 'b3' },       // geldig
  { uitId: 'v4', inId: 'b3' },       // b3 al gebruikt
  { uitId: 'v3', inId: 'b2' },       // v3 al gebruikt
], true)
assert.deepEqual(rest.paren, [{ uitId: 'v3', inId: 'b3' }])
assert.equal(get(rest.spelers, 'k').inVeld, true)
assert.equal(get(rest.spelers, 'v0').inVeld, true)
assert.deepEqual(wisselGroep(spelers, [{ uitId: 'k', inId: 'b0' }], true).paren, [])
const afwezig = spelers.map(s => s.id === 'b0' ? { ...s, meedoen: false } : s)
assert.deepEqual(wisselGroep(afwezig, [{ uitId: 'v0', inId: 'b0' }], true).paren, [])
assert.equal(get(spelers, 'v0').inVeld, true)

// Kleuren: nieuwste groep rood, de groep daarvoor oranje, oudere groen; 6-tal: perKleur 1
const veld = (nrs: Record<string, number>) => maak().filter(s => s.inVeld && !s.isKeeper).map(s => ({ ...s, inVolgorde: nrs[s.id] ?? 0 }))
const g = veldKleuren(veld({ v0: 5, v1: 5, v2: 5, v3: 4, v4: 3, v5: 3, v6: 2 }))
assert.deepEqual(['v0', 'v1', 'v2'].map(i => g[i]), ['rood', 'rood', 'rood'])
assert.deepEqual(['v3', 'v4', 'v5'].map(i => g[i]), ['oranje', 'oranje', 'oranje'], 'oranje tot minstens 2, groep v4+v5 niet gesplitst')
assert.equal(g['v6'], 'groen')
const g2 = veldKleuren(veld({ v0: 5, v1: 5, v2: 4, v3: 3 }))
assert.deepEqual(['v0', 'v1', 'v2', 'v3'].map(i => g2[i]), ['rood', 'rood', 'oranje', 'oranje'])
const g3 = veldKleuren(veld({ v0: 3, v1: 2, v2: 1 }))
assert.deepEqual(['v0', 'v1', 'v2'].map(i => g3[i]), ['rood', 'rood', 'oranje'], 'losse wissels zoals voorheen')
const g6 = veldKleuren(veld({ v0: 3, v1: 3, v2: 2, v3: 1 }), 1)
assert.deepEqual(['v0', 'v1', 'v2', 'v3'].map(i => g6[i]), ['rood', 'rood', 'oranje', 'groen'], '6-tal: 1 per kleur, groep blijft heel')

// Voorstel: bank = minste wissels, veld = langst erin, liefst zelfde linie
const rijen = OPSTELLINGEN['3-4-3']
const w: Wissel[] = []
const v1 = voorstelGroep(spelers, w, 3, rijen)!
assert.deepEqual(v1.erin, ['b0', 'b1', 'b2'])
assert.equal(v1.uit.length, 3)
const lijn = (id: string) => rijen.findIndex(r => r.includes(get(spelers, id).positie))
assert.ok(v1.uit.every(id => lijn(id) === lijn(v1.uit[0])), 'drie uit dezelfde linie (aanval heeft er 3)')
// Wie net is ingevallen staat het kortst: komt niet in het voorstel
const na = stempelInkomers(spelers, wisselGroep(spelers, paren, true).spelers, true)
const wNa: Wissel[] = paren.map((p, i) => ({ id: String(i), tijdstip: new Date(), inSpeler: p.inId, uitSpeler: p.uitId, positie: 'LW', klok: 1000 }))
const v2 = voorstelGroep(na, wNa, 2, rijen)!
assert.ok(!v2.uit.some(id => ['b0', 'b1', 'b2'].includes(id)))
assert.ok(!v2.erin.includes('b3'), 'b3 heeft 3 wissels, de uitgegane groep 2')
// Bank met minste wissels staat vooraan; keeper nooit in voorstel
assert.ok(!voorstelGroep(spelers, w, 3, rijen)!.uit.includes('k'))
assert.equal(voorstelGroep(spelers.filter(s => s.id !== 'b3' && s.id !== 'b2' && s.id !== 'b1'), w, 2, rijen), null, 'te weinig bankspelers')
assert.equal(voorstelGroep(spelers, w, 2, [])!.uit.length, 2, 'ook zonder linies')
// Paren: vaste nummers, laagste vrije nummer, ruilen, weghalen, Volgende n
{
  let k = leegKeuze()
  k = tikSpeler(k, 'uit', 'v0'); k = tikSpeler(k, 'uit', 'v1'); k = tikSpeler(k, 'uit', 'v2')
  assert.deepEqual([nummerVan(k, 'v0'), nummerVan(k, 'v1'), nummerVan(k, 'v2')], [1, 2, 3])
  // Bank koppelt aan het laagste paar met open plek aan die kant
  k = tikSpeler(k, 'erin', 'b2'); k = tikSpeler(k, 'erin', 'b0')
  assert.deepEqual(k.erin, ['b2', 'b0'])
  assert.equal(compleetParen(k), null, 'paar 3 is nog half')
  assert.deepEqual(ontbrekend(k), { veld: 0, bank: 1 })
  // Vaste nummers: deselecteren verandert geen ander paar
  const zonder1 = tikSpeler(k, 'uit', 'v0')
  assert.deepEqual([nummerVan(zonder1, 'v1'), nummerVan(zonder1, 'v2'), nummerVan(zonder1, 'b2'), nummerVan(zonder1, 'b0')], [2, 3, 1, 2], 'partner b2 blijft op 1')
  assert.deepEqual(parenNrs(zonder1), [0, 1, 2])
  // Nieuwe veldspeler pakt het laagste open veldplek (nummer 1, partner b2 wacht)
  assert.equal(vrijePlek(zonder1, 'uit'), 0)
  const terug = tikSpeler(zonder1, 'uit', 'v5')
  assert.equal(nummerVan(terug, 'v5'), 1)
  // Beide kanten weg: nummer is vrij en wordt hergebruikt door een nieuw paar
  const weg = haalPaarWeg(k, 1)
  assert.deepEqual(parenNrs(weg), [0, 2])
  assert.equal(nummerVan(weg, 'v2'), 3, 'paar 3 houdt nummer 3')
  const nieuw = tikSpeler(tikSpeler(weg, 'uit', 'v7'), 'erin', 'b3')
  assert.equal(nummerVan(nieuw, 'v7'), 2); assert.equal(nummerVan(nieuw, 'b3'), 2)
  // Nieuwe speler zonder open plek: nieuw paar met laagste ongebruikte nummer
  const vol = tikSpeler(tikSpeler(leegKeuze(), 'uit', 'v0'), 'erin', 'b0')
  assert.equal(nummerVan(tikSpeler(vol, 'uit', 'v1'), 'v1'), 2)
  // Ruilen van invallers
  const compleet = tikSpeler(k, 'erin', 'b3')
  assert.deepEqual(compleetParen(compleet)!.map(p => p.uitId + p.inId), ['v0b2', 'v1b0', 'v2b3'])
  const geruild = ruilInvallers(compleet, 0, 2)
  assert.deepEqual(compleetParen(geruild)!.map(p => p.inId), ['b3', 'b0', 'b2'])
  assert.equal(ruilPartner(compleet, 0), 1); assert.equal(ruilPartner(compleet, 2), null)
  // Half paar: geen ruil vanaf een rij zonder invaller
  assert.equal(ruilPartner(tikSpeler(leegKeuze(), 'uit', 'v0'), 0), null)
  // Volgende n: eerst open plekken, dan laagste vrije nummers
  const half = tikSpeler(weg, 'uit', 'v9') // vult het vrije nummer 2
  assert.equal(nummerVan(half, 'v9'), 2)
  const open = tikSpeler(tikSpeler(leegKeuze(), 'uit', 'v0'), 'uit', 'v1') // paren 1,2 zonder invaller
  const gevuld = vulParen(open, 3, ['v3', 'v4', 'v5'], ['b0', 'b1', 'b2', 'b3'])
  assert.deepEqual(gevuld.erin, ['b0', 'b1', 'b2'], 'open plekken eerst')
  assert.deepEqual(gevuld.uit, ['v0', 'v1', 'v3'], 'daarna een nieuw paar op nummer 3')
  assert.equal(compleetParen(gevuld)!.length, 3)
  const gat = vulParen(haalPaarWeg(compleet, 0), 3, ['v4', 'v5'], ['b1'])
  assert.equal(nummerVan(gat, 'v4'), 1, 'laagste vrije nummer eerst')
  // Meer dan 3 paren, geen limiet
  const veel = vulParen(leegKeuze(), 8, ['v0', 'v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7'], ['b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'])
  assert.equal(compleetParen(veel)!.length, 8)
}
console.log('GROEPSWISSEL_OK: één nummer, teller, stilstaande klok, keeper en ongeldige paren, groepsbewuste kleuren, voorstel.')
