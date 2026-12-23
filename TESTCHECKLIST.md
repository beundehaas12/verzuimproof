# Verzuimproof · Handmatige testchecklist

[Dashboard openen](http://127.0.0.1:4174/admin/) · [Website openen](http://127.0.0.1:4174/) · [Roadmap](ROADMAP.md)

**Afgerond op 23 december 2026** — 58 van 58 handmatige tests geslaagd. Alle bevindingen zijn gesloten.

**Let op** — Het lokale dashboard gebruikt de echte Supabase-database. Wijzigingen aan online inhoud zijn na opslaan direct zichtbaar. Noteer de oorspronkelijke waarden, werk waar mogelijk met een kopie en herstel de wijzigingen na je test. Gebruik geen fictief telefoonnummer op de openbare website.

## Resultaten doorgeven

Geef de nummers en de uitkomst door, bijvoorbeeld *“1.1 t/m 1.5 geslaagd. Bij 2.3 zie ik na verversen nog de oude footer in Safari op mijn iPhone.”* Je kunt ook de naam van een test noemen.

Een vinkje betekent dat je de test hebt uitgevoerd. Bij een afwijking krijgt het testpunt de aanduiding **Probleem** en een vermelding bij [Bevindingen](#bevindingen). Na een oplossing blijft de bevinding open tot je de hertest hebt bevestigd.

## 1. Inloggen en sessies

- [x] **1.1** Log in met je eigen account en controleer of het dashboard opent.
- [x] **1.2** Ververs de pagina meerdere keren in hetzelfde tabblad. Je blijft ingelogd.
- [x] **1.3** Open **Diensten** en ververs de pagina. Je blijft bij Diensten.
- [x] **1.4** Log uit en ververs de pagina. Je blijft uitgelogd.
- [x] **1.5** Probeer een verkeerd wachtwoord. Je krijgt een duidelijke foutmelding en geen toegang.

## 2. Opslaan en publiceren

- [x] **2.1** Log weer in. Wijzig bij **Pagina’s → Voettekst** een tekst en klik één keer op **Opslaan**. Je krijgt een bevestiging zonder extra publicatiestap.
- [x] **2.2** Controleer of je na het opslaan ingelogd blijft.
- [x] **2.3** Ververs de [Nederlandse website op poort 4174](http://127.0.0.1:4174/?lang=nl) in een tweede tabblad. Controleer na het laden de copyrightregel onderaan de pagina.
- [x] **2.4** Ververs het dashboard. De gewijzigde tekst staat nog in de editor.
- [x] **2.5** Wijzig de tekst opnieuw en sla op met `Cmd + S` of `Ctrl + S`. Controleer het resultaat op de website.
- [x] **2.6** Wijzig de introductie zonder op te slaan. Ga naar de voettekst, wijzig die en sla alleen de voettekst op. Ververs uitsluitend de website. Alleen de voettekst is veranderd. Bij terugkeer naar de introductie staat je invoer nog in de editor.
- [x] **2.7** Herstel de oorspronkelijke teksten en controleer de website.

## 3. Kennisbank en pagina’s

- [x] **3.1** Dupliceer een bestaand artikel. Wacht op **Kopie opgeslagen als privéconcept** en ververs het dashboard. De kopie blijft als **Concept** staan met ‘(kopie)’ achter de volledige titel.
- [x] **3.2** Wijzig de titel en kies een uniek webadres. Het oorspronkelijke artikel blijft intact.
- [x] **3.3** Klik op **Concept opslaan**.
- [x] **3.4** Controleer of het concept buiten de kennisbank blijft en ook via het directe webadres nog niet te lezen is.
- [x] **3.5** Ververs het dashboard en open het concept opnieuw. De titel en het webadres zijn bewaard.
- [x] **3.6** Voeg met het plusje tussen twee bestaande blokken een alinea, een tussenkop en een CTA toe.
- [x] **3.7** Versleep de blokken, sla het concept op en controleer de volgorde na verversen.
- [x] **3.8** Open **Voorbeeld** en controleer de opmaak, volgorde en knoppen.
- [x] **3.9** Publiceer een artikel dat online mag staan met volledige Nederlandse en Engelse inhoud. Controleer beide taalversies.
- [x] **3.10** Wijzig het online artikel en klik op **Opslaan**. Controleer of de wijziging meteen op de website staat.
- [x] **3.11** Kies **Offline halen** voor het testartikel en bevestig. Het verdwijnt van de website en blijft als concept in het dashboard staan.
- [x] **3.12** Herhaal met een nieuwe pagina het opslaan als concept, bekijken, publiceren, direct wijzigen en offline halen.

## 4. CTA-bibliotheek

- [x] **4.1** Maak vanuit **CTA’s** een nieuwe CTA en sla die op.
- [x] **4.2** Maak vanuit een artikel een nieuwe CTA en voeg die in. Sla daarna het artikel of concept op om de plaatsing te bewaren.
- [x] **4.3** Ververs het dashboard en controleer of beide CTA’s in de centrale bibliotheek staan.
- [x] **4.4** Koppel dezelfde CTA op twee verschillende plekken en sla beide onderdelen op.
- [x] **4.5** Bewerk de gedeelde CTA in de bibliotheek. Controleer of beide plekken de aangepaste tekst tonen.
- [x] **4.6** Klik op de CTA. Controleer of het juiste dienstvenster of contactformulier opent en het onderwerp klopt.
- [x] **4.7** Probeer een gekoppelde CTA te verwijderen. Het dashboard moet dit tegenhouden en laten zien waar de CTA wordt gebruikt.

## 5. Diensten

- [x] **5.1** Wijzig een dienstomschrijving en controleer de tekst op de website.
- [x] **5.2** Wijzig een pakketprijs en controleer of de vanafprijs het goedkoopste pakket volgt.
- [x] **5.3** Verander de volgorde van de diensten en controleer de volgorde op de website.
- [x] **5.4** Voeg een nieuwe dienst toe en sla deze op.
- [x] **5.5** Controleer de dienstkaart, de vermelding in het menu, het dienstvenster en de contactknop.
- [x] **5.6** Verberg een dienst en maak deze daarna opnieuw zichtbaar. Controleer beide situaties.
- [x] **5.7** Bewerk **Trainingen** en controleer of de menulink naar de juiste sectie scrolt.

## 6. Overige content

- [x] **6.1** Verander alleen de schrijfwijze van het eigen telefoonnummer. Controleer de weergave en bellinks in de navigatie, het mobiele menu, de dienstvensters en het contactblok.
- [x] **6.2** Voeg een veelgestelde vraag toe en controleer het antwoord op de website.
- [x] **6.3** Sleep een vraag aan de zes puntjes naar een andere plek. Klik op **Opslaan** en controleer de volgorde na verversen van het dashboard en de website.
- [x] **6.4** Upload een foto, koppel die aan een artikelkaart en controleer na opslaan en verversen of de foto zichtbaar blijft. Zet de oorspronkelijke foto terug en verwijder de testupload.
- [x] **6.5** Wijzig de volgorde van de secties op de startpagina. Controleer het resultaat. De volgorde is bevestigd. Je kunt de secties nu aan de zes puntjes verslepen.
- [x] **6.6** Verberg een sectie, controleer de website en maak de sectie weer zichtbaar.
- [x] **6.7** Bewerk een Engelse vertaling. Controleer of de Nederlandse tekst gelijk blijft.

## 7. Website en mobiel

- [x] **7.1** Open en sluit het hamburgermenu. Wissel tussen Nederlands en Engels en controleer of de taalkeuze beschikbaar blijft.
- [x] **7.2** Ga vanuit het menu via een dienst naar het contactformulier en weer terug. Controleer de koppen, terugknoppen, sluitknoppen en ruimte onder de vaste actieknop.
- [x] **7.3** Veeg horizontaal door de kennisbankkaarten. De volgende kaart is deels zichtbaar en elke kaart schuift netjes op zijn plek.
- [x] **7.4** Open een artikel rechtstreeks via het webadres en ververs de pagina. Hetzelfde artikel blijft zichtbaar.
- [x] **7.5** Test het toestaan en weigeren van het onthouden van de taal. Controleer ook of je de keuze later kunt wijzigen.
- [x] **7.6** Open het contactformulier vanuit verschillende diensten. Vul telefoonnummer, e-mailadres en bericht in, kies een contactvoorkeur en controleer de bevestiging.
- [x] **7.7** Controleer het vaste onderwerp bij Dossiercheck · Verzuim, Dossiercheck · WIA en Abonnement · Basis in beide talen. Test ontbrekende gegevens, een ongeldig e-mailadres en een ongeldig telefoonnummer.

### Contactmail na het koppelen van STRATO

- [x] **7.8** Controleer in Contact of de opgeslagen ontvanger na verversen klopt en alleen het openbare adres in de footer staat. In productie gecontroleerd met een leeg openbaar veld.
- [x] **7.9** Klik op Testmail sturen en controleer de ontvangst in de juiste mailbox.
- [x] **7.10a** Dien op de website vanuit een dienst een aanvraag met eigen testgegevens in. Controleer onderwerp, herkomst, voorkeur en bericht.
- [ ] **7.10b** Klik op Beantwoorden en controleer het antwoordadres zonder te verzenden.
- [x] **7.11** Controleer dat een aanvraag vanuit het editorvoorbeeld geen echte mail verstuurt. Lokaal getest op mobiel en desktop. De bevestiging verscheen zonder verzoek aan de mailserver.

## 8. Gebruiksgemak van het dashboard

- [x] **8.1** Is vóór het klikken duidelijk wat iedere knop doet?
- [x] **8.2** Herken je welke inhoud online staat en welke nog een concept is?
- [x] **8.3** Is na het opslaan duidelijk wat is bewaard en wat bezoekers kunnen zien?
- [x] **8.4** Waar moet je vaker klikken dan je verwacht?
- [x] **8.5** Welke inhoud zou je willen aanpassen waarvoor je geen instelling kunt vinden?
- [x] **8.6** Voelen de navigatie, benamingen en opmaak consistent en professioneel?

## Bevindingen

| Test | Wat ging er mis of kan beter? | Apparaat en browser | Status | Hertest |
| --- | --- | --- | --- | --- |
| 2.3 | Op poort 4173 draaide een oudere, statische versie. De gewijzigde tekst stond in Supabase en op de gekoppelde website op poort 4174. | Lokaal | Gesloten | De tester bevestigde de nieuwe voettekst op 4174. |
| 3.1 | Dupliceren lukte, maar ‘(kopie)’ stond midden in de titel en de kopie verdween bij verversen zonder handmatige opslag. | Lokaal | Gesloten | De hertest op 23 december 2026 bevestigde dat de kopie na verversen als concept bewaard blijft en dat ‘(kopie)’ achter de volledige titel staat. |
| 3.9 | De melding over blokken en CTA’s liet niet zien welke vertalingen ontbraken. De knop verwees naar de al geopende editor. | Onbekend | Gesloten | De tester bevestigde op 23 december 2026 dat het publiceren van het artikel en de controle van beide taalversies zijn geslaagd. |
| 3.12 | Bij een bestaande categorie blokkeerde een afwijkende Engelse boventitel het opslaan. | Onbekend | Gesloten | De tester bevestigde op 23 december 2026 dat het opslaan, bekijken, publiceren, wijzigen en offline halen van de pagina is gelukt. |
| 5.5 | Bij een nieuwe dienst stond het telefoonnummer boven de pakketten. | Desktop | Gesloten | De tester bevestigde op 23 december 2026 dat het telefoonnummer bij nieuwe diensten onder de pakketten staat. |
| 6.3 | Bij het verplaatsen met de pijltjes bleef de oude plek open en verscheen een ander antwoord. | Onbekend | Gesloten | De tester bevestigde op 23 december 2026 dat het verslepen en opslaan van de vragen werkt. |
| 6.4 | Het uploaden van een PNG gaf een fout bij het omzetten naar WebP. | Live | Gesloten | Op 23 december 2026 bleef de nieuwe foto na verversen op de artikelkaart staan. De tester zette de oorspronkelijke foto terug. De testupload is daarna uit Supabase Storage verwijderd. |
