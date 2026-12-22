# Verzuimproof

De website gebruikt alleen de lichte huisstijl Rust. Het logo, de kleuren en de indeling blijven gelijk bij een donkere systeeminstelling. Oude themalinks en opgeslagen themavoorkeuren hebben geen effect.

Op iOS geeft een leeg element boven de navigatie Safari een witte kleur voor de statusbalk. Bij een wisseling van de systeemweergave of schermstand verandert alleen de hoogte van dit onzichtbare element één frame van 11 naar 12 pixels. De pagina blijft normaal scrollen. Deze [WebKit-techniek](https://exsesx.dev/blog/en/safari-26-invisible-tint-sampler) is afhankelijk van de Safari-versie.

De website opent in het Nederlands. In het schermvullende mobiele menu kun je boven de contactknop wisselen tussen NL en EN. De tekst verandert direct en het menu blijft open. Op grotere schermen staat de taalknop naast Contact. Via de webserver kun je een Engelstalige pagina delen door `?lang=en` achter het adres te plaatsen. Bij een los HTML-bestand geldt de taalkeuze tot de pagina opnieuw wordt geopend.

De Dossier Check biedt een verzuimdossiercheck (€ 249) en een WIA-dossiercheck (€ 449), per dossier exclusief btw. De abonnementen Basis, Plus en Compleet hebben voorbeeldtarieven van € 149, € 249 en € 349 per maand. Het tarief voor casemanagement is op aanvraag. Op mobiel wissel je per dienst tussen de opties via tabs met prijzen. Op brede schermen staan de opties naast elkaar.

Het contactformulier toont bovenaan een vast onderwerp. Bij verzending bevat het formulier het onderwerp (`topic`), de plek van de oorspronkelijke knop (`source`), de naam, het e-mailadres, het telefoonnummer, de contactvoorkeur (`channel`) en een optioneel bericht (`message`). Elk artikel koppelt een eigen contactonderwerp aan de titel van het artikel als herkomst. Ook via een tussenstap in een dienstvenster blijft die titel bewaard.

De functie `sendRequest` simuleert een geslaagde verzending. Er gaat geen e-mail uit en er is geen database aangesloten. De gegevens worden na de bevestiging of bij sluiten gewist. Het formulier toont fouten per veld. Bij een verzendfout blijft de invoer beschikbaar voor een nieuwe poging.

## De site bekijken

Op de Mac bouwt **Start-Verzuimproof.command** de site en opent die in je browser. Deze versie is alleen op de Mac bereikbaar. Je kunt na een build ook **dist/index.html** rechtstreeks openen.

Bij een draaiende productiepreview kun je na `npm run build` de pagina verversen. De preview vindt de nieuwe CSS- en JavaScript-bestanden automatisch. Herstart de server wel als de servercode zelf is gewijzigd.

## Op je telefoon via wifi

Verbind je telefoon en je Mac met hetzelfde vertrouwde netwerk. Dubbelklik op **Start-Verzuimproof-Wifi.command** of voer in de projectmap `npm run dev -- --lan` uit. Open op je telefoon het volledige adres dat Terminal toont, inclusief `http://` en het poortnummer. De server kiest een privéadres van de Mac. Als er geen of meerdere privéadressen zijn, meldt de server dat en start hij niet.

Iedereen die dit adres op het lokale netwerk kan bereiken, kan de website bekijken. Laat het Terminal-venster open tijdens het testen. Ververs de pagina na wijzigingen en stop de server daarna met Ctrl+C.

## Project

De broncode staat in **src**. De gegenereerde map **dist** bevat alleen de webbestanden. Het project gebruikt Node.js 22 of nieuwer, zonder extra npm-pakketten. De Node-scripts zijn getest met Node.js 24.

| Opdracht | Resultaat |
| --- | --- |
| `npm run build` | Bouwt dist opnieuw, valideert de scripts en geeft statische bestanden versienamen op basis van hun inhoud. |
| `npm test` | Bouwt opnieuw en controleert bestanden, cacheverwijzingen, de lichte huisstijl en lokaal servergedrag. |
| `npm run dev` | Serveert src voor ontwikkeling op deze computer. |
| `npm run dev -- --lan` | Serveert src op het privéadres van de computer. |
| `npm run preview` | Serveert de productiebuild op [het lokale adres](http://127.0.0.1:4173/). |
| `npm run bundle` | Maakt Verzuimproof-Rust.html met alle beelden, scripts, lettertypen en stijlen. |

## Kennisbank

Op mobiel kun je door de nieuwste kaarten vegen. De kaarten tonen een foto. De artikelpagina toont de titel, categorie en leestijd op een witte achtergrond.

Kopieer een bestand uit **src/artikelen** en geef het een unieke naam met kleine letters, cijfers en koppeltekens. De bestandsnaam bepaalt het vaste adres. Zo wordt `dossiernotitie.json` de pagina `/artikelen/dossiernotitie.html`. Laat de naam na publicatie gelijk zodat gedeelde links blijven werken. De namen overzicht en overzicht met een paginanummer zijn gereserveerd.

- Vul de publicatiedatum in als `JJJJ-MM-DD`, eventueel met tijd en tijdzone. Het nieuwste artikel komt eerst. Bij een gelijke datum en tijd bepaalt de bestandsnaam de volgorde. Alle bestanden in deze map worden gepubliceerd, ook met een datum in de toekomst.
- Zet de foto als WebP in **src/assets** en vul de bestandsnaam in bij `image`. Gebruik bij voorkeur een liggende foto van 1140 × 760 pixels met het onderwerp in het midden.
- Vul voor `alt`, `category`, `title` en `summary` eerst de Nederlandse en daarna de Engelse tekst in. Zet in beide titels eventueel één `\n` vóór het deel dat in de paginakop cursief mag staan. Op de kaart en in het browsertabblad komt daar een spatie. In `body` begint elk blok met `p` voor een alinea, `h2` voor een tussenkop of `blockquote` voor een uitgelicht voorbeeld. Daarna volgen beide teksten in dezelfde volgorde.
- Voeg voor een dienst een blok toe zoals `["service", "wia", "Bekijk de WIA-check", "See the WIA review"]`. De opties `verzuim`, `wia`, `abonnementen` en `samenwerking` openen een dienstvenster. Met `trainingen` scrol je naar de trainingssectie op de homepage. De beide navigatiemenu’s linken ook direct naar die sectie.
- Leg in `contact` het vaste onderwerp uit de lijst in **src/app.js** vast bij `topic`. De velden `question`, `explanation` en `label` bevatten de twee taalversies. Optionele bronlinks in `sources` bevatten het HTTPS-adres en de twee linkteksten.
- Controleer de pagina via `npm run dev`. De build maakt de kaart, leestijd, pagina en navigatie aan. Bij meer dan drie artikelen verschijnt **Bekijk de kennisbank** onder de drie nieuwste kaarten. Het overzicht toont negen artikelen per pagina.

## Aanpassen

- **Vergelijkingen** gebruiken één indeling. Op mobiel staan de keuzeknoppen met naam en prijs onder de kop. Alleen de uitleg en de lijst scrollen. De knop voor de gekozen optie blijft onderaan staan. Op brede schermen staat elke knop in de bijbehorende kaart.
- Koppel een rij `.plan-tabs` via `data-section` aan de sectie en elke tab via `aria-controls` aan de bijbehorende kaart. Zet de rij vóór `.dialog-body` en de actie in de kaart. Dezelfde code regelt de selectie, de knop en de terugweg voor alle vergelijkingen.
- **Telefoonnummer** staat in de bovenbalk in **src/index.html**. Alle belopties kopiëren de zichtbare tekst, de internationale telefoonlink en de Nederlandstalige en Engelstalige labels.
- Het woordmerk in de navigatie, het mobiele menu en de voettekst staat als tekst in **src/index.html**. De regels voor `.brand` in **src/style.css** bepalen de kleuren en gewichten van DM Sans.
- **src/index.html** bevat de navigatie, de tarieven, het contactformulier en de teksten. Zet Engelse vertalingen op de afzonderlijke tekstelementen in `data-en`. De attributen `data-en-label`, `data-en-alt` en `data-en-content` vertalen toegankelijkheidslabels, beeldbeschrijvingen en de metabeschrijving.
- **src/style.css** bevat de huisstijl Rust, de navigatiebalk en de aanpassingen voor verschillende schermgroottes.
- **src/app.js** regelt de taalkeuze, dialoogvensters, de vergelijking van dossierchecks en abonnementen en het contactformulier.
- De pictogrammen komen uit [Lucide](https://lucide.dev/) 0.544.0. De SVG-vormen uit `lucide-react` staan als symbolen met het voorvoegsel `lucide-` in **src/index.html**. Voor het groene CROV-zegel gebruiken we `badge-check` met een witte vink. De [licentietekst](src/assets/lucide-LICENSE.txt) gaat mee in de productiebuild en in het losse HTML-bestand.
- **src/assets** bevat de foto’s, de lettertypen en hun licenties. [Beeldmateriaal.md](Beeldmateriaal.md) licht de fictieve fotografie toe.
- [Poortwachter.md](Poortwachter.md) bevat de achtergrondinformatie en bronnen voor de Dossier Check en CROV.

## Eventueel later op Vercel

Gebruik de projectmap met package.json en vercel.json als hoofdmap. De configuratie kiest `npm run build` en publiceert uitsluitend dist. De optionele omgevingsvariabele SITE_URL bepaalt de canonieke URL en de deelafbeelding. Er is geen domein verzonnen.

De demonstratie blijft buiten de zoekindex via noindex. Controleer vóór een commerciële lancering de prijzen en pakketten, sluit het formulier aan op een eigen ontvangstadres en werk de privacytekst bij. Controleer de ontvangst en bevestiging voor beide talen en contactkanalen. Pas daarna de instelling voor indexering in build.mjs aan.
