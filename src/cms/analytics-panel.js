import {cols,esc,hint,link,panel,pill} from './fields.js';
import {icon} from './icons.js';
import {readGoogleTag} from './analytics.js';

export function analyticsPanel(heading,setting,paused,draft) {
  const title=heading('Google Analytics','Koppel de website aan je GA4-property.');
  if (!setting) return title+panel('Instellingen niet beschikbaar',hint('Herlaad het dashboard om de koppeling op te halen.'));
  const id=setting.measurementId;
  const state=id ? paused?'Gepauzeerd':'Ingeschakeld' : 'Niet gekoppeld';
  const form=`<form id="analytics-form" class="stack" novalidate>
    <div>
      <label class="field"><span>Google-tag of metings-ID</span>
        <input name="measurementId" placeholder="GTM-XXXXXXXX of G-XXXXXXXXXX" value="${esc(draft??id)}" autocomplete="off"
          autocapitalize="characters" spellcheck="false" aria-describedby="analytics-help analytics-error">
      </label>
      <p class="hint" id="analytics-help">Plak de volledige code uit ‘Install manually’ of alleen de ID. We slaan alleen de ID op.</p>
      <p class="hint" id="analytics-container" ${(draft??id).startsWith('GTM-')?'':'hidden'}>Gebruik een container voor statistieken en controleer bij Google of je GA4-webstream als bestemming is gekoppeld.</p>
      <p id="analytics-error" role="alert" hidden></p>
    </div>
    <div class="inline">
      <button type="submit" class="button primary">${icon('save',17)}${id?'Opslaan':'Opslaan en koppelen'}</button>
      ${id?'<button type="button" class="button plain danger" data-cmd="disconnect-analytics">Ontkoppelen</button>':''}
    </div>
    ${paused?hint('Onderhoud is actief. De metingen starten zodra de website online staat en een bezoeker toestemming geeft.'):''}
  </form>`;
  const privacy=panel('Cookiekeuze',
    hint('Bezoekers kiezen zelf of ze statistieken toestaan. De cookiekeuze en privacyverklaring passen zich automatisch aan. Beheer en voorbeelden tellen niet mee.')+
    link('paginas/cookies','Naar de cookiebanner','right','plain'));
  const how=panel(id?'Koppeling controleren':'Waar vind ik de tag?',
    (id?hint('Open verzuimproof.nl in een privévenster zodra de site online staat. Sta statistieken toe en kijk in Google Analytics bij Rapporten → Realtime.'):
      `<ol class="analytics-steps">
        <li>Open Google Analytics en kies je property.</li>
        <li>Ga naar Beheerder → Gegevensstreams → Web en open verzuimproof.nl.</li>
        <li>Kopieer de metings-ID (G-) of de Google-tag (GTM-) bij de installatie-instructies.</li>
      </ol>`)+
    `<a href="https://analytics.google.com/" class="button soft" target="_blank" rel="noopener noreferrer">Open Google Analytics ${icon('go',16)}</a>`);
  return title+cols(panel('Website koppelen',form,pill(state,!id||paused))+privacy,how);
}

export function mountAnalytics(form,setting,edit,save) {
  const input=form.elements.measurementId;
  const error=form.querySelector('#analytics-error');
  input.addEventListener('input',()=>{
    const id=readGoogleTag(input.value);
    if(id) input.value=id;
    form.querySelector('#analytics-container').hidden=!id.startsWith('GTM-');
    edit(input.value===setting.measurementId?null:input.value);
    input.removeAttribute('aria-invalid');
    error.hidden=true;
  });
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const id=readGoogleTag(input.value);
    if(!id) {
      input.setAttribute('aria-invalid','true');
      error.textContent='Plak één Google-tag of een geldige ID die begint met GTM- of G-.';
      error.hidden=false;
      input.focus();
      return;
    }
    save(id);
  });
}
