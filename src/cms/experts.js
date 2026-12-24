import {btn,esc,hint,link} from './fields.js';
import {icon} from './icons.js';

function expiryNotice(count) {
  if(!Number.isSafeInteger(count) || count<=0) return '';
  const message=count===1?'1 cv verloopt':count+' cv’s verlopen';
  return `<a class="expert-notice" href="#experts/binnenkort">
    ${icon('clock',20)}<strong>${message} binnen 2 maanden</strong>
    <span>Bekijk ${count===1?'expert':'experts'}</span>${icon('right',17)}</a>`;
}

export async function mountExpiryNotice(root,request) {
  try {
    const data=await request('expert_expiry');
    if(!Number.isSafeInteger(data?.expiring) || data.expiring<0) throw Error();
    if(root.isConnected) root.innerHTML=expiryNotice(data.expiring);
  } catch {
    if(root.isConnected) root.innerHTML='<a class="expert-notice" href="#experts">Vervaldata niet opgehaald. Bekijk de expertpool.'+icon('right',17)+'</a>';
  }
}

export function expertPanel(heading,expiring) {
  const header=expiring?heading('Cv’s die binnen 2 maanden verlopen','De eerstvolgende vervaldatum staat bovenaan.',
    link('experts','Alle experts','left')):heading('Experts','Vind een expert voor een opdracht. Een aanmelding blijft maximaal één jaar geldig.');
  return header+
    `<section class="panel experts" aria-label="Expertpool">
      <div class="filters">
        <h2 aria-live="polite">Expertpool</h2>
        <div class="inline">
          <label class="search">${icon('search',17)}<input type="search" maxlength="254" autocomplete="off" placeholder="Zoek een expert" aria-label="Zoek op naam, e-mailadres of telefoonnummer"></label>
          <button type="button" class="tool" aria-label="Lijst vernieuwen" title="Lijst vernieuwen" data-reload>${icon('refresh',17)}</button>
        </div>
      </div>
      ${expiring?'':'<div data-expiry aria-live="polite"></div>'}
      <div class="expert-results" aria-busy="true"></div>
    </section>`;
}
const dates=new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Amsterdam'});
const nameOf=row=>row.first_name+' '+row.last_name;

function list(rows) {
  return `<ul>${rows.map((row,i)=>{
    const name=esc(nameOf(row));
    return `<li>
      <div class="expert-person"><h3>${name}</h3>
        <a href="mailto:${esc(row.email)}">${esc(row.email)}</a>
        <a href="tel:${esc(row.phone.replace(/[^\d+]/g,''))}">${esc(row.phone)}</a>
      </div>
      <div class="expert-dates">
        <span>Toestemming op ${dates.format(new Date(row.consented_at))}</span>
        <span${row.expiring?' class="expert-soon"':''}>${row.expiring?icon('clock',15):''}Vervalt op ${dates.format(new Date(row.expires_at))}</span>
      </div>
      <div class="inline">
        <button type="button" class="button soft" data-cv="${i}" aria-label="Cv van ${name} downloaden">${icon('download',16)}Cv downloaden</button>
        <button type="button" class="tool danger" data-forget="${i}" title="Aanmelding verwijderen" aria-label="${name} en cv verwijderen">${icon('trash',17)}</button>
      </div>
    </li>`;
  }).join('')}</ul>`;
}

// Load only this view. Personal data stays out of the editor state and local storage.
export function mountExperts(root,{request,account,dialog,toast,expiring=false}) {
  const title=root.querySelector('h2'), search=root.querySelector('input'), results=root.querySelector('.expert-results');
  const notice=root.querySelector('[data-expiry]');
  let version=0, timer, offset=0, rows=[];
  async function load(start=0) {
    clearTimeout(timer);
    if(!root.isConnected) return;
    const generation=++version;
    const query=search.value.trim();
    offset=start;
    rows=[];
    results.setAttribute('aria-busy','true');
    results.innerHTML='<p class="empty" role="status">Experts ophalen…</p>';
    try {
      const data=await request('experts',{query,offset,expiring});
      if(!root.isConnected || version!==generation) return;
      if(!Array.isArray(data?.rows)||!Number.isSafeInteger(data.total) ||
        (expiring && !data.rows.every(row=>row.expiring===true))) throw Error();
      if(notice) notice.innerHTML=expiryNotice(data.expiring);
      rows=data.rows;
      if(offset && !rows.length) return load();
      title.textContent=data.total===1?'1 expert':data.total+' experts';
      if(!rows.length) {
        results.innerHTML=query?'<p class="empty">Geen experts gevonden. Probeer een andere zoekterm.</p>':
          expiring?'<p class="empty">Er verlopen geen cv’s binnen 2 maanden.</p>':
          `<div class="empty"><span class="square">${icon('people',23)}</span><h3>Nog geen experts</h3>
          <p>Experts kunnen zich aanmelden via ‘Aanmelden als expert’ onderaan de website.</p></div>`;
        return;
      }
      results.innerHTML=list(rows)+(data.total>30?`<div class="filters">
        <button class="button soft" data-prev ${offset?'':'disabled'}>${icon('left',16)}Vorige</button>
        <span>Pagina ${1+offset/30}</span>
        <button class="button soft" data-next ${offset+rows.length>=data.total?'disabled':''}>Volgende${icon('right',16)}</button>
      </div>`:'');
    } catch {
      if(!root.isConnected||version!==generation) return;
      title.textContent='Expertpool';
      if(notice) notice.innerHTML='';
      results.innerHTML='<div class="empty"><p role="alert">De expertpool kon niet worden opgehaald.</p><button class="button soft" data-reload>Opnieuw proberen</button></div>';
    } finally {if(generation===version) results.setAttribute('aria-busy','false');}
  }
  async function download(row,button) {
    button.disabled=true;
    try {
      const data=await account('media',{mode:'expert-cv',id:row.id});
      if(!button.isConnected) return;
      if(!data.authenticated || !data.cv) throw Error();
      const bytes=Uint8Array.from(atob(data.cv),char=>char.charCodeAt(0));
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
      link.download='cv-'+row.id.slice(0,8)+'.pdf';
      root.append(link);
      link.click();
      link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    } catch {if(button.isConnected) toast('Het cv kon niet worden opgehaald. Vernieuw de lijst en probeer het opnieuw.',true);}
    finally {button.disabled=false;}
  }
  function remove(row) {
    dialog('Expert verwijderen?',hint('Je verwijdert '+nameOf(row)+' en het bijbehorende cv definitief uit de pool. Verwijder ook eventuele gedownloade kopieën.')+
      '<p class="subscriber-error" role="alert" hidden>Verwijderen mislukt. Probeer het opnieuw.</p>'+
      '<div class="inline">'+btn('close','Annuleren')+'<button class="button danger solid" data-confirm>Expert en cv verwijderen</button></div>');
    const modal=document.getElementById('modal'), confirm=modal.querySelector('[data-confirm]');
    confirm.onclick=async()=>{
      confirm.disabled=true;
      try {
        const response=await request('expert_remove',{id:row.id});
        if(typeof response?.removed!=='boolean') throw Error();
        if(!root.isConnected) return;
        if(confirm.isConnected) modal.close();
        if(!response.removed) toast('Deze aanmelding bestaat niet meer.');
        else if(response.cvRemoved===true) toast('Expert en cv verwijderd.');
        else toast('Expert verwijderd. Het wissen van het cv is niet bevestigd. Het cv blijft afgeschermd. Op zondag volgt een nieuwe controle.',true);
        load(offset);
      } catch {
        confirm.disabled=false;
        if(confirm.isConnected && modal.open) modal.querySelector('[role=alert]').hidden=false;
        else if(root.isConnected) toast('Verwijderen mislukt. Vernieuw de lijst.',true);
      }
    };
  }
  search.oninput=()=>{
    clearTimeout(timer);
    version++;
    timer=setTimeout(()=>load(),250);
  };
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button) return;
    const action=button.dataset;
    if('reload' in action) load();
    if('next' in action || 'prev' in action) {
      load(Math.max(0,offset+('next' in action?30:-30)));
      root.scrollIntoView({block:'start'});
    }
    if('cv' in action) download(rows[action.cv],button);
    if('forget' in action) remove(rows[action.forget]);
  });
  return load();
}
