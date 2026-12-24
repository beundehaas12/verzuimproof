import {assemble,changesFor} from './workspace.js';
import {layout} from './convert.js';
import {categoryKey} from './categories.js';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const find=(list,id)=>list.find(row=>row.id===id);

// Start from the server version, not the whole tab. Two editors can share a
// database record (e.g. desktop and mobile labels, or phone and language).
export function itemWork(snapshot,local,route,edited=new Map(),subjectKey) {
  const view=assemble(snapshot);
  const [area,id]=route.split('/');
  const document=['kennisbank','paginas'].includes(area) && (find(local.docs,id)||find(view.docs,id));
  const take=(...keys)=>{for(const key of keys) view[key]=local[key];};
  const owned=path=>!edited.has(path)||edited.get(path)===route;
  function replace(key) {
    const row=find(local[key],id),index=view[key].findIndex(x=>x.id===id);
    if(index>=0) view[key].splice(index,1,...(row?[row]:[]));
    else if(row) view[key].push(row);
    return row;
  }
  function section(name) {
    const fields=local.sections[name];
    if(!fields) throw Error('Open eerst het onderdeel dat je wilt opslaan.');
    const original=view.sections[name];
    const texts=fields.texts.map((pair,i)=>pair.map((text,l)=>
      owned('sections.'+name+'.texts.'+i+'.'+l)?text:original.texts[i][l]));
    view.sections[name]={...fields,texts,visible:owned('sections.'+name+'.visible')?fields.visible:original.visible};
  }
  if(document) {
    if(!replace('docs')) view.ctas=view.ctas.filter(c=>c.target!=='doc:'+id);
  } else if(area==='paginas' && id==='home') {
    take('order');
    section('meta');
    for(const name of view.order) if(owned('sections.'+name+'.visible'))
      view.sections[name].visible=local.sections[name].visible;
  } else if(area==='paginas' && id==='archive') take('archive');
  else if(area==='paginas'||route==='diensten/trainingen') {
    section(id);
    if(id==='privacy') take('privacy');
  }
  else if(area==='diensten' && id) {
    const previous=find(view.services,id);
    const service=replace('services');
    const parts=s=>s?[s,...s.plans]:[];
    for(const row of [...parts(previous),...parts(service)]) {
      if(local.topics[row.id]) {
        if(!view.topics[row.id] || owned('topics.'+row.id)) view.topics[row.id]=local.topics[row.id];
      } else delete view.topics[row.id];
    }
    if(!service) view.ctas=view.ctas.filter(c=>c.target!=='info:'+id);
  } else if(route==='diensten') {
    const positions=new Map(local.services.map((item,i)=>[item.id,i]));
    view.services.sort((a,b)=>positions.get(a.id)-positions.get(b.id));
  } else if(area==='ctas' && id) {
    const cta=replace('ctas');
    if(cta?.target.startsWith('contact:')) {
      const key=cta.target.slice(8);
      // Include only an explicitly edited subject or one needed by a new CTA.
      if(local.topics[key] && (key===subjectKey || !view.topics[key])) view.topics[key]=local.topics[key];
    }
  } else if(route==='vragen') take('faq');
  else if(route==='media') take('uploads');
  else if(route==='contact/bedrijf') take('company','business');
  else if(route==='contact') {
    take('phone','email','errors','responses');
    if(snapshot.delivery) take('recipient');
    section('contact');
    for(const key of Object.keys(view.topics))
      if(owned('topics.'+key) && local.topics[key]) view.topics[key]=local.topics[key];
  } else if(route==='talen') take('single','language');
  else throw Error('Open eerst het onderdeel dat je wilt opslaan.');

  // The translations screen also edits individual text fields of other sections.
  if(route==='talen') for(const [path,owner] of edited) {
    const [group,name,type,index,lang]=path.split('.');
    if(group==='sections'&&type==='texts'&&owner===route)
      view.sections[name].texts[index][lang]=local.sections[name].texts[index][lang];
  }

  // Include new buttons from a template or new service only when this item uses them.
  const refs=new Set();
  function visit(value) {
    if(!value || typeof value!=='object') return;
    if(value.ctaId) refs.add(value.ctaId);
    else for(const child of Object.values(value)) visit(child);
  }
  for(const key of ['sections','docs','faq','services']) visit(view[key]);
  const existing=new Set(view.ctas.map(item=>item.id));
  for(const item of local.ctas) if(!existing.has(item.id)&&refs.has(item.id)) view.ctas.push(item);
  return structuredClone(view);
}

// A private draft can have a new category and template CTA. Publish those links
// with that document on its first publication, never an unrelated pending draft.
export function itemPlan(snapshot,work,route,action='save') {
  const [area,id]=route.split('/');
  const doc=['kennisbank','paginas'].includes(area)?find(work.docs,id):null;
  if(doc?.compact) throw Error('Wacht tot de artikeltekst is geladen.');
  const draft=doc?.status==='draft' && action==='save';
  const next=structuredClone(work);
  if(doc && action!=='save') find(next.docs,id).status=action==='offline'?'draft':'published';
  const changes=changesFor(snapshot,next);
  const ids=new Set(draft?[]:changes.map(c=>c.id));
  const key=doc?doc.kind+'.'+id:area==='ctas'?'cta.'+id:route==='diensten/trainingen'?'section.training':
    area==='diensten'?(id?'service.'+id:'section.services'):area==='paginas'?(id==='home'?'page.home':
    id==='archive'?'page.library':layout[id]?.[0]):route==='contact/bedrijf'?'site.main':
    {contact:'interface.contact',talen:'site.main',vragen:'section.faq'}[area];
  const saved=snapshot.items.find(item=>item.key===key);
  if(!draft && saved?.draft && saved.intent==='publish') ids.add(saved.id);
  if(doc && !draft && action!=='offline') {
    const required=new Set([categoryKey(doc.category[0]),...[...doc.body,doc.contact].filter(b=>b.ctaId).map(b=>'cta.'+b.ctaId)]);
    for(const row of snapshot.items)
      if(!row.live && row.draft && row.intent==='publish' && required.has(row.key)) ids.add(row.id);
  }
  const hide=route==='media'?snapshot.assets.filter(a=>!a.archived && a.path.startsWith('uploads/') && !next.uploads.includes(a.name)).map(a=>a.name):[];
  const delivery=route==='contact' && snapshot.delivery && next.recipient!==(snapshot.delivery.recipient||'')
    ? {recipient:next.recipient,revision:snapshot.delivery.revision}:undefined;
  return {next,changes,ids:[...ids],draft,hide,delivery};
}

// Reapply only outstanding UI edits to the refreshed server snapshot. Match rows
// by identity because saving can reorder documents and materialize new block IDs.
export function retainEdits(fresh,submitted,local) {
  let dirty=false;
  for(const key of Object.keys(local)) {
    if(same(submitted[key],local[key])) continue;
    if(['docs','ctas','services'].includes(key)) {
      const old=new Map(submitted[key].map(item=>[item.id,item]));
      const updates=new Map(fresh[key].map(item=>[item.id,item]));
      const rows=local[key].map(item=>{
        if(same(item,old.get(item.id))) return updates.get(item.id);
        dirty=true;
        return item;
      }).filter(Boolean);
      if(key==='services' || rows.length!==submitted[key].length || rows.some(item=>item!==updates.get(item.id))) {
        fresh[key]=rows;
        dirty=true;
      }
    } else {
      fresh[key]=local[key];
      dirty=true;
    }
  }
  return dirty;
}
