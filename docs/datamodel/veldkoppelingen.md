# Van de huidige website naar het datamodel

**Fase 1 · veldcontract voor de import.** De volgorde hieronder is uitsluitend de leesvolgorde van de huidige export. Na de conversie heeft elk veld een naam. De importeur vergelijkt versie, secties, labels, aantallen en type. Bij afwijking stopt de betreffende groep en verschijnt een verschillenlijst. Posities alleen zijn onvoldoende om een onbekende export te herkennen.

## Bestaande teksten en knoppen

Lees elke regel van links naar rechts vanaf index 0. Het doel is de vaste sleutel in `items.stable_key`. Gewone namen zijn velden onder `translations.copy` per revisie en taal. Voor de afwijkende voorvoegsels gelden de regels onder de tabel. Een actie wordt een CTA-blok in de genoemde zone.

| Bron | Doel | Tekstsleutels op volgorde | CTA-zones op volgorde |
|---|---|---|---|
| `meta` | `page.home` | `seo.title` · `seo.description` | — |
| `header` | `menu.main` | `nav.services` · `nav.overview` · `nav.method` · `nav.library` · `nav.faq` · `language_code` | `header.contact` |
| `mobile` | `menu.main` | `mobile.services` · `mobile.overview` · `mobile.info` · `mobile.method` · `mobile.library` · `mobile.faq` · `language_label` | `mobile.contact` |
| `hero` | `section.hero` | `media.hero` · `title` · `accent` · `intro` · `quick_subtitle` | `hero.primary` · `hero.secondary` · `hero.credential` · `hero.quick` |
| `diensten` | `section.services` | `eyebrow` · `title` · `accent` · `help_title` | `services.help` |
| `werkwijze` | `section.method` | `media.image` · `eyebrow` · `title` · `accent` · `discuss_heading` · `discuss_body` · `agreement_heading` · `agreement_body` · `advice_heading` · `advice_body` | `method.contact` |
| `trainingen` | `section.training` | `eyebrow` · `title` · `accent` · `intro` · `detail` · `exercise_heading` · `scenario` · `quote` · `response_heading` · `response_quote` | `training.primary` · `training.exercise` |
| `artikelen` | `section.library` | `eyebrow` · `title` · `accent` | — |
| `vragen` | `section.faq` | `eyebrow` · `title` · `accent` · `prompt` | `faq.contact` |
| `closing` | `section.closing` | `title` · `accent` · `body` | `closing.primary` |
| `footer` | `menu.footer` | `nav.services` · `nav.faq` · `nav.crov` · `nav.privacy` · `copyright` | — |
| `crov` | `interface.crov` | `section_label` · `title` · `intro` · `benefit_title` · `benefit_body` | `crov.contact` |
| `privacy` | `interface.privacy` | `section_label` · `title` · `intro` · `employee_title` · `employee_body` · `visit_title` · `visit_body` | — |
| `cookies` | `interface.cookies` | `title` · `body` · `privacy_label` · `decline_label` · `allow_label` · `storage_error` · `footer_label` · `notice_title` · `notice_body` | — |
| `contact` | `interface.contact` | `section_label` · `title` · `sent_section` · `sent_title` · `subject_label` · `name_label` · `email_label` · `phone_label` · `preference_label` · `by_email` · `by_phone` · `message_label` · `optional_label` · `message_hint` · `send_error` · `submit_label` · `sending_label` · `call_prompt` | — |
| `compare` | `interface.compare` | `call_prompt` | — |

- `seo.title` en `seo.description` vullen `document_locales.seo_title` en `seo_description`.
- `media.*` geeft de alt-tekst voor het genoemde gebruik. De hero heeft ook een mobiele variant met dezelfde omschrijving. Bestandsnamen worden asset-ID’s.
- `nav.*` en `mobile.*` zijn `menu_texts.label` en `mobile_label` van hetzelfde menu-item. Alleen `mobile.info` is een afzonderlijke groepskop. De servicegroep bevat de overzichtslink, een dynamische dienstenlijst en een losse link naar `section.training`. Mobiel is een variant van hetzelfde menu. De taalkeuzeknop blijft op zijn huidige plek.
- `language_code` wordt de weergave van de taalcode. De bestaande NL- en EN-tekst is de invoercontrole. `language_label` en `copyright` blijven vertaald.
- `sections.*.phone` wordt `revisions.show_phone` op menu, sectie of interface. Bij het hoofdmenu geldt deze instelling voor het mobiele contactvlak. De aparte belknop in de header komt uit een menu-actie. Het nummer staat één keer bij de site.
- `order` bepaalt de posities van de zeven sectieblokken op de startpagina. `visible` bepaalt zichtbaarheid per plaatsing. De afsluiting op het kennisbankoverzicht is een aparte plaatsing van dezelfde sectie.
- Bij twee identieke Contact-knoppen kunnen `header.contact` en `mobile.contact` naar dezelfde CTA wijzen. Als beide teksten, doelen of intenties verschillen, blijven de ID’s gescheiden.

## Andere gegevens

| Huidige bron | Doel en controle |
|---|---|
| phone, email, language, single | site_versions en site_languages. 085-8008533 wordt +31858008533 met behoud van de weergave. Bij één taal blijft de andere vertaling bewaard. |
| company | De gelijknamige kolommen van site_versions. KVK-nummer en btw-id zijn tekst. De e-mail voor formulierbezorging staat uitsluitend in contact_delivery. |
| business, privacy | site_versions.business_notices en privacy_notices met [nl, en] per ingevulde sleutel. Zie src/cms/legal.js voor het overzicht en de migratie public_details voor de databasecontroles en de selectie voor onderhoud. |
| archive | page.library met name → title, description → intro en SEO-omschrijving, more → more_label, read → read_label, next → next_label, back → back_label en sources → sources_label. |
| topics | Eén topic per stabiele sleutel met copy.title. Referenties uit contactacties gaan naar deze ID. |
| errors, responses | interface.contact krijgt errors.name, email, invalidEmail, phone, invalidPhone en channel binnen errors. responses.email en responses.phone zijn bevestigingsteksten. Geen inzendingen. |
| docs | page of article op basis van kind. Legacy-ID blijft in de importkaart. title, accent, category, summary, alt, image, datum, slug en status worden apart verwerkt. |
| docs.body, docs.contact | p → paragraph, h2 → heading, blockquote → quote. link en cta → cta met ID. Volgorde, verborgen staat en plaatsing in body of end blijven behouden. Een lege afsluiting levert geen blok. |
| docs.sources, faq.source | sources met HTTPS-adres en positie. source_texts per taal. Een leeg adres levert geen rij. |
| faq | Eén item per vraag met question en answer. Volgorde in section.faq. CTA optioneel in faq.action. |
| services | Eén service per dienst. Kaartvolgorde via section.services. Naam, beschrijving, punten, sectiekop, toelichting en detailinhoud naar servicevelden. Het bestaande interne samenwerking blijft de broncode voor Casemanagement. |
| services.plans | plans, plan_versions en plan_texts. prijs × 100 naar hele centen. Per dossier → file, per maand → month. Excl. btw → excluded. Verifieer eenheid en btw expliciet bij afwijkende tekst. |
| ctas | Bewaar ID-herkomst, name → internal_name, type link → button en cta → callout. label, question en explanation zijn vertaalde copy. phone → cta_versions.show_phone. Iedere plaatsing behoudt haar hidden-vlag als omgekeerde visible. |
| uploads | Koppel de meegeleverde mediabestanden en elk lokaal uploadbestand aan een eigen assets.id. Controleer ontbrekende objecten, mime-type, afmetingen en verwijzingen, inclusief ongebruikte uploads. |

## Omzetting van bestemmingen

| Huidige waarde | Nieuwe actie | Identiteit |
|---|---|---|
| `contact:*` | contact | topic |
| `info:dossier`, `info:abonnementen`, `info:samenwerking` | service | Dienst |
| `info:verzuim`, `info:wia`, `info:basis`, `info:plus`, `info:compleet` | plan | Dienst en bijbehorend pakket |
| `info:crov`, `info:privacy` | dialog | Informatievenster |
| `info:item-*` | service of plan | Zoek de ID in beide registers, stop bij nul of meer dan één treffer |
| `#diensten`, `#werkwijze`, `#trainingen`, `#artikelen`, `#vragen` | section | Respectievelijk services, method, training, library en faq op de homepage |
| `doc:*` | document | Pagina of artikel via de originele ID, los van de slug |
| `phone` | phone | Centraal nummer |
| `external` | external | Gevalideerde HTTPS-URL |

Het hoofdmenu en de terugknop van een artikel wijzen in het voorstel naar `page.library`. De snelle link op de homepage mag naar `section.library` blijven wijzen. De navigatie wordt uit de bestaande menu’s opgebouwd. Automatische dienstnamen en labels van eigen footerpagina’s volgen hun gepubliceerde bron.

## Nulmeting uit de projectbestanden

De aangeleverde standaardversie bevat 99 tweetalige tekstparen in 16 groepen en 13 CTA-plaatsen in die groepen. Daarnaast zijn er 3 dienstkaarten, 5 pakketknoppen, 1 knop in het detailvenster, 3 FAQ-knoppen, 7 artikelknoppen in de tekst en 6 afsluitingen. Samen 38 koppelingen naar 38 CTA’s vóór eventuele samenvoeging. Een inactieve of lege plaats telt alleen bij een bestaande koppeling.

De zes artikelen bevatten samen 40 alinea’s, 18 tussenkoppen, 7 citaten en 7 knoppen. De 6 afsluitingen staan buiten die 72 blokken. Er zijn 5 artikelbronnen, 1 FAQ-bron, 6 categorieën, 6 vragen, 15 formulieronderwerpen en 9 meegeleverde WebP-bestanden. Lettertypen en licenties blijven in de applicatie.

Deze aantallen beschrijven het sjabloon. Een browserexport met lokale aanpassingen krijgt een eigen nulmeting. Voeg nooit op basis van alleen gelijkluidende knoptekst twee CTA’s samen.

## Controle per kennisbankartikel

Dit is de verwachte volgorde voor de eerste import van de standaardinhoud. De actie midden in een artikel en de actie in de afsluiting zijn verschillende plaatsingen. Ze kunnen een ander doel hebben.

| Huidige slug | Blokken | Doel in de tekst | Onderwerp van de afsluiting |
|---|---:|---|---|
| `verzuimtraining` | 14 | Sectie Trainingen | `trainingen` |
| `wia-aanvraag` | 12 | Dossier Check → WIA | `wia` |
| `ziekmelding` | 12 | Sectie Trainingen en daarna Abonnementen | `ziekmelding` |
| `dossiernotitie` | 11 | Dossier Check → Verzuim | `verzuim` |
| `gesprek-over-werkhervatting` | 12 | Sectie Trainingen | `werkhervatting` |
| `overdracht-verzuimdossier` | 11 | Casemanagement | `samenwerking` |

Bij de eerste aanmaak wordt de bestaande artikel-ID vastgelegd in de importsleutel, bijvoorbeeld `article.wia-aanvraag`. Een latere slugwijziging verandert die sleutel niet. `date` gaat naar `article_date` en samen met `time` naar `sort_time`. Gebruik bij ontbrekende tijd het begin van de datum in Europe/Amsterdam. Behoud een expliciete tijdzone uit de bron. De drie artikelen zonder tijd behouden bij gelijke datum hun oorspronkelijke alfabetische volgorde via de geïmporteerde sleutel. Een redactiedatum is geen verzoek om publicatie in te plannen.

### Voorbeeld van de WIA-koppeling

De namen hieronder zijn leesbare importsleutels. De echte relaties gebruiken de toegewezen UUID’s.

| Plaats | Waarde in de nieuwe structuur |
|---|---|
| Artikel | `article.wia-aanvraag` met categorie WIA en kaartbestand `wiadossier.webp` |
| Knop tussen alinea’s | `blocks.zone = body` en `kind = cta` met een verwijzing naar de bibliotheekknop |
| Actie van die knop | `kind = plan`, `target_id` wijst naar Dossier Check en `plan_id` naar het WIA-pakket |
| Inhoud van het pakket | De live dienstversie bevat `price_cents = 44900`, `unit = file` en `vat = excluded` voor WIA |
| Knop bij het pakket | `blocks.zone = plan.action` met het WIA-pakket als eigenaar en een CTA met actie `contact` naar onderwerp `wia` |
| Afsluiting van het artikel | `blocks.zone = end` met een uitgebreide CTA die rechtstreeks naar hetzelfde onderwerp wijst |
| Tijdelijke herkomst | De browser behoudt de oorspronkelijke artikeltitel en plaatsing bij beide routes tot het formulier is gesloten of verzonden. |

### Overige omzettingsregels voor het dashboard

- `docs.footer` wordt `documents.show_in_footer` bij een vrije pagina. `docs.category` wordt een categorie-ID na controle van beide taalwaarden. `docs.alt` hoort bij `media_texts` in de zone `card`. Splits `docs.status` aan de hand van de live- en werkbron zoals beschreven in het [importplan](README.md#10-overgang-vanuit-de-browser).
- `services.visible` vult bij de eerste import de kaart- en menuzichtbaarheid. Controleer apart of verborgen diensten nog door een actieve knop worden geopend. `services.detail.phone` wordt `service_versions.show_phone`. Voor vergelijkingen blijft `sections.compare.phone` de algemene schakelaar.
- `services.section` wordt `section_label`, `services.note` wordt `note`. Bij een enkel venster worden `detail.description` en `detail.points` de velden `detail_description` en `detail_points`. Vertaalde tariefteksten voor een dienst op aanvraag gaan naar `rate_label`, `unit_label` en `detail_rate_label`. Bij een vaste prijs of vergelijking komt de getoonde prijs uit de getallen en eenheden.
- `plans.name` en `plans.tab` gaan naar `plan_texts.title` en `short_title`. `plans.description` en `plans.points` gaan naar de gelijknamige pakketvelden. De pakketactie staat als blok op de dienstversie en verwijst naar de betreffende `plans.id`.
- Een zichtbare plaatsing krijgt `visible = true`. Een bronplaats zonder CTA-ID levert geen blok. Bewaar bij een gekoppelde maar verborgen actie de bestaande ID en `visible = false`.
