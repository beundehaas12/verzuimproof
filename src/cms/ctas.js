import {insertAt} from './blocks.js';
import {groups,fullTitle,contactBlock,uid,validSource} from './content.js';

export const routeFor=d=>(d.kind==='article'?'kennisbank/':'paginas/')+d.id;
export const typeName=type=>type==='cta'?'CTA-blok':'Knop';
export const slotFor=(item,hidden=false)=>({type:item?.type||'cta',ctaId:item?.id||null,hidden:!item||hidden});
export const isHeroCard=(id,index)=>id==='hero' && index===3;
export const canPlace=(item,slot)=> (!slot?.buttonOnly||item.type==='link') &&
  (!slot?.heroCard||item.type==='cta'||slot.ref?.ctaId===item.id) &&
  (!slot?.modal || item.target.startsWith('contact:') || ['phone','external'].includes(item.target));

// Paths only address the open editor. Persistent references use IDs, never row numbers.
export function placements(data) {
  const list=[];
  function add(owner,key,path,place,href,stable,options={}) {
    const ref=owner[key];
    list.push({ref,path,place,href,stable,buttonOnly:true,...options,replace:value=>{owner[key]=value;}});
  }
  for(const [id,g] of Object.entries(data.sections)) {
    const route=id==='trainingen'?'diensten/trainingen':id==='contact'?'contact':'paginas/'+id;
    g.actions.forEach((_,i)=>{
      const heroCard=isHeroCard(id,i);
      add(g.actions,i,'sections.'+id+'.actions.'+i,heroCard?'Introductie · Gele kaart':groups[id][0],route,
        'section-'+id+'-'+i,{modal:id==='crov',heroCard,buttonOnly:!heroCard});
    });
  }
  data.services.forEach((s,i)=>{
    const p='services.'+i;
    add(s,'action',p+'.action',s.name[0]+' · Kaart','diensten/'+s.id,'card-'+s.id);
    if (s.detail) add(s.detail,'action',p+'.detail.action',s.name[0]+' · Venster','diensten/'+s.id+'/detail','detail-'+s.id,{modal:true});
    s.plans.forEach((plan,j)=>add(plan,'action',p+'.plans.'+j+'.action',s.name[0]+' · '+plan.tab[0],'diensten/'+s.id+'/'+plan.id,'plan-'+plan.id,{modal:true}));
  });
  data.faq.forEach((f,i)=>add(f,'action','faq.'+i+'.action','Vraag '+(i+1)+' · '+f.question[0],'vragen','faq-'+i));
  data.docs.forEach((d,i)=>{
    const name=fullTitle(d)||'Zonder titel';
    const options={buttonOnly:false,draft:d.status==='draft'};
    d.body.forEach((block,j)=>{
      if (['link','cta'].includes(block.type)) add(d.body,j,'docs.'+i+'.body.'+j,name+' · Blok '+(j+1),routeFor(d),d.id+'-block-'+j,options);
    });
    add(d,'contact','docs.'+i+'.contact',name+' · Afsluiting',routeFor(d),d.id+'-end',options);
  });
  return list;
}

// Upgrade inline actions from older local drafts, without changing their public copy.
// Deterministic IDs keep the saved and published versions comparable during migration.
export function withLibrary(data) {
  const migrating=!data.ctas;
  data.ctas??=[];
  for(const slot of placements(data)) {
    const old=slot.ref;
    if (Object.hasOwn(old,'ctaId')) continue;
    if (slot.path.startsWith('faq.') && old.hidden && old.target==='contact:vragen' &&
        old.label[0]==='Stel je vraag' && old.label[1]==='Ask a question') {
      // The former editor put this unused default in every FAQ without a button.
      slot.replace(slotFor(null));
      continue;
    }
    const type=old.question?'cta':'link';
    const name=old.question?.[0]||old.label[0]||slot.place;
    const item={id:migrating?'original-'+slot.stable:uid(),type,name,label:old.label,target:old.target};
    if (old.url) item.url=old.url;
    if (type==='cta') Object.assign(item,{question:old.question,explanation:old.explanation,phone:old.phone!==false});
    data.ctas.push(item);
    slot.replace(slotFor(item,old.hidden));
  }
  if (migrating) data.ctas.sort((a,b)=>a.type.localeCompare(b.type));
  return data;
}

export function usage(data) {
  const index=new Map(data.ctas.map(item=>[item.id,[]]));
  for (const slot of placements(data)) index.get(slot.ref.ctaId)?.push(slot);
  return index;
}

export function connect(data,path,item,position) {
  if (!path) return;
  if (path.endsWith('.body')) {
    const [,i]=path.split('.');
    const index=insertAt(data.docs[i].body,slotFor(item),position);
    return path+'.'+index;
  }
  const slot=placements(data).find(s=>s.path===path);
  if (!slot || (item && !canPlace(item,slot))) throw Error('Deze CTA past niet op deze plek.');
  const next=slotFor(item);
  if(slot.ref.blockId) next.blockId=slot.ref.blockId;
  slot.replace(next);
  return path;
}

export function templateCta(data,kind) {
  const id='template-'+kind;
  let item=data.ctas.find(entry=>entry.id===id);
  if (!item) {
    const guide=kind==='guide';
    const label=guide?['Bekijk de Dossier Check','Explore case file reviews']:['Bekijk de trainingen','Explore training'];
    item={id,name:label[0],label,type:'link',target:guide?'info:dossier':'#trainingen'};
    data.ctas.push(item);
  }
  return slotFor(item);
}

export function ctaError(item,slots=[]) {
  if (item.type==='cta' && !item.question[0].trim()) return 'Vul de Nederlandse titel van het blok in.';
  if (item.type==='cta' && !item.explanation[0].trim()) return 'Vul de Nederlandse omschrijving van het blok in.';
  if (!item.label[0].trim()) return 'Vul de Nederlandse knoptekst in.';
  if (!item.target) return 'Kies een bestemming voor de knop.';
  if (item.target==='external' && !validSource(item.url)) return 'Gebruik een volledige link die begint met https://.';
  if (slots.some(slot=>!canPlace(item,slot))) return 'Dit type of deze bestemming past niet bij alle gekoppelde plekken.';
}

// Keep edits local to the dialog. Only the subject of the final destination
// can be committed, even if the editor switched between several choices.
export function selectedSubject({draft,subjects}) {
  if(!draft.target.startsWith('contact:')) return;
  const key=draft.target.slice(8);
  if(Object.hasOwn(subjects,key)) return {key,text:subjects[key]};
}

export function subjectChange(data,state) {
  const subject=selectedSubject(state);
  if(!subject) return {};
  const {key,text}=subject;
  const current=data.topics[key];
  if(current && text.every((v,i)=>v===current[i])) return {};
  const [nl,en]=text.map(v=>v.trim());
  if(!nl) return {error:'Vul het Nederlandse onderwerp van het contactformulier in.'};
  if(nl!==current?.[0] && Object.entries(data.topics).some(([id,t])=>
    id!==key && t[0].trim().toLowerCase()===nl.toLowerCase()))
    return {error:'Dit onderwerp bestaat al. Kies het bij Bestemming of gebruik een andere naam.'};
  return {key,text:[nl,en||nl]};
}

// Only the public renderer receives expanded values. Admin storage stays normalized.
export function resolveCtas(work) {
  if (!work.ctas) return work;
  const data=structuredClone(work);
  const items=new Map(data.ctas.map(item=>[item.id,item]));
  for(const {ref,replace} of placements(data)) {
    const item=items.get(ref.ctaId);
    if (!item && ref.ctaId) throw Error('Een gekoppelde CTA ontbreekt in de bibliotheek.');
    replace(item?{...item,hidden:ref.hidden}:{...contactBlock(),hidden:true});
  }
  return data;
}
