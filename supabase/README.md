# Verzuimproof · Supabase

**Database en website · 23 december 2026**

In project [Verzuimproof](https://supabase.com/dashboard/project/nosdxjvxfibcbcsjchms/editor) staan de 30 tabellen onder schema **cms**. Kies in de Table Editor dit schema in de keuzelijst boven de tabellen. Het schema `public` bevat vijf functies voor de website en het beheer. De inhoudstabellen blijven in `cms`. Voor het CMS hoeft `cms` niet aan de lijst van publiek aangeboden API-schema’s te worden toegevoegd.

Controleer de structuur via de [SQL Editor](https://supabase.com/dashboard/project/nosdxjvxfibcbcsjchms/sql/new) met deze alleen-lezen query.

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'cms'
order by tablename;
```

## Wat staat er al?

- 34 migraties in `migrations/`. De versies, bestandsnamen en SHA-256-controlesommen komen overeen met de geregistreerde migraties. Bij een nieuwe omgeving moeten ze in numerieke volgorde worden toegepast.
- 30 tabellen met 62 vreemde sleutels. De taalcodes `nl` en `en` zijn voorbereid. Het ene handmatig aangemaakte beheerdersaccount is gekoppeld. Na de proefimport is de eerste publicatie vastgelegd met 91 onderdelen, 16 routes, zes artikelen, 38 CTA-plaatsingen, vijf pakketten en negen verwijzingen naar afbeeldingen.
- Het model ondersteunt één actieve beheerder met alle rechten. De migratie voor één beheerder vervangt de oorspronkelijke opzet met meerdere rollen. Er is geen uitnodigingsfunctie. Een tweede actieve beheerder wordt geweigerd. De technische aanduiding voor het account is `owner`.
- Alle tabellen hebben Row Level Security. `anon` en `authenticated` hebben geen directe schema- of tabeltoegang in `cms`. De drie technische databaserollen kunnen niet zelf inloggen. De aanmeldroute gebruikt een afzonderlijke toegangscontrole. De functies voor bewerken en vastleggen van media controleren de actieve Supabase-sessie en de gekoppelde eigenaar.
- [Datamodel](../docs/datamodel/README.md), [relaties](../docs/datamodel/verzuimproof.dbml) en [veldkoppelingen](../docs/datamodel/veldkoppelingen.md) beschrijven het onderliggende model van het dashboard.

## Openbare contactgegevens en privacy

Migratie `20261224133142_verzuimproof_public_details.sql` breidt `cms.site_versions` uit met 16 vaste velden en twee groepen tweetalige toelichtingen. Oude revisies blijven geldig. Nieuwe clients sturen ook voor lege tekstgroepen een leeg JSON-object mee. Na de eerste opslag met deze versie weigert de database verouderde invoer die de nieuwe velden zou wissen. Herlaad in dat geval het dashboard.

De onderhoudspagina haalt via `cms.website_access` uitsluitend de gepubliceerde openbare velden op. De interne formulierontvanger blijft buiten de siterevisie. De transactietest `tests/public_details_rollback.sql` controleert de veldvalidatie, afscherming van concepten en publicatie tijdens onderhoud. De test draait alle wijzigingen terug.

## Expertpool

`cms.experts` heeft RLS zonder directe toegang voor bezoekers of aangemelde gebruikers. Alleen de actieve eigenaar kan via `vp_cms` de opdrachten `experts`, `expert_expiry` en `expert_remove` uitvoeren. De lijst toont 30 aanmeldingen per pagina en alleen registraties met een opgeslagen pdf. Het dashboard downloadt via de beheersessie en de leesregel van de privébucket `vp-expert-cvs`. Cv’s horen niet bij de mediabibliotheek. De oorspronkelijke bestandsnaam wordt niet opgeslagen.

Bij het openen van het overzicht geeft `expert_expiry` alleen het aantal actieve aanmeldingen terug dat binnen twee kalendermaanden vervalt. De laatste dag telt volledig mee in de tijdzone Europe/Amsterdam. Bij `experts` met `expiring: true` filtert en sorteert de database de hele pool op vervaldatum vóór het opdelen in pagina’s. De melding heeft geen eigen geplande taak.

De Vercel-route `POST /api/experts` gebruikt een afgeleide van de bestaande `VP_CONTACT_KEY` om eenmalig een willekeurig opslagpad te reserveren. De browser ontvangt dat pad niet. Supabase controleert de server, de toestemmingsversie en de onderhoudsstand. Tijdens onderhoud mag alleen de aangemelde beheerder de gepubliceerde site testen. Uploaden naar dat pad kan vijf minuten lang, zonder overschrijven. De server begrenst per instantie op vier verzoeken per minuut per IP. De database accepteert maximaal drie reserveringen per adres per dag en veertig per uur in totaal. Herhaalde aanmeldingen vervangen nooit een bestaand cv. Er is geen verificatiemail.

Bij handmatig verwijderen wist `expert_remove` eerst de registratie. Daarmee vervalt ook de downloadtoegang. Binnen hetzelfde dashboardverzoek verwijdert de beheerroute de pdf rechtstreeks via de Storage API met de bestaande beheersessie. De lokale preview gebruikt dezelfde code. Voor [de rechten van Storage](https://supabase.com/docs/guides/storage/security/permissions) geeft `cms.can_delete_cv` de eigenaar alleen tijdens `storage.object.delete_many` toestemming om de losgekoppelde pdf te selecteren en te verwijderen. Het dashboard meldt dat het cv is gewist zodra Storage het exacte bestand bevestigt.

`vp-expire-experts` draait elke zondag om 02.15 UTC via Supabase Cron. De vervaldatum valt op de laatste geplande controle op of vóór het einde van het toestemmingsjaar. Een verlopen registratie verdwijnt direct uit de lijst en het cv is vanaf dat moment niet meer te downloaden, ook als de opruimtaak uitvalt.

De taak wist de verlopen registraties en reserveringen zonder geldige upload die minstens tien minuten oud zijn. Alleen als er bestanden zonder registratie zijn, roept de taak via `pg_net` de [opruimfunctie](functions/purge-expert-cvs/index.ts) aan. Die controleert het aparte Vault-ticket via `vp_cleanup_paths` en verwijdert via de Storage API maximaal 8.000 bestanden per ronde, in groepen van maximaal 1.000. Bij fouten volgt een nieuwe poging bij de volgende ronde. Controleer de taakgeschiedenis en de functie-uitvoering als er bestanden achterblijven.

Bij een nieuwe omgeving moet de URL van de opruimfunctie in de migratieconfiguratie bij het juiste Supabase-project horen. Deploy ook `purge-expert-cvs` met eigen ticketcontrole in plaats van de JWT-controle van de gateway. De functiesleutel blijft in de Edge-omgeving. Controleer de rechten en de bewaartermijn met de [teruggedraaide test](tests/experts_rollback.sql).

## Nieuwsbrief

De tabel `cms.newsletter_subscribers` staat los van de inhoud, versies en back-ups in het beheer. Alleen de gekoppelde beheerder met een actieve sessie kan de lijst ophalen en uitschrijven via de opdrachten `newsletter` en `newsletter_remove` van `vp_cms`. Het dashboard laadt de gegevens pas bij het openen van Nieuwsbrief. Het haalt maximaal 30 inschrijvingen per pagina en 500 per exportverzoek op.

De website stuurt e-mailadres en taal naar `POST /api/newsletter`. De database bewaart ook het moment van inschrijving en de versie van het formulier. De openbare inschrijffunctie geeft alleen terug of een nieuw adres is toegevoegd. Bij een dubbele inschrijving blijven de gegevens van een actief adres ongewijzigd. De melding bij een dubbel adres maakt het wel mogelijk om te controleren of een gegeven adres al is ingeschreven. Het lokveld en de tijdelijke aanvraaglimiet per serverinstantie gelden uitsluitend voor de webroute.

Met `action: "unsubscribe"` en het e-mailadres zet dezelfde route `unsubscribed_at` voor één exact overeenkomend actief adres. De afmeldfunctie geeft bij een geldig adres steeds hetzelfde antwoord. Er is geen verificatiemail. Wie een adres kent kan het afmelden. Een bezoeker kan geen rijen lezen of verwijderen via deze functie.

De standaardlijst en CSV bevatten alleen actieve inschrijvingen. Met `pending: true` ziet de beheerder openstaande afmeldingen. Na handmatige verwerking kan de beheerder die definitief verwijderen. Er is geen automatische koppeling met de verzenddienst. Een nieuwe inschrijving na afmelding krijgt een nieuw ID, zodat een oude bevestiging haar niet kan wissen.

Test rechten, dubbel inschrijven, afmelden en opnieuw inschrijven met `tests/newsletter_rollback.sql`. Het script draait de transactie terug.

## Contract voor de server

| Rol | Gebruik |
|---|---|
| `vp_cms` | De vertrouwde server verifieert de sessie bij Supabase Auth. Binnen één transactie geeft hij uitsluitend de geverifieerde `sub` door via `request.jwt.claims`. De database controleert het actieve beheerdersaccount. Lezen gebeurt via RLS, schrijven via de toegestane functies. |
| `vp_site` | Leest gepubliceerde routes via `resolve_path` en artikelkaarten via `article_cards`. Geen toegang tot basistabellen. De publieke frontend gebruikt `vp_website`. |
| `vp_worker` | `run_due()` verwerkt maximaal één vervallen publicatie per aanroep. Supabase Cron controleert iedere minuut op werk met de taak `vp-apply-due-releases`. |

Geef een browser nooit een databaseverbinding met deze rollen. Laat de server de identiteit en transactie beheren. De beheerder is handmatig gekoppeld aan een gecontroleerde Auth-ID. Inloggen kan geen beheerrechten toekennen.

### Concepten en publicatie

- `save_draft(item, expected, data)` ontvangt één volledig onderdeel met de onderliggende rijen als arrays per tabel. Bij een nieuw onderdeel zijn `item` en `expected` respectievelijk `null` en `0`. Bij een bestaande werkversie vervangt de functie alle onderliggende rijen van die werkversie. Geef ongewijzigde rijen en alle vereiste waarden expliciet mee. Een gedeeltelijk formulier moet de server eerst samenvoegen met de opgeslagen versie. De oorspronkelijke liveversie blijft intact.
- De editor bewaart stabiele blok- en pakket-ID’s en geeft de vorige `lock_version` mee. De functie retourneert `item_id`, `revision_id` en de nieuwe `lock_version`. Een nieuwe CTA en de bijbehorende plaatsing kunnen binnen één servertransactie worden opgeslagen. `discard_draft` sluit de werkversie af en behoudt de publicatie.
- `publish(request_id, base, selection, due)` verwacht een unieke aanvraagsleutel, het bevestigde `live_order()` en een lijst van deze drie retourvelden. Een expliciete lege `revision_id` haalt een onderdeel offline. De server toont de gevolgen vooraf. Herhaal een onzekere aanvraag met dezelfde sleutel en dezelfde selectie.
- Zonder `due` wordt de selectie direct als geheel verwerkt. Een toekomstige `due` sluit de gekozen versie af en controleert de toekomstige site alvast. `cancel_release` trekt een wachtende publicatie in. `run_due` valideert bij uitvoering opnieuw. De eerste publicatie bevat minstens de site-instellingen, talen, homepage en kennisbankpagina.
- Lezen en publiceren gebruiken dezelfde getypeerde koppelingen. Routes, rollen en validatie van de inhoud staan in de migraties. Bewerk historische migratiebestanden nooit achteraf. Maak bij veranderingen een nieuwe migratie.

## Onderhoudsmodus

De enkele rij in `cms.site_availability` staat standaard uit. De website controleert die rij binnen de bestaande aanroep van `vp_website`. Bij onderhoud krijgt alleen de beheerder met een geldige sessie de gepubliceerde inhoud. Het antwoord voor bezoekers bevat de onderhoudsstatus, de actieve talen, het gepubliceerde telefoonnummer en de toegestane selectie uit de openbare bedrijfsgegevens en privacyteksten. De voorbeeldroute vraagt altijd de bezoekersweergave op.

Het dashboard krijgt de stand en het revisienummer bij het ophalen van de werkruimte. `vp_cms` accepteert de opdracht `maintenance` met `enabled` en `revision` uitsluitend voor de actieve eigenaar. Een verouderd revisienummer geeft de actuele stand terug zonder die te overschrijven. De tabel is afgeschermd voor rechtstreekse toegang. [maintenance_rollback.sql](tests/maintenance_rollback.sql) controleert de bevoegdheden in één transactie en draait de testwijzigingen terug.

## Opslaan per onderdeel

De editor stuurt `commit` naar `public.vp_cms` met de gewijzigde records, de werkversie en een expliciete lijst van te publiceren ID’s. De database bewaart de wijzigingen en activeert deze selectie in dezelfde transactie. Een lege selectie bewaart een privéconcept. Nieuwe pagina’s en artikelen gaan pas online bij een expliciete publicatie. Voor uitgesteld publiceren kan dezelfde aanvraag een tijdstip bevatten. Eerdere versies herstellen en oudere browserinhoud overnemen staan apart bij **Versies**.

De tests [itemselectie](tests/item_selection.sql) en [uitgestelde controles](tests/deferred_permissions.sql) controleren de selectie en de databasecontroles na terugkeer uit de beheerfunctie. Beide draaien de proefgegevens terug.

## Verificatie

[De teruggedraaide integratietest](tests/cms_rollback.sql) is uitgevoerd op de lege database met tijdelijke testdata. De test weigert een gevulde beheeromgeving, stelt de koppeling met Auth voor deze test uit en eindigt met `ROLLBACK`. Er wordt geen echte gebruiker aangemaakt.

De proef controleerde gasttoegang, één actieve beheerder, intrekking, versieconflicten, onvolledige Engelse tekst, een verwijderde dienst en een vervangen WIA-pakket. Ook gezamenlijke publicatie, herhaalde verzoeken, een onwijzigbare liveversie, het verwerpen van een concept, planning, behoud van nieuwere wijzigingen en een oude URL zijn getest. Vóór het terugdraaien telde de test twee publicaties, zeven gepubliceerde onderdelen en één aanvullend concept. Na afloop waren de testgegevens weg.

De databasecontrole meldde [ongebruikte indexen](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index). Beoordeel die na een representatieve import en bij normaal lees- en schrijfverkeer.

## Aanmelding

Het dashboard heeft één inlogformulier. De bevestigde gebruiker is in Supabase aan `cms.members.user_id` gekoppeld. De reservering is gewist. De login heeft geen registratie- of uitnodigingsstap. Bij een nieuwe omgeving moet een databasebeheerder de gekozen Auth-ID expliciet koppelen.

In de lokale preview levert de server uitsluitend de openbare projectinstellingen aan de beheerpagina. De browser verzorgt de aanmelding via Supabase Auth en controleert de bevoegdheid met `public.vp_admin_session()`. De lokale preview bewaart uitsluitend de sessiegegevens in `sessionStorage`, tot uitloggen of maximaal acht uur. Bij het herladen controleert het dashboard de toegang opnieuw. Het wachtwoord wordt niet opgeslagen door het dashboard. De webserver biedt de projectverbinding alleen aan voor de lokale beheerpagina’s. De online versie gebruikt de serverroute met HttpOnly-cookies. Ook daar moet de toegangscontrole slagen.

De controle toetst de geverifieerde identiteit, de actieve Auth-sessie en de gekoppelde, ingeschakelde beheerder. De uitkomst is uitsluitend een boolean. Een correct wachtwoord van een ander Supabase-account geeft geen toegang.

## Proefimport

`node scripts/convert-cms.mjs pad-naar-export.json` leest een v2-export en toont alleen de telling. De functie `convert` retourneert ook de ID-toewijzingen. Hergebruik het manifest bij herhaling en vergelijk eerst de bronvolgorde van items zonder eigen historische ID. De conversie is gecontroleerd met de standaardinhoud. Pakketprijzen met onbekende perioden en onbekende klikdoelen stoppen de conversie. Controleer afwijkende doeleinden en vertalingen voordat je een aangepaste browserexport importeert.

`node scripts/check-import.mjs pad-naar-export.json` maakt voor de standaardinhoud een SQL-proef met een verplichte rollback. De controle gebruikt de metadata van de negen meegeleverde afbeeldingen en maakt geen Storage-objecten. Gebruik alleen een afgesloten, lege contentomgeving. De uitgevoerde proef leverde 91 onderdelen, 16 paden, zes artikelen per taal, 72 inhoudsblokken, 38 CTA-plaatsingen en vijf pakketten. Er zijn geen sitegegevens achtergebleven.

## Actuele werking

De eerste publieke basis staat sinds 22 december 2026 in de database. De standaardfoto’s zijn verpakt in de website. Voor een nieuwe lege omgeving genereert `node scripts/check-import.mjs export.json --baseline` een eenmalige, beveiligde import met een gekoppelde eigenaar. Inspecteer de SQL voor uitvoering. Een herhaling op een gevulde database wordt geweigerd. Gebruik bij bestaande omgevingen de reguliere opslag vanuit het dashboard.

| Functie | Toegang en taak |
|---|---|
| `public.vp_newsletter_signup(address,locale)` | Slaat één aanmelding op en retourneert een boolean. |
| `public.vp_newsletter_unsubscribe(address)` | Meldt één adres af zonder te onthullen of het op de lijst stond. |
| `public.vp_admin_session()` | Controleert de gekoppelde beheerder en de actieve Auth-sessie. |
| `public.vp_cms(command,payload)` | Leest of bewerkt de werkruimte na controle. Alle wijzigingen in een opslagactie vormen één transactie. Een verouderde versie wordt geweigerd. |
| `public.vp_register_image(asset,w,h,stock)` | Verifieert dat de afbeelding in de privéopslag staat voordat de verwijzing wordt vastgelegd. |
| `public.vp_website(requested,number)` | Levert uitsluitend gepubliceerde inhoud, adressen en taalroutes. De route `sitemap` geeft een lijst van indexeerbare adressen. |

De eigenaar kan opslaan, wijzigingen verwerpen, publiceren, een tijdstip kiezen en de planning annuleren. Tijdens een geplande publicatie blijft de editie bevroren. De vorige uitgave kan worden heropend als werkversie wanneer er geen openstaande concepten zijn. Daarmee blijft de website ongewijzigd totdat de eigenaar opnieuw publiceert.

De artikellijst laadt maximaal 30 rijen in beeld. Van ongewijzigde oudere artikelen komen de verwijzingen en kaartgegevens in delen van maximaal 400. De editor haalt de volledige tekst op bij openen, dupliceren, bekijken en exporteren. De twaalf meest recente artikelen en openstaande wijzigingen worden direct geladen. De editor haalt privéfoto’s op zodra ze nodig zijn voor een zichtbare kaart, een voorbeeld of een export.

## Foto’s

Na bevestiging controleert `vp_cms('delete_image', payload)` onder dezelfde schrijfvergrendeling als bij opslaan de versie en het gebruik in concepten, live en geplande publicaties. De registratie krijgt `archived_at` en `delete_requested_at`. De Storage-regel toetst de actieve eigenaarsessie, het exacte uploadpad, het verwijderverzoek en de verwijzingen opnieuw. De client verwijdert het object via de Storage-API en controleert de teruggegeven bestandsnaam. Bij een onderbreking ziet de eigenaar alleen de openstaande opdrachten waarvan het object nog bestaat. Deze worden bij de volgende aanmelding hervat. Archiveren zonder bevestigde verwijderopdracht verwijdert nooit een object.

De historische registratie blijft bestaan voor revisies en het activiteitenlogboek. Oude versies met ontbrekende bestanden zijn uitgesloten van herstel. De gecomprimeerde foto zelf verdwijnt uit de opslag. Objectversies zijn voor deze bucket uitgeschakeld. Controleer de regels met `tests/delete_images.sql`.

De privébucket `vp-images` accepteert WebP tot 2 MB. De beheerder kan nieuwe, unieke objecten toevoegen. Overschrijven blijft geblokkeerd. Alleen de eigenaar kan ongebruikte eigen uploads definitief verwijderen. De leesregel voor bezoekers vereist een koppeling met een actieve publicatie. Voor nieuwe uploads verwerkt het dashboard de afbeelding tot maximaal 1800 pixels. Voor de negen standaardfoto’s probeert het dashboard bij de eerste aangemelde sessie de originele bestanden via de Storage API te kopiëren. Een fout laat de meegeleverde foto’s beschikbaar. Voor verificatie moet de waarde van `count(*)` hieronder negen zijn.

```sql
select count(*) from cms.assets a
join storage.objects o on o.bucket_id=a.bucket and o.name=a.object_path
where a.bucket='vp-images' and a.object_path like 'stock/%'
  and (o.metadata->>'size')::bigint=a.bytes;
```

## Controles op de gevulde database

[workflow_validation.sql](tests/workflow_validation.sql) controleert gastrechten, een ongeldige sessie en de scheiding tussen concept en website. Het script wijzigt een WIA-artikel binnen één transactie, verifieert de twee taalredirects en draait die publicatie terug. Gebruik de proef alleen voor de geïmporteerde uitgangssituatie. Het oudere script voor een lege database blijft apart.

[catalogue_benchmark.sql](tests/catalogue_benchmark.sql) vult tijdelijke tabellen met 500 en 10.000 voorbeeldartikelen. Een proef met 50 herhalingen gaf respectievelijk 0,032 en 0,025 ms voor negen kaartregels en 0,052 en 0,032 ms voor negen zoekresultaten. De meting omvat alleen de lokale PostgreSQL-opdracht met warme caches. De webinterface en netwerkverbinding kosten extra tijd.

De databaseadviseur signaleert [controle op gelekte wachtwoorden](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) als uitgeschakeld. De organisatie gebruikt Free en de controle is beschikbaar vanaf Pro. Het abonnement is ongewijzigd. De overige open controles staan in de [roadmap](../ROADMAP.md). Contactaanvragen blijven buiten de database. De e-mailverzending staat op pauze.
