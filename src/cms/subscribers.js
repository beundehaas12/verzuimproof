import {esc,btn,hint} from './fields.js';
import {icon} from './icons.js';
import {formats,subscriberCsv} from './subscriber-csv.js';

export function newsletterPanel(heading) {
  return heading('Nieuwsbrief','Bekijk wie zich via de website heeft ingeschreven.',
    '<button id="export-subscribers" class="button primary" disabled>'+icon('download',17)+'CSV exporteren</button>')+
    `<section class="panel subscribers" aria-label="Inschrijvingen">
      <div class="filters">
        <h2 aria-live="polite">Inschrijvingen</h2>
        <div class="inline">
          <label class="search">${icon('search',17)}<input type="search" aria-label="Zoeken op naam of e-mailadres" maxlength="254" placeholder="Naam of e-mailadres"></label>
          <select aria-label="Filter op taal"><option value="">Alle talen</option><option value="nl">Nederlands</option><option value="en">Engels</option></select>
          <button type="button" class="tool" aria-label="Lijst vernieuwen" title="Lijst vernieuwen" data-reload>${icon('refresh',17)}</button>
        </div>
      </div>
      <div class="subscriber-results" aria-busy="true"></div>
    </section>`;
}
const dates=new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Amsterdam'});
const names={nl:'Nederlands',en:'Engels'};
function list(rows) {
  return `<table>
    <thead><tr><th>Voornaam</th><th>E-mailadres</th><th>Taal</th><th>Ingeschreven op</th><th><span class="sr">Actie</span></th></tr></thead>
    <tbody>${rows.map((row,i)=>`<tr>
      <th scope="row">${esc(row.first_name)}</th>
      <td>${esc(row.email)}</td>
      <td><span class="subscriber-lang" title="${names[row.language]}">${esc(row.language.toUpperCase())}</span></td>
      <td>${dates.format(new Date(row.subscribed_at))}</td>
      <td><button type="button" class="tool danger" aria-label="${esc(row.email)} uitschrijven" title="Uitschrijven" data-remove="${i}">${icon('trash',17)}</button></td>
    </tr>`).join('')}</tbody>
  </table>`;
}
const count=n=>n===1?'1 inschrijving':n+' inschrijvingen';

export function mountSubscribers(root,{request,dialog,toast}) {
  const exportButton=document.getElementById('export-subscribers');
  const results=root.querySelector('.subscriber-results');
  const title=root.querySelector('h2'), search=root.querySelector('input'), language=root.querySelector('select');
  const modal=document.getElementById('modal');
  let version=0, timer, cursors=[null], total=0, rows=[], filters;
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
    filters={query:search.value.trim(),language:language.value};
    exportButton.disabled=true;
    results.setAttribute('aria-busy','true');
    results.innerHTML='<p class="empty" role="status">Inschrijvingen ophalen…</p>';
    try {
      const data=await fetchRows({...filters,before:cursors.at(-1)});
      if(!root.isConnected || id!==version) return;
      rows=data.rows;
      if(cursors.length===1) total=data.total;
      else if(!rows.length) return reset();
      title.textContent=count(total);
      exportButton.disabled=total===0;
      if(!rows.length) {
        results.innerHTML=filters.query||filters.language ?
          '<p class="empty">Geen inschrijvingen gevonden. Pas je zoekterm of taalfilter aan.</p>':
          `<div class="empty"><span class="square">${icon('mail',22)}</span><h3>Nog geen inschrijvingen</h3>
            <p>De eerste aanmelding via het formulier boven de footer verschijnt hier.</p></div>`;
      } else {
        results.innerHTML=list(rows)+((data.more || cursors.length>1)?
          `<div class="filters">
            <button type="button" class="button soft" data-prev ${cursors.length===1?'disabled':''}>${icon('left',16)}Vorige</button>
            <span>Pagina ${cursors.length}</span>
            <button type="button" class="button soft" data-next ${data.more?'':'disabled'}>Volgende${icon('right',16)}</button>
          </div>`:'');
      }
    } catch {
      if(id!==version || !root.isConnected) return;
      title.textContent='Inschrijvingen';
      results.innerHTML='<div class="empty"><p role="alert">De inschrijvingen konden niet worden geladen.</p><button class="button soft" data-reload>Opnieuw proberen</button></div>';
    } finally {if(id===version) results.setAttribute('aria-busy','false');}
  }
  function reset() {cursors=[null];return load();}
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
    dialog('Uitschrijven?',hint('Je verwijdert '+row.email+' uit deze lijst en uit toekomstige exports. Schrijf dit adres ook uit in je nieuwsbriefsoftware als je het al hebt geïmporteerd.')+
      '<p class="subscriber-error" role="alert" hidden>Uitschrijven mislukt. Vernieuw de lijst en probeer het opnieuw.</p>'+
      '<div class="inline">'+btn('close','Annuleren')+'<button class="button danger solid" data-confirm>Uitschrijven</button></div>');
    const confirm=modal.querySelector('[data-confirm]');
    confirm.onclick=async()=>{
      confirm.disabled=true;
      try {
        const response=await request('newsletter_remove',{id:row.id});
        if(typeof response?.removed!=='boolean') throw Error();
        if(!root.isConnected) return;
        if(confirm.isConnected) modal.close();
        toast(response.removed?'Inschrijving verwijderd.':'Deze inschrijving was al verwijderd.');
        reset();
      } catch {
        confirm.disabled=false;
        if(confirm.isConnected && modal.open) modal.querySelector('[role=alert]').hidden=false;
        else if(root.isConnected) toast('Uitschrijven mislukt. Vernieuw de lijst en probeer het opnieuw.',true);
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
