import {illustration} from './missing.js';
import {readLegal,legalColumns,publicRows,fieldsOf,businessGroups,privacyGroups,translated,registrationNumbers,termsLink,companyFields} from './legal.js';

// Keep previews limited to the exact subset selected by cms.website_access.
const visibleDuringMaintenance=new Set(['controller','maintenance','phone','contact_basis','contact_retention','logs',
  'log_retention','recipients','transfers','rights','withdrawal','authority']);

export function maintenancePreview(url,work) {
  const phone=work.phone,tel=phone.replace(/[^\d+]/g,'').replace(/^00/,'+').replace(/^0/,'+31');
  const site={phone,tel,languages:work.single?[work.language]:['nl','en'],details:{...legalColumns(work),email:work.email}};
  return maintenancePage(url,site);
}

const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function legalInfo(site,en) {
  const details=site.details;
  if(!details) return '';
  const work={...readLegal(details),email:details.email};
  const lang=en?1:0;
  const notices=(groups,source)=>fieldsOf(groups).map(([key,nl,english])=>{
    if(groups===privacyGroups&&!visibleDuringMaintenance.has(key)) return '';
    const text=translated(source[key])[lang];
    return text?`<h3>${escape(en?english:nl)}</h3><p class="public-notice">${escape(text)}</p>`:'';
  }).join('');
  const lines=privacy=>publicRows(work,privacy).map(({label,value,href})=>{
    const text=href?`<a href="${escape(href)}" rel="noreferrer">${escape(value)}</a>`:escape(value);
    return `<dt>${escape(label[lang])}</dt><dd>${text}</dd>`;
  }).join('');
  function section(id,title,rows,body) {
    if(!rows&&!body) return '';
    return `<details><summary>${title}</summary><div id="${id}">${rows?'<dl class="public-details">'+rows+'</dl>':''}${body}</div></details>`;
  }
  const terms=termsLink(details.terms_url);
  const content=section('bedrijf',en?'Company details':'Bedrijfsgegevens',lines(false),notices(businessGroups,work.business))+
    section('privacy',en?'Privacy policy':'Privacyverklaring',lines(true),notices(privacyGroups,work.privacy))+
    (terms?`<a class="legal-terms" href="${escape(terms)}" target="_blank" rel="noopener noreferrer">${companyFields.terms_url[lang]}<span aria-hidden="true">↗</span></a>`:'');
  return content?'<div class="wrap legal-info">'+content+'</div>':'';
}

export function maintenancePage(url,site) {
  const key=url.searchParams.get('voorbeeld');
  const preview=key?'?'+new URLSearchParams({voorbeeld:key,venster:'onderhoud'}):
    url.searchParams.get('onderhoud')==='voorbeeld'?'?onderhoud=voorbeeld':'';
  const languages=site.languages?.length===1?site.languages:['nl','en'];
  const en=languages.length===1?languages[0]==='en':url.pathname.startsWith('/en/')||url.searchParams.get('lang')==='en';
  const language=en?'en':'nl';
  const choice=(locale,name)=>locale===language
    ? `<span aria-current="true" lang="${locale}" aria-label="${name}">${locale.toUpperCase()}</span>`
    : `<a href="${locale==='en'?'/en/':'/'}${preview}" lang="${locale}" hreflang="${locale}" aria-label="${name}">${locale.toUpperCase()}</a>`;
  const phone=/^\+[1-9]\d{6,14}$/.test(site.tel)&&/^[+\d ().-]{6,30}$/.test(site.phone);
  const title=en?'Website maintenance':'Website in onderhoud';
  const numbers=registrationNumbers(site.details).map(pair=>`<span>${escape(pair[en?1:0])}</span>`).join('');
  const body=`
  <div class="missing maintenance">
    <header class="masthead">
      <div class="wrap head-inner">
        <span class="brand">Verzuim<span>proof</span></span>
        ${languages.length>1?`<nav class="mobile-languages" aria-label="${en?'Language':'Taal'}">
          ${choice('nl','Nederlands')}${choice('en','English')}
        </nav>`:''}
      </div>
    </header>
    <main id="inhoud">
      <div class="wrap missing-inner">
        <div class="missing-copy">
          <p class="eyebrow">${title}</p>
          <h1>${en?'We’ll be <em>back soon.</em>':'We zijn <em>even offline.</em>'}</h1>
          <p class="intro">${en?'We’re updating our website.':'We werken aan onze website.'}
            ${phone?(en?'Have a question about sickness absence? Give us a call.':'Heb je een vraag over verzuim? Je kunt ons gewoon bellen.'):
              (en?'Please try again later.':'Probeer het later nog eens.')}</p>
          ${phone?`<div class="actions">
            <a class="btn" href="tel:${site.tel}">
              <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h4l1 5-2 2c1 3 3 5 6 6l2-2 5 1v4q0 3-4 2C10 20 4 14 3 7Q2 3 5 3Z"/></svg>
              ${en?'Call':'Bel'} ${site.phone}
            </a>
          </div>`:''}
        </div>
        ${illustration(503)}
      </div>
    </main>
    <footer>${legalInfo(site,en)}
      <div class="wrap foot-meta">
        <small>© ${new Date().getFullYear()} Verzuimproof</small>
        ${numbers?'<div class="foot-numbers">'+numbers+'</div>':''}
      </div>
    </footer>
  </div>`;
  return {language,title:title+' | Verzuimproof',body};
}
