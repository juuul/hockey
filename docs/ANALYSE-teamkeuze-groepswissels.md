# Analyse: teamkeuze in Programma en wissels als groepje

Dit is stap 1 uit `docs/PLAN-teamkeuze-groepswissels.md`. Er is nog geen code veranderd.
Juliaan kiest per wens één oplossing. Daarna volgt pas de bouw.

---

## Wens A: in Programma kiezen tussen zaal en veld

### Hoe het nu werkt
- Een eigen team in de app heet een **omgeving** (collectie `teams`).
- Elke omgeving hangt aan **precies één** officieel team (`teams.officieelTeam` → `catalogus_teams`), met `spelvorm` Veld of Zaal.
- De server vult het programma alleen met wedstrijden van díe ene ploeg (`synchroniseer` in `server/pb_hooks/catalogus.js`).
- Veld en zaal zijn dus **twee aparte omgevingen**, elk met eigen spelers, programma, live stand en historie.
- Wisselen kan alleen via Instellingen → Mijn teams (`kiesTeam` in `src/context/AccountContext.tsx`). De app bouwt dan alles opnieuw op (`key={actiefTeamId}` in `src/App.tsx`).
- Zaal herkennen: `officieelTeam.spelvorm === 'Zaal'` of de z-prefix (zMO10). `server/pb_hooks/zaalspelers.js` vindt al het bijpassende veldteam: zelfde club, seizoen en naam zonder z.
- "Op het veld zetten" en de spelvorm volgen de omgeving die open staat.

### Wat er mist
- In Programma zie je niet dat er ook een zaal- of veldteam is.
- Wisselen via Instellingen is omslachtig langs het veld.
- Wie alleen een veldomgeving heeft, ziet de zaalwedstrijden niet.

### Optie A1: knop "Veld | Zaal" in Programma die van omgeving wisselt
- Kleine schakelaar bovenaan Programma, alleen als je toegang hebt tot de **zusteromgeving**.
- Tikken roept `kiesTeam(zusterId)` aan. Je blijft op Programma.
- Voordelen: Op het veld zetten, Deze wedstrijd en spelvorm blijven vanzelf kloppen. Geen serverwijziging. Live, Undo en historie blijven gescheiden.
- Nadelen: het hele team wisselt (ook Wedstrijd en Spelers). Je moet lid zijn van beide. Ouders met alleen het veldteam zien de knop niet.
- Moeite: **klein**.

### Optie A2: A1 + alleen kijken naar het andere programma
- Geen zusteromgeving? Dan toont Programma de openbare wedstrijden van het andere team, alleen te lezen. Met knop "Zaalteam starten" (bestaande spelersovername).
- Voordelen: iedereen ziet beide programma's.
- Nadelen: twee soorten kaarten, kan verwarren. Geen taken op alleen-lezen kaarten.
- Moeite: **middel**.

### Optie A3: één omgeving met twee officiële teams
- Tweede koppeling (`officieelZaalTeam`), programma met filter Veld/Zaal.
- Voordelen: één spelerslijst, één groep ouders.
- Nadelen: migratie en sync aanpassen, spelvorm per wedstrijd omzetten, speelduur/taken/historie raken in de war, bestaande zaalomgevingen samenvoegen. Grote kans op fouten.
- Moeite: **groot**.

### Advies wens A
Kies **A1**: klein en veilig. A2 kan later.

### Keuze Juliaan (wens A)
A1, maar breder: de keuze in Programma toont **al je teams uit Mijn teams** (de lijst waar je lid van bent), niet alleen het zaal-/veldteam.
Zo wissel je ook naar het team van een ander kind. Staat er geen zaalteam in je lijst, dan kun je daar niet heen.
Bouwtaak 1 wordt dus: de teamlijst uit `AccountContext` tonen (met veld/zaal en Actief), geen `zusterTeam()` nodig. Eén team in de lijst = geen keuze tonen.

### Bouwtaken A1
1. `zusterTeam(teams, actief)` in `src/teamkeuze.ts` (regel als `zaalspelers.js`; `naam` toevoegen aan expand-type in `src/server.ts`).
2. Schakelaar bovenaan `src/screens/Programma.tsx` + `Programma.css`, met `aria-pressed`.
3. Na wisselen blijft Programma open (tabblad staat al in `sessionStorage`; controleren).
4. Tests: `server/tests/teamkeuze.ts` (zuster, geen zuster, twee kandidaten = geen knop, ander seizoen), browsercheck met twee fictieve omgevingen, regressie.
5. Docs: `CLAUDE.md` en `docs/functionaliteit.md`.

---

## Wens B: wissels als groepje (2 of 3 spelers tegelijk)

### Hoe het nu werkt
- **Eén wissel per keer**: tik speler, tik bestemming (`tik` in `src/screens/Dashboard.tsx`) → `wissel(uitId, inId, positie)` in `src/context/HockeyContext.tsx`.
- **Teller**: uitgaande speler +1, alleen als de klok loopt.
- **Invalvolgnummer**: `stempelInkomers` (`src/opstelling.ts`) geeft één nummer per spelersupdate. Drie spelers in één update krijgen dus hetzelfde nummer.
- **Kleuren**: `veldKleuren`: laatste 2 rood, 2 oranje, rest groen. Bij gelijke nummers is de volgorde nu toevallig.
- **Wisselkaartje**: per invaller, uit `wisselingen[].klok`.
- **Undo**: één `remember()` per actie. **Live**: hele stand gaat naar andere toestellen.
- **Speeltijd** volgt vanzelf uit de opstelling.

### Wat altijd moet gelden (elke optie)
- Nieuwe functie `wisselGroep(paren)`: één `remember()` (= **één Undo**), één spelersupdate (= **één volgnummer**), per paar een regel in `wisselingen` met dezelfde klok (eigen kaartje per invaller).
- Stilstaande klok: wel wisselen, teller en kleur gelijk (zoals nu).
- Keeper doet niet mee. Ongeldig paar wordt overgeslagen.
- **Kleur**: knip een groepje nooit in tweeën. Rood = nieuwste groep(en) tot minstens 2 spelers (1 bij 6-tal), oranje = de groep(en) daarvoor.

### Optie B1: meerdere spelers kiezen, dan in één keer wisselen
- Derde stand naast het wisselicoon: **Groep**. Tik 2-3 veldspelers (ring met 1, 2, 3), dan evenveel bankspelers. Balk onderin: "Wissel 3 ↔ 3", één tik.
- Voordelen: vrij, voor elk groepje, niets instellen.
- Nadelen: extra stap; evenveel spelers kiezen.
- Moeite: **middel**.

### Optie B2: voorstel "volgende groep"
- Knop "Volgende 2" of "Volgende 3": de app kiest bankspelers met minste wissels en veldspelers die het langst staan (liefst zelfde linie). Voorstel licht op, één tik voert uit, je kunt eerst nog een speler vervangen.
- Voordelen: snelst langs het veld, eerlijke beurten.
- Nadelen: past niet altijd bij wat de coach wil; groepsgrootte instellen (per telefoon).
- Moeite: **middel**, bovenop B1 **klein**.

### Optie B3: vaste wisselgroepjes per linie
- Bij Spelers groepjes maken ("Aanval A", "Aanval B"); op het Dashboard "Aanval A erin".
- Voordelen: past bij linie- en zaalwissels; één tik in de wedstrijd.
- Nadelen: vooraf instellen, breekt bij afwezigheid of andere opstelling, serverwijziging nodig.
- Moeite: **groot**.

### Optie B4: snelle losse wissels samen tellen
- Wissels binnen 10 seconden tellen als één groep (één nummer, één Undo).
- Nadelen: onzichtbaar, lastig met live-sync, Undo onduidelijk. **Niet aangeraden.**

### Advies wens B
Begin met **B1**, voeg daarna **B2** toe als knop die de keuze alvast invult. B3 kan later.

### Bouwtaken B1 (+B2)
1. `src/opstelling.ts`: `wisselGroep(spelers, paren, telt)`, `veldKleuren` groepsbewust, voor B2 `voorstelGroep(spelers, wisselingen, n)`.
2. `src/context/HockeyContext.tsx`: actie `wisselGroep` (één `remember()`, één `setSpelers`, N regels in `wisselingen`).
3. `src/screens/Dashboard.tsx` + `Dashboard.css`: stand Groep, genummerde selectie, balk "Wissel n ↔ n". Telefoonterug annuleert, sync maakt selectie ongeldig.
4. Tests: `server/tests/wisselkleuren.ts` uitbreiden, nieuw `server/tests/groepswissel.ts` (teller, één nummer, kleuren, stilstaande klok, keeper, ongeldig paar, Undo), UI-check zoals `wissel-direct.cjs`, regressie.
5. Docs: `CLAUDE.md` en `docs/functionaliteit.md`.

### Keuze Juliaan (wens B)
B1 + B2: zelf 2-3 spelers kiezen en in één tik wisselen, plus knop "Volgende 2/3" die de keuze alvast invult.

---

## Ronde 2: groepswissel zonder limiet, paren zichtbaar

Wens: geen maximum bij Groep (nu 3) en meteen zien wie met wie wisselt. Paren aanpassen kan dan vóór uitvoeren.
Mockup: https://juliaan.eu/mocks/hockey/groepswissel-paren.html

### Hoe het nu werkt
- Stand Groep: tik veldspelers en bankspelers. Elke gekozen speler krijgt een genummerde ring.
- Nummer = paar, in volgorde van tikken. Veldspeler 1 wisselt met bankspeler 1.
- Maximum is `MAX_GROEP = 3` in `Dashboard.tsx`. Een vierde tik vervangt de laatste.
- "Volgende 2/3" vult een voorstel in (`voorstelGroep`).
- Paren aanpassen kan nu alleen door spelers weg te tikken en opnieuw te kiezen.
- `wisselGroep` kan al elk aantal paren aan. De limiet zit alleen in de knoppen.

### Eerst: de limiet weg (geldt voor alle opties)
- `MAX_GROEP` weg. "Volgende" wordt "Volgende 2/3/4" of een teller (+/−).
- Tik op een gekozen speler haalt hem weg (nu vervangt een vierde de laatste).
- Moeite: **klein**.

### Optie A: parenlijst "Uit → In" onder het veld
- Per paar één rij van 60px: "② Nina → Sophie". Knop ⇅ ruilt de invallers van twee rijen.
- Op 360×640: veld blijft zichtbaar, lijst eronder. Bij 6+ paren scrollen.
- Voordelen: exact te lezen, ruilen met één tik, geen gokwerk met kleuren.
- Nadelen: kost schermhoogte; je kijkt heen en weer tussen veld en lijst.
- Moeite: **middel**.

### Optie B: eigen kleur en nummer per paar
- Zelfde ringen als nu, maar elk paar krijgt ook een eigen kleur. Daaronder chips "Nina ↔ Sophie".
- Ruilen: tik een gekozen banktegel (geel), dan een tweede.
- Op 360×640: past, geen extra hoogte behalve de chips.
- Voordelen: dichtst bij de huidige app, weinig werk.
- Nadelen: veel paren = veel kleuren, lastig te onderscheiden; ruilen is niet te raden.
- Moeite: **klein tot middel**.

### Optie C: lijnen tussen veld en bank
- Lijnen verbinden veldspeler en bankspeler op een compact bord (veld links, bank rechts).
- Ruilen: tik twee gekozen banktegels.
- Op 360×640: werkt tot ongeveer 4 paren; daarna warboel van lijnen.
- Voordelen: in één oogopslag duidelijk.
- Nadelen: zonder limiet onleesbaar; eigen bord naast het echte veld; meeste werk.
- Moeite: **groot**.

### Advies
Kies **A** (parenlijst). Dit is de enige optie die bij veel paren leesbaar blijft.
Voeg uit B alleen de paarkleur toe aan de ringen op het veld; dat is goedkoop en helpt.
C niet doen.

### Bouwtaken (na keuze)
1. Limiet weg in `Dashboard.tsx`; "Volgende n" met kiesbare n.
2. Parenlijst + ⇅ onder het veld, `Dashboard.css`; telefoonterug en sync blijven zoals nu.
3. Tests `server/tests/groepswissel.ts` (5+ paren, ruilen, Undo), browsercheck, docs, regressie.

### Keuze Juliaan (ronde 2)
Limiet weg + optie A (parenlijst "Uit → In" met ruilknop) + paarkleur op de ringen op het veld.
- Paren blijven vast: bij deselecteren verandert geen ander paar van nummer of kleur; alleen die plek komt vrij en de partner wacht op een nieuwe koppeling.
- Een nieuwe keuze koppelt aan het laagste vrije nummer: eerst een paar met een open plek aan die kant (laagste nummer), anders een nieuw paar met het laagste ongebruikte nummer. Geldt ook voor ✕, ⇅ en "Volgende n"; "Wissel n ↔ n" pas als alle paren compleet zijn.
Definitief: alleen tab A (Lijst) uit `mocks/hockey/groepswissel-keuze.html`, geen rij-kiezer (B). Na test ook live.
Aanpassing: "Volgende n" (met − / +) en de lijst Uit → In zijn weg. Je tikt zelf de paren; kleur + nummer op de spelers blijven, daarna Wissel. Direct live.
