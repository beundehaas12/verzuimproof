import {cols,esc,hint,link,panel,pill} from './fields.js';
import {icon} from './icons.js';
import {readGoogleTag,validMeasurementId} from './analytics.js';

export function analyticsPanel(heading,setting,paused,draft) {
  const title=heading('Google Analytics','Koppel de website aan je GA4-property.');
  if (!setting) return title+panel('Instellingen niet beschikbaar',hint('Herlaad het dashboard om de koppeling op te halen.'));
  const id=setting.measurementId;
  const state=id?'Gekoppeld':'Niet gekoppeld';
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
    ${paused?hint('De site is in onderhoud. Bezoekers worden pas gemeten zodra de site online staat en ze toestemming geven.'):''}
  </form>`;
  const privacy=panel('Cookiekeuze',
    hint('Bezoekers kiezen zelf of ze statistieken toestaan. De cookiekeuze en privacyverklaring passen zich automatisch aan. Beheer en voorbeelden tellen niet mee.')+
    link('paginas/cookies','Naar de cookiebanner','right','plain'));
  const test=document.body.hasAttribute('data-test-visit')?
    `<p class="hint">Open een aparte testpagina. Dit bezoek telt mee in Google Analytics${paused?', ook tijdens onderhoud':''}.</p>
    <button class="button primary" type="button" id="test-visit">${icon('chart',17)}Testbezoek sturen</button>
    <p class="hint" id="visit-status" role="status" hidden></p>
    <p class="hint">Kijk in <strong>Rapporten → Realtime</strong> bij de paginatitels. Zoek naar <strong>Verzuimproof · Testbezoek</strong>.</p>`:
    hint('Open het beheer op verzuimproof.nl om een testbezoek te sturen.');
  const how=panel(id?'Testen in Realtime':'Waar vind ik de tag?',
    (id?test:
      `<ol class="analytics-steps">
        <li>Open Google Analytics en kies je property.</li>
        <li>Ga naar Beheerder → Gegevensstreams → Web en open verzuimproof.nl.</li>
        <li>Kopieer de metings-ID (G-) of de Google-tag (GTM-) bij de installatie-instructies.</li>
      </ol>`)+
    `<a href="https://analytics.google.com/" class="button soft" target="_blank" rel="noopener noreferrer">Open Google Analytics ${icon('go',16)}</a>`);
  return title+cols(panel('Website koppelen',form,pill(state,!id))+privacy,how);
}

export function mountAnalytics(form,setting,edit,save,verify) {
  const input=form.elements.measurementId;
  const error=form.querySelector('#analytics-error');
  const button=document.getElementById('test-visit');
  const status=document.getElementById('visit-status');
  let testing=false;
  function updateTest(message='') {
    if(!button) return;
    const changed=input.value!==setting.measurementId;
    button.disabled=testing||changed;
    status.textContent=changed?'Sla de wijziging op voordat je de nieuwe tag test.':message;
    status.hidden=!status.textContent;
  }
  updateTest();
  button?.addEventListener('click',async()=>{
    if(button.disabled || !validMeasurementId(setting.measurementId)) return;
    testing=true;
    updateTest('De testpagina wordt geopend…');
    let message='';
    try {
      await openTestVisit(async()=>{
        const id=await verify();
        return button.isConnected && id===input.value && id===setting.measurementId?id:'';
      });
    } catch (e) {message=e.message;}
    finally {testing=false;updateTest(message);}
  });
  input.addEventListener('input',()=>{
    const id=readGoogleTag(input.value);
    if(id) input.value=id;
    form.querySelector('#analytics-container').hidden=!id.startsWith('GTM-');
    edit(input.value===setting.measurementId?null:input.value);
    updateTest();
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

// Keep the Google script out of the editor. Only the test tab receives the saved ID.
function openTestVisit(verify) {
  const key=crypto.randomUUID();
  const channel=new BroadcastChannel('vp-test-'+key);
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{
      channel.close();
      reject(Error('De testpagina reageert niet. Sta pop-ups toe en probeer het opnieuw.'));
    },12000);
    channel.onmessage=async({data})=>{
      if(data!=='ready') return;
      clearTimeout(timeout);
      channel.onmessage=null;
      try {
        const id=await verify();
        if(!id) throw Error('De koppeling is gewijzigd. Herlaad het dashboard en probeer het opnieuw.');
        channel.postMessage({id});
        resolve();
      } catch(e) {
        channel.postMessage({error:e.message});
        reject(e);
      } finally {channel.close();}
    };
    window.open('/admin/testbezoek.html#'+key,'_blank','noopener,noreferrer');
  });
}
