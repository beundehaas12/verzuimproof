# Verzuimproof

Deze productiebuild bevat de thema’s Rust, Studio en Horizon. De afspraken en prijzen blijven demonstratiemateriaal. De site verstuurt geen aanvragen en er is geen database aangesloten. De Poortwachtercheck werkt volledig op het apparaat van de bezoeker.

## De site bekijken

Open **dist/index.html** met een moderne browser. Er is geen ontwikkelserver nodig. De knop **Thema** staat bovenaan, vlak voor de kennismakingsknop. Op kleinere schermen herken je hem aan het tweekleurige rondje.

- **Rust** is de standaard. Deze versie gebruikt groene accenten, een cursief lettertype in de koppen en een paginabrede foto.
- **Studio** gebruikt kobaltblauw, zachtgeel, een zwart-witportret, een eigen beeldmerk en een andere indeling voor de diensten, werkwijze en Poortwachtercheck.
- **Horizon** gebruikt een zon en duinen als beeldmerk, aubergine en terracotta op crème, twee illustraties en grote koppen in Newsreader. In dit ontwerp staan de twee diensten onder elkaar.

Met `?thema=horizon`, `?thema=studio` of `?thema=rust` open je rechtstreeks een variant. De knop bewaart de keuze lokaal wanneer de browser dat toestaat. Er worden geen afspraken of contactgegevens in die opslag gezet.

## Project

De broncode staat in **src**. De gegenereerde map **dist** bevat alleen de webbestanden. Het project gebruikt Node.js 22 of nieuwer, zonder extra npm-pakketten. De Node-scripts zijn getest met Node.js 24.

| Opdracht | Resultaat |
| --- | --- |
| `npm run build` | Bouwt dist opnieuw, valideert de scripts en geeft statische bestanden versienamen op basis van hun inhoud. |
| `npm test` | Bouwt opnieuw en controleert bestanden, cacheverwijzingen, thema’s, opslag en lokaal servergedrag. |
| `npm run dev` | Serveert src voor ontwikkeling. Ververs de browser na een wijziging. |
| `npm run preview` | Serveert de productiebuild op [het lokale adres](http://127.0.0.1:4173/). |
| `npm run bundle` | Levert een zelfstandig HTML-bestand met alle beelden, scripts, lettertypen en stijlen. |
| `node standalone.mjs --studio` | Levert na de build een zelfstandig HTML-bestand met Studio als eerste keuze. |
| `node standalone.mjs --horizon` | Levert na de build Verzuimproof-Horizon.html met Horizon als startthema. |

De Mac-starter opent de productiebuild in Horizon. Hij gebruikt standaard poort 4173 en kiest een vrije poort als die al in gebruik is. Stop de server met Ctrl+C. Je kunt ook het losse HTML-bestand rechtstreeks openen zonder server.

## Aanpassen

- **src/index.html** bevat de teksten, navigatie en drie varianten voor de openingssectie.
- **src/style.css** bevat de basis en de regels voor Studio en Horizon. **src/theme.js** kiest het thema en onthoudt de voorkeur.
- **src/app.js** bevat de vergelijker, voorbeeldtarieven, planner, bronverwijzingen en de tien momenten in de Poortwachtercheck.
- **src/assets** bevat de beelden, logo’s, lettertypen en hun licenties. [Beeldmateriaal.md](Beeldmateriaal.md) licht de fictieve fotografie en illustraties toe.
- [Poortwachter.md](Poortwachter.md) bevat het onderzoek met officiële bronnen.

## Eventueel later op Vercel

Gebruik de projectmap met package.json en vercel.json als hoofdmap. De configuratie kiest `npm run build` en publiceert uitsluitend dist. De optionele omgevingsvariabele SITE_URL bepaalt de canonieke URL en de deelafbeelding. Er is geen domein verzonnen.

De demonstratie blijft buiten de zoekindex via noindex. Werk vóór een commerciële lancering de prijzen, pakketten, privacytekst, contactgegevens en boekingsroute bij. Pas daarna de instelling voor indexering in build.mjs aan. De echte boekingsroute kan via bookingUrl bovenaan src/app.js worden aangesloten. Test de gekozen dienst en de bevestigingen voordat je klanten uitnodigt.
