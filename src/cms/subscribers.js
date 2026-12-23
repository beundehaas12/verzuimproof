import {esc,btn,hint} from './fields.js';
import {icon} from './icons.js';
import {formats,subscriberCsv} from './subscriber-csv.js';

export function newsletterPanel(heading) {
  return heading('Nieuwsbrief','Bekijk wie zich via de website heeft ingeschreven.',
    '<button id="export-subscribers" class="button primary" disabled>'+icon('download',17)+'CSV exporteren</button>')+
    `<section class="panel subscribers" aria-label="Nieuwsbrief">
      <div class="filters">
        <div class="subscriber-view">
          <h2 aria-live="polite">Inschrijvingen</h2>
          <button type="button" class="button soft" data-switch-list hidden></button>
        </div>
        <div class="inline">
          <label class="search">${icon('search',17)}<input type="search" aria-label="Zoeken op e-mailadres" maxlength="254" placeholder="E-mailadres zoeken"></label>
          <select aria-label="Filter op taal"><option value="">Alle talen</option><option value="nl">Nederlands</option><option value="en">Engels</option></select>
          <button type="button" class="tool" aria-label="Lijst vernieuwen" title="Lijst vernieuwen" data-reload>${icon('refresh',17)}</button>
        </div>
      </div>
      <p class="subscriber-help" hidden>Deze adressen staan niet meer in de CSV. Schrijf ze zo nodig ook uit in je nieuwsbriefsoftware en markeer ze daarna als verwerkt.</p>
      <div class="subscriber-results" aria-busy="true"></div>
    </section>`;
}
const dates=new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Amsterdam'});
const names={nl:'Nederlands',en:'Engels'};
function list(rows,pending) {
  const action=pending?'als verwerkt markeren':'uitschrijven';
  return `<table>
    <thead><tr><th>E-mailadres</th><th>Taal</th><th>${pending?'Afgemeld op':'Ingeschreven op'}</th><th><span class="sr">Actie</span></th></tr></thead>
    <tbody>${rows.map((row,i)=>`<tr>
      <th scope="row">${esc(row.email)}</th>
      <td><span class="subscriber-lang" title="${names[row.language]}">${esc(row.language.toUpperCase())}</span></td>
      <td>${dates.format(new Date(pending?row.unsubscribed_at:row.subscribed_at))}</td>
      <td><button type="button" class="tool ${pending?'':'danger'}" aria-label="${esc(row.email)} ${action}" title="${pending?'Als verwerkt markeren':'Uitschrijven'}" data-remove="${i}">${icon(pending?'check':'trash',17)}</button></td>
    </tr>`).join('')}</tbody>
  </table>`;
}
const count=n=>n===1?'1 inschrijving':n+' inschrijvingen';

export function mountSubscribers(root,{request,dialog,toast}) {
  const exportButton=document.getElementById('export-subscribers');
  const results=root.querySelector('.subscriber-results');
  const title=root.querySelector('h2'), search=root.querySelector('input'), language=root.querySelector('select');
  const switchList=root.querySelector('[data-switch-list]'), help=root.querySelector('.subscriber-help');
  const modal=document.getElementById('modal');
  let version=0, timer, cursors=[null], total=0, rows=[], filters, pending=false;
  // Do not retain subscriber data in the content workspace or browser storage.
  async function fetchRows(payload) {
    const data=await request('newsletter',payload);
    if(!Array.isArray(data?.rows) || typeof data.more!=='boolean' ||
       (!payload.before && !Number.isSafeInteger(data.total))) throw Error('De inschrijvingen konden niet worden opgehaald.');
    return data;
  }
  async function load() {
    if(!root.isConnected) return;
    clearTimeout(timer);
    const id=++version;
    filters={query:search.value.trim(),language:language.value,pending};
    exportButton.disabled=true;
    results.setAttribute('aria-busy','true');
    results.innerHTML='<p class="empty" role="status">Lijst ophalen…</p>';
    try {
      const data=await fetchRows({...filters,before:cursors.at(-1)});
      if(!root.isConnected || id!==version) return;
      rows=data.rows;
      if(cursors.length===1) {
        total=data.total;
        switchList.hidden=!pending && !data.pending;
        switchList.textContent=pending?'Terug naar inschrijvingen':'Afmeldingen ('+data.pending+')';
      } else if(!rows.length) return reset();
      title.textContent=pending?(total===1?'1 afmelding':total+' afmeldingen'):count(total);
      exportButton.disabled=pending || total===0;
      if(!rows.length) {
        results.innerHTML=pending ?
          '<p class="empty">Geen openstaande afmeldingen gevonden.</p>':filters.query||filters.language ?
          '<p class="empty">Geen inschrijvingen gevonden. Pas je zoekterm of taalfilter aan.</p>':
          `<div class="empty"><span class="square">${icon('mail',22)}</span><h3>Nog geen inschrijvingen</h3>
            <p>De eerste aanmelding via het formulier boven de footer verschijnt hier.</p></div>`;
      } else {
        results.innerHTML=list(rows,pending)+((data.more || cursors.length>1)?
          `<div class="filters">
            <button type="button" class="button soft" data-prev ${cursors.length===1?'disabled':''}>${icon('left',16)}Vorige</button>
            <span>Pagina ${cursors.length}</span>
            <button type="button" class="button soft" data-next ${data.more?'':'disabled'}>Volgende${icon('right',16)}</button>
          </div>`:'');
      }
    } catch {
      if(id!==version || !root.isConnected) return;
      title.textContent=pending?'Afmeldingen':'Inschrijvingen';
      results.innerHTML='<div class="empty"><p role="alert">De lijst kon niet worden geladen.</p><button class="button soft" data-reload>Opnieuw proberen</button></div>';
    } finally {if(id===version) results.setAttribute('aria-busy','false');}
  }
  function reset() {cursors=[null];return load();}
  switchList.onclick=()=>{
    pending=!pending;
    switchList.textContent=pending?'Terug naar inschrijvingen':'Afmeldingen';
    title.textContent=pending?'Afmeldingen':'Inschrijvingen';
    help.hidden=!pending;
    exportButton.hidden=pending;
    search.value=language.value='';
    reset();
  };
  search.addEventListener('input',()=>{
    clearTimeout(timer);
    version++;
    exportButton.disabled=true;
    timer=setTimeout(reset,300);
  });
  language.addEventListener('change',reset);
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    if(button.hasAttribute('data-reload')) return reset();
    if(button.hasAttribute('data-next')||button.hasAttribute('data-prev')) {
      if(button.hasAttribute('data-next')) cursors.push(rows.at(-1).id);
      else cursors.pop();
      load();
      root.scrollIntoView({block:'start'});
    }
    if(button.dataset.remove) confirmRemoval(rows[Number(button.dataset.remove)]);
  });
  function confirmRemoval(row) {
    const processing=Boolean(row.unsubscribed_at);
    const text=processing?'Controleer of '+row.email+' ook is afgemeld in je nieuwsbriefsoftware. Na bevestiging verwijderen we het adres uit de afmeldingen.':
      'Je verwijdert '+row.email+' uit deze lijst en uit toekomstige exports. Schrijf dit adres ook uit in je nieuwsbriefsoftware als je het al hebt geïmporteerd.';
    dialog(processing?'Afmelding verwerkt?':'Uitschrijven?',hint(text)+
      '<p class="subscriber-error" role="alert" hidden>Opslaan mislukt. Vernieuw de lijst en probeer het opnieuw.</p>'+
      '<div class="inline">'+btn('close','Annuleren')+(processing?'<button class="button primary" data-confirm>Als verwerkt markeren</button>':'<button class="button danger solid" data-confirm>Uitschrijven</button>')+'</div>');
    const confirm=modal.querySelector('[data-confirm]');
    confirm.onclick=async()=>{
      confirm.disabled=true;
      try {
        const response=await request('newsletter_remove',{id:row.id,pending:processing});
        if(typeof response?.removed!=='boolean') throw Error();
        if(!root.isConnected) return;
        if(confirm.isConnected) modal.close();
        toast(response.removed?(processing?'Afmelding verwerkt.':'Inschrijving verwijderd.'):'De lijst was intussen gewijzigd.');
        reset();
      } catch {
        confirm.disabled=false;
        if(confirm.isConnected && modal.open) modal.querySelector('[role=alert]').hidden=false;
        else if(root.isConnected) toast('Opslaan mislukt. Vernieuw de lijst en probeer het opnieuw.',true);
      }
    };
  }
  exportButton.onclick=()=>{
    const selection={...filters}, expected=total;
    const details=[count(total),names[filters.language]||'Alle talen',filters.query?'Zoekterm “'+filters.query+'”':''].filter(Boolean).join(' · ');
    dialog('CSV exporteren',hint(details)+`<label class="field">Nieuwsbriefsoftware
      <select>${Object.entries(formats).map(([id,f])=>`<option value="${id}">${f.label}</option>`).join('')}</select>
      <small data-columns></small></label>
      ${hint('Je downloadt alle pagina’s van deze selectie. Behoud bij het importeren de afmeldingen in je nieuwsbriefsoftware.')}
      <p class="subscriber-error" role="alert" hidden></p>
      <button class="button primary" data-save-csv>${icon('download',17)}CSV downloaden</button>`);
    const format=modal.querySelector('select'), save=modal.querySelector('[data-save-csv]'), error=modal.querySelector('[role=alert]');
    format.onchange=()=>{modal.querySelector('[data-columns]').textContent=formats[format.value].columns.join(' · ');};
    format.onchange();
    save.onclick=async()=>{
      save.disabled=format.disabled=true;
      error.hidden=true;
      save.textContent='Export voorbereiden…';
      const active=()=>root.isConnected && modal.open && save.isConnected;
      try {
        const csv=await subscriberCsv(payload=>{
          if(!active()) throw Error();
          return fetchRows(payload);
        },selection,format.value,expected);
        if(!active()) return;
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
        link.download=['verzuimproof','nieuwsbrief',format.value,selection.language,new Date().toISOString().slice(0,10)].filter(Boolean).join('-')+'.csv';
        modal.append(link);
        link.click();
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        modal.close();
        toast('Export gemaakt voor '+count(expected)+'.');
      } catch(e) {
        if(!active()) return;
        error.textContent=e.message||'Exporteren mislukt. Probeer het opnieuw.';
        error.hidden=false;
        save.textContent='Opnieuw proberen';
        save.disabled=format.disabled=false;
      }
    };
  };
  load();
}
