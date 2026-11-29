import assert from 'node:assert/strict'
import { eigenHal, opDatumEnTijd, perDag, plaats, postcode, taakItem } from '../../src/zaaldag'
import { wieDoetWatTekst } from '../../src/components/WieDoetWat'
import { volgendeProgrammaWedstrijd } from '../../src/historie'
import { autoPlekken } from '../../src/rijden'
import type { ProgrammaItem } from '../../src/types'

// Fictieve zaaldag: twee wedstrijden in dezelfde hal, één "thuis" en één "uit" volgens de bron
const item = (id: string, datum: string, spelen: string, thuis: boolean, clubId: string, locatieAdres = 'Voorbeeldstraat 1, 1234 AB Voorbeeld'): ProgrammaItem => ({
  id, datum, tot: '', soort: 'wedstrijd', clubId, tegenstander: 'Tegenstander ' + id, thuis, locatieAdres,
  verzamelen: '', spelen, fruit: '', begeleider1: '', begeleider2: '', notitie: '',
})
const eigen = postcode('Clubweg 1, 9999 ZZ, Eigenstad')
assert.equal(eigen, '9999ZZ')
const a = item('a', '2099-12-05', '10:10', true, 'c1')
const b = item('b', '2099-12-05', '09:30', false, 'c2')
const c = item('c', '2099-12-12', '12:00', true, 'c3', 'Clubweg 1, 9999ZZ Eigenstad')
const lijst = [a, b, c].sort(opDatumEnTijd)
assert.deepEqual(lijst.map(p => p.id), ['b', 'a', 'c'], 'Binnen de dag op aanvang')
assert.deepEqual(perDag(lijst).map(d => d.map(p => p.id)), [['b', 'a'], ['c']], 'Wedstrijden van één dag samen')
const vrij: ProgrammaItem = { ...item('v', '2099-12-05', '', false, ''), soort: 'vrij' }
assert.equal(perDag([b, a, vrij]).length, 2, 'Een vrije dag hoort niet bij de wedstrijden')

// Elders spelen: rijden nodig, ook bij een "thuis"-wedstrijd; in de eigen hal niet, ook niet bij "uit"
assert.equal(eigenHal(a, eigen), false)
assert.equal(autoPlekken(taakItem(a, eigen), 8).length, 2)
assert.equal(eigenHal({ ...b, locatieAdres: c.locatieAdres }, eigen), true)
assert.equal(autoPlekken(taakItem({ ...b, locatieAdres: c.locatieAdres }, eigen), 8).length, 0)
// Onbekende hal of clubadres: thuis/uit uit de bron blijft gelden
assert.equal(taakItem({ ...b, locatieAdres: '' }, eigen).thuis, false)
assert.equal(taakItem(a, '').thuis, true)

// Na de eerste wedstrijd van de dag staat de tweede klaar, niet een latere dag
const gespeeld = [{ id: 'w1', datum: '2099-12-05', clubId: 'c2', tegenstander: '', thuis: false, wij: 1, zij: 0, doelpunten: [], spelers: [], opstelling: 'zaal-2-1-2', opgeslagenOp: 0 }] as never
assert.equal(volgendeProgrammaWedstrijd([c, a, b], [], '2099-12-05')?.id, 'b')
assert.equal(volgendeProgrammaWedstrijd([c, a, b], gespeeld, '2099-12-05')?.id, 'a')
// Plaats voor het overzicht
assert.equal(plaats('Halweg 27, 3958KA Voorbeeldstad'), 'Voorbeeldstad')
assert.equal(plaats('Parallelweg 1, 4133NH Voorbeeldstad ut'), 'Voorbeeldstad')
assert.equal(plaats('Clubweg 1, 9999ZZ, Eigenstad'), 'Eigenstad')
assert.equal(plaats(''), '')
const tekst = wieDoetWatTekst('Voorbeeldteam', [{ id: 'x', datum: 'za 5 dec', waar: 'Voorbeeldstad', verzamelen: '08:25', begeleiding: 'ouder Tara', fruit: 'Tess', rijden: '2 chauffeurs nog te bepalen' }])
assert.ok(tekst.includes('za 5 dec · Voorbeeldstad · verzamelen 08:25') && tekst.includes('Fruit: Tess') && tekst.includes('Rijden:'))
assert.ok(!tekst.includes('Tegenstander'), 'Geen losse wedstrijden in het overzicht')
console.log('ZAALDAG_OK')
