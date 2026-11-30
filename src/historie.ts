import { Club, GespeeldeWedstrijd, Player, ProgrammaItem } from './types'

export function vandaag(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Eerstvolgende wedstrijd in het programma die nog niet is gespeeld (afgesloten wedstrijd op die datum tegen die club)
export function volgendeProgrammaWedstrijd(programma: ProgrammaItem[], wedstrijden: GespeeldeWedstrijd[], vandaagStr: string): ProgrammaItem | undefined {
  // Op datum en daarbinnen op aanvang: bij zaal staat na de eerste wedstrijd van de dag de tweede klaar
  return [...programma]
    .sort((a, b) => a.datum.localeCompare(b.datum) || (a.spelen || '99:99').localeCompare(b.spelen || '99:99'))
    .find(p => p.soort === 'wedstrijd' && (p.tot || p.datum) >= vandaagStr
      && !(p.clubId && wedstrijden.some(w => w.datum === p.datum && w.clubId === p.clubId)))
}

// Komende, nog niet gespeelde programmawedstrijden op datum en aanvang (bladeren op het Dashboard)
export function komendeWedstrijden(programma: ProgrammaItem[], wedstrijden: GespeeldeWedstrijd[], vandaagStr: string): ProgrammaItem[] {
  return [...programma]
    .sort((a, b) => a.datum.localeCompare(b.datum) || (a.spelen || '99:99').localeCompare(b.spelen || '99:99'))
    .filter(p => p.soort === 'wedstrijd' && (p.tot || p.datum) >= vandaagStr
      && !(p.clubId && wedstrijden.some(w => w.datum === p.datum && w.clubId === p.clubId)))
}

export function datumTekst(datum: string): string {
  const d = new Date(`${datum}T12:00:00`)
  const metJaar = d.getFullYear() !== new Date().getFullYear()
  return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', ...(metJaar ? { year: 'numeric' } : {}) })
}

export type Uitslag = 'W' | 'G' | 'V'
export const uitslag = (w: GespeeldeWedstrijd): Uitslag => (w.wij > w.zij ? 'W' : w.wij < w.zij ? 'V' : 'G')

export interface Balans { gespeeld: number; W: number; G: number; V: number; voor: number; tegen: number }

export function balans(wedstrijden: GespeeldeWedstrijd[]): Balans {
  const b: Balans = { gespeeld: 0, W: 0, G: 0, V: 0, voor: 0, tegen: 0 }
  for (const w of wedstrijden) {
    b.gespeeld++
    if (w.scoreNietBijgehouden) continue
    b[uitslag(w)]++
    b.voor += w.wij
    b.tegen += w.zij
  }
  return b
}

// Nieuwste eerst; bij dezelfde datum de laatst opgeslagen bovenaan
export const sorteerWedstrijden = (wedstrijden: GespeeldeWedstrijd[]) =>
  [...wedstrijden].sort((a, b) => b.datum.localeCompare(a.datum) || b.opgeslagenOp - a.opgeslagenOp)

// Per speler-id, met de huidige naam als de speler nog bestaat. Onbekende scorers apart onderaan
export function topscorers(wedstrijden: GespeeldeWedstrijd[], spelers: Player[]): { id: string | null; naam: string; aantal: number }[] {
  const telling = new Map<string | null, { naam: string; aantal: number }>()
  for (const w of wedstrijden) {
    if (w.scoreNietBijgehouden) continue
    for (const d of w.doelpunten) {
      const huidig = telling.get(d.spelerId)
      if (huidig) huidig.aantal++
      else telling.set(d.spelerId, { naam: d.spelerId === null ? 'Onbekend' : d.naam, aantal: 1 })
    }
  }
  return [...telling.entries()]
    .map(([id, t]) => ({ id, naam: spelers.find(s => s.id === id)?.naam ?? t.naam, aantal: t.aantal }))
    .sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.aantal - a.aantal || a.naam.localeCompare(b.naam))
}

// Speeltijd over alle wedstrijden waarin die is bijgehouden: per speler seconden per linie (zie speeltijd.ts)
export function speeltijdSeizoen(wedstrijden: GespeeldeWedstrijd[], spelers: Player[]): { id: string; naam: string; wedstrijden: number; tijd: Record<'a' | 'm' | 'v' | 'k' | 'w', number> }[] {
  const per = new Map<string, { naam: string; wedstrijden: number; tijd: Record<'a' | 'm' | 'v' | 'k' | 'w', number> }>()
  for (const w of wedstrijden) {
    for (const sp of w.spelers) {
      if (!sp.tijd) continue
      const t = per.get(sp.id) ?? { naam: sp.naam, wedstrijden: 0, tijd: { a: 0, m: 0, v: 0, k: 0, w: 0 } }
      t.wedstrijden++
      for (const l of ['a', 'm', 'v', 'k', 'w'] as const) t.tijd[l] += sp.tijd[l] ?? 0
      per.set(sp.id, t)
    }
  }
  return [...per.entries()]
    .map(([id, t]) => ({ id, ...t, naam: spelers.find(s => s.id === id)?.naam ?? t.naam }))
    .sort((a, b) => a.naam.localeCompare(b.naam, 'nl', { sensitivity: 'base' }))
}

export const clubNaam = (w: GespeeldeWedstrijd, clubs: Club[]) => clubs.find(c => c.id === w.clubId)?.naam ?? w.tegenstander

// Alle bekende clubs (ook zonder wedstrijden) plus clubs die alleen nog in de historie staan
export function perTegenstander(wedstrijden: GespeeldeWedstrijd[], clubs: Club[]): { clubId: string; naam: string; bestaat: boolean; balans: Balans }[] {
  const ids = [...new Set([...clubs.map(c => c.id), ...wedstrijden.map(w => w.clubId)])]
  return ids
    .map(id => {
      const club = clubs.find(c => c.id === id)
      const tegen = wedstrijden.filter(w => w.clubId === id)
      return { clubId: id, naam: club?.naam ?? tegen[0].tegenstander, bestaat: !!club, balans: balans(tegen) }
    })
    .sort((a, b) => b.balans.gespeeld - a.balans.gespeeld || a.naam.localeCompare(b.naam))
}

// Keuzelijst: laatst gebruikt bovenaan, gefilterd op wat er getypt is
export function zoekClubs(clubs: Club[], zoek: string): Club[] {
  const z = zoek.trim().toLowerCase()
  return clubs.filter(c => c.naam.toLowerCase().includes(z)).sort((a, b) => b.laatstGebruikt - a.laatstGebruikt || a.naam.localeCompare(b.naam))
}

export const vindClub = (clubs: Club[], naam: string) => clubs.find(c => c.naam.trim().toLowerCase() === naam.trim().toLowerCase())

// Shoot-outs per speler-id over alle afgesloten wedstrijden plus de lopende
export function shootoutTelling(wedstrijden: GespeeldeWedstrijd[], lopend: { spelerId: string }[]): Map<string, number> {
  const telling = new Map<string, number>()
  for (const s of [...wedstrijden.flatMap(w => w.shootouts ?? []), ...lopend]) telling.set(s.spelerId, (telling.get(s.spelerId) ?? 0) + 1)
  return telling
}
