# Plan: teamkeuze in Programma + wissels als groepje

Werkwijze: eerst analyse en oplossingen (stap 1), Juliaan keurt goed. Pas na "bouw" volgt stap 2.

## Stap 1 — Analyse en oplossingen (nu)

### Taak 1: analyse beide wensen
agent: Plan (Opus) — ontwerp, geen code wijzigen
uitvoer: `docs/ANALYSE-teamkeuze-groepswissels.md`
  > Lees `CLAUDE.md`, `docs/functionaliteit.md`, `src/screens/Programma.tsx`, `src/programmaBron.ts`, `src/zaaldag.ts`, `src/teamkeuze.ts`, `src/opstelling.ts`, `src/screens/Dashboard.tsx` en `public/ontwerpen/spelerwissels/`. Wijzig geen code.
  > Wens A: in Programma kiezen welk team/programma je ziet, bv. zaal of veld (een team kan een veld- én zaalteam bij hockey.nl hebben). Beschrijf hoe het nu werkt (koppeling team/poule, zaal-herkenning z-prefix), wat er mist en 2-3 oplossingen met voor- en nadelen. Let op: Op het veld zetten, Deze wedstrijd en de spelvorm (veld/zaal) moeten blijven kloppen.
  > Wens B: wissels als groepje laten gebeuren (bv. 2-3 spelers tegelijk eruit/erin, zoals bij zaal of linie-wissels). Beschrijf de huidige wissellogica (teller, invalvolgnummer, kleuren, wisselkaartje, Undo, live-sync) en geef 3-4 oplossingen, bv. vaste wisselgroepjes per linie, meerdere spelers selecteren en in één keer wisselen, een voorstel "volgende groep" op basis van minste wissels. Per oplossing: hoe het werkt op de telefoon, invloed op tellers/kleuren/Undo/live, en moeite (klein/middel/groot).
  > Sluit af met een advies per wens en een korte lijst bouwtaken (bestanden, tests). Schrijf in eenvoudig Nederlands, kort, voor iemand met dyslexie.

**Daarna: Juliaan kiest per wens een oplossing.**

## Stap 2 — Bouw (pas na "bouw")

Agentkeuze: zo licht als kan, een zware agent is duur. Opus alleen voor ontwerp/analyse; bouwen met Sonnet; mechanisch werk (docs, tekst) met Haiku.

### Taak 2: teamkeuze in Programma
agent: general-purpose (Sonnet)
  > Bouw de gekozen oplossing voor wens A (zie 'Keuze Juliaan (wens A)': teamkeuze uit Mijn teams) uit `docs/ANALYSE-teamkeuze-groepswissels.md`. Volg de werkwijze in `CLAUDE.md` (typecheck, build test, browsercheck via vite preview, `python3 server/tests/regressie.py` = REGRESSIE_OK). Werk `CLAUDE.md` en `docs/functionaliteit.md` bij. Commit en push naar `test`, controleer de deploy.

### Taak 3: wissels als groepje
agent: general-purpose (Sonnet)
  > Bouw de gekozen oplossing voor wens B uit `docs/ANALYSE-teamkeuze-groepswissels.md`. Logica in `src/opstelling.ts` met unit-tests (esbuild-script zoals in `CLAUDE.md`). Tellers, kleuren, wisselkaartje, Undo en live-sync moeten blijven kloppen. Zelfde controle, docs-update en push naar `test` als taak 2.

Taak 2 en 3 na elkaar (zelfde branch), niet tegelijk.

## Ronde 2 — groepswissel zonder limiet, paren zichtbaar

Wens: geen maximum (nu 2-3) bij Groep, en meteen zien wie met wie wisselt, met de mogelijkheid paren aan te passen vóór uitvoeren.

### Taak 4: ontwerp + mockup (stap 1, nu)
agent: general-purpose (Sonnet) — klein UI-ontwerp, Opus niet nodig
uitvoer: sectie "Ronde 2" in `docs/ANALYSE-teamkeuze-groepswissels.md` + mockup `~/projects/juuul.github.io/mocks/hockey/groepswissel-paren.html`
  > Lees de huidige Groep-stand in `src/screens/Dashboard.tsx`, `Dashboard.css`, `src/opstelling.ts` (`wisselGroep`, `voorstelGroep`). Bedenk 2-3 manieren om bij een groepswissel zonder limiet direct te tonen wie met wie wisselt en paren te ruilen (bv. lijnen/pijlen op het veld, gelijk gekleurde/genummerde badges, een parenlijst "Uit → In" met tik-om-te-ruilen). Per optie: werking op 360×640, voor/nadelen, moeite. Advies. Maak één klikbare mockup met de opties naast elkaar (fictieve namen, CSS-variabelen licht/donker, min 22px tekst, 60px aanraakdoelen, `<meta name="robots" content="noindex">`, geen IP's/persoonsgegevens). Commit+push de mockup in juuul.github.io (branch main). Geen appcode wijzigen.

### Taak 4b: uitgewerkte mockup van de keuze
agent: general-purpose (Sonnet)
uitvoer: `~/projects/juuul.github.io/mocks/hockey/groepswissel-keuze.html`
  > Werk de keuze (limiet weg + parenlijst Uit → In met ruilknop + paarkleur op het veld) uit als realistische mockup van het hele Dashboard op 360×640, plus eventueel één extra goede variant als tweede tab.

### Taak 5: bouw gekozen optie (pas na "bouw")
agent: general-purpose (Sonnet)
  > Bouw de gekozen optie uit "Ronde 2". Zelfde werkwijze als taak 3 (tests, browsercheck, regressie, docs, push naar test). Geen poort 8799/8800/8765 gebruiken, niets laten draaien.
