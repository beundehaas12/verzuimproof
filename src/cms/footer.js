import {emailAddress} from './email.js';
import {companyFields,registrationNumbers,termsLink} from './legal.js';

const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

// Inline Lucide icons also work on the script-free page without the site's SVG sprite.
const icon=path=>`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">${path}</svg>`;
const up=icon('<path d="M12 19V5m-7 7 7-7 7 7"/>');
const mail=icon('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a2 2 0 0 1-2.06 0L2 7"/>');
const call=icon('<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>');
export const companyLabel=['Bedrijfsgegevens','Company details'];
export const privacyLabel=['Privacy','Privacy'];

const cookies=`<button type="button" class="cookie-settings" aria-controls="cookie-banner" aria-expanded="false" hidden>
            <svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg>
            <span data-en="Cookie settings">Cookiekeuze</span>
          </button>`;

// The interactive site binds editable labels to this markup. Standalone pages
// render one language and expose only destinations they can reach.
export function renderFooter({mode='site',language='nl',home='',company={},business={},email='',phone='',tel='',
  showCompany,showPrivacy=true}={}) {
  const interactive=mode==='site';
  const lang=language==='en'?1:0;
  const text=pair=>`${interactive?' data-en="'+escape(pair[1])+'"':''}>${escape(pair[lang])}`;
  const label=pair=>`aria-label="${escape(pair[lang])}"${interactive?' data-en-label="'+escape(pair[1])+'"':''}`;
  const info=(id,pair)=>{
    const target=interactive?`data-info="${id}"`:`popovertarget="${id}"`;
    return `<button type="button" ${target} aria-haspopup="dialog"${text(pair)}</button>`;
  };
  const address=emailAddress(email)?escape(email):'';
  const phoneLink=phone&&tel?
    `<a class="call-link" href="tel:${escape(tel)}" ${label(['Bel Verzuimproof op '+phone,'Call Verzuimproof on '+phone])}>${call}<span>${escape(phone)}</span></a>`:
    interactive?'<span data-call></span>':'';
  const terms=termsLink(company.terms_url);
  const numbers=registrationNumbers(company).map(pair=>`<span${text(pair)}</span>`).join('');
  const showBusiness=showCompany??(address||Object.values(company).some(Boolean)||Object.values(business).some(pair=>pair.some(Boolean)));
  const section=(name,heading,links)=>{
    const content=links.filter(Boolean).join('\n          ');
    return content?`<div class="foot-${name}">
          <h2 class="foot-heading"${text(heading)}</h2>
          ${content}
        </div>`:'';
  };
  const link=(hash,pair)=>`<a href="${escape(home)}#${hash}"${text(pair)}</a>`;
  const explore=mode==='maintenance'?'':section('primary',['Ontdek','Explore'],[
    link('diensten',['Diensten','Services']),
    mode==='error' && link('werkwijze',['Werkwijze','How we work']),
    link('vragen',interactive?['Vragen','FAQs']:['Veelgestelde vragen','Frequently asked questions']),
    interactive && info('crov',['CROV-certificering','CROV certification']),
    interactive && info('expert-pool',['Aanmelden als expert','Join as an expert'])
  ]);
  const information=mode==='error'?'':section('legal',['Informatie','Information'],[
    showBusiness && info('bedrijf',companyLabel),
    showPrivacy && info('privacy',privacyLabel),
    terms && `<a class="legal-terms" href="${escape(terms)}" target="_blank" rel="noopener noreferrer"${text(companyFields.terms_url)}</a>`,
    interactive && cookies
  ]);
  return `<footer class="site-footer" data-source="Voettekst">
    <div class="wrap foot-inner">
      <div class="foot-contact">
        <a class="brand" href="${escape(home)||'#top'}" aria-label="Verzuimproof">Verzuim<span>proof</span></a>
        ${phoneLink}
        ${address?`<a class="foot-email" href="mailto:${address}">${mail}<span>${address}</span></a>`:''}
      </div>
      <a class="foot-top" href="#top" ${label(['Terug naar boven','Back to top'])}>${up}</a>
      ${explore||information?`<nav class="foot-links" ${label(['Voettekst','Footer'])}>
        ${explore}
        ${information}
      </nav>`:''}
      <div class="foot-meta">
        <small>© ${new Date().getFullYear()} Verzuimproof</small>
        ${numbers?`<div class="foot-numbers">${numbers}</div>`:''}
      </div>
    </div>
  </footer>`;
}

export function withFooter(template,work) {
  return template.replace('<!-- site footer -->',()=>renderFooter(work));
}
