// Paren voor "Groep wisselen": paar k = (uit[k], erin[k]). Nummer = k + 1 en blijft vast:
// een plek vrijmaken verandert geen ander paar; de partner blijft als half paar staan.
import type { WisselPaar } from './opstelling'

export interface GroepKeuze { uit: (string | null)[]; erin: (string | null)[] }
export type Kant = 'uit' | 'erin'

export const leegKeuze = (): GroepKeuze => ({ uit: [], erin: [] })

const knip = (a: (string | null)[]) => { const r = [...a]; while (r.length && !r[r.length - 1]) r.pop(); return r }
const trim = (g: GroepKeuze): GroepKeuze => ({ uit: knip(g.uit), erin: knip(g.erin) })
const zet = (a: (string | null)[], k: number, id: string | null) => {
  const r = [...a]
  while (r.length < k) r.push(null)
  r[k] = id
  return r
}

// Indexen (0-based) van paren waar minstens één kant is ingevuld
export function parenNrs(g: GroepKeuze): number[] {
  const r: number[] = []
  for (let k = 0; k < Math.max(g.uit.length, g.erin.length); k++) if (g.uit[k] || g.erin[k]) r.push(k)
  return r
}

export const isLeeg = (g: GroepKeuze) => parenNrs(g).length === 0
export const gekozenIds = (g: GroepKeuze): string[] => [...g.uit, ...g.erin].filter((x): x is string => !!x)

// Nummer (1-based) van een gekozen speler, 0 als niet gekozen
export function nummerVan(g: GroepKeuze, id: string): number {
  const i = g.uit.indexOf(id)
  if (i >= 0) return i + 1
  const j = g.erin.indexOf(id)
  return j >= 0 ? j + 1 : 0
}

// Plek voor een nieuwe keuze aan deze kant: laagste paar met een open plek aan die kant (de partner wacht),
// anders het laagste ongebruikte nummer.
export function vrijePlek(g: GroepKeuze, kant: Kant): number {
  const a = g[kant], o = g[kant === 'uit' ? 'erin' : 'uit']
  const lengte = Math.max(a.length, o.length)
  for (let k = 0; k < lengte; k++) if (!a[k] && o[k]) return k
  for (let k = 0; k <= lengte; k++) if (!a[k] && !o[k]) return k
  return lengte
}

// Tik op een speler: al gekozen = weghalen (alleen die plek komt vrij), anders koppelen aan de vrije plek
export function tikSpeler(g: GroepKeuze, kant: Kant, id: string): GroepKeuze {
  const i = g[kant].indexOf(id)
  if (i >= 0) return trim({ ...g, [kant]: zet(g[kant], i, null) })
  return { ...g, [kant]: zet(g[kant], vrijePlek(g, kant), id) }
}

// ✕: haal het hele paar weg; andere paren houden hun nummer
export function haalPaarWeg(g: GroepKeuze, k: number): GroepKeuze {
  return trim({ uit: zet(g.uit, k, null), erin: zet(g.erin, k, null) })
}

// ⇅: ruil de invallers van twee paren
export function ruilInvallers(g: GroepKeuze, k: number, k2: number): GroepKeuze {
  const erin = [...g.erin]
  while (erin.length <= Math.max(k, k2)) erin.push(null)
  ;[erin[k], erin[k2]] = [erin[k2], erin[k]]
  return trim({ ...g, erin })
}

// ⇅ ruilt met het eerstvolgende paar met een invaller (null als dat er niet is of dit paar geen invaller heeft)
export function ruilPartner(g: GroepKeuze, k: number): number | null {
  if (!g.erin[k]) return null
  return parenNrs(g).find(q => q > k && !!g.erin[q]) ?? null
}

// "Volgende n": vul eerst open plekken, daarna nieuwe paren op de laagste vrije nummers tot n paren.
// De kandidaten staan op volgorde van voorkeur en bevatten niemand die al gekozen is.
export function vulParen(g: GroepKeuze, n: number, uitKand: string[], erinKand: string[]): GroepKeuze {
  const ups = [...uitKand], ens = [...erinKand]
  let r = g
  const open = (kant: Kant, kand: string[]) => {
    const o = kant === 'uit' ? 'erin' : 'uit'
    for (let k = 0; kand.length && k < Math.max(r.uit.length, r.erin.length); k++) {
      if (!r[kant][k] && r[o][k]) r = { ...r, [kant]: zet(r[kant], k, kand.shift()!) }
    }
  }
  open('uit', ups)
  open('erin', ens)
  while (parenNrs(r).length < n && ups.length && ens.length) {
    const k = vrijePlek(r, 'uit')
    r = { uit: zet(r.uit, k, ups.shift()!), erin: zet(r.erin, k, ens.shift()!) }
  }
  return trim(r)
}

// Alle paren compleet (en minstens één): dan zijn dit de paren om uit te voeren, in nummervolgorde
export function compleetParen(g: GroepKeuze): WisselPaar[] | null {
  const nrs = parenNrs(g)
  if (!nrs.length || nrs.some(k => !g.uit[k] || !g.erin[k])) return null
  return nrs.map(k => ({ uitId: g.uit[k]!, inId: g.erin[k]! }))
}

// Aantal ontbrekende kanten (voor de knoptekst)
export function ontbrekend(g: GroepKeuze): { veld: number; bank: number } {
  const nrs = parenNrs(g)
  return { veld: nrs.filter(k => !g.uit[k]).length, bank: nrs.filter(k => !g.erin[k]).length }
}
