import {illustration} from './missing.js';

export function maintenancePage(url,site) {
  const preview=url.searchParams.get('onderhoud')==='voorbeeld'?'?onderhoud=voorbeeld':'';
  const languages=site.languages?.length===1?site.languages:['nl','en'];
  const en=languages.length===1?languages[0]==='en':url.pathname.startsWith('/en/')||url.searchParams.get('lang')==='en';
  const language=en?'en':'nl';
  const choice=(locale,name)=>locale===language
    ? `<span aria-current="true" lang="${locale}" aria-label="${name}">${locale.toUpperCase()}</span>`
    : `<a href="${locale==='en'?'/en/':'/'}${preview}" lang="${locale}" hreflang="${locale}" aria-label="${name}">${locale.toUpperCase()}</a>`;
  const phone=/^\+[1-9]\d{6,14}$/.test(site.tel)&&/^[+\d ().-]{6,30}$/.test(site.phone);
  const title=en?'Website maintenance':'Website in onderhoud';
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
          <div class="actions">
            ${phone?`<a class="btn" href="tel:${site.tel}">
              <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 3h4l1 5-2 2c1 3 3 5 6 6l2-2 5 1v4q0 3-4 2C10 20 4 14 3 7Q2 3 5 3Z"/></svg>
              ${en?'Call':'Bel'} ${site.phone}
            </a>`:''}
            <a class="btn${phone?' outline':''}" href="">
              <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M20 5v6h-6m6 0a8 8 0 1 0-2 7"/></svg>
              ${en?'Try again':'Opnieuw proberen'}
            </a>
          </div>
        </div>
        ${illustration(503)}
      </div>
    </main>
    <footer><div class="wrap missing-foot"><small>© ${new Date().getFullYear()} Verzuimproof</small></div></footer>
  </div>`;
  return {language,title:title+' | Verzuimproof',body};
}
