# Verzuimproof

De website gebruikt alleen de lichte huisstijl Rust. Het logo, de kleuren en de indeling blijven gelijk bij een donkere systeeminstelling. Oude themalinks en opgeslagen themavoorkeuren hebben geen effect.

Op iOS geeft een leeg element boven de navigatie Safari een witte kleur voor de statusbalk. Bij een wisseling van de systeemweergave of schermstand verandert alleen de hoogte van dit onzichtbare element één frame van 11 naar 12 pixels. De pagina blijft normaal scrollen. Deze [WebKit-techniek](https://exsesx.dev/blog/en/safari-26-invisible-tint-sampler) is afhankelijk van de Safari-versie.

De website opent in het Nederlands. In het schermvullende mobiele menu kun je boven de contactknop wisselen tussen NL en EN. De tekst verandert direct en het menu blijft open. Op grotere schermen staat de taalknop naast Contact. Via de webserver kun je een Engelstalige pagina delen door `?lang=en` achter het adres te plaatsen. Bij een los HTML-bestand geldt de taalkeuze tot de pagina opnieuw wordt geopend.

De Dossier Check biedt een verzuimdossiercheck (€ 249) en een WIA-dossiercheck (€ 449), per dossier exclusief btw. De abonnementen Basis, Plus en Compleet hebben voorbeeldtarieven van € 149, € 249 en € 349 per maand. Het tarief voor casemanagement is op aanvraag. Op mobiel wissel je per dienst tussen de opties via tabs met prijzen. Op brede schermen staan de opties naast elkaar.

Het contactformulier toont bovenaan een vast onderwerp. Bij verzending bevat het formulier het onderwerp (`topic`), de plek van de oorspronkelijke knop (`source`), de naam, het e-mailadres, het telefoonnummer, de contactvoorkeur (`channel`) en een optioneel bericht (`message`). Elk artikel koppelt een eigen contactonderwerp aan de titel van het artikel als herkomst. Ook via een tussenstap in een dienstvenster blijft die titel bewaard.

## Contact via STRATO

Onder **Beheer → Contact** stel je de ontvanger van alle contactaanvragen in. Opslaan wijzigt de bestemming direct, ook tijdens onderhoud. De ontvanger blijft buiten openbare pagina’s, de inhoudsexport en publicatieversies. Het aparte adres onder **Openbare contactgegevens** verschijnt in de footer en is voor iedereen leesbaar. Vul daar alleen een werkend adres in, bijvoorbeeld een apart alias.

1. Sla de ontvanger op. Kies onder **STRATO koppelen** voor **Koppelsleutel kopiëren**.
2. Open in Vercel het project en ga naar **Settings → Environment Variables**. Gebruik uitsluitend **Production**. Stel `VP_CONTACT_KEY` in als Secret met de gekopieerde sleutel. Deze sleutel geeft de server toegang tot het bezorgadres en het gekozen onderwerp.
3. Vul voor `VP_SMTP_USER` het volledige aanmeldadres van de verzendende STRATO-mailbox in. Gebruik bij voorkeur een aparte mailbox voor de website. Zet het bijbehorende mailboxwachtwoord als Secret in `VP_SMTP_PASSWORD`. Deel geen wachtwoord of sleutel via Git of chat.
4. Kies **Redeploy**. Klik in **Beheer → Contact** op **Testmail sturen** en controleer de inbox en spammap. De bevestiging geeft aan dat STRATO de mail heeft geaccepteerd. Controleer de ontvangst ook met een echte formulieraanvraag.

De Vercel-functie `/api/contact` verzendt via TLS naar `smtp.strato.de` op poort 465. De bezoeker staat in Reply-To. Het CMS bewaart geen aanvragen. Bij een verzendfout blijft de invoer staan tot de bezoeker het formulier sluit. Zonder configuratie toont de website de openbare contactmogelijkheden. Lokale en redactionele voorbeelden versturen geen mail.

## Experts

Via **Aanmelden als expert** onderaan elke pagina kunnen zelfstandigen zich aanmelden voor toekomstige opdrachten. De aanmelding vraagt voornaam, achternaam, e-mailadres, telefoonnummer, een pdf van maximaal 3 MB en toestemming voor maximaal één jaar. Voorbeelden versturen geen gegevens. De Nederlandse en Engelse toestemmingszinnen hebben dezelfde versie `expert-pool-v1`. Bewaar bij een wijziging de oude tekst in de versiegeschiedenis en verhoog de versie in formulier, API en database.

Onder **Website → Experts** zoek je in de actuele aanmeldingen op naam, e-mail of telefoonnummer. Daar kun je iemand mailen of bellen en het cv downloaden. Controleer het bestand voor je het opent. De website controleert het pdf-formaat en de grootte, maar scant niet op malware. Er gaat geen kopie naar de contactmailbox, nieuwsbrief of inhoudsexport.

Op **Overzicht** en bij **Experts** verschijnt een melding zodra er cv’s binnen twee maanden verlopen. Klik op de melding om de betreffende experts te zien, met de eerstvolgende vervaldatum bovenaan. Via **Alle experts** ga je terug naar de hele pool.

Voor intrekking toont de expertpool het privacyadres uit Bedrijfsgegevens. Zonder dat adres verschijnt het openbare e-mailadres uit Contact of, als dat ontbreekt, het telefoonnummer. Bij intrekking verifieer je het verzoek, verwijder je de betreffende aanmeldingen met het prullenbakje en wis je eventuele gedownloade kopieën. Het dashboard sluit de toegang meteen af en verwijdert ook het cv uit Storage. Als Storage dit niet bevestigt, zie je een waarschuwing en volgt er op zondag een nieuwe controle. De aanmelding vervalt op de laatste wekelijkse opruimronde binnen de termijn van één jaar. [Opslag en opruiming](supabase/README.md#expertpool) beschrijft de technische verwerking.

## Nieuwsbrief

Op de gewone website staat het inschrijfformulier boven de footer. Alleen het e-mailadres is nodig. In de editorpreview worden geen inschrijvingen opgeslagen. De draaiende website gebruikt ook lokaal de gekoppelde Supabase-database.

Open **Website → Nieuwsbrief** in het beheer. Zoek op e-mailadres, filter op taal en kies **CSV exporteren**. Zonder filters krijg je alle inschrijvingen. Een export bevat alle pagina’s van de selectie en gebruikt UTF-8 met komma’s als scheidingsteken.

| Keuze | Kolommen |
|---|---|
| Mailchimp | `Email Address` |
| Brevo | `EMAIL` |
| Algemene CSV | `email`, `language`, `subscribed_at` |

Controleer bij import de veldkoppeling voor e-mailadres. De website verstuurt geen nieuwsbrieven of bevestigingsmails.

### Afmeldingen verwerken

Via **Privacy → Nieuwsbrief afmelden** kan een bezoeker een e-mailadres direct van de actieve lijst halen. Vanaf dat moment ontbreekt het in nieuwe exports. De website controleert geen mailbox en geeft voor elk geldig adres dezelfde bevestiging.

Onder **Nieuwsbrief** verschijnt **Afmeldingen** zodra er een openstaande afmelding is. Schrijf deze adressen vóór elke verzending ook uit in je nieuwsbriefsoftware als je ze al hebt geïmporteerd. Klik daarna per adres op het vinkje en bevestig met **Als verwerkt markeren**. Dat verwijdert het adres uit de database. Als je nog geen adressen hebt geïmporteerd, kun je de afmeldingen meteen als verwerkt markeren.

De nieuwsbriefsoftware en de website synchroniseren niet automatisch. Verwerk afmeldingen vanuit de verzenddienst ook in het dashboard via **Uitschrijven**. Behoud de afmeldingen in de verzenddienst bij volgende imports.

## De site bekijken

Voer bij een nieuwe installatie eerst `npm ci` uit in de projectmap. De Mac-starters installeren het pakket voor beeldverwerking automatisch als het ontbreekt.

Op de Mac bouwt **Start-Verzuimproof.command** de site en opent die in je browser. Deze versie is alleen op de Mac bereikbaar. Je kunt na een build ook **dist/index.html** rechtstreeks openen.

Bij een draaiende productiepreview kun je na `npm run build` de pagina verversen. De preview vindt de nieuwe CSS- en JavaScript-bestanden automatisch. Herstart de server wel als de servercode zelf is gewijzigd.

## Websitebeheer

De [roadmap](ROADMAP.md) volgt de voortgang van de aansluiting op Supabase. Werk bij elke gecontroleerde oplevering het bijbehorende vinkje bij. Laat de stap open als de eindcontrole nog ontbreekt.

Start met `npm run dev` en open [het dashboard](http://127.0.0.1:4174/admin/) en [de website](http://127.0.0.1:4174/) in twee tabbladen. Controleer wijzigingen door de website te verversen. Als de Mac-starter een andere poort kiest, gebruik dan voor beide tabbladen het adres uit Terminal. Voeg voor het dashboard `/admin/` toe.

Log in met het e-mailadres en wachtwoord van het handmatig aangemaakte, bevestigde Supabase-account. Alleen de eerder gekoppelde gebruikers-ID heeft beheerrechten. De lokale preview bewaart de Supabase-sessie in de sessieopslag van dit tabblad. Bij verversen controleert het dashboard je toegang opnieuw. Na uitloggen of na maximaal acht uur is een nieuwe aanmelding nodig. Als je browser sessieopslag blokkeert, vervalt de lokale aanmelding bij herladen. De online versie gebruikt de serverroute met HttpOnly-cookies.

**De werkversie en publicatie staan in Supabase.** Start de gekoppelde preview met `npm run build` en `PORT=4174 node server.mjs`. Oudere versies uit de browser zijn bij Versies apart te vergelijken op het adres en de poort waar ze zijn opgeslagen. Ze worden nooit vanzelf overgenomen. De [roadmap](ROADMAP.md) toont de status per fase.

1. Open **Pagina’s** voor de sectievolgorde, paginagegevens, navigatie, footer en informatievensters. De inhoud van een nieuwe pagina bestaat uit losse blokken. Bij **Boventitel** kun je een categorie boven de paginatitel tonen. Je kunt vanuit de footer en CTA’s naar die pagina linken. Onder **Startpagina** versleep je secties aan de zes puntjes. Je kunt ook met de pijltjestoetsen verplaatsen. Kies daarna **Opslaan**.
2. Bij **Kennisbank** maak je een artikel. Kies vóór publicatie een **Categorie**. De Engelse naam komt automatisch mee. Met **Nieuwe categorie** voeg je beide namen toe. Sla daarna het artikel op om de categorie te bewaren. Begin met een praktische gids, een praktijkvoorbeeld of je eigen indeling. Bij **Dupliceren** wordt de kopie meteen als privéconcept opgeslagen. Wacht op de bevestiging voordat je ververst. Latere wijzigingen bewaar je met **Concept opslaan**. Klik op het plusje boven of tussen de blokken om daar een alinea, tussenkop, citaat of CTA in te voegen. Sleep een blok aan de zes puntjes naar de groene lijn of verplaats het met de pijltjes. Met Escape annuleer je het slepen. Pas ook de CTA onderaan aan. Kies **Concept opslaan** om privé verder te schrijven. Met **Publiceren** zet je het artikel online.
3. Bij **Diensten** kies je één venster of een vergelijking met pakketten. Naam, prijs, pluspunten en acties worden op de kaart en in het venster verwerkt. Trainingen heeft een eigen sectie. De oorspronkelijke diensten kun je verbergen. Zelf toegevoegde diensten kun je ook verwijderen.
4. In **CTA’s** beheer je de bibliotheek met losse knoppen en volledige blokken. Kies **Nieuwe CTA** en vul de tekst en bestemming in. In een artikel of pagina kun je met **CTA kiezen** een bestaande CTA koppelen of met **Nieuwe CTA** direct een toevoegen aan de bibliotheek én de tekst. Dit kan ook bij de afsluiting. Klik op het aantal plekken om de gekoppelde onderdelen te openen. Na opslaan werkt de CTA op alle gekoppelde plekken door. Sla de plaatsing in de tekst apart op met het artikel of de pagina. Met **Hier tonen** regel je de zichtbaarheid per plek. Dupliceer een CTA in de bibliotheek en kies **Vervangen** als je een eigen variant nodig hebt. Verwijder eerst alle koppelingen voordat je de CTA zelf verwijdert.
5. Met **NL** en **EN** bovenaan wissel je de taal van de hele inhoud. In artikelen en pagina’s kun je ook per blok wisselen. Klik daarvoor naast de bloknaam op **NL** of **EN**. Bij een CTA opent **Bewerken** dan in de gekozen taal. Stel onder **Talen** de standaardtaal in. Vul de verplichte teksten in voor alle actieve talen. **Contact** bevat het telefoonnummer, een optioneel e-mailadres in de footer, contactonderwerpen, formulierteksten, foutmeldingen en bevestigingen.
6. Met **Opslaan** of Cmd/Ctrl + S bewaar je alleen het geopende onderdeel. Een wijziging aan online inhoud verschijnt meteen op de site. Bij een concept bewaart de sneltoets het concept privé. **Voorbeeld** opent het werk vanuit het actieve beheertabblad. Niet-opgeslagen tekst op andere schermen blijft in dit tabblad beschikbaar tot je het vernieuwt of sluit.
7. In de editor van een artikel of pagina kun je met **Publicatie inplannen** een tijdstip kiezen. Bij **Versies** kun je de planning annuleren om verder te werken. Met **Offline halen** zet je online inhoud na bevestiging terug naar een privéconcept. **Alle wijzigingen terugdraaien** verwijdert na bevestiging ook de opgeslagen concepten. Vanaf de tweede publicatie kun je een eerdere uitgave herstellen als er geen openstaande wijzigingen meer zijn.
8. **JSON exporteren** bewaart de inhoud en de uploads op je computer. De meegeleverde foto’s staan in `src/assets`. Een export bevat geen aanmeldgegevens of sessies.
9. Kies in **Media** of bij een artikelkaart **Afbeelding uploaden**. JPG, JPEG, PNG en WebP mogen maximaal 12 MB per bestand zijn. Exporteer een HEIC-foto eerst als JPEG. De browser maakt een WebP van maximaal 1800 pixels op de langste zijde en maximaal 2 MB. Sla na het kiezen ook het artikel of de sectie op om de foto daar te gebruiken.
10. Open in **Media** een ongebruikte upload en kies **Foto verwijderen**. Na **Definitief verwijderen** verdwijnt ook het bestand uit de privébucket. Foto’s in concepten, online inhoud of geplande publicaties zijn beschermd. Als alleen een oude versie de foto nog gebruikt, zie je vooraf een waarschuwing. Bij een onderbreking kun je de opdracht hervatten met **Verwijderen afronden**.

### Contact, bedrijf en privacy

Open **Website → Contact** voor je openbare telefoonnummer en e-mail. De ontvanger van het contactformulier blijft een aparte, interne instelling.

De website, onderhoudspagina en foutpagina’s delen één voettekst. **Ontdek** en **Informatie** staan op mobiel onder elkaar en op grotere schermen naast elkaar. Tijdens onderhoud vervallen **Ontdek** en **Cookiekeuze**. Bezoekers kunnen de beschikbare bedrijfsgegevens en privacyverklaring zonder JavaScript openen. Vul je KVK-nummer en btw-id in om ze bij de copyrightregel te tonen. Lege nummers en links blijven verborgen.

- **Bedrijfsgegevens** bevat de geregistreerde naam, handelsnaam, rechtsvorm, statutaire zetel, KVK-nummer, btw-id en vestigingsadres. Hier staan ook de contactadressen voor privacy, FG en klachten, de datum van de privacyverklaring en de HTTPS-link naar de voorwaarden. Onder de uitklapbare koppen beheer je de dienstverlening, beroepsinformatie en klachtenprocedure.
- **Privacyverklaring** opent dezelfde editor als **Pagina’s → Privacy**. Per onderwerp kun je de doelen, grondslagen, bewaartermijnen, gegevensstromen en rechten beschrijven. De korte teksten voor contact en nieuwsbrief staan ook bij hun formulier. De toelichting bij de expertpool staat ook in het aanmeldformulier. Bewerk alleen de uitleg. De technische bewaartermijnen en de toestemmingszin veranderen hiermee niet.
- De vaste gegevens gelden voor beide talen. Bij de nieuwe tekstvelden toont de website de beschikbare taal als de vertaling ontbreekt. Als beide leeg zijn, blijft de aanvulling weg. Voor de introducties van de nieuwsbrief en expertpool zie je dan de standaardtekst uit het sjabloon.
- **Voorbeeld** toont het werk in de editor. **Voorbeeld onderhoud** toont de openbare gegevens, voorwaarden en de relevante privacyteksten voor de onderhoudspagina, inclusief nog niet opgeslagen wijzigingen. **Opslaan** werkt per scherm. Ook tijdens onderhoud kan opgeslagen informatie meteen openbaar zijn. Controleer het resultaat via **Onderhoud → Bekijk als bezoeker**.

### Onderhoudsmodus

Open [Website → Onderhoud](https://verzuimproof.vercel.app/admin/#onderhoud). Via **Bekijk als bezoeker** zie je vooraf de melding in beide talen met het gepubliceerde telefoonnummer, de bedrijfsgegevens en de privacy-informatie. De schakelaar vraagt om bevestiging. Daarna geldt de wijziging direct bij de volgende paginalaad, ook voor artikelen en losse pagina’s.

Met een geldige beheersessie zie je op hetzelfde domein de gewone website. Via **Website** rechtsboven open je de gepubliceerde versie. **Voorbeeld** in de editor blijft bedoeld voor je bewerkingen. Houd voor de lokale voorvertoning het aangemelde beheertabblad open op dezelfde host en poort. Test de bezoeker apart in een privévenster.

Onderhoud staat los van de inhoud. Publicaties en de planning lopen door. Bij uitschakelen wordt de nieuwste gepubliceerde versie weer zichtbaar. Ook lokaal wijzig je de instelling van dezelfde Supabase-omgeving. Gebruik de voorbeeldknop voor een test zonder impact op bezoekers.

### Verbruik van Supabase en Vercel

De browser probeert eerst de ingebouwde WebP-encoder en laadt alleen bij een probleem de extra encoder in het dashboard. Het origineel blijft op het apparaat. Het dashboard haalt eigen uploads pas op als ze in beeld komen, als een voorbeeld ze nodig heeft of bij een volledige export. Het hergebruikt de opgehaalde foto’s in hetzelfde tabblad tot afmelden of verversen.

De periodieke sessiecontrole slaat verborgen en ongebruikte tabbladen over. Bij terugkeer na vier minuten zonder bevestigde sessie volgt opnieuw een controle. Beheeracties blijven afzonderlijk beveiligd.

Elke nieuwe publieke paginalaad gebruikt de bestaande Vercel-functie en één aanroep van `vp_website`. De browser gebruikt de meegeleverde publicatie. Voor eigen foto’s zijn afzonderlijke verzoeken nodig. Controleer bij groei het aantal functieaanroepen en het dataverkeer in Vercel en het uitgaande verkeer van Database en Storage in Supabase. Vergelijk gelijkwaardige periodes per 1000 paginaweergaven en houd beheertests apart.

### Cookiekeuze

Onder **Pagina’s → Cookiebanner** bewerk je de teksten in beide talen. Met **Voorbeeld** kun je de banner ook na een eerdere keuze bekijken. Dit voorbeeld en het losse HTML-bestand bewaren de testkeuze alleen op de geopende pagina.

Op de tweetalige website verschijnt de banner bij het eerste bezoek. Sluiten laat de keuze open. De site schrijft pas na een keuze de cookie `vp_choice_v1` voor 180 dagen. Bij weigeren bevat die alleen `declined`. Na toestemming bevat die `nl` of `en` en werkt de taalknop de voorkeur bij. Via **Cookiekeuze** in de voettekst kun je de toestemming intrekken. Een expliciete taal in de URL heeft voorrang. De keuze geldt alleen voor de taalvoorkeur. Er zijn geen analyse- of advertentiescripts gekoppeld.

### Aansluiten op een backend

- **cms.mjs** bouwt de beheermodules voor de ontwikkelserver en de productiebuild. De publieke site laadt de editor alleen op de beheerroute. **src/cms/boot.js** start de normale site of de lokale weergave.
- **src/cms/content.js** maakt de begininhoud uit het bestaande HTML-sjabloon en de artikelbestanden. **src/cms/labels.js** bevat de gedeelde contactonderwerpen en meldingen. **src/cms/editors.js** en **src/cms/fields.js** genereren de formulieren. **src/cms/admin.js** regelt de werkwijze en navigatie.
- **src/cms/convert.js** vertaalt het dashboard naar afzonderlijke databaseonderdelen. **src/cms/workspace.js** leest ze terug en bepaalt de wijzigingen. De oudere browsergegevens zijn beschikbaar via **src/cms/repository.js**.
- **src/cms/ctas.js** zet bestaande knoppen en contactblokken bij het openen om naar afzonderlijke bibliotheekitems. De JSON-export gebruikt versie 2 met definities in `content.ctas`. Een plaatsing bewaart alleen `ctaId`, `type` en `hidden`. De koppelingen worden bij weergave ingevuld door `resolveCtas`. Bewaar de verwijzingen in de backend en controleer bij verwijderen ook de koppelingen in concepten.
- De JSON-export heeft velden `version`, `content` en `media`. Vertalingen zijn paren in volgorde Nederlands en Engels. CTA’s verwijzen naar stabiele dienst-, pakket- en document-ID’s. De vaste secties gebruiken de veldvolgorde van de selectors in `bindings`. Geef die velden bij structurele sjabloonwijzigingen vaste sleutels of migreer bestaande waarden.
- **src/cms/preview.js** en **src/render.js** verzorgen de website en voorbeelden. Het voorbeeld gebruikt een tijdelijk kanaal met het geopende beheertabblad. **src/cms/website.js** laadt uitsluitend een gepubliceerde versie.
- **api/admin.mjs** verzorgt de online beheersessie en **api/page.mjs** de metadata en paginaroutes. **api/site.mjs** levert de openbare gegevens, foto's en sitemap. Zie [Supabase](supabase/README.md) voor de controles en de resterende stappen.

## Op je telefoon via wifi

Verbind je telefoon en je Mac met hetzelfde vertrouwde netwerk. Dubbelklik op **Start-Verzuimproof-Wifi.command** of voer in de projectmap `npm run dev -- --lan` uit. Open op je telefoon het volledige adres dat Terminal toont, inclusief `http://` en het poortnummer. De server kiest een privéadres van de Mac. Als er geen of meerdere privéadressen zijn, meldt de server dat en start hij niet.

Iedereen die dit adres op het lokale netwerk kan bereiken, kan de website bekijken. Laat het Terminal-venster open tijdens het testen. Ververs de pagina na wijzigingen en stop de server daarna met Ctrl+C.

## Project

De broncode staat in **src**. De gegenereerde map **dist** bevat alleen de webbestanden. Het project gebruikt Node.js 22 of nieuwer en `@stacksjs/ts-webp` voor browsers zonder WebP-encoder. De Node-scripts zijn getest met Node.js 24.

| Opdracht | Resultaat |
| --- | --- |
| `npm run build` | Bouwt dist opnieuw, valideert de scripts en geeft statische bestanden versienamen op basis van hun inhoud. |
| `npm test` | Bouwt opnieuw en controleert bestanden, cacheverwijzingen, de lichte huisstijl en lokaal servergedrag. |
| `npm run dev` | Serveert src voor ontwikkeling op deze computer. |
| `npm run dev -- --lan` | Serveert src op het privéadres van de computer. |
| `npm run preview` | Serveert de productiebuild met gepubliceerde inhoud uit Supabase op [het lokale adres](http://127.0.0.1:4174/). Gebruik `VP_SITE=static npm run preview` voor een losse voorvertoning van de meegeleverde inhoud. |
| `npm run bundle` | Maakt Verzuimproof-Rust.html met alle beelden, scripts, lettertypen en stijlen. |

## Kennisbank

Op mobiel kun je door de nieuwste kaarten vegen. De kaarten tonen een foto. De artikelpagina toont de titel, categorie en leestijd op een witte achtergrond.

Kopieer een bestand uit **src/artikelen** en geef het een unieke naam met kleine letters, cijfers en koppeltekens. De bestandsnaam bepaalt het vaste adres. Zo wordt `dossiernotitie.json` de pagina `/artikelen/dossiernotitie.html`. Laat de naam na publicatie gelijk zodat gedeelde links blijven werken. De namen overzicht en overzicht met een paginanummer zijn gereserveerd.

- Vul de publicatiedatum in als `JJJJ-MM-DD`, eventueel met tijd en tijdzone. Het nieuwste artikel komt eerst. Bij een gelijke datum en tijd bepaalt de bestandsnaam de volgorde. Alle bestanden in deze map worden gepubliceerd, ook met een datum in de toekomst.
- Zet de foto als WebP in **src/assets** en vul de bestandsnaam in bij `image`. Gebruik bij voorkeur een liggende foto van 1140 × 760 pixels met het onderwerp in het midden.
- Vul voor `alt`, `category`, `title` en `summary` eerst de Nederlandse en daarna de Engelse tekst in. Zet in beide titels eventueel één `\n` vóór het deel dat in de paginakop cursief mag staan. Op de kaart en in het browsertabblad komt daar een spatie. In `body` begint elk blok met `p` voor een alinea, `h2` voor een tussenkop of `blockquote` voor een uitgelicht voorbeeld. Daarna volgen beide teksten in dezelfde volgorde.
- Voeg voor een dienst een blok toe zoals `["service", "wia", "Bekijk de WIA-check", "See the WIA review"]`. De opties `verzuim`, `wia`, `abonnementen` en `samenwerking` openen een dienstvenster. Met `trainingen` scrol je naar de trainingssectie op de homepage. De beide navigatiemenu’s linken ook direct naar die sectie.
- Leg in `contact` het vaste onderwerp uit de lijst in **src/cms/labels.js** vast bij `topic`. De velden `question`, `explanation` en `label` bevatten de twee taalversies. Optionele bronlinks in `sources` bevatten het HTTPS-adres en de twee linkteksten.
- Controleer de pagina via `npm run dev`. De build maakt de kaart, leestijd, pagina en navigatie aan. Bij meer dan drie artikelen verschijnt **Bekijk de kennisbank** onder de drie nieuwste kaarten. Het overzicht toont negen artikelen per pagina.

## Aanpassen

- **Vergelijkingen** gebruiken één indeling. Op mobiel staan de keuzeknoppen met naam en prijs onder de kop. Alleen de uitleg en de lijst scrollen. De knop voor de gekozen optie blijft onderaan staan. Op brede schermen staat elke knop in de bijbehorende kaart.
- Koppel een rij `.plan-tabs` via `data-section` aan de sectie en elke tab via `aria-controls` aan de bijbehorende kaart. Zet de rij vóór `.dialog-body` en de actie in de kaart. Dezelfde code regelt de selectie, de knop en de terugweg voor alle vergelijkingen.
- **Telefoonnummer** staat in de bovenbalk in **src/index.html**. Alle belopties kopiëren de zichtbare tekst, de internationale telefoonlink en de Nederlandstalige en Engelstalige labels.
- Het woordmerk in de navigatie, het mobiele menu en de voettekst staat als tekst in **src/index.html**. De regels voor `.brand` in **src/style.css** bepalen de kleuren en gewichten van DM Sans.
- **src/index.html** bevat de navigatie, de tarieven, het contactformulier en de teksten. Zet Engelse vertalingen op de afzonderlijke tekstelementen in `data-en`. De attributen `data-en-label`, `data-en-alt` en `data-en-content` vertalen toegankelijkheidslabels, beeldbeschrijvingen en de metabeschrijving.
- **src/style.css** bevat de huisstijl Rust, de navigatiebalk en de aanpassingen voor verschillende schermgroottes.
- **src/app.js** regelt de taalkeuze, dialoogvensters, de vergelijking van dossierchecks en abonnementen en het contactformulier.
- **src/form-success.js** regelt het vinkje, de focus en het wisselen tussen invoer en bevestiging. Gebruik `formSuccess` voor een compacte melding op de plek van het formulier, zoals bij de nieuwsbrief. Gebruik `dialogReceipt(form, heading)` voor een bevestiging in hetzelfde venster. Roep na een geslaagde verzending `show(tekst, regels)` aan. De tekst kan beginnen met een korte aanhef zoals ‘Bedankt!’. De optionele regels tonen een samenvatting, zoals het onderwerp en de contactvoorkeur. Houd persoonsgegevens buiten die samenvatting.
- De pictogrammen komen uit [Lucide](https://lucide.dev/) 0.544.0. De SVG-vormen uit `lucide-react` staan als symbolen met het voorvoegsel `lucide-` in **src/index.html**. Voor het groene CROV-zegel gebruiken we `badge-check` met een witte vink. De [licentietekst](src/assets/lucide-LICENSE.txt) gaat mee in de productiebuild en in het losse HTML-bestand.
- **src/assets** bevat de foto’s, de lettertypen en hun licenties. [Beeldmateriaal.md](Beeldmateriaal.md) licht de fictieve fotografie toe.
- [Poortwachter.md](Poortwachter.md) bevat de achtergrondinformatie en bronnen voor de Dossier Check en CROV.

## Publiceren op Vercel

Gebruik de projectmap met package.json en vercel.json als hoofdmap. De build maakt dist en de serverfuncties staan in api. De Vercel-build gebruikt `VP_SITE=server`. De serverfunctie haalt gepubliceerde inhoud op uit Supabase. Het basisadres voor de sitemap en canonieke links komt uit `SITE_URL` of het door Vercel ingestelde productiedomein.

Indexering blijft standaard uitgeschakeld. Pas na controle van inhoud, prijzen, contactmail en privacy kan `VP_INDEX=1` worden gezet voor de productieomgeving.
