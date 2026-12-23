# Verzuimproof · Roadmap

Deze lijst volgt de overstap van de lokale website naar Supabase. Een vinkje betekent dat de stap is uitgevoerd en gecontroleerd. De volgorde hieronder geeft ook de afhankelijkheden aan.

Op 23 december 2026 zijn alle 58 tests van de [handmatige testchecklist](TESTCHECKLIST.md) geslaagd.

## Google Analytics

- [x] Google-tag of metings-ID koppelen en ontkoppelen via Beheer → Analytics. De database bewaart alleen de ID.
- [x] Taal en statistieken apart laten kiezen en de privacytekst bij een actieve koppeling in beide talen aanpassen.
- [x] Opslaan, herladen, intrekken en uitschakelen getest met fictieve ID’s. Beheer, voorbeelden en onderhoud laden geen meetcode.
- [x] Eigen tag gekoppeld. Via Beheer → Analytics kan de beheerder ook tijdens onderhoud een afzonderlijk testbezoek starten.
- [ ] Het testbezoek ‘Verzuimproof · Testbezoek’ in Google Analytics → Rapporten → Realtime terugzien.
- [ ] Na onderhoud een gewoon bezoek met toestemming controleren in Realtime.

## Nieuwsbrief

- [x] Inschrijven en afmelden bevestigen op de plek van het formulier, met hetzelfde vinkje als bij contact.
- [x] Nederlandstalig en Engelstalig inschrijfformulier met alleen een e-mailadres boven de footer.
- [x] Afzonderlijke Supabase-tabel met unieke e-mailadressen. Dubbele inschrijvingen en toegangsrechten gecontroleerd in een teruggedraaide transactie.
- [x] Beheerlijst met zoekfunctie, taalfilter, paginering en uitschrijven. De browserproef gebruikte fictieve contacten.
- [x] CSV-export met kolommen voor Mailchimp, Brevo en algemene import. Export over meerdere pagina’s lokaal gecontroleerd.
- [x] Afmelden vanuit de privacyverklaring in NL en EN. Afmeldingen verdwijnen direct uit de actieve lijst en nieuwe exports. Het dashboard toont welke afmeldingen nog verwerkt moeten worden.

## Onderhoudsmodus

- [x] Losse schakelaar met bevestiging, status in het dashboard en een voorbeeld voor bezoekers.
- [x] Onderhoudspagina met taalkeuze en het gepubliceerde telefoonnummer, toegang voor de ingelogde beheerder.
- [x] In- en uitschakelen getest in een geïsoleerde omgeving. Bezoekersrechten in Supabase getest binnen een teruggedraaide transactie.

## 1. Datamodel

- [x] Standaardinhoud inventariseren en alle 38 CTA-plaatsingen in kaart brengen.
- [x] Onderdelen, versies, NL en EN, routes, pakketten, CTA’s en media uitwerken.
- [x] Eén beheerder afspreken. Geen uitnodigingen of gebruikersbeheer in het dashboard.

## 2. Database

- [x] Privéschema `cms` met 28 tabellen en 62 relaties in Supabase aanmaken.
- [x] Toegangsrechten, versiecontrole, publicatie, planning en URL-verwijzingen bouwen.
- [x] Proef met een WIA-artikel, gekoppeld pakket en twee talen terugdraaien en controleren.
- [x] De zes basismigraties met de bestanden in de repository vergelijken.

## 3. Beheerderslogin

- [x] Het enige beheerdersadres afgeschermd reserveren.
- [x] De lokale demonstratielogin vervangen door Supabase Auth.
- [x] Sessies controleren, verlopen toegang afhandelen en uitloggen in de API en interface. Gecontroleerd met gesimuleerde Auth-antwoorden.
- [x] Het in Supabase aangemaakte account verifiëren en de gebruikers-ID koppelen aan de enige actieve beheerdersplek.
- [x] Registratie en activeringsmail uit het beheer verwijderen.
- [x] Lokale login via de browser instellen en controleren dat de lokale server geen wachtwoord doorstuurt.
- [x] Bij verversen de lokale aanmelding in hetzelfde tabblad behouden en de toegang opnieuw controleren. Met gesimuleerde aanmeldingen ook uitloggen, ingetrokken toegang en sessievernieuwing getest.
- [x] Een databasefout onderscheiden van een verlopen sessie in de lokale preview en de serverroute.
- [x] De eerste echte aanmelding en het openen van het dashboard met het gekoppelde account verifiëren.

## 4. Inhoud overzetten

- [x] Een herhaalbare conversie van de standaardinhoud maken. Dezelfde importkaart geeft dezelfde ID’s.
- [x] De geplaatste inhoud vergelijken met de standaardexport. Alle oorspronkelijke velden komen overeen.
- [ ] Vaststellen of er afwijkende lokale concepten en browserversies op eerdere adressen of poorten staan.
- [x] De proefimport in Supabase uitvoeren en terugdraaien. Gecontroleerd met 91 onderdelen, 16 routes, 38 CTA-plaatsingen, 5 pakketten en metadata van 9 afbeeldingen.
- [ ] De weergave van de geïmporteerde site met de foto’s uit de privéopslag controleren.
- [x] De standaardinhoud als eerste uitgave in Supabase vastleggen. De 91 onderdelen zijn opnieuw uit hun relaties opgebouwd en vergeleken met de export.
- [ ] Afwijkende lokale versies na vergelijking apart overnemen. De standaardimport raakt de browseropslag niet.

## 5. Dashboard koppelen

- [x] De uitgestelde databasecontrole voor opslaan in Supabase hersteld en met de rol van de aanroeper getest.
- [x] Per onderdeel opslaan en direct online zetten. Nieuwe artikelen en pagina’s krijgen in de editor een aparte concept- en publicatieknop.
- [x] Duplicaten van artikelen en pagina’s direct als privéconcept opslaan. De positie van ‘(kopie)’ in beide talen en het opnieuw openen na verversen zijn in een gesimuleerde beheersessie getest.
- [x] De beheerder bevestigde bij tests 3.1 t/m 3.8 dat dupliceren, privé opslaan, blokken invoegen en verslepen en het artikelvoorbeeld werken.
- [x] Bij publicatie van artikelen en pagina’s ontbrekende teksten per taal tonen. De taalwissel, focus op het juiste veld en navigatie tussen velden zijn met een geïsoleerd testartikel in de browser gecontroleerd.
- [x] Afzonderlijk opslaan bij gedeelde actieteksten, diensten, navigatie, formulieren en vertalingen getest. Ook het behoud van onvoltooid werk op andere schermen is gecontroleerd.
- [x] Alleen voor de beheerder gegevens uit het privéschema ophalen.
- [x] Behoud van een niet-opgeslagen tekst bij verlopen sessie, opnieuw inloggen en nogmaals opslaan controleren in de simulatie.
- [x] De opslag voor pagina’s, secties, navigatie, footer, talen en formulierteksten aansluiten.
- [x] Een echte bewerking vanuit de ingelogde browser opslaan en teruglezen. De gewijzigde Nederlandse voettekst is bevestigd in de tweede publicatie van Supabase en op de lokale website op poort 4174.
- [x] Diensten, pakketten, vragen, kennisbank en CTA-bibliotheek koppelen.
- [x] Versiecontrole en vergelijking met de eerder opgeslagen browserinhoud toevoegen.
- [ ] Het overnemen van afwijkende browserversies verifiëren op het apparaat van de beheerder.
- [x] Voorbeeld en verschillen in het dashboard testen. Publicatie en terugdraaien afzonderlijk in de database testen met een tijdelijke WIA-wijziging.
- [ ] Een volledige publicatie, planning en herstel met een echte beheerderssessie valideren.

## 6. Media en publieke website

- [x] Privéopslag voor WebP, toegangsregels en koppeling met bestaande bestanden, mobiele foto en alt-teksten instellen.
- [x] De negen meegeleverde foto’s in de privéopslag gekoppeld aan hun registraties en op aanwezigheid gecontroleerd.
- [x] JPG, PNG en WebP in de browser verkleinen en als WebP versturen. De extra encoder, transparante PNG’s, limieten en foutmeldingen zijn lokaal getest.
- [x] Een nieuwe upload via de ingelogde browser controleren. De tester bevestigde op 23 december dat het uploaden werkt. Drie nieuwe bestanden zijn in Supabase opgeslagen en geregistreerd.
- [x] Secties op de startpagina met dezelfde sleepbediening als de vragen verplaatsen. De witruimte volgt de zichtbare volgorde.
- [x] Na bevestiging ongebruikte uploads via de Storage-API verwijderen, met controle van verwijzingen en hervatten na een onderbreking.
- [x] De foto op een opgeslagen artikelkaart bleef na verversen zichtbaar (6.4). Na het terugzetten van de oorspronkelijke foto is de testupload uit Supabase Storage verwijderd.
- [x] Alleen gepubliceerde gegevens aan de website leveren.
- [x] De lokale website en het dashboard standaard op poort 4174 openen. Ook op een automatisch gekozen poort laden beide dezelfde Supabase-publicatie. De tester bevestigde dat de gewijzigde voettekst na verversen zichtbaar blijft.
- [x] De taak voor geplande publicaties iedere minuut laten draaien en het eerste geslaagde taakresultaat controleren. De site vraagt de actuele versie op bij het openen.

## 7. Contact per e-mail · in uitvoering

- [x] Een privéontvanger in beheer scheiden van het openbare adres en de nieuwsbrief.
- [x] Verzending via STRATO bouwen met vast onderwerp, herkomst, contactvoorkeur en antwoordadres. De afhandeling van fouten en de mailinhoud zijn lokaal getest zonder echte e-mail.
- [x] Koppelsleutel en STRATO-mailbox in Vercel instellen en opnieuw uitrollen. Ontvangst van de testmail bevestigd.
- [x] Een echte aanvraag voor Dossiercheck · Verzuim ontvangen met onderwerp, herkomst, contactvoorkeur en bericht.
- [x] Alle 15 actieve onderwerpen in het Nederlands en Engels met beide contactvoorkeuren getest op mobiel en desktop. De lokale test controleerde ook foutmeldingen, opnieuw proberen, dubbelklikken en het editorvoorbeeld.
- [x] STRATO heeft twee live testaanvragen geaccepteerd. De Engelse trainingsaanvraag vroeg om telefonisch contact en de Nederlandse WIA-aanvraag om een reactie per e-mail.
- [x] Bevestiging met onderwerp en contactvoorkeur in hetzelfde venster. Op desktop en mobiel getest met een lokale mailserver, inclusief teruggaan naar het gekozen pakket en opnieuw proberen na een fout.
- [ ] In de mailbox controleren of Beantwoorden het adres van de aanvrager invult.
- [ ] Een werkend openbaar contactadres controleren voor de site uit onderhoud gaat.

## 8. Gebruiksgemak

- [x] Het vaste formulieronderwerp in de CTA-editor aanpassen of een eigen onderwerp aanmaken. De editor toont het resultaat per taal en vermeldt welke andere CTA’s hetzelfde onderwerp gebruiken.
- [x] Veelgestelde vragen verslepen aan de zes puntjes of met pijltjestoetsen verplaatsen. De vraag blijft open en behoudt beide taalversies, bron en CTA.
- [x] Categorieën bij artikelen en boventitels bij pagina’s uit één lijst kiezen. Nieuwe namen in beide talen toevoegen en bestaande vertalingen hergebruiken.
- [x] In artikelen en pagina’s per blok tussen NL en EN wisselen. Op desktop en in een scherm van 390 px gecontroleerd dat het blok bij het wisselen op dezelfde plek blijft.
- [x] De beheerschermen met teruggelezen inhoud doorlopen in een gesimuleerde browser. CTA’s, invoegen, slepen en toetsenbordbediening gecontroleerd.
- [x] Mobiel menu, taalkeuze, modals, knoppen en toetsenbordnavigatie functioneel controleren in de simulatie.
- [ ] De visuele uitlijning en het toetsenbord op een echte telefoon nalopen.

## 9. Kwaliteit en prestaties

- [x] Ongebruikte sessiecontroles overslaan en eigen foto’s op aanvraag laden. De lokale simulatie met 15 uploads gaf geen fotoverzoeken bij het inloggen en geen periodieke sessieverzoeken in een uur zonder activiteit.
- [x] Gasttoegang, afwijzing van een ongeldige sessie en afscherming van concepten in Supabase testen.
- [ ] De afscherming van nieuw geüploade media met een echt Storage-object controleren.
- [x] Kaarten en zoekopdrachten bij 500 en 10.000 artikelen meten op tijdelijke, geïndexeerde voorbeelddata. Geen meting van de hele website.
- [x] De editor opdelen in een artikelindex, volledige teksten op aanvraag en 30 zichtbare regels per scherm. De simulatie met 10.000 artikelen ging van 84,6 naar 19,3 MB voor de gegevens over alle verzoeken samen.
- [ ] De volledige laadtijd meten met representatieve hosting, afbeeldingen en netwerk.
- [x] Alle zes artikelen in NL en EN in gesimuleerde mobiele en desktopweergave doorlopen, met CTA’s, dienstenvensters en terugnavigatie.
- [x] Alle 21 migraties vergeleken met Supabase. Bestandsnamen, versienummers en SHA-256-controlesommen komen overeen.
- [x] De waarschuwing voor gelekte wachtwoorden beoordelen. Deze organisatie gebruikt Free. [Supabase biedt de controle vanaf Pro aan](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Er is geen abonnement gewijzigd.

## 10. Adressen en livegang

- [x] Oude artikeladressen en de Nederlandse en Engelse redirects in de database testen.
- [x] Queryroutes, taalpaden, oude artikeladressen en redirects op Vercel testen. Alle 16 paden in de sitemap zijn bereikbaar. Ook adressen zonder afsluitende slash zijn gecontroleerd.
- [x] Metadata voor 16 paden, het genereren van de sitemap en standaard uitgeschakelde indexering lokaal controleren.
- [x] De metadata, sitemap en `noindex` op [verzuimproof.vercel.app](https://verzuimproof.vercel.app/) controleren.
- [ ] De controle herhalen op het definitieve domein en indexering pas na akkoord inschakelen.
- [x] Een lokale inhoudsback-up van uitgave 1 maken met alle negen foto’s. Na teruglezen zijn er geen verschillen met de oorspronkelijke export.
- [ ] Een volledige databaseback-up en herstelproef in een aparte omgeving uitvoeren. Bij de livegang op Vercel staat dit nog open.
- [x] Na akkoord via de openbare GitHub-branch `main` naar Vercel uitrollen. De website leest uit Supabase. Het [inlogscherm](https://verzuimproof.vercel.app/admin/) en de sessiecontrole voor een uitgelogde bezoeker zijn gecontroleerd.
- [ ] Inloggen en een privéconcept dupliceren met het beheerdersaccount op de live site.

[Datamodel](docs/datamodel/README.md) · [Veldkoppelingen](docs/datamodel/veldkoppelingen.md) · [Database en controles](supabase/README.md)
