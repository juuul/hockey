import { Player, Position, Wissel, OpstellingNaam, heeftKeeper, spelvormVan, veldPosities } from './types'

function schud<T>(lijst: T[]): T[] {
  const kopie = [...lijst]
  for (let i = kopie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[kopie[i], kopie[j]] = [kopie[j], kopie[i]]
  }
  return kopie
}

// Keeper op voorkeur (1e, dan 2e); zonder keepervoorkeur de huidige aanwezige keeper,
// anders een gelote aanwezige speler. De overige spelers loten eerst om de veldplekken.
export function nieuweOpstelling(spelers: Player[], vastePosities: Record<string, string[]>, posities: Position[], metKeeper = true): Player[] {
  const aanwezig = schud(spelers.filter(s => s.meedoen))
  const keeper = metKeeper ? aanwezig.find(s => vastePosities[s.id]?.[0] === 'K')
    ?? aanwezig.find(s => vastePosities[s.id]?.[1] === 'K')
    ?? aanwezig.find(s => s.isKeeper)
    ?? aanwezig[0] : undefined
  const geschud = schud(aanwezig.filter(s => s.id !== keeper?.id))
  const basis = geschud.slice(0, posities.length)
  const bank = geschud.slice(posities.length)

  const placed = new Map<string, Player>()
  if (keeper) placed.set(keeper.id, { ...keeper, positie: 'K', isKeeper: true, inVeld: true })
  const vrij = [...posities]
  for (const keuze of [0, 1]) {
    basis.filter(s => !placed.has(s.id)).forEach(s => {
      const wens = vastePosities[s.id]?.[keuze] as Position | undefined
      if (wens && vrij.includes(wens)) {
        vrij.splice(vrij.indexOf(wens), 1)
        placed.set(s.id, { ...s, inVeld: true, positie: wens, isKeeper: false })
      }
    })
  }
  const vrijGeschud = schud(vrij)
  basis.filter(s => !placed.has(s.id)).forEach((s, i) => {
    placed.set(s.id, { ...s, inVeld: true, positie: vrijGeschud[i], isKeeper: false })
  })
  bank.forEach(s => placed.set(s.id, { ...s, inVeld: false, isKeeper: false }))

  return spelers.map(s => placed.get(s.id) ?? { ...s, inVeld: false, isKeeper: false })
}

// Alleen echte wissels tellen: ook wie op de bank begint, start op nul.
export function resetTellers(spelers: Player[]): Player[] {
  // Ook de kleuren terug naar groen: niemand telt nog als invaller
  return spelers.map(s => ({ ...s, wisselCount: 0, inVolgorde: 0 }))
}

// Een vrijgekomen veldplek wordt gevuld door de meedoende wisselspeler met de minste wissels; het doel blijft leeg (keeper kies je bewust)
export function haalUitVeld(spelers: Player[], id: string): Player[] {
  const speler = spelers.find(s => s.id === id)
  if (!speler?.inVeld) return spelers
  const zonder = spelers.map(s => s.id === id ? { ...s, inVeld: false, isKeeper: false } : s)
  if (speler.isKeeper) return zonder
  const invaller = zonder
    .filter(s => !s.inVeld && s.meedoen && s.id !== id)
    .sort((a, b) => a.wisselCount - b.wisselCount)[0]
  return invaller
    ? zonder.map(s => s.id === invaller.id ? { ...s, inVeld: true, positie: speler.positie } : s)
    : zonder
}

export function zetMeedoen(spelers: Player[], id: string, meedoen: boolean, posities: Position[]): Player[] {
  if (!meedoen) return haalUitVeld(spelers, id).map(s => s.id === id ? { ...s, meedoen: false } : s)
  const bezet = new Set(spelers.filter(s => s.inVeld && !s.isKeeper).map(s => s.positie))
  const leeg = posities.find(p => !bezet.has(p))
  return spelers.map(s => s.id === id ? { ...s, meedoen: true, inVeld: !!leeg, positie: leeg ?? s.positie } : s)
}

export function plaatsIn(spelers: Player[], id: string, positie: Position): Player[] {
  const basis = positie === 'K' ? haalUitVeld(spelers, id) : spelers
  return basis.map(s => s.id === id ? { ...s, inVeld: true, positie, isKeeper: positie === 'K' } : s)
}

// Minste wissels eerst; bij gelijke stand komt wie het laatst uit het veld ging onderaan
export function sorteerWissels(wissels: Player[], wisselingen: Wissel[]): Player[] {
  const laatstUit = (id: string) => wisselingen.map(w => w.uitSpeler).lastIndexOf(id)
  return [...wissels].sort((a, b) => a.wisselCount - b.wisselCount || laatstUit(a.id) - laatstUit(b.id))
}

// Alleen een meetellende wissel krijgt een nieuw volgnummer; anders komt de speler groen het veld in.
export function stempelInkomers(oud: Player[], nieuw: Player[], tellen = true): Player[] {
  const volgende = Math.max(0, ...oud.map(s => s.inVolgorde ?? 0)) + 1
  return nieuw.map(s => {
    const voorheen = oud.find(o => o.id === s.id)
    const komtOpVeld = s.inVeld && (!voorheen?.inVeld || (!tellen && voorheen.isKeeper && !s.isKeeper))
    return komtOpVeld ? { ...s, inVolgorde: tellen ? volgende : 0 } : s
  })
}

// Alleen verplaatsen: posities ruilen zonder tellers of wisselgeschiedenis te wijzigen.
// Bij veld/bank neemt de inkomende speler de bestaande invalvolgorde over.
export function verplaatsSpelers(spelers: Player[], idA: string, idB: string): Player[] {
  const a = spelers.find(s => s.id === idA)
  const b = spelers.find(s => s.id === idB)
  if (!a || !b || idA === idB) return spelers
  const ruil = (s: Player, ander: Player): Player => ({
    ...s, positie: ander.positie, isKeeper: ander.isKeeper, inVeld: ander.inVeld,
    ...(!s.inVeld && ander.inVeld ? { inVolgorde: ander.inVolgorde ?? 0 } : {}),
  })
  return spelers.map(s => s.id === idA ? ruil(a, b) : s.id === idB ? ruil(b, a) : s)
}

export type VeldKleur = 'groen' | 'oranje' | 'rood'

// Op volgorde van invallen: de nieuwste groep invallers rood, de groep daarvoor oranje, de rest (ook de basis) groen.
// Spelers met hetzelfde invalnummer (groepswissel) vormen een groep en worden nooit gesplitst:
// een kleur krijgt hele groepen tot minstens perKleur spelers.
export function veldKleuren(veldspelers: Player[], perKleur = 2): Record<string, VeldKleur> {
  const nummers = [...new Set(veldspelers.map(s => s.inVolgorde ?? 0).filter(n => n > 0))].sort((a, b) => b - a)
  const kleurVan = new Map<number, VeldKleur>()
  let kleur: VeldKleur = 'rood'
  let aantal = 0
  for (const nr of nummers) {
    kleurVan.set(nr, kleur)
    aantal += veldspelers.filter(s => (s.inVolgorde ?? 0) === nr).length
    if (aantal >= perKleur) {
      if (kleur === 'oranje') break
      kleur = 'oranje'
      aantal = 0
    }
  }
  return Object.fromEntries(veldspelers.map(s => [s.id, kleurVan.get(s.inVolgorde ?? 0) ?? 'groen']))
}

export interface WisselPaar { uitId: string; inId: string }

// Meerdere wissels in één keer: elk geldig paar (veldspeler uit, bankspeler erin op diens plek).
// Keeper doet niet mee, een speler komt maar in één paar voor, ongeldige paren worden overgeslagen.
// Eén teller-update per uitgaande speler; de aanroeper stempelt alle inkomers met één invalnummer.
export function wisselGroep(spelers: Player[], paren: WisselPaar[], telt: boolean): { spelers: Player[]; paren: WisselPaar[] } {
  const gebruikt = new Set<string>()
  const geldig: WisselPaar[] = []
  for (const p of paren) {
    const uit = spelers.find(s => s.id === p.uitId)
    const erin = spelers.find(s => s.id === p.inId)
    if (!uit?.inVeld || uit.isKeeper || !erin?.meedoen || erin.inVeld || erin.isKeeper) continue
    if (gebruikt.has(uit.id) || gebruikt.has(erin.id)) continue
    gebruikt.add(uit.id); gebruikt.add(erin.id)
    geldig.push(p)
  }
  const nieuw = spelers.map(s => {
    const uit = geldig.find(p => p.uitId === s.id)
    if (uit) return { ...s, inVeld: false, wisselCount: s.wisselCount + (telt ? 1 : 0) }
    const erin = geldig.find(p => p.inId === s.id)
    if (erin) return { ...s, inVeld: true, positie: spelers.find(x => x.id === erin.uitId)!.positie }
    return s
  })
  return { spelers: nieuw, paren: geldig }
}

// Voorstel voor "Volgende n": bankspelers met de minste wissels (zoals de bank is gesorteerd) en veldspelers
// die het langst in het veld staan (basis eerst, dan op invalvolgorde), liefst uit dezelfde linie als de
// langst staande. rijen = de linies van de opstelling (voor naar achter). Null als er niet genoeg spelers zijn.
export function voorstelGroep(spelers: Player[], wisselingen: Wissel[], n: number, rijen: Position[][] = []): { uit: string[]; erin: string[] } | null {
  const bank = sorteerWissels(spelers.filter(s => !s.inVeld && s.meedoen && !s.isKeeper), wisselingen)
  const veld = spelers.filter(s => s.inVeld && !s.isKeeper)
  if (bank.length < n || veld.length < n) return null
  const sindsInvallen = (id: string) => wisselingen.map(w => w.inSpeler).lastIndexOf(id)
  const langst = [...veld].sort((a, b) => (a.inVolgorde ?? 0) - (b.inVolgorde ?? 0) || sindsInvallen(a.id) - sindsInvallen(b.id))
  const linie = (s: Player) => rijen.findIndex(r => r.includes(s.positie))
  const eerste = langst[0]
  const zelfde = langst.slice(1).filter(s => linie(s) === linie(eerste))
  const overig = langst.slice(1).filter(s => linie(s) !== linie(eerste))
  const uit = [eerste, ...zelfde, ...overig].slice(0, n).map(s => s.id)
  return { uit, erin: bank.slice(0, n).map(s => s.id) }
}

// Andere opstelling: wie op een bestaande positie staat blijft staan; spelers van weggevallen posities
// schuiven willekeurig naar nieuwe plekken; te veel -> bank, te weinig -> aanvullen met minste wissels
export function pasOpstellingAan(spelers: Player[], posities: Position[]): Player[] {
  const veld = spelers.filter(s => s.inVeld && !s.isKeeper)
  const blijvers = new Map<Position, Player>()
  veld.forEach(s => { if (posities.includes(s.positie) && !blijvers.has(s.positie)) blijvers.set(s.positie, s) })
  const vrij = posities.filter(p => !blijvers.has(p))
  const ontheemd = schud(veld.filter(s => blijvers.get(s.positie) !== s))
  const bank = spelers.filter(s => !s.inVeld && s.meedoen).sort((a, b) => a.wisselCount - b.wisselCount)
  const nieuw = new Map<string, Partial<Player>>()
  ontheemd.forEach((s, i) => nieuw.set(s.id, i < vrij.length ? { positie: vrij[i] } : { inVeld: false }))
  bank.slice(0, Math.max(0, vrij.length - ontheemd.length)).forEach((s, i) => {
    nieuw.set(s.id, { inVeld: true, positie: vrij[ontheemd.length + i] })
  })
  return spelers.map(s => nieuw.has(s.id) ? { ...s, ...nieuw.get(s.id) } : s)
}

// Spelersnamen zijn uniek binnen een team (hoofdletters en spaties tellen niet mee)
// Lijsten met spelers (Spelers, Voorkeur): op alfabet, hoofdletters maken niet uit
export const opAlfabet = <T extends { naam: string }>(lijst: T[]): T[] => [...lijst].sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { sensitivity: 'base' }))

export const naamSleutel = (naam: string) => naam.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nl')
export const naamBezet = (bestaand: string[], naam: string) => bestaand.some(b => naamSleutel(b) === naamSleutel(naam))

export function pasSpelvormAan(spelers: Player[], opstelling: OpstellingNaam): Player[] {
  const basis = heeftKeeper(spelvormVan(opstelling)) ? spelers : spelers.map(s => s.isKeeper ? { ...s, isKeeper: false, positie: 'CBM' as Position, inVeld: false } : s)
  return pasOpstellingAan(basis, veldPosities(opstelling))
}
