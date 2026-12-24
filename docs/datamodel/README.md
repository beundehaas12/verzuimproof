# Verzuimproof · Datamodel voor website en beheer

**Datamodel en beheer · 22 december 2026**

Dit ontwerp beschrijft één website per omgeving. Het [overzicht van de databasebouw](../../supabase/README.md) beschrijft wat is geïmplementeerd en getest. De basisinhoud staat in Supabase. Het dashboard en de lokale site gebruiken de database. De [roadmap](../../ROADMAP.md) vermeldt de resterende controles. [Het schema](verzuimproof.dbml) bevat de kolommen, typen, sleutels en relaties. [De veldkoppelingen](veldkoppelingen.md) verbinden het huidige dashboard met de nieuwe structuur. Dit document specificeert het gedrag en de aanvullende controles voor de migraties en applicatielaag.

## 1. Uitgangspunten voor het dashboard

| Keuze | Voorstel | Gevolg voor de redactie |
|---|---|---|
| Eenheid van publicatie | Per onderdeel, met meerdere onderdelen in één publicatie | Je kunt één prijswijziging publiceren terwijl een artikel concept blijft. |
| Talen | NL en EN samen publiceren voor alle actieve talen | Bij een onvolledige vertaling blijft de vorige versie online. Apart publiceren per taal vraagt andere versieverwijzingen. |
| Gedeelde CTA | Eén bibliotheek, variant via **Dupliceren** en **Vervangen** | Voor publiceren zie je alle vindplaatsen. Bij een variant krijgt alleen de gekozen plaats een nieuwe koppeling. |
| Contact in de navigatie | Twee afzonderlijk beheerbare plaatsingen voor desktop en mobiel | Beide verwijzen nu naar Algemene vraag. De twee plaatsingen blijven apart te verbergen. |
| Rollen | Eén beheerder met alle rechten | Geen uitnodigingen, registratie of rollenbeheer in het dashboard. |
| Kennisbank | Drie meest recente artikelen op de homepage, negen per overzichtspagina | Het overzicht blijft bereikbaar zodra er één artikel is. |
| Contactaanvragen | Verzending via STRATO | De privéontvanger in `cms.contact_delivery` staat los van versiebeheer en het publieke adres in `cms.site_versions`. Alleen het beheer en de verzendfunctie hebben toegang tot de ontvanger. Geen bezoeker, bericht, lead, verzendlog of inbox in het CMS. |

## 2. Het model in één oogopslag

Een **onderdeel** heeft een blijvende identiteit. Een **versie** bevat wat een bezoeker kan zien. Een **plaatsing** bepaalt waar iets verschijnt. Een **publicatie** activeert de gekozen versies gezamenlijk. Dit voorkomt dat de tekst van een artikel in ieder overzicht of de prijs van een pakket in iedere knop gekopieerd moet worden.

```mermaid
flowchart TD
  A["Artikel over de WIA-aanvraag"] -->|live| B["Versie 3"]
  A -->|in bewerking| C["Versie 4"]
  B --> D["Blokken op volgorde"]
  B --> E["NL en EN met eigen URL"]
  D --> F["Plaatsing van de WIA-knop"]
  F --> G["Gedeelde CTA"]
  G -->|live| H["Actie naar pakket WIA"]
  H --> I["Dossier Check"]
  I --> J["WIA-dossiercheck met prijs"]
  J --> K["CTA naar contactonderwerp WIA"]
```

In dit voorbeeld opent de knop in het artikel direct het juiste tabblad. Het formulier krijgt het vaste onderwerp WIA-dossiercheck. De oorspronkelijke artikeltitel blijft beschikbaar zolang het venster open is. De route terug en de tijdelijke formulierinvoer zijn toestand van de browser.

### Verdeling van de 28 CMS-tabellen

| Onderdeel | Tabellen in `cms` | Verantwoordelijkheid |
|---|---|---|
| Toegang en talen | `members`, `locales` | Koppeling van de enige beheerder aan Supabase Auth en beschikbare taalcodes |
| Basis | `items`, `revisions`, `translations` | Identiteit, werkversie, liveversie, sjabloon en getypte tekstvelden per taal |
| Website | `site_versions`, `site_languages` | Merk, nummer, e-mail, tijdzone, homepage, overzicht en actieve talen |
| Pagina’s en artikelen | `documents`, `document_locales`, `routes` | Datum, categorie, SEO, social metadata, vindbaarheid en URL-register |
| Inhoud en bronnen | `blocks`, `block_texts`, `sources`, `source_texts` | Posities, verwijzingen, tekst en bronvermeldingen |
| Aanbod | `service_versions`, `plans`, `plan_versions`, `plan_texts` | Dienst, stabiele pakket-ID en pakketinhoud per dienstversie |
| Acties en navigatie | `actions`, `cta_versions`, `menu_entries`, `menu_texts` | Wat een klik doet, CTA-vorm, menuvolgorde en labels |
| Media | `assets`, `media_uses`, `media_texts` | Bestand, uitsnede en alt-tekst per gebruik en taal |
| Expertpool | `experts` | Contactgegevens en toestemming, met cv in de privébucket `vp-expert-cvs` |
| Publiceren en verantwoording | `releases`, `release_changes`, `activity` | Publicatie, oude en nieuwe versies, beheerhandelingen en herstel |

`auth.users` staat alleen als bestaande externe verwijzing in het schema. Supabase Storage beheert de objecten. Er is geen aparte database per taal en er zijn geen klanten, organisaties of verzuimdossiers in dit model.

## 3. Identiteit, versies en teksten

### Levenscyclus

- `items.id` is de technische UUID. `stable_key` is uniek en onveranderlijk, bijvoorbeeld `section.training` of `service.samenwerking`. Voor nieuwe inhoud gebruiken we een gegenereerde sleutel. Een nieuwe titel, taal, prijs, slug of positie verandert deze identiteit nooit. `internal_name` helpt bij zoeken in het dashboard.
- Een onderdeel heeft nul of één bewerkbaar concept en nul of één liveversie. Beide verwijzingen bevatten de ID van het onderdeel, waardoor ze alleen een eigen versie kunnen aanwijzen. `kind` blijft gelijk. Een welkomstpagina kan dus nooit stilzwijgend een dienst worden.
- Bij de eerste wijziging wordt de liveversie inclusief onderliggende records gekopieerd. `based_on_id` bewaart de herkomst en `seq` loopt op per onderdeel. Opslaan past de open versie aan en verhoogt `items.lock_version` binnen dezelfde transactie. Een schrijfopdracht geeft de verwachte teller mee. Bij een conflict blijven de lokale invoer en de laatst opgeslagen versie beschikbaar voor vergelijking.
- Bij publiceren of inplannen krijgt de versie `sealed_at` en vervalt `draft_id`. De database beschermt vanaf dat moment de versie én alle onderliggende teksten, blokken, bronnen, acties, pakketten en mediakoppelingen tegen wijzigen en wissen. Verder werken maakt een nieuw concept. Een gepland concept kan worden ingetrokken en opnieuw als bewerkbare kopie geopend.
- **Concept** heeft alleen een werkversie. **Online** heeft een liveversie. **Gewijzigd** heeft beide. **Ingepland** volgt uit een wachtende publicatie en kan naast een latere werkversie bestaan. Een offline onderdeel kan bewaard blijven. Archiveren mag alleen zonder liveversie, open concept of planning en na controle van binnenkomende koppelingen. **Niet opgeslagen** is uitsluitend een toestand van de editor.
- Verwijderen in het dashboard betekent archiveren. Historische verwijzingen blijven intact. Gebruik standaard `NO ACTION` bij verwijderen. Alleen het expliciet weggooien van een open concept mag de bijbehorende conceptregels opruimen. Bewaar afgesloten versies in de eerste uitwerking. Bepaal een bewaartermijn voor beheerhistorie vóór ingebruikname.

### Veldcontract per type

Elke versie heeft een `template` en `format_version`. Een sjabloon bepaalt de toegestane velden, blokzones en verplichte relaties. De server valideert `translations.copy` als een object met bekende sleutels en platte tekst of een expliciet benoemde tekstlijst. HTML, scripts, prijzen, bestandsinhoud, verwijzingen en knopdoelen staan buiten dit object. De database controleert ook het type van elke verwijzing. Dit voorkomt dat een dienst per ongeluk als categorie fungeert.

| `kind` | Sjabloon en kernvelden | Regels bij publicatie |
|---|---|---|
| `site` | `site.main`, instellingen uit `site_versions` | Eén actieve configuratie met twee verschillende pagina-ID’s voor home en overzicht, minstens één actieve taal en precies één standaardtaal. |
| `page` | `home`, `library`, `standard` | Eén document met per actieve taal een eigen pad en metadata. Vrije pagina’s krijgen titel, optioneel accent, samenvatting, tekstblokken en optionele afsluiting. |
| `section` | `hero`, `services`, `method`, `training`, `library`, `faq`, `closing` | Velden en CTA-zones volgens de veldkoppelingen. De homepage bepaalt volgorde en zichtbaarheid. Dezelfde afsluiting kan ook op het overzicht staan. |
| `article` | `article` met `title`, `accent` en `summary` | Titel, samenvatting, datum, categorie, minimaal één zichtbare alinea en een kaartafbeelding. Bronnen en CTA’s zijn optioneel. Het artikel zelf houdt de witte kop zonder foto. |
| `category` | `category` met `title` | Eén gedeelde, vertaalde categorie per artikel. Herbenoemen behoudt alle koppelingen. |
| `service` | `comparison` of `single` | Eén rij dienstgegevens en de bijpassende kaart, detailinhoud en acties volgens hoofdstuk 5. |
| `cta` | `button` of `callout` | Eén zichtbare knoptekst en één actie. Een uitgebreid blok heeft ook een vraag en toelichting, eventueel een beloptie. |
| `topic` | `topic` met `title` | Vaste, vertaalde onderwerpnaam voor het formulier. De bezoeker kan het onderwerp niet wijzigen. |
| `faq` | `faq` met `question` en `answer` | Een vraag, antwoord en optioneel bronnen en één knop. |
| `menu` | `main` of `footer` | Geneste links, groepen en automatische lijsten. Eén menu deelt de navigatie tussen desktop en mobiel. |
| `interface` | `crov`, `privacy`, `cookies`, `contact`, `compare` | Vaste labels, toelichtingen en waar van toepassing knoppen, foutteksten en succesmeldingen. |

Voor `article` leveren de huidige beginsjablonen praktische gids, praktijkvoorbeeld en leeg artikel een startset blokken. Na aanmaak zijn de blokken zelfstandig bewerkbaar. Dupliceren maakt een nieuw onderdeel met nieuwe blok-ID’s en zonder gereserveerd pad. De bestaande CTA’s blijven gekoppeld totdat iemand een variant maakt.

### Talen en volledigheid

De versie deelt structuur, volgorde en prijzen tussen talen. `translations` bevat per versie en taal één rij met status `draft`, `review` of `ready`. Ook een taal met uitsluitend onderliggende vertalingen krijgt deze rij met een leeg object. Een puur technische siteconfiguratie heeft geen vertaalrij nodig. Een verandering aan een taal zet die taal terug naar concept. Een nieuwe verplichte structuur of gewijzigd tekstblok vraagt hercontrole van de betrokken vertalingen.

Bij twee actieve talen moet elke gepubliceerde versie alle vereiste Nederlandse en Engelse velden bevatten en klaar zijn voor publicatie. Dit geldt ook voor blokken, pakketten, menulabels, alt-teksten en bronnen. Een ontbrekende Engelse vertaling toont in het dashboard het betreffende veld. De huidige automatische Nederlandse terugval vervalt na akkoord. Een extra taal kan eerst in `locales` worden voorbereid. Activeren in `site_languages` controleert de héle resulterende site en de paden. Uitschakelen bewaart de vertalingen en haalt de betreffende routes offline. De taalkeuzeknop blijft op zijn huidige plek als er meerdere talen zijn.

## 4. Blokken, CTA’s en navigatie

### Plaatsing en volgorde

Een artikelblok bewaart zijn `block_id` bij slepen en bij overname naar een volgende versie. Het plusje tussen twee blokken voegt in op die positie. Gebruik positieve posities met tussenruimte, bijvoorbeeld 100 en 200. Als er geen ruimte meer is, hernummer dan de zone onder dezelfde versievergrendeling, zonder tussentijdse dubbele posities. Verborgen blokken behouden hun plaats en hun koppelingen.

| Eigenaar en zone | Mogelijke inhoud | Aantal |
|---|---|---|
| Home en overzicht, `sections` | `section` → sectie, per pagina uniek | Home begint met 7, overzicht met de afsluiting |
| Diensten, `cards` | `service` → dienst | Eén per gekoppelde dienst |
| Vragen, `questions` | `faq` → vraag | Vrij te ordenen |
| Artikel of vrije pagina, `body` | `paragraph`, `heading`, `quote` met `block_texts` of `cta` → CTA | Meerdere |
| Artikel of vrije pagina, `end` | `cta` → knop of uitgebreid blok | Maximaal één |
| Artikel, `related` | `related` → ander artikel | Maximaal drie unieke artikelen, geen zelfverwijzing |
| Dienst, `card.action` en `detail.action` | `cta` → knop, detail alleen voor enkelvoudige dienst | Maximaal één per zone |
| Dienst, `plan.action` | `cta` → knop met `blocks.plan_id` binnen dezelfde dienstversie | Maximaal één per pakket |
| FAQ, `faq.action` en vaste zones in de veldkoppelingen | `cta` → knop | Maximaal één per zone |

Tekstblokken hebben geen `ref_item_id`. Verwijzingsblokken krijgen het vereiste type doel en geen eigen tekst. Alleen `plan.action` gebruikt `blocks.plan_id`. Dat veld wijst het pakket aan **waar de knop staat**. De actie van de knop kan vervolgens het formulier openen. Een bron bevat een HTTPS-adres en per taal een leesbaar label. Voor bronvolgorde geldt hetzelfde principe als voor blokken.

### Wat gebeurt er bij een klik?

`actions` bevat één bestemming van één CTA of menu-item in dezelfde versie. Een gewone menulink heeft één actie. Een groep of dynamische lijst heeft er geen. Een actie mag niet verweesd of dubbel toegewezen zijn als de versie wordt afgesloten. Bij iedere rij in de tabel blijven alle niet-genoemde doelvelden leeg.

| `kind` | Verplichte waarden | Effect |
|---|---|---|
| `contact` | `target_id` → topic | Open het formulier met vast onderwerp. |
| `service` | `target_id` → service | Open het dienstvenster. |
| `plan` | `target_id` → service, `plan_id` → eigen, zichtbaar pakket | Open direct het betreffende pakket. |
| `section` | `target_id` → zichtbare sectie op home | Volg het actuele homepagepad in de huidige taal plus het vaste anker. |
| `document` | `target_id` → page of article | Zoek het actuele pad voor dezelfde taal. |
| `dialog` | `target_id` → interface CROV of privacy | Open het informatievenster. |
| `phone`, `email` | Geen doelkolommen | Gebruik de gepubliceerde sitegegevens. Weiger als de benodigde waarde ontbreekt. |
| `external` | `url` | Sta alleen een geldig absoluut HTTPS-adres zonder gebruikersgegevens toe. |
| `cta` | `target_id` → CTA van type button | Alleen menu-items. De CTA zelf kan geen CTA openen. |

Een plaats in een dienstvenster of CROV-venster accepteert conform de huidige redactie alleen contact, bellen of externe link. Een uitgebreide CTA past alleen in vrije inhoud en afsluitingen. Controleer bij verandering van vorm of bestemming **alle** zichtbare plaatsingen, ook op andere pagina’s. De kaart van een dienst mag de eigen dienst openen. De controle volgt hierbij de klik, zonder het venster telkens opnieuw in de kaart te laden.

**Voorbeeld uit de huidige site.** Drie artikelen verwijzen naar `#trainingen`. Vanuit het WIA-artikel gaat de tussenknop naar het WIA-pakket en de afsluiting rechtstreeks naar het WIA-onderwerp. Vanuit een trainingsartikel wordt het doel `/#trainingen` of `/en/#trainingen`. Trainingen is een gewone homepage-sectie onder het menu Diensten en heeft geen dienstkaart of eigen venster.

### Bibliotheek en menu

- **Bestaande CTA kiezen** voegt een verwijzing toe. **Nieuwe CTA** maakt de CTA en de plaatsing in één transactie aan. Bij een conflict in het artikel wordt ook de nieuwe CTA teruggedraaid. Een nog ongepubliceerde CTA verschijnt als noodzakelijke keuze bij de publicatie van het artikel.
- **Overal aanpassen** wijzigt de CTA. De redactie ziet aantallen en klikbare vindplaatsen voor online, concept, gepland en verborgen gebruik. Na publiceren volgen alle liveplaatsingen die nieuwe versie. **Alleen hier aanpassen** maakt een nieuwe CTA en koppelt uitsluitend die ene plaatsing in het concept aan de kopie.
- Een zichtbare plaatsing moet na publicatie een geldig doel hebben. Een verborgen plaats mag een offline doel bewaren. Bij opnieuw aanzetten volgt dezelfde controle. Verwijderen houdt ook rekening met verborgen, geplande en conceptkoppelingen. Een gekoppeld doel vervangen kan in dezelfde publicatie.
- Menu-items krijgen een vaste ID, eigen volgorde onder hun ouder en bereik `all`, `desktop` of `mobile`. Sta maximaal twee niveaus toe en weiger kringverwijzingen. `services_auto` gebruikt de volgorde van de dienstenlijst met het menufilter. `pages_auto` gebruikt live footerpagina’s op titel per taal. Een handmatig opgenomen pagina wordt niet dubbel getoond. De losse Trainingen-link volgt de dynamische dienstenlijst. Een menulabel kan op mobiel korter zijn.
- Voor de belknop in de header en het optionele e-mailadres in de footer gebruiken we een menuactie. De mobiele Contact-knop en de desktopknop zijn afzonderlijke plaatsingen via de vaste zones. Er is per plaats één bron voor het label.

## 5. Diensten, bedragen en contact

| Dienst | Structuur | Huidige invoer, nog te bevestigen voor livegang |
|---|---|---|
| Dossier Check | `comparison` | Verzuim 24.900 cent en WIA 44.900 cent per dossier, excl. btw |
| Abonnementen | `comparison` | Voorbeeldprijzen Basis 14.900, Plus 24.900 en Compleet 34.900 cent per maand, excl. btw |
| Casemanagement | `single` met `on_request` | Op aanvraag, zonder numerieke prijs. Behoud herkomst `samenwerking` |

- `plans` legt vast bij welke dienst een pakket hoort. De prijs, volgorde en zichtbaarheid staan in `plan_versions` en volgen de dienstversie. Twee samengestelde sleutels voorkomen dat een abonnement onder Dossier Check terechtkomt. Een actie naar een pakket controleert ook deze combinatie. Verwijdering uit de actuele versie laat historische pakketten intact.
- `comparison` heeft minimaal één zichtbaar pakket en geen enkelvoudig tarief. `single` heeft geen pakketten en gebruikt `fixed` met bedrag, eenheid en btw-code of `on_request` zonder die drie waarden. Bedragen zijn gehele, niet-negatieve eurocenten. De projectvaluta is EUR. Eenheden zijn dossier, maand, jaar, uur, sessie of eenmalig. Btw-codes zijn exclusief, inclusief of vrijgesteld.
- De kaart toont het minimum van zichtbare vergelijkbare tarieven. Bij verschillende eenheden of btw-codes toont de kaart een neutrale uitnodiging om tarieven te bekijken. Tab, kaart en detail gebruiken dezelfde prijs en eenheid. Een verborgen pakket kan geen actief klikdoel zijn.
- De vertaalde dienstinhoud heeft `name`, `description`, `points[]`, `section_label` en `note`. Bij één venster komen `detail_description` en `detail_points[]` erbij. Bij tarieven op aanvraag zijn `rate_label`, `unit_label` en `detail_rate_label` vertaalbaar. Een pakket heeft naam, korte tabnaam, toelichting en geordende pluspunten. `icon_key` en `theme_key` komen uit een vaste lijst van de website.
- `show_card` en `show_in_menu` regelen afzonderlijk de vindbaarheid van een live dienst. De sectie bepaalt daarnaast of een kaart is geplaatst en zichtbaar. **Offline halen** trekt de dienst volledig in en controleert elke directe CTA. De beloptie van een vergelijking volgt zowel de algemene instelling van `interface.compare` als die van de dienst. Het enkele venster gebruikt zijn eigen instelling.
- `phone_e164` is `+31858008533`, `phone_display` is `085-8008533`. Controleer dat beide hetzelfde nummer voorstellen. De algemene e-mail mag leeg blijven totdat een e-mailactie zichtbaar wordt. Dit is een openbaar contactadres. Een latere ontvanger voor formuliermail hoort bij de afgeschermde verzendconfiguratie.
- Formulierteksten, foutmeldingen, bevestigingen en 15 onderwerpen zijn beheerbaar. De herkomst van de aanvraag blijft tijdens de interactie beschikbaar, ook na een dienstvenster. **Geen opslag van formulierinvoer** in tabellen, activiteit, foutmeldingen van de server of analyses. De cookieteksten zijn content. De bestaande keuze `vp_choice_v1` blijft bij de bezoeker.

## 6. Vindbaarheid, routes en media

**Documenten.** `article_date` is de zichtbare datum. `sort_time` is het sorteermoment inclusief tijdzone. `scheduled_at` bepaalt afzonderlijk wanneer een publicatie ingaat. Sorteer aflopend op `sort_time` en bij gelijke tijd oplopend op de onveranderlijke sleutel. De homepage vraagt drie kaartjes op. Het overzicht gebruikt negen per pagina en een cursor met beide sorteerwaarden. Gerelateerde artikelen tonen gekozen kaarten of vullen aan met recente andere artikelen. De lijst bevat nooit het eigen artikel. Bij nul artikelen verdwijnen het blok en de automatische ingang. De eigen overzichtspagina kan een lege toestand tonen. Controleer expliciete verwijzingen vóór het leeghalen.

**Paden.** Reserveer in één register zowel actieve als oude paden. Voorgesteld zijn `/`, `/kennisbank/`, `/kennisbank/wia-aanvraag/`, `/en/` en `/en/knowledge-base/wia-application/`. De Engelse slug is een voorbeeld. Iedere taal krijgt een eigen pad op dezelfde document-ID. Gebruik voor algemene pagina’s één segment onder de taalbasis. Blokkeer systeemnamen, waaronder `admin`, `api`, `assets`, taalprefixen en de overzichtspaden. Een hoofdlettervariant, dubbele slash of ontbrekende eindslash mag geen tweede document opleveren. Weiger ongeldige codering, padtraversal, query en fragment in het opgeslagen pad.

**Adreswijziging.** Elk live document heeft per actieve taal één canoniek pad. Een oud pad wordt een alias naar de identiteit en taal en verwijst in één stap naar het huidige adres. Bij offline halen blijft het pad gereserveerd als `gone`. Gebruik 301 voor een geldige oude URL, 410 voor bewust ingetrokken inhoud en 404 voor onbekende routes. Een concept kan een pad voorstellen zonder het te reserveren. Toets opnieuw binnen de publicatie. Het terugzetten van een eerdere versie mag een eigen alias weer activeren. Houd `/artikelen/*.html`, `/artikelen/overzicht.html`, `/artikelen/overzicht-2.html` en volgende overzichtspagina’s, `/paginas/*.html`, `?pagina=` en `?lang=en` in de conversielijst. Verwerk queryparameters in de router en bewaar vaste ankers. De daadwerkelijke doorverwijzingen komen later.

**Metadata.** Gebruik `seo_title` en `seo_description`, met als standaard de volledige titel en samenvatting in dezelfde taal. Voor delen gelden eerst de aparte deelvelden en daarna de SEO-velden. Gebruik de social-afbeelding of de kaartafbeelding. Canonical, taalalternatieven en sitemap volgen de actuele routes en `indexable`. Concepten en previews komen nooit in openbare zoekresultaten of de sitemap.

**Media.** Bewaar het bestand één keer onder een onveranderlijk objectpad. Wisselen van afbeelding maakt een nieuwe asset of hergebruikt een bestaande. Controleer type, grootte, afmetingen en daadwerkelijke decodeerbaarheid. Het gebruik bepaalt het doel, het focuspunt tussen 0 en 1 op beide assen en de alternatieve tekst per taal. Een decoratieve afbeelding heeft een lege alt-tekst. Een inhoudelijke afbeelding vereist een beschrijving. Controleer ook de mobiele hero. Historische of geplande verwijzingen verhinderen fysieke verwijdering.

Gebruik een privébucket voor alle originelen. Alleen een geautoriseerde preview kan een tijdelijke leeslink voor conceptmedia krijgen. Laat de publieke afbeeldingsroute uitsluitend een afgeleide variant leveren als deze via een zichtbare liveplaatsing bereikbaar is. Verwijder achterhaalde cacheverwijzingen bij publicatie. Upload eerst naar een uniek pad, registreer daarna de asset. Ruim afgebroken uploads na een wachttijd en een nieuwe referentiecontrole op.

## 7. Publiceren, plannen en herstellen

### Voorbeeld van één publicatie

De beheerder schrijft een artikel en maakt daarin een CTA voor een bestaand pakket. Er staat ook een prijsaanpassing in concept. In de voorvertoning kiest de beheerder het artikel en de CTA. De bestaande, gepubliceerde prijs blijft in beeld. Het dashboard laat expliciet zien dat de prijswijziging buiten deze publicatie valt.

```mermaid
flowchart TD
  A["Kies artikel en nieuwe CTA"] --> B["Bereken de site na publicatie"]
  B --> C{"Alle doelen en talen geldig?"}
  C -->|Nee| D["Toon veld en vindplaats"]
  D --> A
  C -->|Ja| E["Leg exacte versies vast"]
  E --> F{"Nu of later?"}
  F -->|Later| G["Wacht en controleer opnieuw"]
  F -->|Nu| H["Voer publicatie atomair uit"]
  G -->|Geldig| H
  G -->|Conflict| I["Bewaar liveversie en meld conflict"]
  H --> J["Ververs getroffen pagina’s"]
```

1. **Selectie.** De client stuurt het bevestigde livevolgnummer en per onderdeel de verwachte versie en teller, de gewenste wijziging en een unieke `request_key`. De server toont een verschillenlijst en alle geraakte plekken. Nieuwe afhankelijke inhoud moet expliciet worden meegenomen. Bij bestaande doelen geldt de huidige liveversie, tenzij de nieuwe versie in de selectie staat.
2. **Controle.** Bereken de toekomstige site als huidige liveversies met de geselecteerde wijzigingen eroverheen. Controleer in beide richtingen, inclusief andere artikelen, vaste zones, menu’s, taalinstellingen, media, tarieven en paden. Een verwijzing naar een geschrapt pakket op een ander artikel blokkeert de wijziging. Toon dat artikel, de knop en het ontbrekende doel.
3. **Vastleggen.** `release_changes` heeft per onderdeel precies één overgang. `previous_id` ontbreekt bij eerste publicatie, `next_id` bij offline halen. Beide leeg of gelijk is ongeldig. Afgesloten versies en de selectie veranderen daarna niet. Een herhaald verzoek met dezelfde sleutel en dezelfde selectie levert dezelfde publicatie op. Weiger hergebruik van de sleutel voor andere inhoud.
4. **Inplannen.** Bewaar tijdstippen als `timestamptz` en toon ze in `Europe/Amsterdam`. Vraag bij een dubbel lokaal uur om een eenduidig tijdstip. Sta per onderdeel één wachtende publicatie toe. Een wijzigingenpakket blijft één geheel. Een servertaak claimt vervallen taken, controleert rechten van de aanvrager en vergelijkt de opgeslagen vorige versies opnieuw. De status wordt bij een conflict `failed` met een korte foutcode. Het dashboard biedt een nieuwe selectie aan. Een nog wachtende publicatie kan naar `cancelled`. Controleer bij de planning ook de toenmalige liveversies van de direct gebruikte doelen. Vergelijk daarvoor de laatste geslaagde overgang van die doelen tot en met het bevestigde volgnummer `base_order` met die bij uitvoering. Voor de eerste publicatie is de basis 0. Bij een gewijzigd doel is herbevestiging nodig.
5. **Uitvoering.** Serialiseer publicaties per site binnen een transactie. Vergrendel de geraakte onderdelen in vaste volgorde en controleer opnieuw. Werk liveverwijzingen, routes, publicatiestatus, volgnummer en activiteit samen bij. Wis alleen een conceptverwijzing die precies de geselecteerde versie aanwijst. Geef een nieuwer concept met een verouderde basis een waarschuwing en vereis controle van de verschillen voor een volgende publicatie. Bij een fout blijft de vorige site intact. Registreer een mislukte geplande poging na terugdraaien van de mislukte schrijfacties.
6. **Weergave.** Gebruik het oplopende `applied_order` voor consistente cacheversies. Ververs ook pagina’s die naar een gewijzigde CTA, categorie of dienst verwijzen, plus relevante overzichten en sitemap. Bij gewijzigde globale instellingen raakt dit alle pagina’s. `cache_synced_at` blijft leeg tot dit lukt. Een herstartbare taak kan de verversing herhalen zonder opnieuw te publiceren. Een cachefout mag geen tweede publicatie aanmaken.

**Herstellen.** De historische weergave kiest per onderdeel de laatste geslaagde overgang tot het gevraagde volgnummer. Hiervoor zijn ook de toenmalige versie van de website-instellingen, doelen, media en teksten nodig. Bij **Versie herstellen** ontstaat een nieuw concept met de historische waarden. Voor een exacte terugkeer naar een oude combinatie toont het dashboard welke gedeelde CTA’s, pakketten en teksten sindsdien veranderd zijn en waar die nu gebruikt worden. De beheerder selecteert bewust wat mee teruggaat. Bij latere conflicten blijft de huidige site online. Eerdere publicaties blijven in de historie.

## 8. Toegang en beheer

**Eén beheerdersaccount.** De technische rol heet `owner`. De enige beheerder mag alle inhoud aanpassen, inplannen, publiceren, terughalen en archiveren. Een tweede actief account is uitgesloten door de database. Er is geen uitnodigingsprocedure, teambeheer of keuzelijst voor gebruikersrollen. Technische databaserollen voor de website, de server en geplande taken zijn geen gebruikersaccounts.

**Toegangsgrens.** De website en het dashboard gebruiken een serverlaag. Het schema `cms` blijft buiten de publiek aangeboden Data API. Trek standaardrechten voor `PUBLIC`, `anon` en `authenticated` op CMS-objecten in, inclusief toekomstige objecten. Activeer Row Level Security op elke CMS-tabel. Gebruik aparte beperkte rollen voor migratie, websitelezingen, redactie en de geplande taak. De applicatierollen bezitten de tabellen niet en krijgen geen `BYPASSRLS`. Zaken die tabelrechten niet afdekken, zoals het afsluiten van een versie, lopen via beperkte databasefuncties met vaste zoekpaden en expliciete uitvoerrechten.

- **Openbaar.** Geef de website alleen toegang tot een gecontroleerde leesfunctie of projectie van zichtbare, gepubliceerde velden. Geen directe basistabellen, preview, interne namen, leden of historische versies. Controleer bij onderliggende blokken en media de volledige keten naar een zichtbare plaatsing.
- **Beheer.** De login gebruikt Supabase Auth en controleert de actieve sessie en de gekoppelde Auth-ID. De server verifieert de sessie en geeft de geverifieerde gebruikers-ID uitsluitend binnen de lopende databasetransactie door. Controleer bij elke opdracht het actieve lidmaatschap en de rol in `members`. Accepteer geen rol of actor uit het formulier. Een geldig account zonder actief lidmaatschap heeft geen beheerrechten. Beperk ook de rijen van onderliggende tabellen via hun bovenliggende versie en type.
- **Lidmaatschap.** De bevestigde Auth-ID wordt handmatig gekoppeld. Aanmelden controleert alleen de bestaande koppeling. Bij nood kan de databasebeheerder de toegang direct intrekken via `disabled_at`. Historische beheerhandelingen blijven aan hun oorspronkelijke identiteit gekoppeld.
- **Media en voorbeeld.** Geef alleen bevoegde leden toegang tot een afgeschermde preview met geselecteerde versies. Geen publiek deelbare concept-URL. Gebruik privéopslag, afgeschermde objectrechten en tijdelijke links op aanvraag. Plaats geen geheime sleutel in de browser.
- **Activiteit.** Registreer soort handeling, betrokken ID’s, tijd en uitvoerend lid voor opslaan, publiceren, herstellen, archiveren, uploaden en rolwijzigingen. Automatische uitvoering krijgt een herkenbare systeemgebeurtenis. Bewaar geen vrije berichttekst, tokens, formulierdata of complete inhoudskopieën in dit log. Alleen gecontroleerd toevoegen is toegestaan.

## 9. Databasecontroles en schaalbaarheid

Het DBML-bestand beschrijft de statische relaties. Onderstaande voorwaarden moeten in de volgende fase expliciet terugkomen in databasecontroles, indexen en transacties.

| Controle | Uitwerking |
|---|---|
| Enkelvoud en type | Leg alle genoemde keuzelijsten vast als toegestane waarden. Weiger een verkeerde combinatie van `kind`, `template` en detailrij. Valideer de vorm van `copy` per `format_version`. Maak oudere sjabloonversies leesbaar of lever een expliciete conversie. |
| Versies | Unieke gedeeltelijke index op `revisions(item_id)` waar `sealed_at IS NULL`. Controleer aan het eind van een transactie dat de open versie precies `draft_id` is en `live_id` afgesloten is. Een basisversie heeft een lager volgnummer. |
| Publicaties | Alleen `applied` heeft een uitvoertijd en positief uniek volgnummer. `cache_synced_at` vereist een geslaagde publicatie. Een mislukking heeft een foutcode. Eén wachtende publicatie per onderdeel via controle onder vergrendeling op `items`. |
| Taal en URL | Maximaal één standaardtaal per siteversie via gedeeltelijke unieke index. Minstens één via publicatiecontrole. Eén canoniek pad per `(item_id, locale)` met `mode = canonical`. Controleer overeenstemming met `document_locales.path`. |
| Volgorde | Positieve posities. Maak `(revision_id, parent_id, position)` voor menu’s uniek met `NULLS NOT DISTINCT`, zodat bovenliggende items dezelfde regel volgen. Eén `plan.action` per `(revision_id, plan_id)` en één per vaste enkelvoudige zone. |
| Verwijzingen | Controleer type, geldige actievelden, pakketcombinatie, verborgen status, eigendom en publiceerbaarheid. Een niet-lege `activity.revision_id` vereist ook `item_id`. Een verwijzing naar een bestaand record alleen is niet voldoende. |
| Zoeken en terugzoeken | Indexeer gebruikte verwijzingen naar doelen, categorie, media, liveversie en lid. Gebruik de combinatie van `blocks.ref_item_id` en `actions.target_id` met de bovenliggende versies voor de vindplaatsen. Voeg voor het dashboard `items(kind, updated_at, id)` toe. Controleer overige FK-indexen bij de migratie. |

**Leespatronen.** Eén aanvraag laadt het document bij een genormaliseerd pad, de gevraagde vertaling en de benodigde doelrecords in groepen. Het dashboard laadt samenvattingen per pagina en haalt één volledige versie op bij openen. Een kaartquery gebruikt alleen de live artikelversies, titel, samenvatting, categorie, foto en pad. Bij veel historie kan een index op alle documentversies duur worden. Meet eerst met 500 en 10.000 artikelen en meerdere versies. Voeg zo nodig een afgeleide lijst met uitsluitend livekaarten toe. Die lijst moet altijd uit de publicaties herbouwbaar zijn.

**Schaalgrens.** Eén artikel opslaan mag niet de volledige website opnieuw genereren, alle mediabestanden downloaden of een ander artikel vergrendelen. Meet in de testomgeving aantallen opgehaalde rijen, querytijd, responsgrootte en aantal databaseaanvragen per scherm. Vergelijk ook publiceren van één artikel met een CTA-wijziging op veel pagina’s. Test queryplannen met de echte beperkte rollen.

## 10. Overgang vanuit de browser

1. Leg apart de gekozen bron van de huidige publieke site, de lokale liveversie (`vp.live.v1`), het opgeslagen werk (`vp.saved.v1`), eventuele open wijzigingen en de gebruikte uploads (`vp.image.*.v1`) vast. Controleer het juiste domein en de poort. Een v2-export bevat `version`, `content` en `media` van de werkversie. Hij bewijst niet wat live staat. `vp.preview.v1` is alleen een voorbeeld. Bij verschillende bronnen eerst laten vergelijken en kiezen.
2. Maak in een afgesloten testomgeving een importlijst met bronversie, bron-ID, doeltype, definitieve sleutel, UUID, bestandscontrole en resultaat. Gebruik vaste sleutels voor legacyonderdelen zonder ID. Herken FAQ’s en blokken zonder bron-ID met de vastgelegde eerste toewijzing en een controle op tekst en positie. Geef twijfelgevallen ter beoordeling. Een herhaalde import van dezelfde bron gebruikt dezelfde toewijzing.
3. Lees oude inlineacties eerst om naar de bestaande CTA-bibliotheekstructuur. Zet daarna alle identiteiten en assets klaar, vervolgens versies, vertalingen, pakketten, blokken en acties. Controleer elke taal, bron, link en mediaverwijzing. Vergelijk voorbeeldtarieven en afwijkende handmatige tariefteksten afzonderlijk. Houd beide Contact-ID’s gescheiden tot goedkeuring van samenvoegen.
4. Bouw de goedgekeurde publieke basis als één eerste publicatie in de testomgeving. Importeer verschil met de werkversie daarna als concept per onderdeel. Een bestaand artikel met alleen lokale conceptstatus blijft buiten de openbare basis als het nooit gepubliceerd was. Een eerder gepubliceerd artikel dat in de werkversie op concept staat, wordt gemarkeerd voor expliciete controle vóór offline halen.
5. Vergelijk de aantallen en zichtbare uitkomst van beide talen, alle artikelen, menu’s, modals, CTA’s en afbeeldingen met de gekozen bron. Leg oude en nieuwe URL’s naast elkaar. Een tweede import mag geen dubbele content produceren of nieuwe serverwijzigingen overschrijven. Bij onverklaarde afwijkingen blijft de huidige site actief.
6. Pas na goedkeuring volgt een aparte overstap met laatste verschillencontrole, back-up en terugvalmogelijkheid naar de bestaande build. De oude browsergegevens blijven intact tot acceptatie. Fase 1 voert geen van deze importstappen uit.

## 11. Acceptatie voor de volgende fasen

| Proef | Verwacht resultaat |
|---|---|
| Maak vanuit een artikel een nieuwe CTA tussen twee bestaande blokken en versleep de CTA | Eén bibliotheekitem, één plaatsing op de gekozen plek, gelijke volgorde in beide talen. |
| Publiceer een CTA die op vier plekken staat en pas daarna één plek afzonderlijk aan | Eerst vier bijgewerkte plekken, na de variant drie gekoppeld aan het origineel en één aan de kopie. |
| Verwijder het WIA-pakket terwijl een artikel dat pakket opent | Publicatie geweigerd met een link naar het artikel. Vervanging en schrappen samen slagen. |
| Publiceer een artikel met een ontbrekende Engelse tussenkop | Bij twee actieve talen blijft de vorige versie live en krijgt de editor de exacte locatie. |
| Wijzig twee keer de slug van een artikel | Beide oude adressen verwijzen direct naar het actuele adres in dezelfde taal. |
| Draai een oude artikelversie terug na een prijswijziging | Herstel maakt een concept en toont de veranderde dienst. De actuele prijs blijft behouden tenzij expliciet meeveranderd. |
| Bewerk tegelijk hetzelfde artikel, daarna twee verschillende artikelen | Eerste geval geeft een conflict zonder dataverlies. Het tweede geval slaagt onafhankelijk. |
| Plan publicatie, maak een latere wijziging en voer de geplande taak tweemaal uit | Alleen de vastgelegde versie verschijnt één keer. Het nieuwere concept blijft bewerkbaar. |
| Probeer een concept en een privéafbeelding te lezen als bezoeker of uitgeschakeld lid | Geen toegang, ook niet via een rechtstreeks aangeleverde ID. Een tweede actief account en een account zonder koppeling krijgen geen beheerrechten. |
| Open de traininglink in de drie artikelen en controleer 0, 1, 3, 4 en 10 live artikelen | Juiste homepage en taal. Maximaal drie kaarten op home. Bij tien artikelen staan er negen en één op het overzicht. |
| Open het contactformulier vanuit het WIA-artikel, via het dienstvenster en rechtstreeks | Beide tonen hetzelfde onderwerp met juiste herkomst. Geen formulierinvoer in het CMS. |
| Importeer dezelfde proefset opnieuw en simuleer een ongeldige koppeling | Geen duplicaten. Een fout resulteert in een bruikbare verschillenlijst zonder gedeeltelijke publicatie. |

Zie [de databasecontrole](../../supabase/README.md) voor de uitgevoerde proeven op Supabase. End-to-endtests via de website en het dashboard volgen bij de aansluiting.

### Technische referenties

[Supabase · afscherming van de Data API](https://supabase.com/docs/guides/api/securing-your-api) · [Supabase · Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Supabase · toegangsmodel voor opslag](https://supabase.com/docs/guides/storage/buckets/fundamentals)
