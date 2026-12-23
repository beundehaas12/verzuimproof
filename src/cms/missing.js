// The error page works without the site script, a CMS snapshot or a second lookup.
// Only the status and locale vary. Never echo the requested address in the HTML.
export function missingPage(url,status=404,offline=false) {
  const lang=url.searchParams.get('lang');
  const en=lang==='en'||(lang!=='nl'&&/^\/en(?:\/|$)/.test(url.pathname));
  const language=en?'en':'nl';
  const gone=status===410;
  const code=gone?410:404;
  const home=en?(offline?'/?lang=en':'/en/'):'/';
  const library=offline?'/artikelen/overzicht.html'+(en?'?lang=en':''):en?'/en/knowledge-base/':'/kennisbank/';
  const heading=gone
    ? en?['Page','removed.']:['Pagina','verwijderd.']
    : en?['Page','not found.']:['Pagina','niet gevonden.'];
  const description=gone
    ? en?'This page is no longer available. You can find our latest articles in the knowledge base.'
      :'Deze pagina is niet meer beschikbaar. In de kennisbank vind je onze nieuwste artikelen.'
    : en?'The link may be out of date, or there might be a typo in the address.'
      :'Misschien is de link verouderd of staat er een typefout in het adres.';
  const title=heading.join(' ').slice(0,-1)+' ('+code+') | Verzuimproof';
  const choice=(locale,name)=>locale===language
    ? `<span aria-current="true" lang="${locale}" aria-label="${name}">${locale.toUpperCase()}</span>`
    : `<a href="${gone?'?lang='+locale:locale==='en'?'/en/404/':'/404/'}" lang="${locale}" hreflang="${locale}" aria-label="${name}">${locale.toUpperCase()}</a>`;
  const body=`
  <div class="missing">
    <header class="masthead">
      <div class="wrap head-inner">
        <a class="brand" href="${home}" aria-label="Verzuimproof">Verzuim<span>proof</span></a>
        <nav class="mobile-languages" aria-label="${en?'Language':'Taal'}">
          ${choice('nl','Nederlands')}${choice('en','English')}
        </nav>
      </div>
    </header>
    <main id="inhoud">
      <div class="wrap missing-inner">
        <div class="missing-copy">
          <p class="eyebrow">${en?'Error':'Foutcode'} ${code}</p>
          <h1>${heading[0]} <em>${heading[1]}</em></h1>
          <p class="intro">${description}</p>
          <div class="actions">
            <a class="btn" href="${home}">
              <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
              ${en?'Go to homepage':'Naar de startpagina'}
            </a>
            <a class="btn outline" href="${library}">
              <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M12 6C9 3 6 3 2 3.5v15C6 18 9 18 12 21c3-3 6-3 10-2.5v-15C18 3 15 3 12 6v15"/></svg>
              ${en?'Knowledge base':'Kennisbank'}
            </a>
          </div>
        </div>
        ${illustration(code)}
      </div>
    </main>
    <footer>
      <div class="wrap missing-foot">
        <small>© ${new Date().getFullYear()} Verzuimproof</small>
        <nav aria-label="${en?'Useful links':'Handige links'}">
          <a href="${home}#diensten">${en?'Services':'Diensten'}</a>
          <a href="${home}#werkwijze">${en?'How we work':'Werkwijze'}</a>
          <a href="${home}#vragen">${en?'FAQs':'Veelgestelde vragen'}</a>
        </nav>
      </div>
    </footer>
  </div>`;
  return {language,title,body};
}

export function missingHTML(page,shell) {
  const css=shell.match(/href="\/?(assets\/style\.[a-f0-9]+\.css)"/)?.[1]||'style.css';
  return `<!doctype html>
<html lang="${page.language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex,follow">
  <meta name="theme-color" content="#ffffff">
  <meta name="color-scheme" content="only light">
  <title>${page.title}</title>
  <link rel="stylesheet" href="/${css}">
</head>
<body>${page.body}</body>
</html>`;
}

export function illustration(code) {
  return `<svg class="missing-art" viewBox="0 0 560 460" fill="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="folder" x2=".8" y2="1">
        <stop stop-color="#59b599"/><stop offset="1" stop-color="#00816a"/>
      </linearGradient>
      <linearGradient id="glass" x2=".92" y2=".64">
        <stop stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#a1e5d6" stop-opacity=".65"/>
      </linearGradient>
      <linearGradient id="handle" x2="0" y2="1">
        <stop stop-color="#207764"/><stop offset=".5" stop-color="#005747"/><stop offset="1" stop-color="#063e36"/>
      </linearGradient>
      <filter id="soft-shadow" x="-.4" y="-.4" width="1.8" height="1.8">
        <feDropShadow dx="0" dy="10" stdDeviation="10" flood-color="#144d40" flood-opacity=".16"/>
      </filter>
    </defs>
    <path d="M89 175C144 30 277 16 389 91c104 69 162 188 63 267-82 65-230 87-335 24C51 342 53 268 89 175Z" fill="#e1f2e9"/>
    <path d="M19 266c35 54 93 58 124 25C226 200 431 280 475 168c26-70-71-79-51-23 13 35 71 1 77-69" stroke="#62a891" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="5 9"/>
    <g transform="translate(465 51) rotate(-17)">
      <path d="M0 5 80 0 29 54 24 28Z" fill="#42a989"/>
      <path d="M24 28 80 0 33 37 29 54Z" fill="#005947"/>
      <path d="M32 33 80 0 53 51Z" fill="#00816a"/>
    </g>
    <g transform="rotate(-10 260 231)">
      <path d="M123 104h65c18 0 19 24 37 24h145a16 16 0 0 1 16 16v217a16 16 0 0 1-16 16H123a16 16 0 0 1-16-16V120a16 16 0 0 1 16-16Z" fill="url(#folder)"/>
      <rect x="124" y="151" width="243" height="203" rx="9" fill="#b9e5d1"/>
    </g>
    <g transform="rotate(7 270 214)">
      <path d="M171 50h157l60 60v251a12 12 0 0 1-12 12H171a12 12 0 0 1-12-12V62a12 12 0 0 1 12-12Z" fill="white" filter="url(#soft-shadow)"/>
      <path d="M328 50v48a12 12 0 0 0 12 12h48Z" fill="#b3ded0"/>
      <path d="M191 91h43" stroke="#65b69b" stroke-width="9" stroke-linecap="round"/>
      ${code===503?`<circle cx="271" cy="158" r="52" fill="#e1f2e9"/>
        <path d="M248 157l16 16 31-33" stroke="#00816a" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`:
        `<text x="271" y="194" text-anchor="middle" fill="#006b58" font-family="DM Sans, Arial, sans-serif" font-weight="730" letter-spacing="-5" font-size="94">${code}</text>`}
      <path d="M194 236h154m-154 25h125m-125 25h144m-144 25h77" stroke="#d4e9e1" stroke-width="9" stroke-linecap="round"/>
    </g>
    <g transform="translate(12 8)" filter="url(#soft-shadow)">
      ${code===503?`<circle cx="369" cy="278" r="83" fill="#fff" stroke="#073e34" stroke-width="14"/>
        <circle cx="367" cy="275" r="83" stroke="#00816a" stroke-width="10"/>
        <path d="M367 210v6m65 59h-6m-59 65v-6m-65-59h6" stroke="#65b69b" stroke-width="6" stroke-linecap="round"/>
        <path d="M367 234v41l31 19" stroke="#005044" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="367" cy="275" r="8" fill="#00816a"/>`:
      `<g transform="translate(369 278) rotate(45)">
        <path d="M73 0h44" stroke="#062f29" stroke-width="19"/>
        <rect x="99" y="-19" width="118" height="38" rx="19" fill="url(#handle)"/>
        <path d="M117-19v38" stroke="#82ceb2" stroke-width="6"/>
      </g>
      <circle cx="369" cy="278" r="77" fill="url(#glass)" stroke="#073e34" stroke-width="14"/>
      <circle cx="367" cy="275" r="77" stroke="#006b58" stroke-width="11"/>
      <path d="M315 268a52 52 0 0 1 38-42" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`}
    </g>
    <path d="M70 77q1 23 22 24-21 1-22 24-1-23-22-24 21-1 22-24ZM490 200q1 15 15 16-14 1-15 16-1-15-15-16 14-1 15-16Z" fill="#14886f"/>
    <circle cx="97" cy="72" r="5" fill="#95cdb8"/>
    <circle cx="78" cy="351" r="7" fill="#69b499"/>
  </svg>`;
}
