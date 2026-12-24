import {convert,layout} from './convert.js';
import {readLegal} from './legal.js';

const names=new Map(Object.entries(layout).map(([name,[key]])=>[key,name]));
const sort=(a,b)=>a.position-b.position;
const sortedEntries=object=>Object.entries(object).sort(([a],[b])=>a.localeCompare(b));
const short=key=>key.slice(key.indexOf('.')+1);
const fields=s=>s?s.split(' '):[];
const by=(list,k,v)=>(list||[]).filter(row=>row[k]===v);
const pair=(list,field)=>['nl','en'].map(code=>list?.find(r=>r.locale===code)?.[field]??'');
const copies=row=>['nl','en'].map(code=>row?.translations?.find(t=>t.locale===code)?.copy||{});
const copy=(row,k)=>copies(row).map(c=>c[k]??'');
const points=(rows,field='points')=>{
  const [nl,en]=pair(rows,field);
  return Array.from({length:Math.max(nl.length,en.length)},(_,i)=>[nl[i]||'',en[i]||'']);
};
const zones=(row,zone)=>by(row.blocks,'zone',zone).sort(sort);
const filename=(row,slot,files)=>files.get(by(row.media_uses,'slot',slot)[0]?.asset_id);
const alt=(row,slot)=>pair(by(row.media_texts,'slot',slot),'alt');
const sources=row=>(row.sources||[]).slice().sort(sort).map(s=>[s.url,...pair(by(row.source_texts,'source_id',s.source_id),'label')]);

// Rebuild the editor from real relations. The only persisted units are individual revisions.
export function assemble(snapshot,editing=true,onlyIds) {
  const keys=new Map(snapshot.items.map(i=>[i.id,i.key]));
  const files=new Map(snapshot.assets.map(a=>[a.id,a.name]));
  const items=new Map(),plans=new Map(),concepts=new Set();
  for(const entry of snapshot.items) {
    if(onlyIds && entry.key.startsWith('article.') && !onlyIds.has(entry.id)) continue;
    if(editing && entry.intent==='remove') continue;
    const row=(editing && (entry.draft||entry.scheduled))||entry.live;
    if(!row) continue;
    items.set(entry.key,row);
    if(editing && entry.intent==='keep') concepts.add(entry.key);
    for(const plan of row.plans||[]) plans.set(plan.id,short(plan.stable_key));
  }
  const get=key=>items.get(key),ref=id=>get(keys.get(id));
  const rows=kind=>Array.from(items.values()).filter(r=>r.kind===kind);
  function slot(block) {
    const c=ref(block?.ref_item_id);
    return {type:c?.template==='button'?'link':'cta',ctaId:c?short(c.stable_key):null,hidden:!c||!block.visible};
  }
  const button=(r,z)=>slot(zones(r,z)[0]);
  function action(row) {
    const a=row.actions[0],key=keys.get(a.target_id)||'';
    switch(a.kind) {
      case 'section':return '#'+names.get(key);
      case 'dialog':case 'service':return 'info:'+short(key);
      case 'plan':return 'info:'+plans.get(a.plan_id);
      case 'contact':return 'contact:'+short(key);
      case 'document':return 'doc:'+short(key);
      default:return a.kind;
    }
  }
  const home=get('page.home'),archive=get('page.library'),site=get('site.main');
  if(!site||!home||!archive) throw Error('De basispagina’s ontbreken in de database.');
  const config=site.site_versions[0], sections={};
  const menu=(row,n,mobile=false)=>{
    const entry=row.menu_entries.find(e=>e.position===n);
    const labels=by(row.menu_texts,'entry_id',entry.entry_id);
    return pair(labels,mobile?'mobile_label':'label');
  };
  const nav={header:[1,2,6,7,8],mobile:[1,2,5,6,7,8],footer:[1,2,3,4]};
  for(const [name,[key,textList,actions]] of Object.entries(layout)) {
    const r=get(key);
    const texts=fields(textList).map((field,index)=>{
      if(field.startsWith('media.')) return alt(r,field.slice(6));
      if(field.startsWith('seo.')) return pair(r.document_locales,field.replace('.','_'));
      const position=nav[name]?.[index];
      if(position) return menu(r,position,name==='mobile' && position!==5);
      return copy(r,field);
    });
    const section=sections[name]={texts,actions:fields(actions).map(z=>button(r,z)),visible:true};
    if(r.show_phone!=null && name!=='header') section.phone=r.show_phone;
    if(name==='hero'||name==='werkwijze') section.image=filename(r,name==='hero'?'hero':'image',files);
  }
  const order=zones(home,'sections').map(b=>{
    const name=names.get(keys.get(b.ref_item_id));
    sections[name].visible=b.visible;
    return name;
  });
  const result={
    sections,order,phone:config.phone_display,email:config.email||'',...readLegal(config),
    ...(snapshot.delivery?{recipient:snapshot.delivery.recipient||''}:{}),
    categories:rows('category').map(r=>copy(r,'title')),
    language:site.site_languages.find(l=>l.is_default).locale,single:site.site_languages.length===1,
    topics:Object.fromEntries(rows('topic').sort((a,b)=>a.stable_key.localeCompare(b.stable_key)).map(r=>[short(r.stable_key),copy(r,'title')])),
    archive:Object.fromEntries(['name','description','more','read','next','back','sources'].map(k=>
      [k,copy(archive,k==='name'?'title':k==='description'?'intro':k+'_label')])),
    uploads:snapshot.assets.filter(a=>a.path.startsWith('uploads/')&&!a.archived).map(a=>a.name)
  };
  for(const group of ['errors','responses']) {
    const [nl,en]=copy(get('interface.contact'),group);
    result[group]=Object.fromEntries(sortedEntries(nl).map(([k,text])=>[k,[text,en[k]]]));
  }
  result.ctas=rows('cta').map(r=>{
    const type=r.template==='button'?'link':'cta';
    return {id:short(r.stable_key),type,name:r.internal_name,label:copy(r,'label'),target:action(r),
      ...(r.actions[0].url?{url:r.actions[0].url}:{}),
      ...(type==='cta'?{question:copy(r,'question'),explanation:copy(r,'explanation'),phone:r.cta_versions[0].show_phone}:{})};
  });
  result.faq=zones(get('section.faq'),'questions').map(b=>{
    const r=ref(b.ref_item_id);
    return {id:short(r.stable_key),question:copy(r,'question'),answer:copy(r,'answer'),
      action:button(r,'faq.action'),source:sources(r)[0]||['','','']};
  });
  result.services=zones(get('section.services'),'cards').map(b=>{
    const r=ref(b.ref_item_id);
    const list=(r.plan_versions||[]).slice().sort(sort).map(p=>{
      const t=by(r.plan_texts,'plan_id',p.plan_id);
      return {id:plans.get(p.plan_id),name:pair(t,'title'),tab:pair(t,'short_title'),price:String(p.price_cents/100),
        unit:pair(t,'unit_label'),period:p.unit,vat:p.vat,description:pair(t,'description'),points:points(t),
        action:slot(zones(r,'plan.action').find(b=>b.plan_id===p.plan_id))};
    });
    const min=Math.min(...list.map(p=>Number(p.price)));
    return {id:short(r.stable_key),visible:b.visible,name:copy(r,'name'),description:copy(r,'description'),
      unit:copy(r,'unit_label'),rate:list.length?['Vanaf € '+min,'From €'+min]:copy(r,'rate_label'),
      points:points(r.translations.map(t=>({...t.copy,locale:t.locale}))),action:button(r,'card.action'),
      section:copy(r,'section_label'),note:copy(r,'note'),plans:list,detail:r.template==='single'?{
        description:copy(r,'detail_description'),points:points(r.translations.map(t=>({...t.copy,locale:t.locale})),'detail_points'),
        rate:copy(r,'detail_rate_label'),action:button(r,'detail.action'),phone:r.service_versions[0].show_phone
      }:null};
  });
  result.docs=[...rows('article'),...rows('page').filter(r=>r.template==='standard')].map(r=>{
    const d=r.documents[0],path=r.document_locales[0].path;
    const body=zones(r,'body').map(b=>{
      const type={paragraph:'p',quote:'blockquote',heading:'h2'}[b.kind];
      return {blockId:b.block_id,...(type?{type,text:pair(by(r.block_texts,'block_id',b.block_id),'body'),
          ...(!b.visible?{hidden:true}:{})}:slot(b))};
    });
    return {...(r.compact?{compact:true}:{}),id:short(r.stable_key),kind:r.kind,status:concepts.has(r.stable_key)?'draft':'published',
      title:copy(r,'title'),summary:copy(r,'summary'),accent:copy(r,'accent'),slug:path?.split('/').filter(Boolean).pop()||'',
      date:d.article_date||'',time:d.local_time||'',image:filename(r,'card',files)||'',alt:alt(r,'card'),
      category:copy(ref(d.category_id),'title'),body,contact:button(r,'end'),sources:sources(r),footer:d.show_in_footer};
  }).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)||a.slug.localeCompare(b.slug));
  return result;
}


function identities(snapshot) {
  const result={};
  for(const a of snapshot.assets) result['asset/'+a.name]=a.id;
  for(const item of snapshot.items) {
    const key=item.key;
    result['item/'+key]=item.id;
    for(const r of [item.live,item.scheduled,item.draft]) {
      if(!r) continue;
      for(const p of r.plans||[]) result['plan/'+short(p.stable_key)]=p.id;
      for(const b of r.blocks||[]) if(b.zone!=='body') result['block/'+key+'/'+b.zone+'/'+b.position]=b.block_id;
      for(const s of r.sources||[]) result['source/'+key+'/'+(s.position-1)]=s.source_id;
      if(r.kind==='cta') result['action/'+key+'/target']=r.actions[0].action_id;
      if(r.kind==='menu') {
        const labels=key==='menu.main'?['services','overview','cards','training','information','method','library','faq','phone']:
          ['#diensten','#vragen','info:crov','info:privacy','pages','email'];
        for(const m of r.menu_entries) {
          const suffix=key+'/'+labels[m.position-1];
          result['menu/'+suffix]=m.entry_id;
          if(m.action_id) result['action/'+suffix]=m.action_id;
        }
      }
    }
  }
  return result;
}

export function changesFor(snapshot,work,media={}) {
  const previous=assemble(snapshot);
  const old=convert({version:2,content:previous},identities(snapshot));
  const next=convert({version:2,content:work,media},old.manifest);
  const stored=new Map(snapshot.items.map(item=>[item.id,item]));
  const before=new Map(old.records.map(record=>[record.id,record]));
  const changes=[];
  for(const record of next.records) {
    const prior=before.get(record.id);
    before.delete(record.id);
    if(JSON.stringify(prior)===JSON.stringify(record)) continue;
    if(record.compact) throw Error('Open het artikel eerst om de volledige tekst te laden.');
    changes.push({id:record.id,lock:stored.get(record.id)?.lock||0,data:record.data,intent:record.draft?'keep':'publish'});
  }
  for(const id of before.keys()) changes.push({id,lock:stored.get(id).lock,intent:'remove'});
  return changes;
}

export function cmsError(problem) {
  const [code,...parts]=String(problem?.message||'').split(' ');
  const reason={
    'cms.review_changed':'De inhoud is intussen gewijzigd. Exporteer eerst je werk en herlaad de pagina.',
    'cms.version_conflict':'Er is een nieuwere versie. Exporteer je werk en herlaad de pagina.',
    'cms.unsaved_drafts':'Controleer eerst de bestaande concepten. Ze blijven bewaard.',
    'cms.archived_image':'Deze versie gebruikt een verwijderde foto en kan daardoor niet worden hersteld.',
    'cms.no_history':'Er is nog geen eerdere publicatie.',
    'cms.in_use':'Deze foto staat nog in een concept, online of in een geplande publicatie. Vervang de foto daar eerst.',
    'cms.scheduled':'Er staat een publicatie gepland. Annuleer de planning om verder te bewerken.',
    'cms.nothing_to_publish':'Open een concept en kies ‘Publiceren’.',
    'cms.future_required':'Kies een tijdstip in de toekomst.',
    'cms.path_reserved':'Dit webadres hoort al bij een andere pagina.',
    'cms.translation':'Controleer of de teksten in beide talen compleet zijn.',
    'cms.document_incomplete':'Controleer het webadres, de datum, categorie, foto en eerste alinea.',
    'cms.service_incomplete':'Controleer de dienst, de pakketprijzen en de vertalingen.',
    'cms.action_invalid':'Een knop verwijst naar een ontbrekend of ongepubliceerd onderdeel.',
    'cms.block_invalid':'Een inhoudsblok kan niet online. Controleer of elk zichtbaar blok tekst heeft in de actieve talen en of de gekoppelde CTA’s beschikbaar zijn.',
    'cms.missing_label':'Controleer de teksten, bronvermeldingen en beschrijvingen van foto’s in beide talen.',
    'cms.permission_error':'De database weigerde deze actie. Je bent nog ingelogd en je invoer blijft hier staan.',
    'cms.access_denied':'Je sessie is verlopen. Log opnieuw in.',
    'cms.invalid_component':'Controleer de onderdelen en hun verwijzingen.'
  }[code];
  return typeof reason==='string' ? reason+(parts.length?' ('+parts.join(' · ')+')':'') :
    'De wijziging kon niet worden verwerkt. Controleer de invoer en probeer het opnieuw.';
}

// Import old browser data without replacing the live release or changing existing identities.
// Reconstruct both sides the same way, avoiding differences from JSON field order or missing IDs.
export function normalizeLegacy(snapshot,source,media={}) {
  const prior=assemble(snapshot,false);
  const work=structuredClone(source);
  for(const key of ['company','business','privacy']) work[key]={...prior[key],...work[key]};
  const seen=new Set();
  for(const [index,q] of work.faq.entries()) {
    const match=prior.faq.find(f=>f.question[0]===q.question[0])||prior.faq[index];
    q.id??=match?.id;
    if(!q.id||seen.has(q.id)) q.id=crypto.randomUUID();
    seen.add(q.id);
  }
  for(const doc of work.docs) {
    const previous=prior.docs.find(d=>d.id===doc.id);
    for(const [index,block] of doc.body.entries()) {
      if(!block.blockId && previous?.body[index]?.type===block.type) block.blockId=previous.body[index].blockId;
    }
  }
  work.uploads=[...new Set([...prior.uploads,...work.uploads])];
  const converted=convert({version:2,content:work,media},identities(snapshot));
  const assets=Object.entries(converted.files).map(([name,id])=>({id,name,path:work.uploads.includes(name)?'uploads/'+name:name}));
  const items=converted.records.map(({id,data,draft})=>({id,key:data.stable_key,live:data,intent:draft?'keep':'publish'}));
  return assemble({items,assets});
}
