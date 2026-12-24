import {previewAuth} from './preview-auth.js';
import {expertPanel,mountExperts,mountExpiryNotice} from './experts.js';
import {newsletterPanel,mountSubscribers} from './subscribers.js';
import {analyticsPanel,mountAnalytics} from './analytics-panel.js';
import {routeForURL} from './routes.js';
import {createBlockLanguages,enableBlockDrag,insertAt,moveBlock} from './blocks.js';
import {assets,groups,initial,fullTitle,slugify,uid,createDocument,duplicateDocument,publicationGaps,validate,serviceTypes,planSubject} from './content.js';
import {itemWork,itemPlan,retainEdits} from './item-save.js';
import {assemble,changesFor,cmsError,normalizeLegacy} from './workspace.js';
import {imageData} from './media.js';
import {prepareImage,uploadTypes} from './prepare.js';
import {read,imageUrl,rememberImage,forgetImage,clearImages} from './repository.js';
import {icon} from './icons.js';
import {illustration} from './missing.js';
import {esc,logo,src,photoSource,btn,tool,link,panel,hint,pill,cols,date,get,set,languageSwitch} from './fields.js';
import {editors,categoryPicker,categoryForm} from './editors.js';
import {categoryChoice,categoryOptions} from './categories.js';
import {placements,usage,routeFor,withLibrary,resolveCtas,slotFor,connect,ctaError,templateCta,subjectChange} from './ctas.js';
import {ctaRows,ctaForm,ctaPreview,subjectField,usesList} from './cta-ui.js';

const $=sel=>document.querySelector(sel);
const $$=sel=>[...document.querySelectorAll(sel)];
const nav={
  overzicht:['Overzicht','grid'],paginas:['Pagina’s','page'],kennisbank:['Kennisbank','book'],
  diensten:['Diensten','layers'],vragen:['Veelgestelde vragen','message'],ctas:['CTA’s','pointer'],media:['Media','image'],
  contact:['Contact','phone'],experts:['Experts','people'],nieuwsbrief:['Nieuwsbrief','mail'],analytics:['Analytics','chart'],talen:['Talen','globe'],onderhoud:['Onderhoud','clock'],publicatie:['Versies','publish']
};
const labels={home:'Startpagina',archive:'Kennisbankoverzicht',...Object.fromEntries(Object.entries(groups).map(([id,[label]])=>[id,label]))};
const status={draft:'Concept',published:'Online'};
let localAccount, sessionCheck, checking=false, signOut=false;
const sessionInterval=240000;
let lastVerified=0,lastActivity=0;
let loggedIn=false,lang=0,filter='all',picker='',timer,live,data;
let dirty=false,legacyOpen=false;

const locationParts=()=>location.hash.slice(1).split('/');
const current=()=>Object.hasOwn(nav,locationParts()[0])?locationParts()[0]:'overzicht';
const selected=()=>locationParts()[1];
const docIndex=()=>data.docs.findIndex(d=>d.id===selected());
const serviceIndex=()=>data.services.findIndex(s=>s.id===selected());
const workingContent=()=>data;
const nameOf=d=>fullTitle(d)||'Zonder titel';
function activeChanges(previous=live?.work||base,data=workingContent()) {
  const result=[];
  const differs=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
  const add=(label,path,detail='Gewijzigd')=>result.push({label,path,detail});
  if (differs(previous.order,data.order)) add('Volgorde startpagina','paginas/home');
  for(const [id,section] of Object.entries(data.sections)) {
    const route=id==='trainingen'?'diensten/trainingen':id==='meta'?'paginas/home':id==='contact'?'contact':'paginas/'+id;
    if(differs(previous.sections[id],section)) add(labels[id],route);
  }
  const originals=new Map(previous.ctas.map(item=>[item.id,item]));
  for(const item of data.ctas) {
    const original=originals.get(item.id);
    if (differs(original,item)) add('CTA · '+item.name,'ctas',original?'Gewijzigd':'Nieuw');
    originals.delete(item.id);
  }
  for (const item of originals.values()) add('CTA · '+item.name,'','Verwijderd');
  for(const key of ['services','docs']) {
    const items=new Map(previous[key].map(item=>[item.id,item]));
    const name=item=>key==='docs'?nameOf(item):item.name[0];
    const path=item=>key==='docs'?routeFor(item):'diensten/'+item.id;
    for(const item of data[key]) {
      const was=items.get(item.id);
      if (differs(was,item)) add(name(item),path(item),item.status==='draft'?(was?.status==='published'?'Offline':'Concept'):was?'Gewijzigd':'Nieuw');
      items.delete(item.id);
    }
    for(const item of items.values()) add(name(item),'','Verwijderd');
  }
  if(differs(data.services.map(s=>s.id),previous.services.map(s=>s.id))) add('Dienstkaarten','diensten');
  for(const [keys,label,path] of [
    [['faq'],'Veelgestelde vragen','vragen'],[['archive'],'Kennisbankoverzicht','paginas/archive'],
    [['phone','email','recipient'],'Contactgegevens','contact'],[['topics','errors','responses'],'Formulierteksten','contact'],
    [['company','business'],'Bedrijfsgegevens','contact/bedrijf'],[['privacy'],'Privacyverklaring','paginas/privacy'],
    [['single','language'],'Talen','talen'],[['uploads'],'Media','media']
  ]) if (keys.some(key=>differs(previous[key],data[key]))) add(label,path);
  return result;
}
const searchBox=`<label class="search">${icon('search',17)}<input type="search" placeholder="Zoeken…" aria-label="Zoeken"></label>`;
const editLanguage=()=>languageSwitch('lang',lang,'Taal van de inhoud');
const blockLanguages=createBlockLanguages();
const blockLanguage=block=>blockLanguages.get(block,lang);
const upload=`<div class="upload-control">
  <label class="button primary">${icon('publish',17)}<span>Afbeelding uploaden</span>
    <input class="sr" type="file" accept="${uploadTypes.join(',')}" aria-describedby="upload-help" id="upload">
  </label>
  <small id="upload-help">JPG, PNG of WebP · maximaal 12 MB</small>
  <p role="alert" class="upload-error"></p>
</div>`;
const newDoc=kind=>btn('new:'+kind,kind==='article'?'Nieuw artikel':'Nieuwe pagina','plus','primary');
const publicLink=`<a href="/" class="button plain" target="_blank" rel="noopener" title="Bekijk website">Website ${icon('go',16)}</a>`;

async function account(action,values={}) {
  const result=await sendAccount(action,values);
  if(result.authenticated) lastVerified=Date.now();
  return result;
}
async function sendAccount(action,values) {
  if(localAccount) return localAccount(action,values);
  const response=await fetch('/api/admin',{
    method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(24000),
    headers:{'Content-Type':'application/json','X-VP-Admin':'1'},
    body:JSON.stringify({action,...values})
  }).catch(()=>null);
  const result=await response?.json().catch(()=>null);
  if (!result || !response.ok) throw Error(result?.message||'Kan het beheer niet bereiken. Controleer je verbinding en probeer het opnieuw.');
  if(result.preview && action==='session' && ['127.0.0.1','localhost'].includes(location.hostname)) {
    if(!localAccount) {
      localAccount=previewAuth(result.preview);
      // Only localhost uses per-tab sessions. Share the signed-in publication
      // with the local site tab, never credentials, drafts or dashboard data.
      if('BroadcastChannel' in window) {
        const views=new BroadcastChannel('vp-local-site');
        views.onmessage=async({data:message})=>{
          if(!loggedIn||!message?.url||!message.id) return;
          const url=new URL(message.url);
          if(url.origin!==location.origin) return;
          const page=await localAccount('website',routeForURL(url)).catch(()=>null);
          if(loggedIn && page && !page.maintenance) views.postMessage({id:message.id,page});
        };
      }
    }
    return localAccount('session');
  }
  return result;
}
function login(notice='') {
  clearImages();
  document.body.className='';
  document.title='Inloggen · Verzuimproof';
  document.body.innerHTML=`<main class="login">
    <div class="login-content"><a href="/" aria-label="Verzuimproof">${logo}</a>
      <form id="login" method="post">
        <h1>Welkom <em>terug.</em></h1>
        <p>Log in om je website te beheren.</p>
        <label class="field"><span>E-mailadres</span><input name="email" type="email" autocomplete="username" maxlength="254" required></label>
        <label class="field"><span>Wachtwoord</span><input name="password" type="password" autocomplete="current-password" maxlength="512" required></label>
        <p role="status" class="login-notice" ${notice?'':'hidden'}>${esc(notice)}</p>
        <p role="alert" class="login-error" hidden></p>
        <button class="button primary" type="submit">Inloggen ${icon('arrow')}</button>
      </form>
      <a class="muted" href="/">${icon('left',16)}Terug naar de website</a>
    </div>
    <div class="login-visual"><img src="${src('gespreksmoment.webp')}" alt="">
      <p>Grip op verzuim.<br><em>Rust in je bedrijf.</em></p></div>
    </main>`;
}
async function verifySession() {
  if(checking || signOut || busy) return;
  checking=true;
  try {
    const status=await account('session');
    if(signOut) return;
    if(!status.authenticated) {
      const wasLoggedIn=loggedIn;
      loggedIn=false;
      clearInterval(sessionCheck);
      login(wasLoggedIn?'Je sessie is verlopen. Log opnieuw in.':'');
    } else if(!loggedIn) await enter();
  } catch(error) {
    if(loggedIn) toast(error.message,true);
    else login(error.message);
  } finally {checking=false;}
}
let snapshot,busy=false,mailConfigured=false,analyticsDraft=null;
const maintenanceActive=()=>snapshot?.maintenance?.enabled===true;
const publishedState=()=>maintenanceActive()?'In onderhoud':'Direct online';
const pending=()=>snapshot?.jobs?.find(job=>job.state==='pending');
async function request(command,payload={}) {
  const result=await account('cms',{command,payload});
  if(!result.authenticated) {
    loggedIn=false;
    clearInterval(sessionCheck);
    login('Je sessie is verlopen. Log opnieuw in om verder te werken.');
    throw Error('Log opnieuw in.');
  }
  if(result.error) {
    const [code,key,language]=String(result.error.message||'').split(' ');
    const error=Error(cmsError({message:code}));
    throw Object.assign(error,{code,key,language});
  }
  if(['newsletter','newsletter_remove','experts','expert_expiry','expert_remove','contact_key','analytics'].includes(command)) return result.workspace;
  if(command==='maintenance') {
    const state=result.workspace?.maintenance;
    if(typeof state?.enabled!=='boolean'||!Number.isSafeInteger(state.revision))
      throw Error('De wijziging is niet bevestigd. Ververs de pagina om de status te controleren.');
    return result.workspace;
  }
  if(!result.workspace?.items?.length) throw Error('Het ophalen van de inhoud is mislukt. Probeer het opnieuw.');
  if(typeof result.mailConfigured==='boolean') mailConfigured=result.mailConfigured;
  const next=result.workspace;
  if(next.compact) {
    let count=0,after=null;
    while(count<next.compact) {
      const part=await request('catalogue',{version:next.version,after});
      const cursor=part.items.at(-1)?.id;
      if(!cursor || cursor===after) throw Error('Het artikeloverzicht is niet volledig geladen.');
      after=cursor;
      next.items.push(...part.items);
      count+=part.items.length;
    }
    if(count!==next.compact) throw Error('De artikelverzameling is intussen gewijzigd. Herlaad het overzicht.');
  }
  return next;
}
async function loadArticles(ids) {
  const view=snapshot;
  const wanted=new Set(ids.map(id=>'article.'+id));
  const rows=view.items.filter(i=>i.live?.compact && wanted.has(i.key));
  for(let offset=0;offset<rows.length;offset+=40) {
    const keys=rows.slice(offset,offset+40).map(r=>r.id);
    const result=await request('details',{version:view.version,ids:keys});
    if(!loggedIn || snapshot!==view || result.items.length!==keys.length)
      throw Error('De artikelen zijn intussen gewijzigd. Herlaad de pagina.');
    const incoming=new Map(result.items.map(i=>[i.id,i]));
    for(const entry of rows.slice(offset,offset+40)) {
      const updated=incoming.get(entry.id);
      if(!updated || entry.lock!==updated.lock) throw Error('Er is een nieuwere artikelversie. Herlaad de pagina.');
      entry.live=updated.live;
    }
    const full=assemble(view,true,new Set(keys)).docs.filter(d=>d.kind==='article');
    for(const doc of full) for(const target of [data,live.work]) {
      const i=target.docs.findIndex(d=>d.id===doc.id && d.compact);
      if(i!==-1) target.docs[i]=structuredClone(doc);
    }
  }
}
let loadingArticle;
function showArticle(id) {
  if(loadingArticle===id) return;
  loadingArticle=id;
  loadArticles([id]).then(()=>{
    if(loggedIn && selected()===id) render();
  }).catch(failure).finally(()=>{if(loadingArticle===id)loadingArticle=null;});
}
// Serialize reads so duplicate thumbnails reuse the same result and a token
// refresh cannot race another image request. Skip rows that have scrolled away.
let photoQueue=Promise.resolve();
const nearbyPhotos=new WeakSet();
function loadPhoto(name,el) {
  const read=photoQueue.then(async()=>{
    if(!loggedIn || (el && (!el.isConnected || (photoObserver && !nearbyPhotos.has(el))))) return;
    const cached=imageUrl(name,assets);
    if(cached) return cached;
    const file=snapshot.assets.find(a=>!a.archived && a.name===name && a.path.startsWith('uploads/'));
    if(!file) return;
    const response=await account('media',{mode:'read',stock:false,id:file.id});
    if(!loggedIn || !data.uploads.includes(name)) return;
    if(!response.image) throw Error('Je sessie is verlopen. Log opnieuw in.');
    rememberImage(name,response.image);
    return response.image;
  });
  photoQueue=read.catch(()=>{});
  return read;
}
async function displayPhoto(el) {
  try {
    const url=await loadPhoto(el.dataset.photo,el);
    if(url && el.isConnected) {
      el.src=url;
      photoObserver?.unobserve(el);
    }
  } catch {
    if(el.isConnected) el.alt='Foto niet geladen';
  }
}
const photoObserver=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries) {
    if(!isIntersecting) nearbyPhotos.delete(target);
    else {
      nearbyPhotos.add(target);
      displayPhoto(target);
    }
  }
},{rootMargin:'160px'});
function watchPhotos() {
  photoObserver?.disconnect();
  for(const el of $$('img[data-photo]:not([src])')) {
    if(photoObserver) photoObserver.observe(el);
    else displayPhoto(el);
  }
}
async function syncStock(files) {
  for(const file of files) {
    if(signOut || !loggedIn || file.bucket!=='bundled' || !assets[file.name]) continue;
    const response=await fetch(assets[file.name],{credentials:'omit'});
    if(!response.ok) throw Error('Afbeelding ontbreekt.');
    const image=await imageData(await response.blob());
    const upload=await account('media',{mode:'upload',stock:true,id:file.id,image});
    if(!upload.uploaded) throw Error('Afbeelding niet gekoppeld.');
    file.bucket='vp-images';
  }
}
async function applySnapshot(next) {
  const published=assemble(next,false),work=assemble(next);
  live={work:published,revision:next.published};
  snapshot=next;
  data=work;
  edited.clear();
  legacyOpen=false;
  dirty=false;
}
async function enter(resume=false) {
  clearInterval(sessionCheck);
  if(!resume || !dirty || !data) await applySnapshot(await request('read'));
  loggedIn=true;
  sessionCheck=setInterval(()=>{
    if(!document.hidden && lastActivity>lastVerified && Date.now()-lastVerified>=sessionInterval) verifySession();
  },sessionInterval);
  render();
  if(queuedPhotos().length) await finishPhotoDeletes();
  syncStock(snapshot.assets).catch(()=>toast('De meegeleverde foto’s werken lokaal. Bij de volgende aanmelding proberen we de kopie in Supabase opnieuw te maken.',true));
}
const editorRoute=()=>locationParts().slice(0,2).join('/');
const edited=new Map();
function canSave() {
  if(pending()) return false;
  const section=current(),id=selected();
  if(section==='diensten') return !id || id==='trainingen' || serviceIndex()>=0;
  if(section==='paginas' && (id==='home'||id==='archive'||Object.hasOwn(groups,id))) return true;
  if(['paginas','kennisbank'].includes(section)) return docIndex()>=0 && !data.docs[docIndex()].compact;
  return ['contact','talen','vragen'].includes(section);
}

async function saveItem(route=editorRoute(),action='save',{local=data,due=null,goTo,message,copyKey,subjectKey}={}) {
  if(busy||pending()) return;
  busy=true;
  document.body.inert=true;
  try {
    const submitted=itemWork(snapshot,local,route,edited,subjectKey);
    const doc=submitted.docs.find(d=>routeFor(d)===route);
    if(doc && (action==='publish'||(action==='save'&&doc.status==='published'))) {
      const gaps=publicationGaps(doc,submitted);
      if(gaps.length) return showPublicationGaps(gaps,submitted.single,due?'inplannen':action==='publish'?'publiceren':'opslaan');
    }
    const {next,changes,ids,draft,hide,delivery}=itemPlan(snapshot,submitted,route,action);
    if(delivery && !delivery.recipient?.trim()) return toast('Vul de ontvanger van de contactaanvragen in.',true);
    if(!check(undefined,next)) return;
    if(!changes.length && !ids.length && !hide.length && !delivery) {
      $('#modal')?.close();
      if(!activeChanges(assemble(snapshot),data).length) dirty=false;
      if($('.save-state')) $('.save-state').textContent=draft?'Privé':publishedState();
      return toast('Geen wijzigingen om op te slaan');
    }
    if(copyKey && (!draft || ids.length)) throw Error('De kopie kan alleen als concept worden opgeslagen.');
    toast(copyKey?'Kopie als concept opslaan…':'Opslaan…');
    const result=await request('commit',{version:snapshot.version,base:snapshot.base,request:crypto.randomUUID(),changes,ids,hide,due,delivery});
    if(delivery && result.delivery?.recipient!==delivery.recipient.trim().toLowerCase())
      throw Error('De ontvanger is niet bevestigd. Ververs de pagina en controleer het adres.');
    if(!loggedIn) return;
    if(copyKey && !result.items.some(row=>row.key===copyKey && row.draft && row.intent==='keep' && !row.live))
      throw Error('De kopie is niet bevestigd. Controleer het overzicht voordat je opnieuw dupliceert.');
    const remaining=new Map(edited);
    await applySnapshot(result);
    dirty=retainEdits(data,submitted,local);
    blockLanguages.transfer(local.docs.find(d=>d.id===selected()),data.docs[docIndex()]);
    if(dirty) for(const [field,owner] of remaining) if(owner!==route) edited.set(field,owner);
    if(copyKey) {
      lang=0;
      history.pushState(null,'','#'+route);
    } else if(goTo) history.replaceState(null,'','#'+goTo);
    render(Boolean(copyKey||goTo));
    toast(message || (delivery && !changes.length?'Ontvanger opgeslagen · Alleen zichtbaar in beheer':due?'Publicatie ingepland':draft?'Concept opgeslagen · Alleen zichtbaar in beheer':
      action==='offline'?'Offline gehaald en bewaard als concept':maintenanceActive()?'Opgeslagen · Website in onderhoud':action==='publish'?'Gepubliceerd':'Opgeslagen · Direct online'));
    return true;
  } catch(error) {
    if($('#cta-form') && $('.cta-error')) $('.cta-error').textContent=error.message;
    else failure(error);
  } finally {document.body.inert=false;busy=false;}
}

// Whole-edition actions are reserved for recovery and legacy imports.
async function persist(command,options={}) {
  if(busy) return;
  if(['save','publish'].includes(command) && !check()) return;
  busy=true;
  document.body.inert=true;
  try {
    toast(command==='publish'?'Publicatie controleren…':'Wijzigingen verwerken…');
    if(command==='save'||command==='publish') {
      for(const name of data.uploads.slice()) {
        if(snapshot.assets.some(a=>a.name===name)) continue;
        const image=imageUrl(name,assets);
        if(!image.startsWith('data:image/webp;base64,')) throw Error('De eerder geüploade foto ontbreekt in deze browser.');
        const bytes=Uint8Array.from(atob(image.split(',')[1]),c=>c.charCodeAt(0));
        const blob=new Blob([bytes],{type:'image/webp'});
        const bitmap=await createImageBitmap(blob);
        const id=crypto.randomUUID(),newName='item-'+id+'.webp';
        const response=await account('media',{mode:'upload',stock:false,id,image,width:bitmap.width,height:bitmap.height});
        bitmap.close();
        if(!response.uploaded) throw Error('Het overnemen van de foto is mislukt.');
        rememberImage(newName,image);
        for(const row of [...data.docs,...Object.values(data.sections)]) if(row.image===name) row.image=newName;
        data.uploads[data.uploads.indexOf(name)]=newName;
        snapshot.assets.push({name:newName,id,bucket:'vp-images',path:'uploads/'+id+'.webp'});
      }
    }
    const changes=['save','publish'].includes(command)?changesFor(snapshot,data):[];
    const hide=snapshot.assets.filter(a=>!a.archived && a.path.startsWith('uploads/') && !data.uploads.includes(a.name)).map(a=>a.name);
    const next=await request(command,{version:snapshot.version,base:snapshot.base,changes,hide,...options});
    if(!loggedIn) return;
    await applySnapshot(next);
    render();
    toast({save:'Opgeslagen in Supabase',discard:'Concepten teruggedraaid',cancel:'Planning geannuleerd. Je wijzigingen staan weer klaar.',
      restore:'Vorige publicatie als concept klaargezet',publish:options.due?'Publicatie ingepland':'Gepubliceerd',read:'Inhoud bijgewerkt'}[command]);
  } catch(error) {failure(error);}
  finally {document.body.inert=false;busy=false;}
}

function legacyVersions() {
  const rows=[];
  for(const key of ['saved','live']) {
    try {
      const record=read(key);
      if(!record?.work) continue;
      record.work.sections.cookies??=structuredClone(base.sections.cookies);
      const media=Object.fromEntries(record.work.uploads.map(n=>[n,imageUrl(n,assets)]));
      const work=normalizeLegacy(snapshot,withLibrary(record.work),media);
      const differences=activeChanges(live.work,work);
      rows.push({key,work,differences,title:key==='saved'?'Lokaal concept':'Lokale publicatie'});
    } catch {rows.push({key,title:'Onleesbare browserversie'});}
  }
  return rows;
}
function legacyPanel() {
  const rows=legacyVersions();
  if(!rows.length) return '';
  return panel('Eerdere browserversies',hint('Deze versies staan nog op dit apparaat. Als je een versie opent, kun je haar eerst vergelijken. Pas bij opslaan verandert het concept in Supabase.')+
    rows.map(row=>row.work?btn('legacy:'+row.key,row.title+' bekijken','eye','soft'):hint(row.title)).join(''));
}
function sidebar() {
  const section=(items)=>items.map(id=>{
    const [label,symbol]=nav[id];
    return `<a href="#${id}" ${current()===id?'aria-current="page"':''}>${icon(symbol)}${label}${id==='publicatie'&&activeChanges().length?`<span class="count">${activeChanges().length}</span>`:''}</a>`;
  }).join('');
  return `<button type="button" class="scrim" tabindex="-1" data-cmd="menu" aria-label="Menu sluiten"></button>
    <aside class="sidebar" id="sidebar"><div class="logo-row"><a href="#overzicht">${logo}</a>${tool('menu','Menu sluiten','close')}</div>
      <nav aria-label="Beheer">${section(['overzicht'])}
      <h3>Inhoud</h3>${section(['paginas','kennisbank','diensten','vragen','ctas','media'])}
      <h3>Website</h3>${section(['contact','experts','nieuwsbrief','analytics','talen','onderhoud','publicatie'])}</nav>
      <div class="account"><span class="avatar">B</span><div><b>Beheerder</b><small>Supabase</small></div>
        ${tool('logout','Uitloggen','log')}</div>
    </aside>`;
}
function title() {
  if (!selected()) return nav[current()][0];
  if (editorRoute()==='contact/bedrijf') return 'Bedrijfsgegevens';
  if (current()==='experts' && selected()==='binnenkort') return 'Binnen 2 maanden';
  if (current()==='diensten') return data.services[serviceIndex()]?.name[0] || 'Trainingen';
  if (docIndex()>=0) return nameOf(data.docs[docIndex()]);
  return labels[selected()]||nav[current()][0];
}
function topbar() {
  const breadcrumb=`<div class="crumbs">${tool('menu','Menu openen','menu')}<a href="#${current()}">${nav[current()][0]}</a>
    ${selected()?icon('right',15)+'<strong>'+esc(title())+'</strong>':''}</div>`;
  const doc=data.docs[docIndex()];
  const draft=doc?.status==='draft';
  const save=canSave();
  const changed=save && dirty && activeChanges(assemble(snapshot),itemWork(snapshot,data,editorRoute(),edited)).length;
  const controls=draft?btn('save','Concept opslaan','save','soft save')+btn('publish-item','Publiceren','publish','primary publish'):
    btn('save','Opslaan','save','primary save',maintenanceActive()?'':'title="Wijzigingen zijn direct zichtbaar op de website"');
  return `<header class="bar">${breadcrumb}<div class="bar-actions">
    ${save?`<span class="save-state" role="status">${changed?'Niet opgeslagen':draft?'Privé':publishedState()}</span>`:''}
    ${current()==='nieuwsbrief'?`<a href="/#nieuwsbrief" target="_blank" rel="noopener" class="button plain">Bekijk formulier ${icon('go',16)}</a>`:
      ['overzicht','publicatie','onderhoud','analytics','experts'].includes(current())?publicLink:btn('preview','Voorbeeld','eye','plain preview')}
    ${save?controls:''}</div></header>`;
}
function heading(name,description='',controls='') {
  return `<div class="heading"><div><h1>${esc(name)}</h1>${description?'<p>'+esc(description)+'</p>':''}</div>
    <div class="inline">${controls}</div></div>`;
}
function listLink(href,label,small,symbol,aside='') {
  return `<a class="list-line" href="#${href}"><span class="square">${icon(symbol)}</span><div><b>${esc(label)}</b><small>${esc(small)}</small></div>${aside}${icon('right',17)}</a>`;
}
async function saveAnalytics(measurementId) {
  if(busy || !loggedIn || !snapshot.analytics) return;
  const {revision}=snapshot.analytics;
  if(measurementId===snapshot.analytics.measurementId) return toast('Deze tag is al gekoppeld.');
  busy=true;
  document.body.inert=true;
  try {
    const saved=await request('analytics',{measurementId,revision});
    if(!loggedIn) return;
    if(saved?.measurementId!==measurementId || saved.revision!==revision+1)
      throw Error('De wijziging is niet bevestigd. Ververs de pagina en controleer de koppeling.');
    snapshot.analytics=saved;
    analyticsDraft=null;
    render();
    toast(measurementId?'Google Analytics gekoppeld':'Google Analytics ontkoppeld');
  } catch(error) {
    if(loggedIn) toast(error.code==='cms.review_changed'?'De koppeling is in een ander venster gewijzigd. Herlaad het dashboard.':error.message,true);
  } finally {
    document.body.inert=false;
    busy=false;
    $('#analytics-form input')?.focus({preventScroll:true});
  }
}

function maintenanceSettings() {
  const active=maintenanceActive();
  const title=heading('Onderhoud','Bepaal wat bezoekers zien terwijl je aan de website werkt.');
  if(!snapshot.maintenance) return title+panel('Status onbekend',hint('Ververs het beheer om de actuele status op te halen.'));
  const state=active?'In onderhoud':'Online';
  return title+`<section class="panel availability">
    <div class="availability-info">
      <span class="site-state${active?' paused':''}">${state}</span>
      <h2>${active?'Bezoekers zien de onderhoudspagina':'De website is toegankelijk voor iedereen'}</h2>
      <p>${active?'Zolang je bent ingelogd, zie je zelf de gepubliceerde website. Je kunt in het beheer gewoon verder werken.':
        'Schakel onderhoud in om alle pagina’s tijdelijk te vervangen door één melding. Als ingelogde beheerder blijf je zelf de website zien.'}</p>
      <div class="availability-control">
        <div><h3 id="maintenance-label">Onderhoudsmodus</h3><small id="maintenance-hint">Geldt direct voor alle talen.</small></div>
        <button type="button" class="maintenance-switch" role="switch" aria-checked="${active}" aria-labelledby="maintenance-label"
          aria-describedby="maintenance-hint" data-cmd="maintenance"></button>
      </div>
      <p class="hint">Je concepten en geplande publicaties blijven behouden. Zodra je onderhoud uitschakelt, zien bezoekers de laatste gepubliceerde versie.</p>
    </div>
    <div class="availability-preview">
      ${illustration(503)}
      <h3>Onderhoudspagina</h3>
      <p>Bekijk de melding, openbare bedrijfsgegevens en privacy-informatie zoals bezoekers ze zien.</p>
      <a class="button outline" href="/?onderhoud=voorbeeld" target="_blank" rel="noopener">${icon('eye',17)}Bekijk als bezoeker</a>
    </div>
  </section>`;
}
function confirmMaintenance() {
  const active=maintenanceActive();
  dialog(active?'Website weer online zetten?':'Onderhoud inschakelen?',
    hint(active?'Bezoekers zien direct de laatste gepubliceerde versie. Concepten blijven privé.':
      'Bezoekers zien direct de onderhoudspagina. Je houdt zelf toegang tot de website en het beheer.')+
    `<div class="inline">${btn('close','Annuleren')}${btn('apply-maintenance:'+snapshot.maintenance.revision,active?'Website online zetten':'Onderhoud inschakelen','','primary')}</div>`);
}
async function changeMaintenance(revision) {
  const enabled=!maintenanceActive();
  $('#modal').close();
  busy=true;
  document.body.inert=true;
  try {
    toast('Status bijwerken…');
    const result=await request('maintenance',{enabled,revision});
    if(!loggedIn) return;
    // Keep unsaved work in this tab, including open drafts and unsubmitted edits.
    snapshot.maintenance=result.maintenance;
    render();
    if(result.conflict||result.maintenance.enabled!==enabled)
      toast('De status is intussen gewijzigd. Controleer de huidige stand en probeer het zo nodig opnieuw.',true);
    else toast(enabled?'Onderhoud ingeschakeld':'De website is weer online');
  } catch(error) {
    if(loggedIn) toast(error.message,true);
  } finally {
    document.body.inert=false;
    busy=false;
    $('.maintenance-switch')?.focus({preventScroll:true});
  }
}
function docStatus(d) {
  const baseline=(live?.work||base).docs.find(item=>item.id===d.id);
  if (d.status==='draft') return pill(status.draft,true);
  return JSON.stringify(d)===JSON.stringify(baseline)?pill(status.published):pill('Gewijzigd',true);
}
function docRow(d,short=false) {
  const i=data.docs.indexOf(d);
  return `<div class="doc-row" data-search="${esc(nameOf(d)+' '+d.category.join(' ')+' '+d.slug)}" data-status="${d.status}">
    <a class="doc-main" href="#${routeFor(d)}">${d.kind==='article'?`<img ${photoSource(d.image)} alt="">`:icon('page')}
    <div><b>${esc(nameOf(d))}</b><small>${d.kind==='article'?esc([d.category[0],d.date?date(d.date):''].filter(Boolean).join('  ·  ')):esc('/'+d.slug)}</small></div></a>
    ${docStatus(d)}${short?'':tool('duplicate:'+i,'Dupliceren','copy')}
    <a class="tool" href="#${routeFor(d)}" title="Bewerken" aria-label="Bewerk ${esc(nameOf(d))}">${icon('edit',17)}</a></div>`;
}
const articles=()=>data.docs.filter(d=>d.kind==='article').sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)||a.slug.localeCompare(b.slug));
const customPages=()=>data.docs.filter(d=>d.kind==='page');
const base=withLibrary(initial());
function overview() {
  const list=articles();
  const stats=[['paginas',2+customPages().length],['kennisbank',list.length],['diensten',data.services.length+1],['ctas',data.ctas.length]];
  const cards=stats.map(([id,n])=>`<a href="#${id}" class="stat"><span class="square">${icon(nav[id][1],21)}</span><span>${nav[id][0]}</span><b>${n}</b>${icon('go',16)}</a>`).join('');
  const recents=panel('Kennisbank',list.slice(0,5).map(d=>docRow(d,true)).join('')||hint('Maak je eerste artikel.'),link('kennisbank','Bekijk alles','arrow','plain reverse'),'flush');
  const shortcuts=panel('Snel bewerken',
    listLink('paginas/home','Startpagina','Secties en volgorde','home')+
    listLink('diensten','Diensten','Aanbod en tarieven','layers')+
    listLink('contact','Contact','Bedrijfsgegevens, privacy en formulier','phone')+
    listLink('vragen','Veelgestelde vragen',data.faq.length+' vragen','message'),'','flush');
  const pending=activeChanges().length;
  const summary=`<section class="summary"><span class="kicker">${icon('globe',16)}Website</span>
      <h2>${pending?pending+(pending===1?' wijziging':' wijzigingen')+' in beheer':'Alles bijgewerkt'}</h2>
      <p>${pending?'Open een onderdeel om het te bewerken. Concepten blijven privé.':'De website is bijgewerkt.'}</p>
      ${link('publicatie',pending?'Wijzigingen bekijken':'Versies bekijken','arrow','plain reverse')}
      ${link('onderhoud','Onderhoud beheren','clock','plain')}</section>`;
  return heading('Overzicht','Beheer de inhoud van je website.',newDoc('article'))+
    `<div data-expiry aria-live="polite"></div><div class="stats">${cards}</div>`+
    cols(recents,shortcuts+summary);
}
let listPage=1;
function listing(kind) {
  const article=kind==='article',list=article?articles():customPages();
  const tabs=[['all','Alles'],['published','Online'],['draft','Concepten']];
  const filters=`<div class="filters"><div class="tabs">${tabs.map(([id,label])=>`<button data-cmd="filter:${id}" class="${id===filter?'active':''}">${label} <small>${list.filter(d=>id==='all'||d.status===id).length}</small></button>`).join('')}</div>${searchBox}</div>`;
  const table=`<section class="panel table">${filters}<div data-rows="${kind}"></div></section>`;
  if (article) return heading('Kennisbank','Schrijf artikelen en beheer de bijbehorende CTA’s.',newDoc('article'))+table;
  const pages=panel('Vaste pagina’s',listLink('paginas/home','Startpagina','Volgorde, zichtbaarheid en inhoud','home')+listLink('paginas/archive','Kennisbank','Overzicht en navigatie','book'),'','flush');
  const shared=panel('Gedeelde onderdelen',['header','mobile','footer','crov','privacy','cookies','compare'].map(id=>listLink('paginas/'+id,labels[id],'',id==='privacy'?'page':'panel')).join(''),'','flush');
  return heading('Pagina’s','Beheer de startpagina, losse pagina’s en gedeelde onderdelen.',newDoc('page'))+
    cols(pages+`<h2>Eigen pagina’s</h2>`+(list.length?table:panel('',hint('Nieuwe pagina’s komen hier te staan. Je kunt ze in de voettekst of via een CTA bereikbaar maken.'))),shared);
}
function services() {
  const serviceRows=data.services.map((s,i)=>`<div class="service-line">
    ${listLink('diensten/'+s.id,s.name[0],s.plans.length?s.plans.length+' pakketten · Vanaf € '+Math.min(...s.plans.map(t=>Number(t.price))):s.rate[0],'layers',pill(s.visible?'Zichtbaar':'Verborgen',!s.visible))}
    <div class="tools">${tool('up:services:'+i,'Omhoog','up',i===0)}${tool('down:services:'+i,'Omlaag','down',i===data.services.length-1)}</div></div>`).join('');
  return heading('Diensten','Beheer je aanbod, vergelijkingen en aanvraagknoppen.',btn('service','Nieuwe dienst','plus','primary'))+
    cols(panel('Dienstkaarten',serviceRows,link('paginas/diensten','Sectie bewerken','edit','plain'),'flush')+
      panel('Eigen sectie',listLink('diensten/trainingen',data.sections.trainingen.texts[0][0],'Training en praktijkoefening','book'),'','flush'),
      panel('Contact en keuzehulp',hint('De knoppen voor elk pakket openen het contactformulier met een eigen onderwerp.')+
      link('contact','Formulieronderwerpen','phone')+link('ctas','Alle CTA’s','pointer')));
}
function gallery(selecting=false) {
  const images=[...data.uploads,...Object.keys(assets).filter(name=>name!=='gesprek-sm.webp')];
  const counts=new Map();
  for(const {image} of [...data.docs,...Object.values(data.sections)])
    if(image) counts.set(image,(counts.get(image)||0)+1);
  return `<div class="gallery">${images.map((name,i)=>{
    const label=name.startsWith('item-')?'Upload '+(i+1):name.split('.')[0];
    const used=counts.get(name);
    return `<button class="photo" data-cmd="${selecting?'pick':'view'}:${name}"><img ${photoSource(name)} alt="${esc(label)}"><span>${esc(label)}<small>${used?used+'× gebruikt':'Vrij'}</small></span></button>`;
  }).join('')}</div>`;
}
function publication() {
  const changed=activeChanges(),drafts=data.docs.filter(d=>d.status==='draft');
  const log=changed.filter(c=>c.detail!=='Concept').map(({label,path,detail})=>
    `<div class="change">${icon(path?'edit':'trash',17)}${path?'<a href="#'+path+'">'+esc(label)+'</a>':esc(label)}${pill(detail,true)}</div>`).join('');
  const job=pending();
  const batch=snapshot.items.some(item=>item.intent!=='keep' && item.live && (item.draft || item.intent==='remove'));
  const schedule=job?hint('Gepland voor '+new Date(job.due).toLocaleString('nl-NL',{dateStyle:'long',timeStyle:'short'})+'.')+
    btn('cancel-job','Planning annuleren','','soft'):hint('Je slaat elk onderdeel op in de editor. Nieuwe pagina’s en artikelen blijven privé tot je ze publiceert.')+
    (batch&&!dirty&&log?btn('publish','Klaargezette versie publiceren','publish','soft'):'')+
    (legacyOpen?btn('import','Browserversie als concept opslaan','save','soft'):'')+
    (changed.length?btn('revert','Alle wijzigingen terugdraaien','','plain danger'):'');
  return heading('Versies','Bekijk openstaande wijzigingen, concepten en eerdere versies.',btn('preview','Voorbeeld','eye'))+
    cols(panel('Wijzigingen',log||hint('Er staan geen wijzigingen klaar.'))+
      (drafts.length?panel('Concepten',drafts.map(d=>docRow(d,true)).join(''),pill('Privé',true),'flush'):'')+
      legacyPanel()+panel('Reservekopie',hint('Download de huidige inhoud in beide talen met de bijbehorende uploads.')+
        btn('export','JSON exporteren','download','soft')),
      panel(job?'Geplande publicatie':'Website',schedule+hint('Laatst gepubliceerd op '+date(live.revision)+'.')+
        (snapshot.jobs.some(j=>j.state==='failed')?hint('Een geplande publicatie is mislukt. Controleer de inhoud en de koppelingen.'):'')+
        (snapshot.base>1 && !job && !dirty && !changed.length?btn('restore','Vorige versie bekijken','','soft'):'')+
        (!dirty?btn('refresh','Opnieuw laden','','plain'):'')));
}
function content() {
  const section=current(), id=selected();
  const ui=editors(data,lang,blockLanguage,!!snapshot.analytics?.measurementId);
  const header=(name,desc='',extra='')=>heading(name,desc,extra+editLanguage());
  if (section==='overzicht') return overview();
  if (section==='onderhoud') return maintenanceSettings();
  if (section==='analytics') return analyticsPanel(heading,snapshot.analytics,maintenanceActive(),analyticsDraft);
  if (section==='experts') return expertPanel(heading,id==='binnenkort');
  if (section==='nieuwsbrief') return newsletterPanel(heading);
  if (section==='publicatie') return publication();
  if (section==='media') return heading('Media','Kies een foto voor een artikel of een paginasectie.',upload)+
    (queuedPhotos().length?panel('Verwijdering nog niet bevestigd',hint('De geselecteerde bestanden zijn uit de bibliotheek gehaald. Controleer of ze ook uit de opslag zijn verwijderd.')+btn('retry-delete','Verwijderen afronden','trash','soft')):'')+gallery();
  if (section==='diensten') {
    if (!id) return services();
    if (id==='trainingen') return header('Trainingen')+ui.section('trainingen');
    if (serviceIndex()>=0) return header(title())+ui.serviceEditor(serviceIndex(),locationParts()[2]);
  }
  if (section==='paginas'||section==='kennisbank') {
    if (!id) return listing(section==='paginas'?'page':'article');
    if (id==='home') return heading('Startpagina','Open een sectie om de inhoud aan te passen.',editLanguage())+ui.homeEditor();
    if (id==='archive') return header('Kennisbankoverzicht')+ui.archive();
    if (Object.hasOwn(groups,id)) return header(labels[id])+ui.section(id);
    const i=docIndex();
    if(i>=0 && data.docs[i].compact) {
      showArticle(data.docs[i].id);
      return heading(nameOf(data.docs[i]),'De volledige artikeltekst wordt opgehaald…');
    }
    if (i>=0) return header(section==='paginas'?'Pagina bewerken':'Artikel bewerken',
      data.docs[i].status==='draft'?'Dit concept is privé.'+(data.single?'':' Nederlands en Engels gaan samen online.'):maintenanceActive()?'De wijzigingen worden zichtbaar zodra je onderhoud uitschakelt.':'Na opslaan zien bezoekers je wijzigingen direct.',
      docStatus(data.docs[i]))+ui.article(i);
  }
  if (section==='contact'&&id==='bedrijf') return header('Bedrijfsgegevens','Vul de gegevens van de contractspartij in. De vaste gegevens gelden voor beide talen.')+ui.company();
  if (section==='contact') return header('Contact','Beheer je openbare gegevens, privacyverklaring en contactformulier.')+
    ui.contact(live.work.recipient,mailConfigured);
  if (section==='talen') return heading('Talen','Stel de standaardtaal in en controleer de vertalingen.')+ui.languages();
  if (section==='ctas') return header('CTA-bibliotheek','Maak knoppen en blokken die je op meerdere plekken kunt gebruiken.',
    btn('cta-new','Nieuwe CTA','plus','primary'))+ctaRows(data,lang,filter);
  if (section==='vragen') return header('Veelgestelde vragen','Sleep een vraag aan de zes puntjes om de volgorde te wijzigen.')+ui.faq();
  return heading('Onderdeel niet gevonden')+link(section,'Terug','left');
}
function render(reset=false) {
  cancelDrag();
  ctaState=null;
  // An expanded question follows its ID when rows move, are copied or removed.
  const foldKey=(el,i)=>el.parentElement.dataset.faqId??i;
  const open=new Set();
  if(!reset) $$('details').forEach((el,i)=>{if(el.open) open.add(foldKey(el,i));});
  const top=reset?0:window.scrollY;
  const search=reset?'':$('.canvas .search input')?.value;
  document.title=title()+' · Verzuimproof';
  document.body.className='admin';
  const notice=maintenanceActive()&&current()!=='onderhoud'?
    `<a href="#onderhoud" class="maintenance-notice">${icon('clock',18)}<span>Onderhoud actief · Bezoekers zien de onderhoudspagina</span>${icon('right',16)}</a>`:'';
  document.body.innerHTML=sidebar()+`<div class="workspace">${topbar()}${notice}<main class="canvas">${content()}</main></div>
    <dialog id="modal"></dialog><div class="toast" role="status" hidden></div>`;
  if(pending()) {
    for(const input of $$('[data-field],#upload,#category,.block-grip')) input.disabled=true;
    if(current()!=='publicatie') $('.canvas').insertAdjacentHTML('afterbegin',link('publicatie','Publicatie ingepland · Bekijk planning','publish','soft'));
  }
  if(open.size) $$('details').forEach((el,i)=>{if(open.has(foldKey(el,i))) el.open=true;});
  if(search && $('.search input')) $('.search input').value=search;
  if($('#analytics-form')) mountAnalytics($('#analytics-form'),snapshot.analytics,value=>{analyticsDraft=value;},saveAnalytics,async()=>{
    const result=await account('cms',{command:'read',payload:{}});
    if(!loggedIn || !result.authenticated) throw Error('Log opnieuw in om de koppeling te testen.');
    return result.workspace?.analytics?.measurementId;
  });
  else if(current()==='overzicht') mountExpiryNotice($('[data-expiry]'),request);
  else if(current()==='experts') mountExperts($('.experts'),{request,account,dialog,toast,expiring:selected()==='binnenkort'});
  else if(current()==='nieuwsbrief') mountSubscribers($('.subscribers'),{request,dialog,toast});
  else if(current()==='ctas') filterCtas($('.canvas'),filter);
  else searchRows();
  window.scrollTo(0,top);
  watchPhotos();
}
function toast(message,error=false) {
  clearTimeout(timer);
  const el=$('.toast');
  if(!el)return;
  el.hidden=false;
  el.classList.toggle('error',error);
  el.textContent=message;
  timer=setTimeout(()=>{el.hidden=true;},error?6800:2700);
}
function dialog(title,body,wide=false) {
  const el=$('#modal');
  el.className=wide?'wide':'';
  el.setAttribute('aria-labelledby','modal-title');
  el.innerHTML=`<div class="panel-head"><h2 id="modal-title">${esc(title)}</h2>${tool('close','Sluiten','close')}</div><div class="panel-body">${body}</div>`;
  if (!el.open) el.showModal();
  watchPhotos();
}
function confirmAction(cmd,title,text,label) {
  dialog(title,hint(text)+`<div class="inline">${btn('close','Annuleren')}${btn(cmd,label,'','danger solid')}</div>`);
}
function mark() {
  dirty=true;
  if ($('.save-state')) $('.save-state').textContent='Niet opgeslagen';
}
function navigate(path) {
  if (location.hash==='#'+path) render(true);
  else location.hash=path;
}
function searchRows(){
  const input=$('.search input');
  if (!input) return;
  const query=input.value.toLowerCase().trim();
  const holder=$('[data-rows]');
  if(holder) {
    const rows=(holder.dataset.rows==='article'?articles():customPages()).filter(d=>
      (filter==='all'||d.status===filter) && (!query||[nameOf(d),fullTitle(d,1),...d.category,d.slug].join(' ').toLowerCase().includes(query)));
    const size=30, pages=Math.max(1,Math.ceil(rows.length/size));
    listPage=Math.min(listPage,pages);
    const controls=pages===1?'':`<div class="filters">${btn('list-prev','Vorige','left','soft',listPage===1?'disabled':'')}
      <span>Pagina ${listPage} van ${pages}</span>${btn('list-next','Volgende','right','soft',listPage===pages?'disabled':'')}</div>`;
    holder.innerHTML=(rows.slice((listPage-1)*size,listPage*size).map(d=>docRow(d)).join('')||
      '<p class="empty">Geen resultaten gevonden.</p>')+controls;
    watchPhotos();
    return;
  }
  let n=0;
  for(const el of $$('[data-search]')) {
    el.hidden=!el.dataset.search.toLowerCase().includes(query)||(filter!=='all'&&el.dataset.status!==filter);
    if(!el.hidden)n++;
  }
  if ($('.empty')) $('.empty').hidden=!!n;
}
function mediaPicker(path) {
  picker=path;
  dialog('Afbeelding kiezen',upload+gallery(true),true);
}
function showMedia(name) {
  const usage=[];
  for(const [id,s] of Object.entries(data.sections)) if(s.image===name) usage.push(link('paginas/'+id,esc(labels[id]),'page'));
  for(const d of data.docs) if(d.image===name) usage.push(link(routeFor(d),esc(nameOf(d)),'book'));
  dialog('Afbeelding',`<img class="large-photo" ${photoSource(name)} alt="">`+hint(usage.length?'Gebruikt in':'Nog niet in gebruik')+usage.join('')+
    (!usage.length&&data.uploads.includes(name)?btn('unlist:'+name,'Foto verwijderen','trash','plain danger'):''));
}
function queuedPhotos() {
  return snapshot.assets.filter(a=>a.deleting && a.archived && a.bucket==='vp-images' && a.path==='uploads/'+a.id+'.webp');
}
async function finishPhotoDeletes() {
  const queue=queuedPhotos();
  if(!queue.length) return;
  busy=true;
  document.body.inert=true;
  try {
    toast('Foto’s uit de opslag verwijderen…');
    while(queue.length && loggedIn) {
      const batch=queue.splice(0,50);
      const {deleted}=await account('media',{mode:'delete',stock:false,ids:batch.map(a=>a.id)});
      if(!loggedIn) return;
      if(!deleted) throw Error('Log opnieuw in om het verwijderen af te ronden.');
      for(const file of batch) if(deleted.includes(file.id)) {
        forgetImage(file.name);
        snapshot.assets=snapshot.assets.filter(a=>a.id!==file.id);
      }
    }
    if(current()==='media') render();
    if(queuedPhotos().length) throw Error('De verwijdering is nog niet bevestigd. Ververs Media en probeer het opnieuw.');
    toast('Definitief verwijderd uit de bibliotheek en opslag.');
  } catch(error) {
    if(loggedIn) toast(error.message,true);
  } finally {busy=false;document.body.inert=false;}
}
async function deletePhoto(name) {
  const file=snapshot.assets.find(a=>a.name===name && !a.archived && a.path==='uploads/'+a.id+'.webp');
  if(!file || !data.uploads.includes(name)) return;
  busy=true;
  document.body.inert=true;
  try {
    const next=await request('delete_image',{version:snapshot.version,id:file.id});
    if(!loggedIn) return;
    const result=next.assets.find(a=>a.id===file.id);
    if(result && (!result.deleting || !result.archived)) throw Error('De foto is niet vrijgegeven voor verwijdering.');
    // This command only changes media. Preserve unsaved fields and any expanded articles.
    snapshot.version=next.version;
    snapshot.assets=next.assets;
    for(const work of [data,live.work]) work.uploads=work.uploads.filter(n=>n!==name);
    forgetImage(name);
    render();
    if(result) await finishPhotoDeletes();
    else toast('De foto is verwijderd.');
  } catch(error) {
    $('#modal')?.close();
    failure(error);
  } finally {busy=false;document.body.inert=false;}
}
async function uploadImage(input) {
  const file=input.files[0];
  input.value='';
  if(!file || busy || pending()) return;
  const control=input.closest('.upload-control');
  const label=control.querySelector('span'),error=control.querySelector('.upload-error');
  const target=picker;
  busy=true;
  input.disabled=true;
  error.textContent='';
  label.textContent='Foto verwerken…';
  try {
    const photo=await prepareImage(file);
    const id=crypto.randomUUID(),name='item-'+id+'.webp';
    label.textContent='Uploaden…';
    const response=await account('media',{mode:'upload',stock:false,id,...photo});
    if(!response.uploaded || !loggedIn) throw Error('De foto is niet opgeslagen. Log opnieuw in.');
    rememberImage(name,photo.image);
    snapshot.assets.unshift({name,id,bucket:'vp-images',path:'uploads/'+id+'.webp'});
    live.work.uploads.unshift(name);
    data.uploads.unshift(name);
    if(target && picker===target && input.isConnected && $('#modal').open) {
      set(data,target,name);
      mark();
      picker='';
    }
    if(input.isConnected) render();
    toast('Afbeelding toegevoegd');
  } catch(e) {
    if(input.isConnected) error.textContent=e.message;
    else if(loggedIn) toast(e.message,true);
  } finally {
    input.disabled=false;
    label.textContent='Afbeelding uploaden';
    busy=false;
  }
}
async function exportData(){
  await loadArticles(data.docs.filter(d=>d.compact).map(d=>d.id));
  for(const name of data.uploads) if(!await loadPhoto(name)) throw Error('Een foto ontbreekt in de export. Probeer het opnieuw.');
  const media=Object.fromEntries(data.uploads.map(name=>[name,imageUrl(name,assets)]));
  const {recipient,...content}=data;
  const blob=new Blob([JSON.stringify({version:2,content,media},null,2)],{type:'application/json'});
  const el=document.createElement('a');
  el.href=URL.createObjectURL(blob); el.download='verzuimproof-inhoud.json';
  el.click(); setTimeout(()=>URL.revokeObjectURL(el.href),5000);
}
const languageNames=['Nederlands','Engels'];
function selectCategory(pair) {
  const doc=data.docs[docIndex()];
  if(doc.category.some((name,i)=>name!==pair[i])) {
    doc.category=[...pair];
    mark();
  }
  $('.category-picker').outerHTML=categoryPicker(data,doc,lang);
  $('#category').focus({preventScroll:true});
}
function editCategory(complete) {
  const options=categoryOptions(data);
  const name=complete?data.docs[docIndex()].category[0]:'';
  dialog(complete?'Engelse naam aanvullen':'Nieuwe categorie',categoryForm(name));
  const form=$('#category-form'),{nl,en}=form.elements;
  const feedback=$('#category-feedback'),submit=form.querySelector('button[type=submit]');
  const action=submit.textContent;
  function review() {
    const result=categoryChoice(options,nl.value,en.value);
    const existing=result.existing;
    for(const input of [nl,en]) input.removeAttribute('aria-invalid');
    feedback.classList.remove('error');
    feedback.textContent=existing?'Deze categorie bestaat al. Gebruik ‘'+existing[0]+'’ met de Engelse naam ‘'+existing[1]+'’.':'';
    en.closest('label').hidden=!!existing;
    en.disabled=!!existing;
    submit.textContent=existing?'Bestaande kiezen':action;
    return result;
  }
  form.addEventListener('input',review);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const result=review();
    if(result.error) {
      feedback.classList.add('error');
      feedback.textContent=result.error;
      const field=form.elements[result.field];
      field.setAttribute('aria-invalid','true');
      field.focus();
      return;
    }
    $('#modal').close();
    selectCategory(result.existing||result.pair);
  });
  (complete?en:nl).focus();
}
function focusCategory() {
  $('#modal')?.close();
  const select=$('#category');
  const missing=!select.value;
  $('#category-error').textContent=missing?'Kies een bestaande categorie of voeg een nieuwe toe.':
    'Vul de Engelse naam aan of kies een andere categorie.';
  select.setAttribute('aria-invalid','true');
  // The save handler releases the inert editor in its finally block.
  queueMicrotask(()=>{
    const target=missing?select:$('[data-cmd="category-complete"]')||select;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
  });
}
function showPublicationGaps(gaps,single,action) {
  const count=gaps.length;
  const category=gaps.some(g=>g.field.startsWith('category.'));
  if(category && count===1) return focusCategory();
  const language=gaps.every(g=>g.lang===gaps[0].lang)?languageNames[gaps[0].lang]+'e ':'';
  const rows=gaps.map(g=>{
    const sample=g.source.length>85?g.source.slice(0,82)+'…':g.source;
    return `<button type="button" class="gap-link"><span><strong>${g.label}</strong>
      ${sample?'<small>'+esc(sample)+'</small>':''}</span><b>${g.choice?'Categorie kiezen':languageNames[g.lang]+' invullen'}</b>${icon('right',16)}</button>`;
  }).join('');
  dialog(category?'Nog '+count+' velden invullen':'Nog '+count+' '+language+(count===1?'tekst nodig':'teksten nodig'),
    hint((single?'':'Nederlands en Engels gaan samen online. ')+'Kies een veld om het in te vullen. Daarna kun je opnieuw '+action+'.')+
    '<div class="gap-list">'+rows+'</div>');
  const modal=$('#modal');
  modal.scrollTop=0;
  modal.querySelectorAll('.gap-link').forEach((button,index)=>{
    button.addEventListener('click',()=>openGap(gaps,index));
  });
}
function openGap(gaps,index) {
  const gap=gaps[index];
  if(gap.field.startsWith('category.')) return focusCategory();
  const prefix='docs.'+docIndex()+'.';
  $('#modal')?.close();
  const block=gap.field.match(/^body\.(\d+)\.text\./);
  if(block) blockLanguages.set(data.docs[docIndex()].body[block[1]],gap.lang);
  else lang=gap.lang;
  const language=gap.lang;
  render();
  const field=$('[data-field="'+prefix+gap.field+'"]');
  const label=field.closest('.field');
  const group=document.createElement('div');
  group.className='gap-editor';
  group.dataset.language=language;
  label.replaceWith(group);
  group.append(label);
  const remaining=gaps.filter(g=>g!==gap&&!get(data,prefix+g.field).trim());
  const reference=gap.source?'<p lang="'+(language?'nl':'en')+'"><b>'+languageNames[1-language]+'</b> '+esc(gap.source)+'</p>':'';
  label.insertAdjacentHTML('beforebegin',`<div class="gap-help" id="translation-help">
    <strong>${gap.label} · ${languageNames[language]} invullen</strong>${reference}</div>`);
  field.setAttribute('aria-label',gap.label+' · '+languageNames[language]);
  field.lang=language?'en':'nl';
  describeGap(field);
  if(remaining.length) {
    const next=document.createElement('button');
    next.type='button';
    next.className='button plain gap-next';
    next.textContent='Volgend veld · '+remaining[0].label+' ('+languageNames[remaining[0].lang]+')';
    next.addEventListener('click',()=>openGap(gaps,gaps.indexOf(remaining[0])));
    label.after(next);
  }
  field.focus({preventScroll:true});
  field.scrollIntoView({block:'center'});
}
function describeGap(field) {
  field.setAttribute('aria-describedby','translation-help');
  const validate=()=>field.setAttribute('aria-invalid',String(!field.value.trim()));
  validate();
  field.addEventListener('input',validate);
}
function correction(path,message,selector) {
  if(path!==editorRoute()) return dialog('Controleer de inhoud',hint(message)+link(path,'Open de editor','arrow','primary'));
  const target=selector && $(selector);
  dialog('Controleer de inhoud',hint(message)+
    (target?btn('close','Bekijk de blokken','arrow','primary'):btn('close','Verder bewerken','','primary')));
  if(target) $('#modal .primary').addEventListener('click',()=>{
    $('#modal').close();
    target.tabIndex=-1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  });
}
function check(id,work=data) {
  const index=usage(work);
  for(const item of work.ctas) {
    const uses=index.get(item.id);
    if (!uses.some(s=>!s.ref.hidden)) continue;
    const message=ctaError(item,uses);
    if(message) {
      dialog('Controleer de CTA',hint(item.name+' · '+message)+btn('cta-edit:'+item.id,'CTA bewerken','edit','primary'));
      return false;
    }
  }
  const error=validate(resolveCtas(work),id);
  if (!error) return true;
  correction(error[0],error[1]);
  return false;
}
function preview(maintenance=false) {
  const doc=data.docs[docIndex()];
  if(doc?.compact) return toast('De tekst wordt nog opgehaald.');
  if (!check(doc?.id)) return;
  const key=crypto.randomUUID();
  const channel=new BroadcastChannel('vp-preview-'+key);
  channel.onmessage=async event=>{
    if(!loggedIn) return;
    if(event.data?.type==='photo' && data.uploads.includes(event.data.name)) {
      const {name}=event.data;
      const image=await loadPhoto(name).catch(()=>null);
      if(loggedIn) channel.postMessage({type:'image',name,image});
      return;
    }
    if(event.data?.type!=='ready') return;
    const target=data.docs.find(d=>d.slug===event.data.slug && d.compact);
    if(target) try {await loadArticles([target.id]);} catch(e) {failure(e);return;}
    if(loggedIn) {
      const {recipient,...work}=data;
      channel.postMessage({work,selected:doc?.id,measurementId:snapshot.analytics?.measurementId});
    }
  };
  setTimeout(()=>channel.close(),30*60*1000);
  const url=new URL('/',location.href);
  url.searchParams.set('voorbeeld',key);
  url.searchParams.set('lang',lang?'en':'nl');
  const id=selected();
  if (maintenance) url.searchParams.set('venster','onderhoud');
  else if (doc) url.searchParams.set('pagina',doc.slug);
  else if (id==='archive') url.searchParams.set('pagina','overzicht');
  else if (editorRoute()==='contact/bedrijf') url.searchParams.set('venster','bedrijf');
  else if (['privacy','crov','cookies'].includes(id)||current()==='contact'||serviceIndex()>=0) url.searchParams.set('venster',current()==='contact'?'contact':id);
  else if (['artikelen','diensten','werkwijze','vragen','trainingen'].includes(id)) url.hash=id;
  else if (['vragen','diensten'].includes(current())) url.hash=current();
  const option=locationParts()[2];
  if (data.services[serviceIndex()]?.plans.some(plan=>plan.id===option)) url.searchParams.set('optie',option);
  window.open(url.href,'_blank','noopener');
}
function newPlan(service) {
  const id=uid();
  const number=service.plans.length+1;
  const name=['Pakket '+number,'Plan '+number];
  const plan={id,name,tab:[...name],price:'0',period:service.plans[0]?.period||'once',vat:service.plans[0]?.vat||'excluded',unit:[...service.unit],description:['',''],points:[],
    action:{target:'contact:'+id,label:['Bespreek dit pakket','Discuss this plan']}};
  data.topics[id]=[0,1].map(language=>planSubject(service,plan,language));
  service.plans.push(plan);
  return id;
}
function newService(comparison) {
  const service=structuredClone(base.services.find(s=>s.id==='samenwerking'));
  service.name=['Nieuwe dienst','New service'];
  service.description=['','']; service.points=[];
  service.id=uid();
  service.action={label:['Meer informatie','Learn more'],target:'info:'+service.id};
  service.detail.description=['','']; service.detail.points=[];
  service.detail.action={label:['Stel je vraag','Ask a question'],target:'contact:'+service.id};
  if (comparison) {
    service.detail=null;
    service.note=['',''];
    service.unit=['excl. btw','excl. VAT'];
    newPlan(service);
    newPlan(service);
  }
  data.topics[service.id]=[...service.name];
  data.services.push(service);
  withLibrary(data);
  mark();
  navigate('diensten/'+service.id);
}
function closeInsert(restoreFocus=false) {
  const button=$('.block-plus[aria-expanded=true]');
  if (!button) return;
  button.setAttribute('aria-expanded','false');
  document.getElementById(button.getAttribute('aria-controls')).hidden=true;
  if (restoreFocus) button.focus({preventScroll:true});
}
function toggleInsert(button) {
  const open=button.getAttribute('aria-expanded')!=='true';
  closeInsert();
  if (!open) return;
  button.setAttribute('aria-expanded','true');
  const menu=document.getElementById(button.getAttribute('aria-controls'));
  menu.hidden=false;
  menu.scrollIntoView({block:'nearest'});
}
function switchBlockLanguage(index,language) {
  const final=index==='contact';
  const path='docs.'+docIndex()+'.'+(final?'contact':'body.'+index);
  const block=get(data,path);
  if(blockLanguage(block)===language) return;
  const root=$(final?'#part-final':'#block-'+index);
  const control=root.querySelector('.langs');
  const top=control.getBoundingClientRect().top;
  blockLanguages.set(block,language);
  for(const [i,button] of [...control.querySelectorAll('button')].entries())
    button.setAttribute('aria-pressed',String(i===language));
  // Only replace the edited field or CTA. The surrounding document stays put.
  const editor=root.querySelector('.field,.cta-slot');
  editor.outerHTML=editors(data,lang,blockLanguage).blockField(path,block);
  const input=root.querySelector('[data-field]');
  const guide=root.querySelector('.gap-editor');
  if(guide) {
    const help=guide.querySelector('.gap-help');
    help.hidden=Number(guide.dataset.language)!==language;
    if(!help.hidden) {
      describeGap(input);
      const source=help.querySelector('p');
      if(source) source.lastChild.textContent=' '+block.text[1-language];
    }
  }
  if(input && pending()) input.disabled=true;
  else if(block.text) input.focus({preventScroll:true});
  const shift=control.getBoundingClientRect().top-top;
  if(shift) window.scrollBy(0,shift);
}
function reorder(from,gap) {
  if(busy||pending()) return;
  const faq=current()==='vragen',home=editorRoute()==='paginas/home';
  const list=home?data.order:faq?data.faq:data.docs[docIndex()].body;
  const to=moveBlock(list,from,gap);
  if (to<0) return;
  mark();
  render();
  const grip=$('.block-grip[data-index="'+to+'"]');
  grip.scrollIntoView({block:'nearest'});
  grip.focus({preventScroll:true});
  toast((home?'Sectie':faq?'Vraag':'Blok')+' verplaatst naar plek '+(to+1)+' van '+list.length);
}
const cancelDrag=enableBlockDrag(reorder);

function addItem(path,type,position) {
  const factory={
    p:{type,text:['','']},h2:{type,text:['','']},blockquote:{type,text:['','']},
    source:['','',''],point:['',''],
    faq:{id:uid(),question:['',''],answer:['',''],source:['','',''],action:slotFor(null)}
  };
  const list=get(data,path);
  const index=insertAt(list,factory[type],position);
  mark();
  render();
  if (type==='faq') $$('details').at(-1).open=true;
  const input=$('[data-field^="'+path+'.'+index+'."]');
  input?.scrollIntoView({block:'center'});
  input?.focus({preventScroll:true});
}
function references(target) {
  const index=usage(data);
  return data.ctas.filter(item=>item.target===target).flatMap(item=>{
    const uses=index.get(item.id);
    return uses.length?uses:[{place:item.name,path:'ctas.'+item.id}];
  });
}
let ctaState=null;
function filterCtas(root,kind) {
  const list=root.querySelector('.cta-list');
  if (!list) return;
  const query=list.querySelector('[data-cta-query]').value.trim().toLowerCase();
  let matched=0;
  for (const row of list.querySelectorAll('[data-cta-search]')) {
    const visible=kind==='all'||kind===row.dataset.kind||(kind==='free'&&row.dataset.uses==='0');
    row.hidden=!visible||!row.dataset.ctaSearch.toLowerCase().includes(query);
    if(!row.hidden) matched++;
  }
  for(const tab of list.querySelectorAll('[data-cmd^="cta-filter:"]')) {
    const active=tab.dataset.cmd==='cta-filter:'+kind;
    tab.classList.toggle('active',active);
    tab.setAttribute('aria-pressed',String(active));
  }
  list.querySelector('.cta-empty').hidden=matched>0;
}
function chooseCta(path,position) {
  const slot=placements(data).find(s=>s.path===path);
  ctaState={path,slot,position,filter:'all'};
  dialog('CTA kiezen',ctaRows(data,lang,'all',ctaState),true);
  $('#modal [data-cta-query]').focus({preventScroll:true});
}
function showCtaForm() {
  const el=$('#modal');
  const top=el.scrollTop;
  dialog(ctaState.editing?'CTA bewerken':'Nieuwe CTA',ctaForm(data,ctaState),true);
  el.scrollTop=top;
}
function editCta(path,item,copy=false,position,language=lang) {
  const editing=!!item&&!copy;
  const slot=placements(data).find(s=>s.path===path);
  const uses=editing?usage(data).get(item.id):[];
  const draft=item?structuredClone(item):{
    id:uid(),name:'',type:slot?.buttonOnly?'link':'cta',phone:!slot?.heroCard,
    label:['',''],question:['',''],explanation:['',''],target:'',url:''
  };
  if (copy) {
    draft.question??=['',''];
    draft.explanation??=['',''];
    draft.phone??=true;
    draft.name+=' (kopie)';
    draft.id=uid();
  }
  const newTopic=uid();
  const subjects={...structuredClone(data.topics),[newTopic]:['','']};
  ctaState={draft,path,slot,position,editing,uses,lang:item?language:0,newTopic,subjects};
  showCtaForm();
  $('#modal').scrollTop=0;
}
function finishCta(message,path,id) {
  ctaState=null;
  mark();
  if (current()==='ctas' && id) {
    filter='all';
    $('[data-cta-query]').value='';
  }
  render();
  const target=path?$('[data-slot="'+path+'"]'):id?$('#cta-'+id):null;
  if(target) {
    target.scrollIntoView({block:'nearest'});
    target.querySelector('button')?.focus({preventScroll:true});
  }
  toast(message);
}
function submitCta() {
  const {draft,editing,path,uses}=ctaState;
  const subject=subjectChange(data,ctaState);
  const error=ctaError(draft,uses)||subject.error;
  if (error) {
    if(ctaState.lang===1 && error.includes('Nederlandse')) {
      ctaState.lang=0;
      showCtaForm();
    }
    $('.cta-error').textContent=error;
    if(error===subject.error) $('#cta-subject input')?.focus();
    return;
  }
  const item={...draft,name:draft.name.trim()||(draft.type==='cta'?draft.question[0]:draft.label[0]).trim()};
  if(item.target!=='external') delete item.url;
  if(item.type==='link') {
    delete item.question;delete item.explanation;delete item.phone;
  }
  // Match the English fallback advertised by the CTA editor when creating a button.
  for(const field of ['label','question','explanation']) {
    if(item[field] && !item[field][1].trim()) item[field]=[item[field][0],item[field][0]];
  }
  const local=structuredClone(data);
  if(subject.key) local.topics[subject.key]=subject.text;
  blockLanguages.transfer(data.docs[docIndex()],local.docs[docIndex()]);
  const target=connect(local,path,item,ctaState.position);
  if(editing) local.ctas[local.ctas.findIndex(entry=>entry.id===item.id)]=item;
  else local.ctas.push(item);
  return saveItem('ctas/'+item.id,'save',{local,subjectKey:subject.key,message:editing?'CTA opgeslagen op alle gekoppelde plekken':
    path?'CTA opgeslagen · Sla dit onderdeel op om de koppeling te bewaren':'CTA opgeslagen in de bibliotheek'}).then(ok=>{
      if(!ok) return;
      const element=target?$('[data-slot="'+target+'"]'):$('#cta-'+item.id);
      element?.scrollIntoView({block:'nearest'});
      element?.querySelector('button')?.focus({preventScroll:true});
    });
}
function ctaCommand(cmd,arg,option) {
  if (cmd==='cta-choose') return chooseCta(arg,option);
  if (cmd==='cta-new') return editCta(arg,null,false,option);
  if (cmd==='cta-clear') return finishCta('Losgekoppeld. De CTA blijft in de bibliotheek.',connect(data,arg,null));
  if (cmd==='cta-filter') {
    if ($('#modal').open) {
      ctaState.filter=arg;
      filterCtas($('#modal'),arg);
    } else {
      filter=arg;
      filterCtas($('.canvas'),arg);
    }
    return;
  }
  if (cmd==='cta-type'||cmd==='cta-lang') {
    if(cmd==='cta-type') ctaState.draft.type=arg;
    else ctaState.lang=Number(arg);
    return showCtaForm();
  }
  const item=data.ctas.find(c=>c.id===arg);
  if (!item) throw Error('De CTA is niet meer beschikbaar.');
  if (cmd==='cta-pick') return finishCta('CTA gekoppeld',connect(data,ctaState.path,item,ctaState.position));
  if (cmd==='cta-edit'||cmd==='cta-copy') return editCta('',item,cmd==='cta-copy',undefined,option);
  const uses=usage(data).get(item.id);
  if (cmd==='cta-uses') return dialog(item.name,usesList(uses)+btn('cta-edit:'+item.id,'CTA bewerken','edit','soft'));
  if (uses.length) return dialog('Deze CTA is nog gekoppeld',
    hint('Vervang of verwijder de CTA eerst op de volgende plekken. Ook verborgen koppelingen tellen mee.')+usesList(uses));
  if (cmd==='cta-delete') return confirmAction('cta-erase:'+item.id,'CTA verwijderen?',item.name,'Verwijderen');
  if (cmd==='cta-erase') {
    return saveItem('ctas/'+item.id,'save',{local:{...data,ctas:data.ctas.filter(c=>c.id!==item.id)},message:'CTA verwijderd'});
  }
}
function updateCta(el,value) {
  set(ctaState,el.dataset.field,value);
  if(el.dataset.field==='draft.target') {
    $('#modal .external').hidden=value!=='external';
    $('#cta-subject').innerHTML=subjectField(data,ctaState);
  }
  $('#cta-example').innerHTML=ctaPreview(data,ctaState);
  $('.cta-error').textContent='';
}


async function copyContactKey() {
  try {
    const key=request('contact_key').then(result=>{
      if(!result?.key || !loggedIn) throw Error();
      return result.key;
    });
    if(window.ClipboardItem && navigator.clipboard?.write) {
      const text=key.then(value=>new Blob([value],{type:'text/plain'}));
      await navigator.clipboard.write([new ClipboardItem({'text/plain':text})]);
    } else {
      const value=await key;
      await navigator.clipboard.writeText(value);
    }
    toast('Koppelsleutel gekopieerd. Plak deze als VP_CONTACT_KEY in Vercel.');
  } catch {toast('Kopiëren mislukt. Controleer of je browser toegang tot het klembord toestaat.',true);}
}
async function testMail() {
  const button=$('[data-cmd="test-mail"]'),feedback=$('#test-mail-status');
  if(!button || button.disabled || !mailConfigured || !live.work.recipient) return;
  if(data.recipient!==live.work.recipient) return toast('Sla het gewijzigde adres eerst op.',true);
  button.disabled=true;
  feedback.textContent='Testmail versturen…';
  try {
    const result=await account('test-mail',{expected:live.work.recipient});
    if(!result.authenticated || !result.sent) throw Error('Log opnieuw in om een testmail te versturen.');
    feedback.textContent='STRATO heeft de testmail geaccepteerd. Controleer je inbox en spammap.';
  } catch(error) {
    feedback.textContent=error.message;
  } finally {button.disabled=data.recipient!==live.work.recipient;}
}
function execute(command) {
  if(busy) return;
  const [cmd,arg,num,position]=command.split(':');
  if(cmd==='test-mail') return testMail();
  if(cmd==='contact-key') return copyContactKey();
  if(cmd==='disconnect-analytics') return dialog('Google Analytics ontkoppelen?',
    hint('De tag-ID wordt verwijderd. Bij het volgende paginabezoek laden we de tag niet meer. Bestaande rapporten blijven in Google Analytics.')+
    '<div class="inline">'+btn('close','Annuleren')+btn('confirm-disconnect','Ontkoppelen','','danger solid')+'</div>');
  if(cmd==='confirm-disconnect') {$('#modal').close();return saveAnalytics('');}
  if(cmd==='save' && $('#analytics-form')) return $('#analytics-form').requestSubmit();
  if(cmd==='maintenance') return confirmMaintenance();
  if(cmd==='apply-maintenance') return changeMaintenance(Number(arg));
  if(pending() && !['menu','lang','block-lang','preview','cancel-job','unschedule','close','leave','logout','refresh','export','filter','scroll'].includes(cmd))
    return dialog('Publicatie ingepland',hint('Annuleer eerst de planning om deze versie te bewerken.')+link('publicatie','Bekijk planning','arrow','primary'));
  if (cmd.startsWith('cta-')) return ctaCommand(cmd,arg,num===undefined?undefined:Number(num));
  if(cmd==='category-new'||cmd==='category-complete') return editCategory(cmd==='category-complete');
  if (cmd==='menu') {
    const open=document.body.classList.toggle('drawer');
    $('.workspace').inert=open;
    $(open?'.logo-row button':'.crumbs button').focus();
    return;
  }
  if (cmd==='logout') {
    if(signOut) return;
    if (dirty || analyticsDraft!==null) return confirmAction('leave','Uitloggen?','Niet-opgeslagen wijzigingen gaan verloren.','Uitloggen');
    return execute('leave');
  }
  if (cmd==='leave') {
    clearInterval(sessionCheck);
    signOut=true;
    clearImages();
    account('logout').then(()=>{ window.location.replace('/admin/'); })
      .catch(()=>{signOut=false;login('Uitloggen kon niet worden bevestigd. Probeer het opnieuw.');});
    loggedIn=false;
    dirty=false;
    analyticsDraft=null;
    document.body.className='';
    history.replaceState(null,'',location.pathname+location.search);
    document.body.replaceChildren(); return;
  }
  if (cmd==='close') {ctaState=null;picker=''; $('#modal').close(); return;}
  if (cmd==='lang') {lang=Number(arg);blockLanguages.clear();render();return;}
  if (cmd==='block-lang') return switchBlockLanguage(arg,Number(num));
  if(cmd==='list-prev'||cmd==='list-next') {listPage=Math.max(1,listPage+(cmd==='list-next'?1:-1));searchRows();$('.search input')?.focus();return;}
  if (cmd==='filter') {listPage=1;filter=arg;render();return;}
  if (cmd==='preview') return preview();
  if (cmd==='preview-maintenance') return preview(true);
  if (cmd==='export') return exportData().catch(failure);
  if (cmd==='template') {
    const doc=data.docs[docIndex()];
    if (doc.body.length!==1 || doc.body[0].text?.some(t=>t.trim())) return toast('Je hebt al inhoud. Gebruik het plusje tussen de blokken om iets toe te voegen.');
    const text=()=>({type:'p',text:['','']});
    const h=(nl,en)=>({type:'h2',text:[nl,en]});
    doc.body=arg==='guide' ? [
      text(),h('Waar begin je?','Where do you start?'),text(),
      templateCta(data,'guide'),
      h('Wat is de volgende stap?','What is the next step?'),text()
    ]:[
      h('De situatie','The situation'),text(),{type:'blockquote',text:['','']},
      h('Zo pak je het aan','How to approach it'),text(),
      templateCta(data,'case'),
      h('Wat levert het op?','What is the outcome?'),text()
    ];
    mark();render();return;
  }
  if (cmd==='scroll') return $('#part-'+arg).scrollIntoView({block:'start'});
  if(cmd==='restore') return dialog('Vorige publicatie terughalen?',
    hint('De vorige versie wordt als concept klaargezet. Controleer het voorbeeld en de verschillen voordat je publiceert.')+
    btn('prepare-restore','Als concept klaarzetten','','primary'));
  if(cmd==='prepare-restore') return persist('restore');
  if(cmd==='refresh') return persist('read');
  if(cmd==='save') return canSave()?saveItem():undefined;
  if(cmd==='publish-item') return saveItem(editorRoute(),'publish');
  if(cmd==='offline') return confirmAction('confirm-offline','Offline halen?',
    'Dit onderdeel verdwijnt direct van de website. Je tekst blijft bewaard als concept.','Offline halen');
  if(cmd==='confirm-offline') return saveItem(editorRoute(),'offline');
  if(cmd==='plan-item') return dialog('Publicatie inplannen',
    `<label class="field"><span>Datum en tijd op dit apparaat</span><input type="datetime-local" id="due" required></label>`+
    hint('Alleen dit onderdeel wordt ingepland. Tot die tijd kun je de planning bij Versies annuleren om verder te werken.')+
    btn('schedule-item','Inplannen','publish','primary'));
  if(cmd==='schedule-item') {
    const time=Date.parse($('#due').value);
    if(!(time>Date.now())) throw Error('Kies een datum en tijd in de toekomst.');
    return saveItem(editorRoute(),'publish',{due:new Date(time).toISOString()});
  }
  if(cmd==='import') return persist('save');
  if(cmd==='publish') return dialog('Versie publiceren?',hint('Hiermee zet je alle klaargezette wijzigingen online. Nieuwe pagina’s en artikelen met de status Concept blijven privé.')+
    `<div class="inline">${btn('close','Annuleren')}${btn('confirm-publish','Publiceren','publish','primary')}</div>`);
  if(cmd==='confirm-publish') return persist('publish',{request:crypto.randomUUID()});
  if(cmd==='cancel-job') return confirmAction('unschedule','Planning annuleren?','De geplande inhoud komt terug als bewerkbaar concept.','Planning annuleren');
  if(cmd==='unschedule') return persist('cancel',{id:pending().id});
  if(cmd==='legacy') {
    const row=legacyVersions().find(r=>r.key===arg);
    if(!row?.work) throw Error('De lokale versie kon niet worden geopend.');
    if(snapshot.items.some(i=>i.live?.compact)) return loadArticles(live.work.docs.filter(d=>d.compact).map(d=>d.id)).then(()=>execute(command)).catch(failure);
    return dialog(row.title,hint('Verschillen met de publicatie in Supabase')+
      (row.differences.map(c=>hint(c.label+' · '+c.detail)).join('')||hint('Geen verschillen gevonden.'))+
      hint('Bij het openen vervang je de niet-opgeslagen wijzigingen op dit scherm. De versie in de browser blijft bewaard.')+
      btn('open-legacy:'+arg,'Openen als concept','edit','primary'));
  }
  if(cmd==='open-legacy') {
    const row=legacyVersions().find(r=>r.key===arg);
    data=row.work;
    legacyOpen=true;
    mark();render();return;
  }
  if(cmd==='revert') return confirmAction('undo','Alle wijzigingen terugdraaien?','Je gaat terug naar de laatst gepubliceerde inhoud. Ook nieuw aangemaakte concepten vervallen.','Terugdraaien');
  if(cmd==='undo') return persist('discard');
  if(cmd==='duplicate') {
    if(data.docs[arg].compact) {
      const source=data.docs[arg].id;
      return loadArticles([source]).then(()=>execute('duplicate:'+data.docs.findIndex(d=>d.id===source))).catch(failure);
    }
    const copy=duplicateDocument(data.docs[arg],data.docs);
    return saveItem(routeFor(copy),'save',{local:{...data,docs:[copy,...data.docs]},
      copyKey:copy.kind+'.'+copy.id,message:'Kopie opgeslagen als privéconcept'});
  }
  if(cmd==='new') {
    const d=createDocument(arg);
    d.contact=slotFor(null);
    data.docs.unshift(d);
    mark();
    lang=0; navigate(routeFor(d)); return;
  }
  if (cmd==='service') return dialog('Nieuwe dienst',hint('Kies de indeling voor het dienstvenster.')+
    btn('create:single','Enkele dienst','page')+btn('create:plans','Pakketten vergelijken','layers'));
  if (cmd==='create') return newService(arg==='plans');
  if (cmd==='plan') {
    const s=data.services[arg];
    const id=newPlan(s);
    withLibrary(data);
    mark();
    navigate('diensten/'+s.id+'/'+id); return;
  }
  if (cmd==='deletePlan'||cmd==='erasePlan') {
    const s=data.services[arg],plan=s.plans[num];
    if (s.plans.length<2) return;
    const used=references('info:'+plan.id);
    if (used.length) return dialog('Nog in gebruik',hint('Wijzig eerst de CTA bij '+used[0].place+'.')+link('ctas','Bekijk CTA’s','pointer'));
    if (cmd==='deletePlan') return confirmAction('erasePlan:'+arg+':'+num,'Pakket verwijderen?',plan.name[0],'Verwijderen');
    s.plans.splice(Number(num),1);
    if (plan.id.startsWith('item-')&&!references('contact:'+plan.id).length) delete data.topics[plan.id];
    mark();
    navigate('diensten/'+s.id);return;
  }
  if (cmd==='delete'||cmd==='deleteService') {
    const doc=cmd==='delete';
    const item=doc?data.docs[arg]:data.services[arg];
    const used=references((doc?'doc:':'info:')+item.id).filter(r=>r.path.split('.').slice(0,2).join('.')!==(doc?'docs.':'services.')+arg);
    if(!doc) for(const plan of item.plans) used.push(...references('info:'+plan.id));
    if (used.length) return dialog('Nog in gebruik',hint('Wijzig eerst de CTA bij '+used[0].place+'.')+link('ctas','Bekijk CTA’s','pointer'));
    const own=data.ctas.filter(c=>c.target===(doc?'doc:':'info:')+item.id);
    const detail=own.length?' De bijbehorende CTA naar dit onderdeel wordt ook verwijderd.':'';
    return confirmAction('erase:'+(doc?'docs':'services')+':'+arg,'Verwijderen?',(doc?nameOf(item):item.name[0])+detail,'Verwijderen');
  }
  if (cmd==='erase') {
    const item=data[arg][num];
    if(arg==='services'&&serviceTypes[item.id]) return;
    const route=arg==='docs'?routeFor(item):'diensten/'+item.id;
    const local=structuredClone(data);
    local[arg].splice(Number(num),1);
    local.ctas=local.ctas.filter(c=>c.target!==(arg==='docs'?'doc:':'info:')+item.id);
    if(arg==='services') {
      for(const {id} of [item,...item.plans]) {
        if(!local.ctas.some(c=>c.target==='contact:'+id)) delete local.topics[id];
      }
    }
    const goTo=route.split('/')[0];
    const key=(arg==='docs'?item.kind:'service')+'.'+item.id;
    if(!snapshot.items.some(row=>row.key===key)) {
      data=local;
      dirty=activeChanges(assemble(snapshot),data).length>0;
      return navigate(goTo);
    }
    return saveItem(route,'save',{local,goTo,message:'Verwijderd'});
  }
  if (cmd==='choose') return mediaPicker(arg);
  if (cmd==='view') return showMedia(arg);
  if(cmd==='unlist') {
    const file=snapshot.assets.find(a=>a.name===arg);
    if(!file || !data.uploads.includes(arg)) return;
    return confirmAction('delete-photo:'+arg,'Foto definitief verwijderen?',
      'De foto verdwijnt uit de mediabibliotheek en uit Supabase. Dit kun je niet ongedaan maken.'+
      (file.history?' Een eerdere versie gebruikt deze foto en kan daarna niet meer volledig worden hersteld.':''),'Definitief verwijderen');
  }
  if(cmd==='delete-photo') return deletePhoto(arg);
  if(cmd==='retry-delete') return finishPhotoDeletes();
  if (cmd==='pick') {
    set(data,picker,arg);
    picker=''; mark();render();return;
  }
  if(cmd==='add') return addItem(arg,num,position===undefined?undefined:Number(position));
  if(cmd==='remove') {
    const linked=get(data,arg)[num].ctaId;
    return confirmAction('removeNow:'+arg+':'+num,linked?'CTA uit de tekst verwijderen?':'Onderdeel verwijderen?',
      linked?'De CTA blijft in de bibliotheek en op alle andere plekken staan.':'Dit onderdeel verdwijnt uit de huidige versie.','Verwijderen');
  }
  if(['up','down','copy','removeNow'].includes(cmd)) {
    const list=get(data,arg),i=Number(num);
    if (cmd==='removeNow') list.splice(i,1);
    else if (cmd==='copy') {
      const clone=structuredClone(list[i]);
      if(arg.endsWith('.body')) blockLanguages.set(clone,blockLanguage(list[i]));
      if(clone.blockId) delete clone.blockId;
      if(arg==='faq') clone.id=uid();
      list.splice(i+1,0,clone);
    }
    else if(arg==='faq'||arg.endsWith('.body')) return reorder(i,cmd==='up'?i-1:i+2);
    else list.splice(i+(cmd==='up'?-1:1),0,list.splice(i,1)[0]);
    mark();render();
  }
}
function problemTarget(key='') {
  const [kind,id]=key.split('.');
  const item=data.docs.find(d=>d.id===id);
  if(['article','page'].includes(kind)&&item) return [nameOf(item),routeFor(item)];
  if(kind==='service') return [data.services.find(s=>s.id===id)?.name[0]||'Dienst','diensten/'+id];
  if(kind==='cta') return [data.ctas.find(c=>c.id===id)?.name||'CTA','ctas'];
  if(kind==='faq') return ['Veelgestelde vragen','vragen'];
  if(kind==='topic'||id==='contact') return ['Contactformulier','contact'];
  if(kind==='site') return ['Contactgegevens','contact'];
  if(kind==='category') return ['Categorieën in de kennisbank','kennisbank'];
  const name={main:'header',services:'diensten',method:'werkwijze',training:'trainingen',
    library:kind==='page'?'archive':'artikelen',faq:'vragen'}[id]||id;
  if(Object.hasOwn(labels,name)) return [labels[name],name==='trainingen'?'diensten/trainingen':'paginas/'+name];
}
function failure(e) {
  const message=e.message||'Dit is niet gelukt.';
  if(loggedIn && ['cms.review_changed','cms.version_conflict'].includes(e.code))
    return dialog('Er is een nieuwere versie',hint(message)+btn('export','Mijn werk exporteren','download','primary')+btn('close','Terug','','soft'));
  const target=loggedIn&&e.key&&problemTarget(e.key);
  if(target) {
    const language={nl:'Nederlands',en:'Engels'}[e.language];
    return correction(target[1],(target[1]===editorRoute()?'':target[0]+' · ')+(language?language+' · ':'')+message,
      e.code==='cms.block_invalid'?(e.language==='end'?'#part-final':'#part-blocks'):null);
  }
  if ($('#modal')?.open) dialog('Controleer de wijziging',hint(message)+btn('close','Sluiten'));
  else toast(message,true);
}
document.addEventListener('submit',async event=>{
  if (event.target.id==='cta-form') {
    event.preventDefault();
    try {submitCta();} catch (error) {failure(error);}
    return;
  }
  if(event.target.id!=='login')return;
  event.preventDefault();
  const form=event.target;
  const {email,password}=form.elements;
  const submit=form.querySelector('button[type=submit]');
  if(submit.disabled) return;
  const message=form.querySelector('.login-error');
  message.hidden=true;
  submit.disabled=true;
  form.setAttribute('aria-busy','true');
  try {
    const result=await account('login',{email:email.value,password:password.value});
    if(result.authenticated) await enter(true);
    else throw Error('Inloggen is niet gelukt.');
  } catch(error) {
    message.textContent=error.message;
    message.hidden=false;
    password.focus();
  } finally {
    submit.disabled=false;
    form.removeAttribute('aria-busy');
  }
});
document.addEventListener('click',event=>{
  if(!loggedIn) return;
  const plus=event.target.closest('.block-plus');
  if (plus) return toggleInsert(plus);
  closeInsert();
  const button=event.target.closest('[data-cmd]');
  if (button) {
    try {execute(button.dataset.cmd);} catch(error){failure(error);}
  }
  const a=event.target.closest('a[href^="#"]');
  if (a) {
    if($('#modal')?.open) $('#modal').close();
    if(document.body.classList.contains('drawer')) execute('menu');
  }
});
function update(event) {
  const el=event.target;
  const path=el.dataset?.field;
  if(!loggedIn||!path) return;
  const value=el.type==='checkbox'?el.checked!==el.hasAttribute('data-invert'):el.value;
  if (el.closest('#cta-form')) return updateCta(el,value);
  if(path==='recipient' && $('[data-cmd="test-mail"]')) {
    const changed=value!==live.work.recipient;
    $('[data-cmd="test-mail"]').disabled=changed;
    $('#test-mail-status').textContent=changed?'Sla het nieuwe adres op voordat je een testmail stuurt.':'';
  }
  if(get(data,path)===value)return;
  if (/^docs\.\d+\.date$/.test(path)) data.docs[docIndex()].time='';
  if (/^docs\.\d+\.title\.0$/.test(path)) {
    const d=data.docs[docIndex()];
    if(!d.slug || (d.status==='draft' && d.slug===slugify(d.title[0]))) {
      d.slug=slugify(value);
      $('[data-field="docs.'+docIndex()+'.slug"]').value=d.slug;
    }
  }
  const serviceTitle=path.match(/^services\.(\d+)\.(?:plans\.(\d+)\.)?(name|tab)\.[01]$/);
  if(serviceTitle) {
    const [,index,planIndex,field]=serviceTitle;
    const service=data.services[index],plan=service.plans[planIndex];
    // Keep automatically generated subjects in sync, preserving manual copy in either language.
    const linked=(plan?[plan]:service.plans).filter(p=>
      data.topics[p.id]?.[lang]===planSubject(service,p,lang));
    if(!plan && data.topics[service.id]?.[lang]===service.name[lang]) {
      data.topics[service.id][lang]=value;
      edited.set('topics.'+service.id,editorRoute());
    }
    if(plan && field==='name' && plan.tab[lang]===plan.name[lang]) {
      plan.tab[lang]=value;
      $('[data-field="'+path.replace('.name.','.tab.')+'"]').value=value;
    }
    set(data,path,value);
    for(const p of linked) {
      data.topics[p.id][lang]=planSubject(service,p,lang);
      edited.set('topics.'+p.id,editorRoute());
    }
    return mark();
  }
  if(path.startsWith('sections.')) edited.set(path,editorRoute());
  if(path.startsWith('topics.')) edited.set(path.split('.').slice(0,2).join('.'),editorRoute());
  set(data,path,value);
  if(/^(business|privacy)\./.test(path)) {
    const group=el.closest('details');
    const fields=[...group.querySelectorAll('textarea')];
    const count=fields.filter(input=>input.value.trim()).length;
    const progress=group.querySelector('.pill');
    progress.textContent=count+' / '+fields.length;
    progress.classList.toggle('quiet',count!==fields.length);
  }
  if(/^faq\.\d+\.question\.[01]$/.test(path)) {
    const i=Number(path.split('.')[1]);
    const question=data.faq[i].question;
    el.closest('details').querySelector('summary span').textContent=(i+1)+'. '+(question[lang]||question[0]||'Nieuwe vraag');
  }
  mark();
}
document.addEventListener('input',event=>{
  if (event.target.hasAttribute('data-cta-query')) {
    const modal=event.target.closest('dialog');
    filterCtas(modal||$('.canvas'),modal?ctaState.filter:filter);
  } else if (event.target.matches('.search input') && !['nieuwsbrief','experts'].includes(current())) {listPage=1;searchRows();} else update(event);
});
document.addEventListener('change',event=>{
  if(loggedIn && event.target.id==='category' && !pending()) {
    const key=event.target.value;
    const pair=key?categoryOptions(data).get(key):['',''];
    if(pair) selectCategory(pair);
    return;
  }
  if (event.target.id==='upload') uploadImage(event.target);
  else update(event);
});
document.addEventListener('keydown',event=>{
  if(!loggedIn)return;
  if(event.key==='Escape') {
    closeInsert(true);
    if(document.body.classList.contains('drawer')) execute('menu');
  }
  if((event.ctrlKey||event.metaKey)&&event.key==='s'){
    event.preventDefault();
    try {if ($('#modal').open && $('#cta-form')) submitCta(); else if(!$('#modal').open) execute('save');} catch(error){failure(error);}
  }
});
window.addEventListener('hashchange',()=>{if(loggedIn){listPage=1;filter='all';picker='';render(true);}});
window.addEventListener('beforeunload',event=>{if(dirty||analyticsDraft!==null){event.preventDefault();event.returnValue=true;}});
window.addEventListener('resize',()=>{
  if (window.innerWidth>1000&&document.body.classList.contains('drawer')) execute('menu');
});
document.addEventListener('close',()=>{picker='';},true);
for(const event of ['pointerdown','keydown','scroll']) document.addEventListener(event,()=>{lastActivity=Date.now();},{passive:true});
window.addEventListener('pageshow',event=>{ if(event.persisted) verifySession(); });
document.addEventListener('visibilitychange',()=>{
  if(loggedIn && !document.hidden && Date.now()-lastVerified>=sessionInterval) verifySession();
});
verifySession();
