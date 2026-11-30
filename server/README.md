# Hockey-server

## Gezamenlijke feedback

Contactaanvragen staan in dezelfde opslag als feedback, met categorie `contact`. Migratie `1790400032_feedback_contact.js` breidt uitsluitend de appkeuze uit. De server vereist naam en e-mailadres voor contactaanvragen. Afzender, ontvanger en rechten blijven gelijk; de mail krijgt een apart onderwerp.

Migratie `1790400031_feedback.js` maakt de vergrendelde collecties `feedback`, `feedback_mail` en `feedback_limieten`. Routes onder `/api/feedback` controleren validatie, limieten en eigenaarrechten. De productie-eigenaar is uitsluitend `FEEDBACK_ADMIN_ID` plus `superadmin`. Wijzig nooit `SMTP_*` voor deze functie: feedback gebruikt `FEEDBACK_SMTP_HOST`, `FEEDBACK_SMTP_PORT=465`, `FEEDBACK_SMTP_USER`, `FEEDBACK_SMTP_PASS`, `FEEDBACK_MAIL_FROM`, `FEEDBACK_MAIL_TO`, `FEEDBACK_IMAP_HOST`, `FEEDBACK_IMAP_PORT=993` en optioneel `FEEDBACK_IMAP_SENT_FOLDER`. `FEEDBACK_RATE_KEY` is een afzonderlijke willekeurige privésleutel. Alles staat uitsluitend in `server/.env`. Test gebruikt altijd Mailpit, zonder productie-instellingen.

`FEEDBACK_MAIL_PAUSED=1` pauzeert de feedbackcron. Anders worden elke minuut maximaal drie taken verwerkt; fouten wachten een uur op de volgende poging. Tijdelijke payloads en archiefkopieën staan onder `pb_data/feedback-mail` en `pb_data/feedback-verzonden`, met bestandsrechten 600 en maprechten 700. De bestaande IMAP-werker wordt hergebruikt met aparte mailboxinstellingen. Productie krijgt nieuwe instellingen na `docker compose up -d --build`, na expliciet liveakkoord en een gecontroleerde SQLite-back-up. Backend en publieke pagina's horen samen live te gaan.

Controle zonder netwerk: `python3 server/tests/feedback-mail.py`. API-controle: een NIEUWE geïsoleerde datamap en het testimage gebruiken, met hooks inclusief `tests/feedback.pb.js`, `HOCKEY_ENV=test`, `FEEDBACK_MAIL_PAUSED=1`, `FEEDBACK_ADMIN_ID=feedbackowner01` en het testnetwerk met Mailpit. Eerst `pocketbase migrate up`, daarna `pocketbase test-feedback-fixture`. Start alleen die fixture op localhost 8099 als `hockey-feedback-qa`; `node server/tests/feedback.mjs` controleert rechten, eigenaar, validatie, limieten, dubbele verzoeken, filters, afhandelen, verwijderen en testmail. `test-feedback-reset` is alleen voor deze fictieve eigenaar. Nooit testhooks op de gewone test-/productieserver laden.

## Kopieën in Verzonden

Feedbackvoorbeeld publiceren: vanuit de hockeyrepo `python3 server/scripts/feedback-preview.py` uitvoeren. Dit kopieert uitsluitend acht expliciet toegestane publieke bestanden uit `../juuul.github.io` naar de genegeerde map `server/feedback-preview`, die alleen de testcontainer read-only mount. De test-only route `/api/feedback/voorbeeld/` biedt de pagina's aan via de bestaande `/test/api`-proxy. De formulier- en beheerclients herkennen het previewpad en kiezen altijd de testbackend. Voorbeeldstartpagina: `https://serverbot.taild1b3c5.ts.net/test/api/feedback/voorbeeld/`. Geen Git-bestanden, privéconfiguratie of testfixtures worden aangeboden. Gebruik de URL met afsluitende slash: de standaard index.html-redirect kent de externe proxyprefix niet.

Productiecompose schakelt archivering in met `IMAP_SENT_ENABLED=1` en `IMAP_SENT_FOLDER=Sent`. De hook zet na een geslaagde verzending een kopie in `pb_data/mail-verzonden/`. Een lokale werker verwerkt die elke minuut via IMAPS (TLS-certificaatcontrole, standaard poort 993). `IMAP_HOST`, `IMAP_USER` en `IMAP_PASS` vallen terug op de bestaande SMTP-waarden. Er komen geen credentials in de frontend of wachtrij. `IMAP_SENT_FOLDER` kan de map expliciet kiezen; anders wordt de SPECIAL-USE Sent-map gezocht, met `Sent` als terugval. De map moet al bestaan.

De wachtrij bevat volledige mailinhoud, inclusief eventuele resetlinks: maprechten 700, bestandsrechten 600, geen publieke route. Na bevestigde opslag wordt het wachtrijbestand verwijderd. Bij IMAP-uitval blijven kopieën wachten; de oorspronkelijke SMTP-mail wordt nooit opnieuw verstuurd. Een stabiele archief-Message-ID voorkomt dubbele kopieën bij herpogingen. De kopie bewaart afzender, ontvangers, onderwerp en tekst/HTML; de huidige app-mails hebben geen bijlagen. Wachtrijschrijffouten en IMAP-storingen worden zonder mailinhoud gelogd. Een storing bij het klaarzetten na SMTP kan niet automatisch worden hersteld.

Test kan met fictieve mails de wachtrij vullen, maar de werker maakt bij `HOCKEY_ENV=test` nooit verbinding met echte IMAP. Controle: `python3 server/tests/mail-verzonden.py`; hooks ook met `node --check` controleren. Productie bijwerken vereist een afzonderlijke productiedeploy; SMTP-gegevens en encryptiesleutel blijven intact. Dit archiveert alleen nieuwe mails vanaf activering. De losse diagnostische `server/testmail.py` valt buiten de PocketBase-hook.

Productie en test hebben ieder een eigen PocketBase-proces, database, accounts en mailbox. Frontendopslag is eveneens gescheiden. Nooit de testdatabase over productie kopiëren.

## Test starten en bijwerken

### Fictief MO11-1-voorbeeld

`scripts/testteam-voorbeeld.py --database <bron-db> --bronteam <id> --doelteam <test-id> --output <nieuw-bestand>` opent de bron read-only en exporteert uitsluitend gesaneerde testdata. Geen spelersnamen/contacten/gebruikers/vrije teksten of privéadressen worden gelezen. De bronvolgorde van datums en taken wordt gekoppeld aan T-voornamen met nieuwe id’s. Alle datums schuiven standaard met hele weken mee, zodat de middelste wedstrijd in de huidige week valt (helft verleden, helft toekomst; met `--niet-verschuiven` blijven ze zoals in de bron). Opnieuw exporteren en importeren rolt ze weer door. Het gegenereerde JSON-bestand hoort buiten git.

`scripts/testteam-voorbeeld.pb.js` mag alleen als aparte lokale CLI-hook worden geladen (`--hooksDir`), met `HOCKEY_ENV=test`. De opdracht `testteam-voorbeeld <gesaneerd-bestand>` controleert het doelteam (alleen een testteam gekoppeld aan SCHC MO11-1 veld 46179 of zaal 47853), vervangt binnen één transactie uitsluitend diens spelers, clubs, programma, historie en live stand, en behoudt het team en de leden/rechten. Nooit op productie mounten of als publieke API aanbieden. Eerst de testdatabase back-uppen en de import op een geïsoleerde kopie controleren. Na de import verschijnen records via de gewone gegevenssync; voor nieuwe frontendcode controleert het verversgebaar ook de gepubliceerde assetversie.

Migratie `1790400029_rijden.js` voegt alleen het privé JSON-veld `programma.rijders` toe, onder de bestaande teamrechten. Geen bestaande taak- of teaminstellingen worden overschreven. Test: `tests/rijden.ts` bundelen; `tests/rijden.pb.js` uitsluitend als extra CLI-hook op een nieuwe geïsoleerde database mounten, `test-rijden-fixture` draaien en de server op localhost 8099 starten voor `node server/tests/rijden.mjs`. Beheer kan wijzigen, kijkers alleen lezen en anderen niets. Nooit de fixture op gewone test-/productiedata draaien.

Vanuit de projectmap:

```sh
mkdir -p server/pb_test_data
# De datamap moet schrijfbaar zijn voor containergebruiker 1000.
docker compose -p hockey-test -f server/docker-compose.test.yml up -d --build
```

Test luistert op localhost 8091; Mailpit op localhost 8092. `HOCKEY_ENV=test` gebruikt uitsluitend Mailpit, zonder productiesleutels of SMTP-inlog. Uitnodigings- en resetlinks wijzen naar de testapp. De testfrontend kiest automatisch `https://serverbot.taild1b3c5.ts.net/test`; `VITE_SERVER` kan dit overschrijven voor lokale ontwikkeling.

Funnel heeft twee onafhankelijke API-routes: `/api` naar localhost 8090/api, `/test/api` naar localhost 8091/api. Beheerinterfaces en Mailpit blijven uitsluitend lokaal of in het tailnet. Als je bestaande serverinstellingen wijzigt, controleer dat de productieroute blijft staan.

```sh
tailscale funnel --bg --set-path=/test/api http://127.0.0.1:8091/api
```

Een nieuwe testdatabase bevat geen echte gebruikers. Testmails lees je in Mailpit (lokaal http://127.0.0.1:8092/ of binnen het tailnet https://serverbot.taild1b3c5.ts.net:8444/); ze komen niet in je gewone inbox. Oude testopslag die van productie kwam wordt bij eerste openen van deze versie gewist.

## Openbare catalogus

Alle aan een officieel team gekoppelde privéomgevingen zijn vindbaar via `/api/hockey/catalogus/team/{id}/omgevingen`, ook als een oud record vindbaar=false heeft. Die oude vlag heeft geen effect meer. De publieke respons blijft beperkt tot id, naam en omgevingsnaam. Aanvragen voor een gekoppelde groep blijven nieuw tot een beheerder goedkeurt; vindbaarheid wijzigt geen leden, rollen of privégegevens. Ongekoppelde omgevingen worden niet aan een officieel team toegeschreven.

Controle: `tests/vindbaarheid.pb.js` mag uitsluitend als extra CLI-hook op een nieuwe geïsoleerde database met `HOCKEY_ENV=test` worden gemount. Na migraties maakt `test-vindbaarheid-fixture` drie fictieve groepen. Start die aparte server op localhost 8099 en voer `node server/tests/vindbaarheid.mjs` uit; `test-vindbaarheid-controle` controleert daarna dat aanvragen nog nieuw zijn en geen lidmaatschap/uitnodiging hebben aangemaakt. Nooit deze fixture op de gewone test- of productiedatabase draaien.

Het startbestand bevat uitsluitend openbare club-, team- en wedstrijdgegevens, zonder spelers of contactgegevens. Import is een lokale beheeropdracht die geen API-wachtwoord vereist:

```sh
docker exec -i hockey-pocketbase-test sh -c 'cat > /tmp/catalogus.json' < server/catalogus/start.json
docker exec hockey-pocketbase-test /pb/pocketbase catalogus-import /tmp/catalogus.json
```

Teamselectie vraagt ontbrekende clubteams aan via een begrensde wachtrij. Verwerk die met:

```sh
python3 server/scripts/catalogus-worker.py --omgeving test
```

De worker gebruikt een tijdelijke Chrome-container die de openbare Match Center-pagina bezoekt. Er worden geen clublogins of zelf ingestelde externe API-sleutels gebruikt. Met de optionele vaste browsersessie bewaart Chrome de eigen anonieme bezoekersregistratie van de website. Alleen een expliciete whitelist van openbare velden gaat naar PocketBase. Fouten en een ander bronseizoen behouden bestaande gegevens. De publieke website is geen gegarandeerd stabiel API-contract.

De optionele browserherstelvariant wordt per omgeving aangezet met het private markerbestand `planning_documenten/<omgeving>/catalogus-browser-herstel.actief`. De worker geeft dan `HOCKEY_BRON_BROWSER_HERSTEL=1` aan de browsercontainer door. `catalogus-browser.cjs` wacht de eigen eenmalige 401-herstelronde van de officiële website af, zonder zelf requests te herhalen of sleutels te kopiëren. Tweede 401, 403 en 429 stoppen; een 429 op `/device/register` stopt eveneens direct. De tijdelijke browser wordt gesloten, bestaande catalogus blijft behouden en de gewone storingsmelding blijft werken. Zonder marker blijft de eerdere antwoordkeuze actief. Productieactivering vereist een afzonderlijke livegang; een serverzijdige bronstoring wordt hiermee niet omzeild of gegarandeerd opgelost.

Teamverzoeken bezoeken in die variant direct `https://www.hockey.nl/match-center#/team/<id>|<poule>/program`; geen voorafgaand clubverzoek of extra navigatie. De opgeslagen poule en het verwachte seizoen blijven expliciet begrensd. Gebruik de SCHC-site nooit zonder afzonderlijke toestemming, ook niet als fallback of in een kopieeropdracht. `catalogus-normaliseer.cjs` vertaalt status `announced` met brontijd `00:00` naar onbekende aanvang; geplande tijden worden behouden.

Controle: `node server/tests/catalogus-browser.cjs` test antwoorden, eigen websiteherstel, rate-/toegangsbeperkingen, origin/pad/methode, timeout, listeneropruiming en onbekende tegenover geplande aanvangstijden. `server/tests/catalogus-browser-fixture.cjs` draait in de bestaande Puppeteer-container met `/scripts` en `/tests` read-only gemount en een lege tijdelijke schrijfbare `/resultaat`. Alle netwerkverzoeken worden onderschept en met fictieve data beantwoord: er wordt geen echte wedstrijdbron bezocht. De volledige lezer controleert direct programmabezoek zonder clubverzoek, herstel, expliciete poule, onbekende tijd, toegestane exportvelden, 403/429 en seizoenbescherming.

De worker kan elke minuut draaien; een lock voorkomt overlap, maximaal drie taken per ronde. De server vraagt dagelijks updates aan voor gekoppelde teams. Andere clubs worden uitsluitend op verzoek opgehaald. De clublijst kan apart worden gecontroleerd:

```sh
python3 server/scripts/catalogus-worker.py --omgeving test --clubs
```

Voor productie bestaat dezelfde opdracht met `--omgeving productie`; pas inzetten na een gecontroleerde livegang. Bron-ID's voorkomen dubbele imports. Eigen verzameltijden, taken, opmerkingen en afwijkingen blijven behouden; bewust verwijderde bronwedstrijden blijven weg. CLI-imports sturen geen realtime-events tussen processen; de app haalt updates via zijn gewone periodieke sync op.

### Geregistreerde-poulepilot en evaluatie

`scripts/catalogus-pilot.py` wordt door de bestaande minuutwerker aangeroepen als `planning_documenten/<omgeving>/catalogus-pilot.actief` bestaat. Productieactivering vereist expliciet liveakkoord. De pilot leest gekoppelde officiële teams read-only, dedupliceert op seizoen/veld-zaal/poule en vervangt in die omgeving de oude dagelijkse teamtaken door geplande poulecontroles. Geen nieuwe cron of databasemigratie nodig. Eenmaal per lokale kalenderdag vanaf 05:00 in Europe/Amsterdam; geen extra ochtend-/avondronde. Nieuwe poules worden bij registratie opgehaald en die eerste controle telt voor dezelfde dag mee, ook vóór 05:00. Na uitval/pauze kan een nog niet uitgevoerde dagcontrole later die dag worden ingehaald; een reeds begonnen, mislukte of afgebroken controle wordt niet diezelfde dag herhaald. Oude slots tellen bij de overgang mee. Expliciete clubmetadata voor aanmelden blijft beschikbaar. De ongewijzigde oude ochtendcron kan taakrecords blijven klaarzetten; de pilot gebruikt de geregistreerde pouleplanning in plaats van die records blind uit te voeren. Bij uitgeschakelde pilot blijft de oude afhandeling actief.

Test en productie gebruiken `.catalogus-bron.lock` in de private planningmap om bronbezoeken te serialiseren. De gedeelde `planning_documenten/catalogus-pilot.db` (600) bevat broncache, meetregels en pauze-/budgetstatus. De cache geldt voor dezelfde lokale kalenderdag; rond middernacht is hergebruik van maximaal twee uur oude data toegestaan. De ophaaltijd wordt niet vernieuwd bij hergebruik en omgevingsspecifieke taak-id’s staan er niet in. Een gedeelde bronpoging per poule per kalenderdag: na succes de dagcache gebruiken, na een mislukking pas morgen opnieuw proberen. Dat blokkeert niet de planning van andere poules. Eigen pilotgrens: 24 browserpogingen per lokale dag, minstens 5 seconden rust na elk afgerond browserbezoek. Dit is geen vastgesteld KNHB-quotum en telt browserbezoeken, niet alle onderliggende HTTP-verzoeken. 401/403 pauze minimaal één uur, 429 minimaal zes uur; langere Retry-After wordt geëerbiedigd. Bij dagbudget/pauze blijven nog niet begonnen controles wachten; geen snel retryloopje. De bron blijft uitsluitend hockey.nl/KNHB. De minuutwerker kan de volgende poule later starten; de 5 seconden zijn de minimale rusttijd.

Eigen verzoek: `python3 server/scripts/catalogus-worker.py --omgeving productie --nu [--poule 183769]` haalt de geregistreerde poules (of alleen de genoemde) direct vers op, zonder cache, dagregel of dagbudget. Deze bezoeken krijgen slot `handmatig:<datum>` en tellen niet mee voor het automatische budget. Minstens 5 seconden rust en een bronpauze na 401/403/429 blijven gelden; een lopende automatische ronde wordt afgewacht.

Een privébestand `planning_documenten/<omgeving>/catalogus-evaluatie.json` met `id`, `vanaf` en `op` (ISO-datums inclusief tijdzone) plant een eenmalige evaluatiemail. Dit werkt ook als die omgeving de pilot nog niet heeft geactiveerd: de mail zegt dan expliciet dat er onvoldoende/geen pilotmetingen zijn. De bestaande minuutwerker zet de mail op of na `op` klaar in de duurzame mailwachtrij; evaluatie-identiteit en mail worden atomair geregistreerd in `catalogus-mails.db`. SMTP-herpogingen volgen de bestaande mailwachtrij. Laat voor die omgeving dus `catalogus-mails.actief` ingeschakeld. De ontvanger blijft uit de bestaande privéconfig; geen adressen in git. Een server-/SMTP-storing kan verzending uitstellen, maar de evaluatie blijft klaarstaan. De evaluatie wijzigt nooit de actieve scope, code of teamdata.

Het rapport telt alleen echte geregistreerde-poulecontroles voor die omgeving; gedeelde browserervaring wordt daarnaast over test/productie gemeten. Zonder minstens vijf geslaagde controles per geregistreerde poule en vijf echte gedeelde browsercontroles, of bij fouten/onafgeronde controles, geen positief uitbreidingsadvies. Advies blijft slechts een conservatieve indicatie. Geen AI of automatische opschaling. De cijfers staan ook in de kopieerbare opdracht. Tests: `python3 server/tests/catalogus-pilot.py` en de bestaande catalogus-/mail-/browsertests. Fixture- en voorbeeldmails uitsluitend via Mailpit; geen echte KNHB-aanvragen nodig voor unit-/Chrome-fixturetests.

### Wedstrijdbronmails

`scripts/catalogus-meldingen.py` wordt door de bestaande minuutwerker aangeroepen. Activering per omgeving: maak het private markerbestand `server/planning_documenten/test/catalogus-mails.actief` aan; productie krijgt zijn eigen marker alleen bij uitdrukkelijk goedgekeurde livegang. Zonder marker blijven imports werken zonder de nieuwe notificaties. De eerste ronde legt de huidige openbare catalogus vast; bestaande fouttaken van gekoppelde teams worden direct gemeld. Volgende rondes signaleren nieuwe/toekomstige gewijzigde wedstrijden, ook wanneer de vorige import al vóór een procesherstart was voltooid. Een geslaagde import blijft de bestaande veilige synchronisatie gebruiken; geen directe SQLite-writes naar PocketBase.

De private status staat in `planning_documenten/<omgeving>/catalogus-mails.db` (600), gescheiden van de PDF-controle en PocketBase. Alleen publieke team-/wedstrijdvelden worden gelezen; geen spelers, leden, e-mails of privéafspraken. Nieuwe wedstrijden en wijzigingen in datum, thuis/uit, tegenstander, aanvang, locatie en bronstatus geven één overzicht per team/ronde. Eén storingsmelding per bron/team/seizoen tot herstel. Ontvanger uit `planning_documenten/config.json`; echte verzending gebruikt de bestaande lokale mail-CLI, test uitsluitend Mailpit. Een gedeeld mail-lock voorkomt overlap met documentmails. Geen publiek mailendpoint en geen SMTP-/encryptiesleutels uitlezen.

Elke mail bevat een kopieerbare chatopdracht voor broncontrole en veilige verwerking. Eigen waarden/taken/verwijderingen blijven beschermd; conflicten en codewijzigingen vragen overleg. Mislukte mails blijven duurzaam wachten, maximaal drie per ronde en na fouten één herpoging per uur. Zoals bij andere SMTP-wachtrijen is een dubbele mail mogelijk bij crash tussen verzenden en opslaan van de bevestiging. De wedstrijdbron zelf wordt niet vaker bezocht door de notificatiecontrole.

Controle: `python3 server/tests/catalogus-meldingen.py` test baseline, verschilvelden, nieuwe/verplaatste/historische wedstrijden, herstart, storingsdeduplicatie/herstel, SMTP-herpogingen, HTML-escaping, omgeving en read-only bronselectie. Echte testverzending uitsluitend naar Mailpit. Productieactivering verandert geen bronkoppeling: een ontoegankelijke wedstrijdbron blijft beoordeling vragen, geen verzonnen gegevens of automatische alternatieve scraper.

## Regressiecheck vóór publicatie naar test

`python3 server/tests/regressie.py` (± 30 s, tot 3 min extra als de dagelijkse broncontrole nog loopt; `--zonder-browser` slaat de Chrome-stap over) moet eindigen met `REGRESSIE_OK`:

1. Typecheck en `node --check` van alle hooks.
2. Alle offline unit-tests: elke `tests/*.ts` (esbuild, ESM), elke `tests/*.py` behalve `catalogus-licht-modules.py` (haalt CDN-modules op) en de netwerkloze Node-tests uit `NODE_TESTS`. Nieuwe netwerkloze tests in die map lopen automatisch mee; voeg een nieuwe netwerkloze `.cjs`/`.mjs` toe aan `NODE_TESTS`.
3. `tests/catalogus-vindbaar.ts` op een read-only export van uitsluitend openbare catalogusvelden uit test én productie: elk actief team moet met de echte app-logica (`src/teamfilters.ts`, `src/clubzoeken.ts`) vindbaar zijn op eigen naam en eigen filters, elk team met MO/JO-code heeft teamtype en leeftijd, elke club is vindbaar op naam, `sc` vindt SCHC en Meisjes + O11 + Zaal vindt zMO11 bij SCHC.
4. Echte bron: voor de poules van het veld- én zaalregressieteam kijkt de check mee met de gewone pilot (`planning_documenten/catalogus-pilot.db`, read-only). De laatste echte hockey.nl-ophaalronde (test of productie) moet geslaagd zijn en niet ouder dan 30 uur. Vanaf 05:00 moet test de poule vandaag verwerkt hebben; is dat nog niet zo, dan wacht de check meteen maximaal 3 minuten op de minuutwerker. De opgehaalde eigen wedstrijden moeten nog bronId, datum, thuis/uit-id's en -namen en status hebben (aanvang mag onbekend zijn), zodat ook een gewijzigd bronformaat opvalt. De check doet zelf nooit een bronbezoek en verandert geen pauzes, budgetten of dagcontroles; een mislukte ronde wordt dus pas bij de volgende dagcontrole opnieuw geprobeerd.
5. Het fictieve regressieteam op de testserver (inloggen via de gewone API): de vastgelegde eigen waarden in `planning_documenten/test/regressie-verwachting.json` zijn ongewijzigd (eigen aanvang, taken, handmatige en bewust lege verzameltijd, eigen locatie, rijders, handmatige datums; op veld- én zaalwedstrijden), de bewust verwijderde bronwedstrijd komt niet terug, het veldteam heeft nog bronwedstrijden en het zaalteam heeft dezelfde 11 spelers als het veldteam.
6. `vite build --mode test` met `VITE_SERVER=http://localhost:8091`, `vite preview` op localhost 8799 (staat in de testorigins) en `tests/regressie-ui.cjs` in `zenika/alpine-chrome:with-puppeteer` met `--network host`: niet ingelogd SCHC zoeken en zMO11-1 vinden met Zaal + Meisjes + O11 en met `zmo11`; als regressieaccount de eigen afspraken met een datum vanaf vandaag zien in Programma van veld- en zaalteam (voorbije datums staan daar niet meer; zijn er minder dan 3 toekomstige over, dan faalt de stap met het verzoek nieuwe afspraken op latere wedstrijden te zetten en `--vastleggen` te draaien), zonder JavaScript-fouten. Op dezelfde gebouwde app draaien ook de browsertests met uitsluitend fictieve API-antwoorden uit `UI_FIXTURES` (nu `uitnodiging-herpoging-ui.cjs` en `wisseltijd-ui.cjs`). Daarna stap 5 opnieuw, zodat ook de sync van de nieuwe frontend niets heeft overschreven.

Het regressieaccount `regressie@example.invalid` is via de gewone aanmeld-/uitnodigingsroute (mail in Mailpit) gemaakt; het wachtwoord staat alleen in `planning_documenten/test/regressie-account.json` (600). Het zaalteam is via `POST /api/hockey/catalogus/omgeving` gemaakt en kreeg zijn spelers via de zaalovername. Beide teams zijn aan de echte officiële SCHC-teams gekoppeld, zodat de gewone werker echte brondata blijft binnenhalen binnen de bestaande pilotgrenzen (dezelfde poule als het MO11-1-voorbeeld, plus de zaalpoule). Het testtoken gaat via de omgeving naar de container en nooit via de opdrachtregel. Bij een bewuste wijziging van de afspraken: eerst aanpassen via de app of API, daarna `python3 server/tests/regressie.py --vastleggen`. Productie wordt alleen read-only gelezen voor stap 3; er komt nooit een regressieteam op productie.

Een backend-wijziging eerst op een losse container testen (zie CLAUDE.md); de regressiecheck controleert daarna de bijgewerkte testserver.

## Controle en livegang

```sh
npx tsc --noEmit -p .
node --check server/pb_hooks/hockey.pb.js
node --check server/pb_hooks/hockey.js
node --check server/pb_hooks/catalogus.pb.js
node --check server/pb_hooks/catalogus.js
node server/tests/catalogus.mjs
npm run build -- --mode test
```

De integratietest gebruikt alleen localhost 8091/8092 en fictieve accounts op `example.com`. Hij controleert twee omgevingen voor hetzelfde officiële team, toegang vóór/na goedkeuring, rollen, linkrotatie, bronupdates, herstel en bewuste verwijdering. Authenticatielimieten blijven aan. Gebruik de test nooit tegen productie.

Bij livegang: eerst een back-up van productie, dan productieimage met migraties uit de goedgekeurde code bijwerken, openbare catalogus importeren, bestaande teamkoppeling controleren en frontend publiceren volgens de branchafspraken in CLAUDE.md. Migratie 1790400020 trekt oude anonieme meekijkaccounts in; deel daarom nieuwe aanvraaglinks. Persoonlijke leden blijven lid. Terugdraaien van databasemigraties gebeurt via een gecontroleerde back-up, niet door nieuwe privégegevens te verwijderen.

### Speeldagenkalenders

`catalogus_kalenders` bevat openbare profielen uit de KNHB-kalenders voor seizoen 2026–2027: alle vijf districten, bondscompetitie en Hockey7s. De bronlinks staan per profiel in `catalogus/kalenders-2026-2027.json`. Een kalender is een planning; tegenstanders en tijden volgen uit de wedstrijdbron. Zaalweekenddagen zijn alternatieven en reservedagen zijn expliciet gemarkeerd. Controleer bij een nieuwe PDF-versie altijd de juiste kolom, periode, klasse, poulegrootte, spelvorm en leeftijdsafhankelijke reservevoetnoten voordat je het JSON-bestand vervangt. Geen automatische extrapolatie naar een volgend seizoen.

Import naar test (productie alleen bij een afzonderlijk geautoriseerde livegang):

```sh
docker exec -i hockey-pocketbase-test sh -c 'cat > /tmp/kalenders.json' < server/catalogus/kalenders-2026-2027.json
docker exec hockey-pocketbase-test /pb/pocketbase catalogus-kalenders /tmp/kalenders.json
```

De lokale CLI importeert in één transactie en vult gekoppelde privéomgevingen aan. Publieke gebruikers hebben alleen leesrechten. De beheerder kiest zo nodig profielen via Programma → Speeldagen plannen. Bestaande afspraken blijven staan; verwijderingen worden onthouden. Een unieke bronwedstrijd neemt de bestaande lege speeldag over, inclusief eigen afspraken.

Controle: `node server/tests/kalenders.mjs` valideert kalenderdata en MO11/O12-reservevoetnoten. `server/tests/speeldagen.pb.js` is een lokale CLI-testhook voor een geïsoleerde testcontainer met een tijdelijke hooksmap; `test-speeldagen` controleert dat zonder keuze geen kalender wordt gebruikt, dat handmatige datums ongemoeid blijven, aanvullen, behoud van afspraken, herhaling, verwijderingen en kalenderupdates met fictieve gegevens die in dezelfde transactie worden opgeruimd.

### Google Routes en verzameltijden

De superadmin stelt onder Instellingen de globale voorbereiding (30 min) en buffer (5 min) in. Teambeheerders kunnen privé afwijken. Reistijd handmatig invullen werkt zonder externe koppeling. Automatisch ophalen gebruikt eerst de eigen reisdatabase; voor andere adressen is de officiële Google Routes API optioneel. De integratie bewaart geen Google-routeantwoorden.

Activeren door de eigenaar:

1. Maak in Google Cloud een API-sleutel met ingeschakelde Routes API en de benodigde Google Maps Platform-facturering. Beperk de sleutel tot Routes API en waar mogelijk de uitgaande server-IP’s; stel een passend quotum in. Zie https://developers.google.com/maps/documentation/routes/get-api-key .
2. Test: maak `server/.env.routes.test` (niet in git, chmod 600) met alleen `GOOGLE_MAPS_API_KEY=` en de eigen sleutel als waarde. Het test-composebestand laadt dit optionele bestand automatisch. Gebruik geen productie-`.env` of productiesleutel in test.
3. Start de testserver opnieuw via het eigen composebestand: `docker compose -p hockey-test -f server/docker-compose.test.yml up -d --build`. Een gewone restart leest het env-bestand niet opnieuw.
4. Productie krijgt bij een afzonderlijk geautoriseerde livegang zijn eigen `GOOGLE_MAPS_API_KEY` in `server/.env`; de bestaande PocketBase-versleutelingssleutel wordt niet veranderd.

De app toont beschikbaarheid; hij toont of bewaart de API-sleutel nooit. Routes wordt alleen aangeroepen als een teambeheerder op Reistijd ophalen drukt. Google-aanvragen bevatten geen spelersnamen of gebruikers-id’s. Statische schattingen omvatten geen actuele files. Test de juiste accommodatie, ook voor zaal. Navigatielinks gebruiken Google Maps URLs: https://developers.google.com/maps/documentation/urls/get-started .

Controle: bundel `server/tests/verzamelen.ts` met esbuild en voer uit met Node. `server/tests/reizen.pb.js` is een tijdelijke CLI-testhook voor een geïsoleerde testcontainer; `test-google-reis` gebruikt fictieve HTTP-antwoorden en doet geen betaalde Google-aanvraag.

### Eigen router en gedeelde reistijden

Bekende poule-/wedstrijdparen worden één keer berekend en in hele minuten opgeslagen. De cache gebruikt `reis_locaties` en `reis_routes` in de eigen omgevingsdatabase. Alleen openbare club/accommodatieadressen komen in de cache. Google-content wordt hiervoor niet gebruikt of opgeslagen. De eigen autoschatting bevat geen actuele files.

Eenmalige inrichting:

```sh
python3 server/scripts/routing-bouw.py
docker compose -p hockey-routing -f server/docker-compose.routing.yml up -d
python3 server/scripts/reis-worker.py --omgeving test
```

De kaart van Nederland wordt via Geofabrik opgehaald en met het OSRM-autoprofiel verwerkt. Bestanden onder `server/routing_data/` zijn groot, openbaar en uitgesloten van git en de PocketBase Docker-build. De router is gebonden aan localhost:5001, met maximaal één CPU en 3 GB RAM. Kaartbouw is beperkt tot drie CPU’s en 12 GB RAM. Stop de routingcontainer voor een kaartupdate, herbouw tijdens een beheerperiode en start hem daarna weer; dit herberekent bestaande routes niet automatisch.

De reiswerker gebruikt alleen officiële club-/accommodatieadressen, controleert PDOK/BAG op exact postcode, huisnummer/toevoeging en straat, cachet de gevonden punten en verwerkt maximaal 100 nieuwe gerichte paren per run. Geen kruisproduct van alle Nederlandse clubs. Een tijdelijke routerstoring laat nieuwe paren pending en bestaande waarden intact; een ambigu adres wordt als fout gemarkeerd. Geen fictieve nulwaarden.

Test wordt elke minuut verwerkt. Productie krijgt bij geautoriseerde livegang een eigen taak met `--omgeving productie`; de bestaande instellingenversleuteling blijft intact. Beide databases zijn gescheiden; de routingcontainer bevat alleen openbare OSM-weggegevens. In een geïsoleerde testcontainer kan de werker met `--omgeving test --testcontainer hockey-reiscache-check` worden gecontroleerd.

Bronnen: https://www.pdok.nl/pdok-locatieserver , https://github.com/Project-OSRM/osrm-backend , https://download.geofabrik.de/europe/netherlands.html , https://www.openstreetmap.org/copyright . De openbare route-export staat op `/api/hockey/reisdata` en bevat geen private teamdata.

### Automatische verzameltijd

`programma.verzamelModus` kiest automatisch of handmatig. De historische migratie 1790400027 blijft ongewijzigd; nieuwe eigen keuzes worden niet meer overschreven. Recordhooks behouden handmatige tijd/datum (ook een bewuste lege tijd), valideren HH:MM en kalenderdatum en vullen zonder eigen dag de wedstrijddag in. Alleen automatische programma-items worden door de reiswerker/herberekening bijgewerkt; onbekende aanvang/route levert daar geen fictieve verzameltijd. Automatisch berekenen in de popup herstelt de berekening na Opslaan. `verzamelen-bijwerken` herberekent uitsluitend automatische items. Geen nieuwe migratie of bulkoverschrijving; productiehooks pas bij goedgekeurde livegang bijwerken. Tests: handmatig-verzamelen.pb.js, handmatig-verzamelen.cjs en verzamelkeuze.ts.

Controle: `server/tests/verzameltijden.pb.js` als tijdelijke hook op een geïsoleerde testkopie; `test-tijden` controleert thuis/uit, wijzigende aanvang, overschrijven van handmatige en gewiste keuzes, onbekende route en de vorige dag.

### Planningsdocumenten: 03:00-controle en handmatige verwerking

Register: `server/catalogus/planning-documenten.json` bevat 12 openbare bronnen en de SHA256 van de eerder gecontroleerde originele PDF’s. Nieuwe seizoenen/documentlinks worden na beoordeling aan dit register toegevoegd. Alle bronnen worden gecontroleerd, niet alleen gebruikte teamprofielen. De publicatiepagina wordt vergeleken op PDF-links.

Privéconfig: `server/planning_documenten/config.json`, chmod 600, met één `ontvanger` (e-mailadres). Deze map is uitgesloten van git/Docker-build. `test/` en `productie/` bevatten elk `controle.db`, `status.json` en `bestanden/<document-id>/<sha>.pdf`. Bewaar deze map in een private back-up: de bestanden zijn het bewijs voor vergelijking en goedkeuring. De schema-opzet staat in de werker; geen wijzigingen aan de wedstrijddatabase nodig voor controleren/mailen.

```sh
python3 server/scripts/planning-documenten.py --omgeving test controleer
python3 server/scripts/planning-documenten.py --omgeving test testmail
```

Cron draait beide controles om 03:00 op een host met Europe/Amsterdam; productie en test hebben aparte locks/logs. Test gebruikt Mailpit, productie de bestaande SMTP-config in de container. Native PocketBase leest zelf `PB_ENCRYPTION_KEY`; geen hostscript leest productie-`.env`. Mailhooks worden alleen tijdelijk in `/tmp` voor de lokale CLI geladen, nooit via een publiek mailendpoint. Een SMTP-bevestiging is geen bewijs van inboxbezorging.

Na een mail: vraag in de GPT-app om de opgeslagen versie te vergelijken met de geaccepteerde versie (document-ID en SHA staan in mail/status). Verwerk alle profielen van dat document in een lokaal JSON-bestand. Controleer verplaatste/vervallen dagen en eventuele privéteamafspraken expliciet. Pas na gebruikersgoedkeuring:

```sh
python3 server/scripts/planning-documenten.py --omgeving test accepteer DOCUMENT_ID SHA256 --kalenders /pad/naar/gecontroleerde-kalenders.json
# Alleen opmaak veranderd, geen wijziging in planning:
python3 server/scripts/planning-documenten.py --omgeving test accepteer DOCUMENT_ID SHA256 --geen-inhoudelijke-wijziging
```

Productie is een aparte, uitdrukkelijk geautoriseerde acceptatie met `--omgeving productie`; een testacceptatie zet niets live. Alleen de nieuwste bewaarde versie kan geaccepteerd worden, en de fingerprint wordt opnieuw gecontroleerd. Kalenderimport is de bestaande lokale transactie die gekoppelde teams synchroniseert; de controle zelf doet nooit een import. Houd ook het gecontroleerde bron-JSON in de repo actueel bij inhoudelijke wijzigingen.

Controle: `python3 server/tests/planning-documenten.py` test onveranderde/gewijzigde documenten, versiebehoud, deduplicatie, mailretry, downloadfouten, URL-normalisatie en kalenderinvoer. Handmatige controles mogen direct met `controleer` worden gestart; status in de app is alleen voor superadmins.

Mailmeldingen zijn uitsluitend voor updates. Ongewijzigde controles en storingen geven geen mail; fouten staan in status/log. Eventuele oude wachtende storingsmails worden niet meer verzonden.

### Direct aansluiten en teamblokkades

Migratie `1790400033_teamtoegang.js` voegt ongelezen automatische aanmeldingen en de privécollectie `teamblokkades` toe. `teamtoegang.js` stuurt direct een kijkersuitnodiging na aansluiten via zoeken/teamlink en behoudt de ongelezen teller in de app. De beheerdersmail Nieuw lid bij wordt uitsluitend na geslaagde uitnodigingsacceptatie en vastgelegd nieuw lidmaatschap verstuurd, vanuit `hockey.pb.js`, buiten de transactie. Aanmelden, link bekijken, mislukte/dubbele acceptatie en een rolwijziging van een bestaand lid sturen geen beheerdersmail. De nieuwe ouder krijgt niet zelf de beheerdersmelding. Een mailfout wordt gelogd en draait de acceptatie niet terug. Blokkeren trekt rollen en open mails in; native hooks en de uitnodigingsactivatie controleren de blokkade. Deblokkeren herstelt kijkrechten voor geverifieerde accounts of stuurt een nieuwe uitnodiging. Oude open aanvragen worden niet stilzwijgend toegelaten. Productie krijgt deze backend/frontend samen alleen na liveakkoord.

Integratie: verse geïsoleerde datamap, testimage, `HOCKEY_ENV=test`, testnetwerk met Mailpit en hooks inclusief `tests/teamtoegang-fixture.pb.js` (andere bestandsnaam dan de echte `teamtoegang.pb.js`). Na migraties `test-teamtoegang-fixture`, uitsluitend die fixture op localhost 8099 starten; `node server/tests/teamtoegang.mjs` controleert directe uitnodigingsmail/ongelezen teller, uitsluitend na geslaagde acceptatie één beheerdersmail, geen mail bij bekijken/mislukte of dubbele acceptatie, idempotentie, kijkrechten, beide aanmeldroutes, blokkeren vóór/na activering, onbruikbare oude tokens, teamgrenzen, directe rolwijzigingen en deblokkeren. `tests/teamtoegang-ui.cjs` draait in Puppeteer met alle API-calls omgeleid naar die fictieve server, ook bij TEST_URL naar de gepubliceerde testapp. Geen productiedata of echte mails. `test-teamtoegang-voorbeeld 8t20pfu2d0ajrmw` mag alleen op de gewone testbackend twee expliciet fictieve voorbeelden neerzetten: Demo Nieuwe Ouder (ongelezen melding/kijker) en Demo Geblokkeerde Ouder (lijst Geblokkeerd). Geen test-CLI-hooks in het normale image of productie laden.

### Controle e-mailprivacy

De productieregels voor `users` schermen andere accountadressen af voor kijkers; eigen account, eigen teambeheer en superadmin blijven toegestaan. Test met een verse geïsoleerde teamtoegang-fixture: laad alleen als extra CLI-hook `tests/teamtoegang-fixture.pb.js`, voer na migraties `test-teamtoegang-fixture` en vervolgens `test-emailprivacy-fixture` uit. Start uitsluitend deze QA-server op localhost 8099 en draai `node server/tests/emailprivacy.mjs`. De test controleert direct ophalen, lijsten, emailfilters, relation-expand, eigen adres, eigen beheerteam, ander team, anoniem, privécollecties en direct ingetrokken toegang na een beheerrolwijziging. Geen SMTP, productiedata, nieuwe rechten of fixture-hooks op de gewone servers.

### Clubmetadata herstellen na bronfouten

Migratie `1790400034_catalogus_herpoging.js` voegt opnieuwNa en pogingen toe aan catalogus_taken. Met de bestaande pilotmarker kiest `catalogus-clubs.py` clubtaken rechtstreeks read-only, inclusief verstreken fouten en vastgelopen bezoeken, en de worker schrijft wijzigingen uitsluitend via de PocketBase-CLI. Clubherpogingen volgen oplopende wachttijd en de gedeelde bronlimiter; poules behouden hun dagregeling. Geen extra cron of ongeregistreerde poules. Na de migratie volgt ook de maandelijkse --clubs-ronde de limiter. `catalogus-status.json` onder planning_documenten/<omgeving> bevat uitsluitend bijgewerkt en bronOpnieuwNa, atomair/bestandsrechten 600; de bestaande read-only containerstatusmount volstaat. Publieke status wordt met actuele taakvelden gecombineerd. Dubbele UI-verzoeken resetten geen fout/backoff. Een oud productie-image zonder deze velden gebruikt het oude workerprotocol; alleen test uitrollen verandert dus geen productie-CLI-protocol.

Controle zonder bronverzoeken: `python3 server/tests/catalogus-clubs.py` (inclusief de echte worker met nagebootste Docker/429/succes), bestaande pilot-/mailtests en `tests/teamselectie.cjs` (uitsluitend fictieve API: wachttijd, cache, herstel zonder nieuwe klik). Native status/CLI: verse geïsoleerde datamap, testimage, HOCKEY_ENV=test, hooks inclusief tests/catalogus-herstel.pb.js; migrate up, test-clubherstel-fixture, uitsluitend die QA-server op localhost 8099 starten met een aparte planning-statusmap op /pb/planning_documenten. `node server/tests/catalogus-herstel.mjs` gebruikt de fixture hockey-clubherstel-qa en /tmp/hockey-clubherstel-qa-20261031/planning. Nooit fixture-hooks op normale servers laden. De tests bezoeken geen echte wedstrijdbron, wissen geen echte teams en versturen geen echte mail. Backend en frontend samen uitrollen; productie pas na liveakkoord.

### Private bronmetingen en vaste browsersessie

`scripts/catalogus-bron.py` is een hostmodule, zonder PocketBase-migratie. De minuutwerker gebruikt deze mogelijkheden uitsluitend met privémarker `planning_documenten/<omgeving>/catalogus-browser-sessie.actief`. De marker staat eerst alleen op test; de gedeelde hostcheckout mag niets automatisch op productie activeren.

Chrome draait als de hostgebruiker en krijgt één vaste, privémap `catalogus-browser-profiel` (700) gemount op `/bronprofiel`. Daar bewaart de officiële website zelf haar anonieme bezoekersregistratie. Geen accountlogin, tokenexport of kopie tussen omgevingen. De profielmap nooit resetten/roteren na 401/403/429. De tijdelijke container heeft een vaste omgevingsnaam en wordt bij een worker-timeout verwijderd. De gedeelde bronlock voorkomt gelijktijdige profiel-/bronbezoeken.

`catalogus-bronmeting.cjs` telt HTTP-verzoeken en registreert de bronantwoorden op vaste routenamen: bezoekersregistratie, clublijst, clubteams, teamprogramma, poule, overig. Alleen methode/status/aantal/Retry-After en maximaal honderd geanonimiseerde antwoordposities worden bewaard, met afkapmarkering. Geen volledige URL, query, body, cookie of andere header. Ook bij een mislukte import wordt de meting gelezen; de host valideert de velden opnieuw en bewaart ze gedurende 30 dagen in de gedeelde private `planning_documenten/catalogus-bronmetingen.db` (600), met alleen de omgevingsnaam als context, nooit via een openbare API. De importstatus telt pas als geslaagd na bevestiging van de native CLI. Een gemeten nevenaanvraag met 429 veroorzaakt eveneens de gewone gedeelde bronpauze, ook als de gevraagde data eerder al binnenkwam. Een ontbrekende meting/timeout telt niet als bewijs van stabiliteit.

### Geleidelijke aanvulling van clubteams

Een tweede privémarker `catalogus-clubopbouw.actief` vereist ook de sessiemarker en gewone pilot. De worker start uitsluitend als:

- de laatste vijf gedeelde gemeten browserbezoeken binnen zeven dagen geslaagd zijn, zonder gemeten 403/429 of afgekapt meetbestand;
- ook de laatste vijf gedeelde browserpogingen binnen zeven dagen geslaagd zijn;
- geregistreerde poules en expliciete clubaanvragen geen taak hebben;
- de bestaande gedeelde bronpauze en het totale dagbudget een bronbezoek toestaan.

Maximaal vier extra browserbezoeken per lokale dag tussen test/productie samen, met minstens een half uur ertussen. Eén club per ronde, alleen het bestaande clubendpoint dat alle bijbehorende teams levert. Nooit losse programma's van niet-geregistreerde teams ophalen. Nooit geladen clubs gaan voor clubs die na 30 dagen aan verversing toe zijn. De broncache mag maximaal 30 dagen oud zijn en moet uit het lopende seizoen komen; cacheovername vernieuwt de oorspronkelijke ophaaltijd niet. Een mislukte clubpoging wordt die dag niet via de opbouw herhaald. Geen route/proxy/sessie wisselen bij begrenzing; bestaande gegevens en native importbescherming blijven gelden.

Tests zonder externe bron: `python3 server/tests/catalogus-bron.py`, `python3 server/tests/catalogus-clubs.py`, `python3 server/tests/catalogus-pilot.py` en `node server/tests/catalogus-browser.cjs`. De volledige Chrome-fixture `tests/catalogus-browser-fixture.cjs` vereist verse tijdelijke profiel-/resultaatmappen, beide schrijfbaar voor de hostgebruiker. Mount ze als `/bronprofiel` en `/resultaat`, scripts/tests read-only als `/scripts` en `/tests`; draai `node /tests/catalogus-browser-fixture.cjs` in `zenika/alpine-chrome:with-puppeteer` met `--network none --user <host-uid>:<host-gid>`. Alle netwerkdata worden onderschept; de fixture controleert ook een tweede browserstart zonder nieuwe registratie en veilige metingen bij 403/429. Geen gewoon test- of productieprofiel aan deze fixture koppelen.

### Lichte pouleophaling

Opt-in per omgeving met `planning_documenten/<omgeving>/catalogus-poule-licht.actief`; vereist de bestaande browsersessie en pilot. De host zet `HOCKEY_BRON_POULE_LICHT=1`. Met `catalogus-clubs-licht.actief` wordt ook `HOCKEY_BRON_CLUBS_LICHT=1` gezet voor clublijst/clubteamlijsten. De generieke lichte client staat uitsluitend `/clubs`, `/clubs/<clubcode>` of de ene bekende poule/teamroute toe. Geen migratie of nieuw PocketBase-image nodig; de broncontainer leest de hostscripts.

De lege lokale pagina behoudt de hockey.nl-origin voor de bestaande browseropslag. Uit de publieke `mc.static-hw.nl/v2/match-center.js` worden de actuele client- en runtime-modulepaden bepaald en strikt op origin/pad gecontroleerd. Alleen de ongewijzigde officiële anonieme client wordt gestart als minimale component met haar eigen store. Er wordt geen site-HTML uitgevoerd, geen toegangssleutel geëxporteerd en geen eigen ondertekening gebouwd. De initialisatie loopt eerst alleen; na 500 ms netwerkstilte volgt het bekende pouleverzoek. De netwerkfilter staat uitsluitend statische JS-modules op die CDN, de ene gevraagde team/pouleroute en bezoekersregistratie toe. Maximaal twee GETs, twee registraties en twee CORS-controles per route; één initiële registratie en hoogstens één 401-herstel. Onverwacht bronverkeer maakt de controle ongeldig.

403/429, een tweede 401, ontbrekende/gewijzigde module-interface, onvolledig antwoord en verkeerd seizoen geven geen import en geen automatische terugval naar de volledige site. Ook 401/403/429 op clientmodules gaan via de gewone bronpauze met beschikbare Retry-After. De bestaande dagcontrole/cache worden niet gereset bij activering of terugzetten van de marker. Nieuwe methode is geen bewijs van een ondersteund API-contract of gegarandeerd herstel van limietfouten.

Metingen bewaren alleen de vaste extra waarde `werkwijze` (licht/website); bekende favorietenroutes krijgen vaste namen. De optionele private `catalogus-licht-evaluatie.json` heeft `id`, `vanaf` en `op` als ISO-datums met tijdzone. Na `op` zet de worker één meetoverzicht in de bestaande mailwachtrij, deduplicatie via `evaluaties` met prefix `lichte-poule:`. Het rapport gebruikt echte gedeelde lichte poulebezoeken, niet cache-imports, en meldt ontbrekende metingen eerlijk. Er worden geen extra bronverzoeken voor de evaluatie gestart. Een bestaande weekevaluatie blijft behouden.

Voor de integratietest: verzamel uitsluitend de publieke statische modules met `python3 server/tests/catalogus-licht-modules.py /tmp/hockey-poule-licht-qa/officieel`. Dit bezoekt geen wedstrijd-API of clubsite. Mount deze map read-only als `/officieel`, plus scripts/tests en verse tijdelijke profiel-/resultaatmappen zoals bij de browserfixture. Draai `node /tests/catalogus-poule-licht.cjs` met netwerk uit. De echte officiële client/runtime draaien tegen onderschepte fictieve API-antwoorden. De test controleert koude/warme sessies, één herstel, geen nevenverzoeken, 401/403/429 (ook modules/registratie), clientwijzigingen, seizoen en publieke export. Nooit gewone test- of productieprofielen voor fixtures gebruiken. `python3 server/tests/catalogus-bron.py` controleert ook eenmalige evaluatiemails en het ontbreken van extra controles.

### Expliciete vijfminutenronde voor clubteamlijsten

`catalogus-aanvulling.py` gebruikt een eigen private voortgangsdatabase, nooit directe writes naar de appdatabase. Activering per omgeving via `planning_documenten/<omgeving>/catalogus-aanvulling.json` met `id` (a-z/0-9/-) en `seizoen` (bv. 2026-2027). De sessie-, pilot- en `catalogus-clubs-licht.actief`-markers zijn vereist. Begin uitsluitend op de door de gebruiker aangewezen productieomgeving; test krijgt geen tweede ronde. Schakel bij deze vervangende ronde beide oude `catalogus-clubopbouw.actief`-markers uit.

Een bevestigde actuele clublijst initialiseert de doelmomentopname in `planning_documenten/catalogus-aanvulling.db` (600), daarna maximaal één volledige clubteamlijst per vijf minuten na het laatste gedeelde bronbezoek. De bestaande vijf seconden rust na afronding gaan eveneens voor; de minuutcron kan later starten. Volledige cache wordt zonder bronbezoek overgenomen; gedeeltelijke pouleteams zijn geen bewijs van een volledige clublijst. De herstartbare staten blijven pas na bevestigde native import op klaar staan. Een lege/ongeldige clublijst of een daling onder 80% van de opgeslagen clublijst wordt vóór import geweigerd. Een clubantwoord moet bij dezelfde club en hetzelfde seizoen horen en mag geen wedstrijden bevatten. Er worden geen clubs/teams of privégegevens gewist.

Deze expliciet geautoriseerde ronde krijgt tijdens activiteit een eigen dagbudget van 288 browserbezoeken; de teller en bronlock blijven gedeeld tussen test/productie. Dit is geen vastgesteld KNHB-quotum. Zonder actieve ronde blijft het gewone budget 24; bezoeken met slotprefix `aanvulling:` putten daarna het gewone budget niet uit. De totale bovengrens blijft altijd 288. Geen gekopieerde toegangssleutels, gewijzigde bronlimieten of reset van bestaande pauzes. Herhaalwachttijd groeit van vijf minuten naar maximaal zes uur, nooit vóór bronpauze/Retry-After. Gewone geregistreerde poules en expliciete clubaanvragen houden voorrang.

Voortgang staat atomair in `catalogus-aanvulling-status.json` (600): doel, aantal klaar/fout en rondestatus. Na alle clublijsten klaar stopt de ronde definitief en zet de worker één voltooiingsmail in de bestaande wachtrij (idempotentie via `evaluaties` met prefix `clubaanvulling:`). Een nieuwe ronde vraagt een nieuwe expliciete opdracht en id; geen automatische maandelijkse herstart via dit bestand. Het bestaande meetoverzicht en dagelijkse geregistreerde-poulecontrole blijven gelden. Tests: `python3 server/tests/catalogus-aanvulling.py` (ook de echte worker met uitsluitend nagebootste Docker/bronantwoorden), bestaande pilot-/clubtests en de netwerkloze Chrome-fixture met ongewijzigde officiële modules. Die fixture controleert ook clublijst/clubteamlijsten, correcte club-id en stoppen bij 429.

Spreid de twee minuutcronregels: productie direct op de minuut, test met `sleep 30 &&` vóór dezelfde workeropdracht. Beide op hetzelfde seconde starten kan door de niet-blokkerende gedeelde bronlock één omgeving herhaaldelijk laten overslaan. Geen code-/containerherstart nodig voor deze crontabinstelling; bewaar eerst een private kopie van de bestaande crontab en wijzig alleen de ene testregel. De maandelijkse clublijstregels blijven op hun eigen tijdstippen. Een lang lopend bezoek houdt de gedeelde bronlock veilig vast; de andere omgeving probeert de volgende minuut opnieuw.


### Regressiecontrole voor verdwenen wedstrijdlocaties

`node server/tests/catalogus-locaties.cjs` voert de echte catalogussynchronisatie uit met fictieve records: lege locaties en navigatieadressen herstellen, eigen accommodaties/tijden/taken blijven behouden en een volgende officiële locatie-update werkt door. `server/tests/programma-sync.ts` test dat een oude lokale kopie zonder locatievelden bij het wijzigen van een notitie geen wisopdracht verstuurt, ook als de server intussen een andere locatie heeft.

```bash
node server/tests/catalogus-locaties.cjs
node_modules/.bin/esbuild server/tests/programma-sync.ts --bundle --platform=node --format=esm --outfile=/tmp/hockey-programma-sync-test.mjs
node /tmp/hockey-programma-sync-test.mjs
```

Beide tests gebruiken fictieve gegevens en bezoeken geen externe wedstrijdbron. Een bestaand team gericht herstellen kan via de bestaande native PocketBase-bronherstelfunctie per locatieveld, na back-up en controle op een databasekopie; tijden/taken en de overige bronafwijkingen blijven behouden. Een productieherstel van gegevens vervangt geen publicatie van de bescherming in frontend en backend.


### Automatisch herstel van de appverbinding

Unitcontrole van wachttijden, handmatig versnellen, offline/verborgen pauzeren, opruimen en echte aanvraagtimeout:

```bash
node_modules/.bin/esbuild server/tests/herstel.ts --bundle --platform=node --format=esm --outfile=/tmp/hockey-herstel-test.mjs
node /tmp/hockey-herstel-test.mjs
```

`server/tests/programma-sync.ts` controleert daarnaast dat tijdelijke 429/500/503 eigen wijzigingen voor een volgende poging bewaren. De browserfixture gebruikt de echte `useTeamSync` en `useLiveStand` tegen een gebundelde mockserver; alle Chrome-verzoeken worden onderschept. Zij simuleert lezen/live-aanmelden/opslaan dat na een storing herstelt en controleert uitroeptekenstatus, onverzonden score/notitie, invoer, scroll en het stoppen van retries na unmount. Alleen fictieve data; geen authenticatiesleutels, bestaande accounts, normale backend of wedstrijdbron.

```bash
node server/tests/sync-herstel-ui.cjs --build /tmp/hockey-sync-herstel-qa
docker run --rm --network none --user 1000:1000 -v /tmp/hockey-sync-herstel-qa:/qa:ro -v "$PWD/server/tests/sync-herstel-ui.cjs:/test.cjs:ro" --entrypoint node zenika/alpine-chrome:with-puppeteer /test.cjs
```


### Teamfilters voor zaalteams

De frontend gebruikt `src/teamfilters.ts` voor de filterlogica (`teamsMetFilters`, `teamFilterKeuzes`) en voor ontbrekende filterkenmerken van zowel API-resultaten als bewaarde clublijsten. De officiële naam en ingevulde kenmerken blijven intact; zMO/zJO en zaal-seniorencodes worden herkend. Controle: bundel `server/tests/teamfilters.ts` met esbuild en draai met Node. `server/tests/teamselectie.cjs` controleert Meisjes + O11 + Zaal met ontbrekende bronkenmerken én een oude cache tijdens een verbindingsfout, naast de bestaande stappen/zoekflow. Alle API-antwoorden in die browsertest zijn fictief; er worden geen teams geregistreerd of mails verstuurd.

### Veldspelers overnemen bij start van zaalteam

`pb_hooks/zaalspelers.js` kopieert uitsluitend naam/voorkeur1/voorkeur2 met nieuwe IDs binnen de teamcreatie-/acceptatietransactie. Alleen één bijpassend officieel veldteam van dezelfde bevestigde beheerder, club en seizoen; geen overschrijven of kopiëren van leden/historie/taken. Unit: `node server/tests/zaalspelers.cjs`. De lokale CLI-fixture `server/tests/zaalspelers-fixture.pb.js` vereist een lege geïsoleerde testdatabase; voer daar `zaal-fixture` en `zaal-uitnodiging-fixture` uit. Start de echte hooks op uitsluitend localhost:8099 en voer `node server/tests/zaalspelers-api.mjs` uit. Die test gebruikt alleen de vaste fictieve fixture, controleert beide creatieroutes, e-mailbevestiging van een bestaand account, behoud van de bron en weigering bij meerdere veldgroepen. Geen echte accounts of externe bronverzoeken.

### Zelf een team verlaten

De route `POST /api/hockey/team/{team}/verlaten` gebruikt `teamtoegang.verlaten`: alleen eigen lidmaatschap verwijderen binnen een transactie, nooit de laatste beheerder of teamgegevens wissen. `server/tests/team-verlaten-fixture.pb.js` is uitsluitend een lokale CLI-fixture voor een lege geïsoleerde testdatabase (commando `team-verlaten-fixture`). Met de echte hooks op localhost:8099 controleert `node server/tests/team-verlaten-api.mjs` kijker-/beheervertrek, directe intrekking van leesrechten, bescherming van laatste beheerder en gegevensbehoud. Alle fixtureadressen zijn fictief; er wordt geen mail verstuurd. De volledige browserflow met fictieve API-antwoorden staat in `server/tests/instellingen.cjs`.

### Fluitkeuzes in de programma-editor

`server/tests/begeleiding.ts` controleert de officiële zaalherkenning ondanks een oude veldopstelling en het bewaren van handmatig gekozen ouders bij standaard nul. Bundel met esbuild en draai met Node. `server/tests/rijden.cjs` gebruikt alleen lokale fictieve spelers/planning en blokkeert API/netwerkverkeer buiten de appbestanden. `TEST_URL` kiest de app; `OPSTELLING` kan 2-1-2, 2-3-2, 2-3-3 of zaal-2-1-2 zijn. De browsercontrole test beide zichtbare fluitkeuzes vóór Auto, verwijderde uitleg, opslaan, thuis/uit-behoud, automatische fruit/rij-koppeling en Mijn kind.

### Keeper mee laten loten

`src/opstelling.ts` kiest bij vormen met keeper eerst een aanwezige keeper op 1e/2e voorkeur (gelijke voorkeur: loting). Zonder keepervoorkeur blijft de huidige aanwezige keeper, anders wordt één aanwezige speler geloot. Daarna loten de overige aanwezigen onafhankelijk om de veldplekken en gelden de veldvoorkeuren. Beide lotingsaanroepen in HockeyContext geven expliciet aan of de spelvorm een keeper heeft. Nieuwe opstelling behoudt tellers; Nieuwe wedstrijd reset ze zoals voorheen; Undo herstelt ook de vorige keeper.

Bundel `server/tests/keeper-loting.ts` met esbuild en draai met Node voor voorkeurvolgorde, afwezigen, korte/lege rosters en alle veld-/zaalvormen. `server/tests/keeper-loting-ui.cjs` controleert de echte app met lokale fictieve spelers: voorkeur kiezen, loten, bewaren, Undo en Nieuwe wedstrijd. `TEST_URL` kiest de testpagina; alle API-verzoeken zijn geblokkeerd.

### Wisselkleuren bij een andere categorie

Alleen `wissel()` vraagt een nieuw invalvolgnummer aan. Andere spelersupdates plaatsen inkomende spelers groen en behouden bestaande echte invalvolgnummers van veldspelers. Bundel `server/tests/wisselkleuren.ts` met esbuild en draai met Node voor kleur-/opslagregels en categorieovergangen. `server/tests/categorie-kleuren-ui.cjs` controleert in de echte app vergroten/verkleinen, leeftijd, veld/zaal, zonder keeper, Undo en een echte wissel bij stilstand plus verversen. `TEST_URL` kiest de testpagina; alleen fictieve lokale spelers en geen API-verzoeken. `server/tests/wisselkleuren.cjs` controleert via de echte provider dat wisseltellers, geschiedenis, kleuren en speeltijd bij stilstand/pauze/einde blijven werken.

`server/tests/categorie-blokkade-ui.cjs` controleert met fictieve lokale wedstrijden dat categorie bij een nieuwe klok op nul klikbaar is, dat een gepauzeerde klok de opgeslagen tijd uitlegt en dat een lopende klok als reden verschijnt. Geblokkeerd klikken wist niets; opstelling binnen dezelfde categorie blijft klikbaar. `TEST_URL` kiest de app; API-verzoeken zijn geblokkeerd.

### Wisseltellers resetten

Reset wissels en Nieuwe wedstrijd zetten iedereen op nul, ook de bank; er zijn geen fictieve beginwissels. Nieuwe opstelling behoudt bestaande tellers. `server/tests/wissels-reset-ui.cjs` controleert de echte app met fictieve veld-/zaalteams: reset behoudt opstelling/score, Undo herstelt de vorige tellers, opnieuw loten blijft na reset op nul en de eerste echte wissel telt precies één. `TEST_URL` kiest de testpagina; API-verzoeken worden geblokkeerd. De keeperlotingtest controleert ook de nulstand na Nieuwe wedstrijd.

### O11 buiten: 1-3-3-1

De vier veldrijen bevatten één spits, drie middenvelders, drie verdedigers en een libero (`LIB`, verdediging), met de keeper apart. `server/tests/spelvormen.ts` controleert negen spelers, unieke posities, label, juiste categorie en live-opslag. `server/tests/o11-opstelling-ui.cjs` controleert via echte knoppen op 390×844: alleen beschikbaar bij O11 buiten, vijf niet-overlappende rijen, Undo, libero als voorkeur, opnieuw loten, echte wissel en bewaren na verversen. Draai deze tegen de lokaal gebouwde app via `vite preview`; `TEST_URL` kiest het adres. Alleen fictieve lokale gegevens, alle API-verzoeken geblokkeerd.

### Automatisch actuele app bij openen/terugkeer

`server/tests/app-wakker-ui.cjs` test uitsluitend de lokaal gebouwde app. Mount de testbuild read-only als `/site`, start `vite preview` op 5190 en geef het adres via `TEST_URL` door. De browser onderschept twee nagebootste publicaties met de echte gebundelde code, zonder accounts/API-verkeer. Controleert opstarten, bundelen van focus/pageshow/visibility-events, dezelfde versie zonder herladen, nieuwe versie met behoud van score/tabblad/scroll, open invoer en lopende klok uitstellen, alsnog bijwerken en HTTP 503 zonder herlaadlus. De verversfunctie wacht op gegevensopslag en een geslaagde sync-status; geen nieuwe KNHB-broncontroles.
