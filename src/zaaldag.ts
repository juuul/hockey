import type { ProgrammaItem } from './types'

// Zaal: alle wedstrijden van één dag worden in dezelfde hal gespeeld. Thuis/uit zegt alleen wie als
// eerste team op het programma staat, niet waar je speelt. Taken (fruit, begeleiding, rijden) horen bij de dag.

export const postcode = (adres?: string) => (adres || '').replace(/\s/g, '').match(/\d{4}[A-Z]{2}/i)?.[0].toUpperCase() ?? ''

// Eigen hal als de postcode van de hal gelijk is aan die van de eigen club; onbekend → null
export function eigenHal(p: Pick<ProgrammaItem, 'locatieAdres'>, clubPostcode: string): boolean | null {
  const hal = postcode(p.locatieAdres)
  return hal && clubPostcode ? hal === clubPostcode : null
}

// Voor taken telt bij zaal de hal: rijden en uit-begeleiding als je niet in de eigen hal speelt.
// Zonder bekende hal blijft thuis/uit uit de bron gelden.
export const taakItem = <T extends Pick<ProgrammaItem, 'thuis' | 'locatieAdres'>>(p: T, clubPostcode: string): T => {
  const eigen = eigenHal(p, clubPostcode)
  return eigen === null ? p : { ...p, thuis: eigen }
}

// Opeenvolgende wedstrijden op dezelfde datum samen; vrije dagen en perioden los
export function perDag(lijst: ProgrammaItem[]): ProgrammaItem[][] {
  const uit: ProgrammaItem[][] = []
  for (const p of lijst) {
    const vorige = uit[uit.length - 1]
    if (vorige && p.soort === 'wedstrijd' && !p.tot && vorige[0].soort === 'wedstrijd' && !vorige[0].tot && vorige[0].datum === p.datum) vorige.push(p)
    else uit.push([p])
  }
  return uit
}

// Programma op datum en daarbinnen op aanvang (onbekende aanvang achteraan)
export const opDatumEnTijd = (a: ProgrammaItem, b: ProgrammaItem) =>
  a.datum.localeCompare(b.datum) || (a.spelen || '99:99').localeCompare(b.spelen || '99:99')

// Plaatsnaam uit een adres ('Allemanswaard 27, 3958KA Amerongen' → 'Amerongen'); zonder postcode het laatste deel
export function plaats(adres?: string): string {
  const tekst = (adres || '').trim()
  const na = tekst.match(/\d{4}\s?[A-Z]{2}[,\s]+(.+)$/i)?.[1] ?? tekst.split(',').pop() ?? ''
  // Losse provincieafkorting achteraan weglaten ('Vianen ut')
  return na.replace(/\s+[a-z]{2}$/, '').trim()
}
