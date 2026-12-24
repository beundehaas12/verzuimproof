import {emailAddress} from './email.js';

// Shared by the editor, revision mapper, visitor site and server-rendered maintenance page.
// Only public fields belong here. The form recipient stays in cms.contact_delivery.
export const companyFields={
  legal_name:['Geregistreerde naam','Registered name'],
  trade_name:['Handelsnaam','Trade name'],
  legal_form:['Rechtsvorm','Legal form'],
  registered_seat:['Statutaire zetel','Registered office'],
  kvk_number:['KVK-nummer','Chamber of Commerce number'],
  vat_id:['Btw-identificatienummer','VAT ID'],
  street:['Straat','Street'],
  house_number:['Huisnummer en toevoeging','Number and suffix'],
  postal_code:['Postcode','Postal code'],
  city:['Plaats','City'],
  country:['Land','Country'],
  complaints_email:['E-mail voor klachten','Complaints email'],
  terms_url:['Algemene voorwaarden','Terms and conditions'],
  privacy_email:['E-mail voor privacyverzoeken','Privacy email'],
  dpo_email:['E-mail functionaris gegevensbescherming','Data protection officer email'],
  privacy_date:['Privacyverklaring bijgewerkt op','Privacy policy last updated']
};
export const businessGroups=[
  ['Dienstverlening en voorwaarden',[
    ['scope','Opdracht, doelgroep en grenzen van de dienst','Scope and limits of our services'],
    ['pricing','Tarieven, btw en bijkomende kosten','Rates, VAT and extra costs'],
    ['contract','Looptijd, verlenging en opzegging','Duration, renewal and cancellation'],
    ['complaints','Klachtenprocedure en geschillen','Complaints and dispute resolution']
  ]],
  ['Beroep en toezicht',[
    ['credentials','Beroepstitel, land, register en certificering','Professional title, country, register and certification'],
    ['supervision','Vergunning, toezichthouder en beroepsregels','Permit, regulator and professional rules'],
    ['insurance','Beroepsaansprakelijkheid, verzekeraar en dekkingsgebied','Professional liability, insurer and coverage'],
    ['independence','Onafhankelijkheid en belangen','Independence and interests']
  ]]
];
export const privacyGroups=[
  ['Wie is verantwoordelijk?',[
    ['controller','Verwerkingsverantwoordelijke en eventuele vertegenwoordiger','Controller and representative'],
    ['maintenance','Privacy tijdens onderhoud','Privacy during maintenance']
  ]],
  ['Contact en telefoon',[
    ['contact_summary','Korte uitleg bij het contactformulier','Contact form notice'],
    ['contact_basis','Doelen, grondslagen en eventuele belangen','Purposes, legal bases and interests'],
    ['contact_required','Verplichte gegevens en gevolgen van niet invullen','Required information and consequences of omission'],
    ['contact_retention','Bewaartermijn aanvragen en mailbox','Retention of requests and emails'],
    ['phone','Telefoonverkeer, eventuele opnames en bewaartermijn','Calls, recordings and retention']
  ]],
  ['Nieuwsbrief',[
    ['newsletter_intro','Uitleg over inschrijving en verzenddienst','Subscriptions and email delivery'],
    ['newsletter_summary','Korte uitleg bij inschrijving','Newsletter signup notice'],
    ['newsletter_basis','Doel, toestemming en afmelding','Purpose, consent and unsubscribing'],
    ['newsletter_tracking','Frequentie, meting van opens en klikken','Frequency, open and click tracking'],
    ['newsletter_retention','Bewaartermijn inschrijving, bewijs en afmeldlijst','Retention of subscriptions, consent records and opt-outs']
  ]],
  ['Expertpool',[
    ['expert_intro','Uitleg over gegevens, doel en toestemming','Data, purpose and consent'],
    ['expert_sharing','Selectie, contact en delen met opdrachtgevers','Selection, contact and sharing with clients'],
    ['expert_retention','Verwijdering, kopieën en bewijs van toestemming','Deletion, copies and consent records']
  ]],
  ['Medewerkers en dossiers',[
    ['employee_role','Rolverdeling, doel en grondslag','Roles, purpose and legal basis'],
    ['employee_source','Bronnen, gegevens en ontvangers','Sources, data and recipients'],
    ['employee_security','Veilige overdracht, toegang en bewaartermijnen','Secure transfer, access and retention']
  ]],
  ['Website en statistiek',[
    ['logs','Hosting, beveiliging, grondslag en logbestanden','Hosting, security, legal basis and logs'],
    ['log_retention','Bewaartermijn technische gegevens','Retention of technical data'],
    ['cookies','Cookies per aanbieder, doel en levensduur','Cookies by provider, purpose and lifespan'],
    ['analytics','Statistieken, grondslag, ontvangers en bewaartermijnen','Statistics, legal basis, recipients and retention']
  ]],
  ['Ontvangers en rechten',[
    ['recipients','Ontvangers en verwerkers per doel','Recipients and processors by purpose'],
    ['transfers','Doorgifte buiten de EER, landen en waarborgen','Transfers outside the EEA, countries and safeguards'],
    ['rights','Privacyrechten en verzoeken','Privacy rights and requests'],
    ['withdrawal','Toestemming intrekken en bezwaar maken','Withdrawing consent and objecting'],
    ['authority','Klacht bij de Autoriteit Persoonsgegevens','Complaints to the Dutch Data Protection Authority'],
    ['decisions','Geautomatiseerde besluiten en profilering','Automated decisions and profiling']
  ]]
];
export const fieldsOf=groups=>groups.flatMap(([,rows])=>rows);
export const privacyDefaults={
  newsletter_intro:'#privacy div[data-newsletter-privacy] p',
  expert_intro:'#privacy [data-expert-privacy] p'
};
const keys=Object.keys(companyFields);
const entries=(list,fn)=>Object.fromEntries(list.map(key=>[key,fn(key)]));
const pairs=(groups,source)=>entries(fieldsOf(groups).map(([key])=>key),key=>source?.[key]??['','']);
export function readLegal(row={}) {
  return {
    company:entries(keys,key=>row[key]??''),
    business:pairs(businessGroups,row.business_notices),
    privacy:pairs(privacyGroups,row.privacy_notices)
  };
}
function notices(groups,source) {
  const values=Object.entries(pairs(groups,source)).filter(([,pair])=>pair.some(text=>text.trim()));
  return Object.fromEntries(values);
}
export function legalColumns(work) {
  return {
    ...entries(keys,key=>work.company?.[key]?.trim()||null),
    business_notices:notices(businessGroups,work.business),
    privacy_notices:notices(privacyGroups,work.privacy)
  };
}
export function termsLink(url) {
  if(!/^https:\/\/[a-zA-Z0-9.-]+(:\d+)?([/?#][^\s\\]*)?$/.test(url)) return '';
  try {
    const target=new URL(url);
    return target.username||target.password?'':target.href;
  } catch {return '';}
}
export function legalError({company={},business,privacy}) {
  const companyError=message=>['contact/bedrijf',message];
  if(company.kvk_number&&!/^\d{8}$/.test(company.kvk_number)) return companyError('Vul het KVK-nummer in met precies acht cijfers.');
  if(company.vat_id&&!/^NL\d{9}B\d{2}$/.test(company.vat_id)) return companyError('Gebruik het openbare btw-id in de vorm NL123456789B01.');
  if(company.terms_url&&!termsLink(company.terms_url)) return companyError('Gebruik een volledige HTTPS-link zonder inloggegevens voor de algemene voorwaarden.');
  if(company.privacy_date&&!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(company.privacy_date)) return companyError('Controleer de datum van de privacyverklaring.');
  for(const key of keys) {
    const text=company[key]||'';
    const label=companyFields[key][0];
    if(key.endsWith('_email')&&text&&(!emailAddress(text)||text.trim()!==text)) return companyError('Controleer het adres bij ‘'+label+'’.');
    if(text.length>(key==='terms_url'?2048:254)||/[\r\n]/.test(text)) return companyError('Controleer de lengte en regelafbrekingen bij ‘'+label+'’.');
  }
  for(const [groups,source,path] of [[businessGroups,business,'contact/bedrijf'],[privacyGroups,privacy,'paginas/privacy']]) {
    for(const [key,label] of fieldsOf(groups)) {
      const pair=source?.[key];
      if(pair&&(!Array.isArray(pair)||pair.length!==2||pair.some(s=>typeof s!=='string'||s.length>3000)))
        return [path,'Gebruik bij ‘'+label+'’ maximaal 3.000 tekens per taal.'];
    }
  }
}
export function translated(pair) {
  const [nl,en]=pair.map(text=>text.trim());
  return [nl||en,en||nl];
}
export function registrationNumbers(company={}) {
  const rows=[];
  if(company.kvk_number) rows.push(['KVK '+company.kvk_number,'KVK '+company.kvk_number]);
  if(company.vat_id) rows.push(['Btw-id '+company.vat_id,'VAT ID '+company.vat_id]);
  return rows;
}
// The optional (0) in a displayed +31 (0)85 number is not part of the dial string.
export function publicPhone(value) {
  return value.replace(/[^\d+]/g,'').replace(/^00/,'+').replace(/^\+310/,'+31').replace(/^0/,'+31');
}
export function publicRows(work,privacy=false) {
  const c=work.company;
  const rows=[];
  const add=(label,value,href)=>{
    if(value?.trim()) rows.push({label,value,href});
  };
  const mail=(label,address)=>{if(emailAddress(address)) add(label,address,'mailto:'+address);};
  for(const key of ['legal_name','trade_name','legal_form','registered_seat','kvk_number','vat_id'])
    if(!privacy||!['registered_seat','vat_id'].includes(key)) add(companyFields[key],c[key]);
  const join=(...fields)=>fields.filter(Boolean).join(' ');
  add(['Vestigingsadres','Business address'],[join(c.street,c.house_number),join(c.postal_code,c.city),c.country].filter(Boolean).join(', '));
  if(work.phone) add(['Telefoon','Phone'],work.phone,'tel:'+publicPhone(work.phone));
  mail(['E-mail','Email'],work.email);
  if(!privacy) {
    mail(companyFields.complaints_email,c.complaints_email);
    const url=termsLink(c.terms_url);
    if(url) add(companyFields.terms_url,new URL(url).hostname,url);
  }
  mail(companyFields.privacy_email,c.privacy_email);
  mail(companyFields.dpo_email,c.dpo_email);
  if(privacy) add(companyFields.privacy_date,c.privacy_date);
  return rows;
}
