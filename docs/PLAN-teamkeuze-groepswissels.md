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
