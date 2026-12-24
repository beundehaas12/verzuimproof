import {categoryKey,categoryOptions} from './categories.js';
import {legalColumns} from './legal.js';

export const layout = {
  meta: ["page.home","seo.title seo.description",""],
  header: ["menu.main","nav.services nav.overview nav.method nav.library nav.faq language_code","header.contact"],
  mobile: ["menu.main","mobile.services mobile.overview mobile.info mobile.method mobile.library mobile.faq language_label","mobile.contact"],
  hero: ["section.hero","media.hero title accent intro quick_subtitle","hero.primary hero.secondary hero.credential hero.quick"],
  diensten: ["section.services","eyebrow title accent help_title","services.help"],
  werkwijze: ["section.method","media.image eyebrow title accent discuss_heading discuss_body agreement_heading agreement_body advice_heading advice_body","method.contact"],
  trainingen: ["section.training","eyebrow title accent intro detail exercise_heading scenario quote response_heading response_quote","training.primary training.exercise"],
  artikelen: ["section.library","eyebrow title accent",""],
  vragen: ["section.faq","eyebrow title accent prompt","faq.contact"],
  closing: ["section.closing","title accent body","closing.primary"],
  footer: ["menu.footer","nav.services nav.faq nav.crov nav.privacy copyright",""],
  crov: ["interface.crov","section_label title intro benefit_title benefit_body","crov.contact"],
  privacy: ["interface.privacy","section_label title intro employee_title employee_body visit_title visit_body",""],
  cookies: ["interface.cookies","title body privacy_label decline_label allow_label storage_error footer_label notice_title notice_body",""],
  contact: ["interface.contact","section_label title sent_section sent_title subject_label name_label email_label phone_label preference_label by_email by_phone message_label optional_label message_hint send_error submit_label sending_label call_prompt",""],
  compare: ["interface.compare","call_prompt",""]
};
const locales=['nl','en'];
const fields=(list)=>list?list.split(' '):[];
const languages=fn=>locales.map((locale,i)=>({locale,...fn(i)}));
function ensure(ok,message) {
  if(!ok) throw Error(message);
}
function checkedText(value,where) {
  ensure(Array.isArray(value) && value.length===2 && value.every(t=>typeof t==='string'), 'Ontbrekend tekstpaar bij '+where);
  return value;
}

export function convert(input,previous={}) {
  ensure(input?.version===2 && input.content?.ctas,'Verwacht een export uit het dashboard met versie 2.');
  const d=input.content;
  const ids=new Map(Object.entries(previous)), items=new Map(), required=new Set(), files=new Map();
  const id=key=>{
    if(!ids.has(key)) ids.set(key,crypto.randomUUID());
    return ids.get(key);
  };
  const ref=key=>{required.add(key);return id('item/'+key);};
  function item(key,template,name=key) {
    ensure(!items.has(key),'Dubbele sleutel '+key);
    const kind=key.split('.')[0];
    const data={stable_key:key,kind,internal_name:name||key,template};
    if(kind!=='site') data.translations=languages(()=>({state:'ready',copy:{}}));
    items.set(key,{id:ref(key),data});
    return data;
  }
  function add(row,table,record) {
    (row[table]??=[]).push(record);
    return record;
  }
  function copy(row,field,pair) {
    checkedText(pair,row.stable_key+'.'+field);
    row.translations.forEach((tr,i)=>{tr.copy[field]=pair[i];});
  }
  function block(row,zone,kind,key,visible=true,other={}) {
    const position=(row.blocks||[]).filter(b=>b.zone===zone).length+1;
    return add(row,'blocks',{block_id:zone==='body'?other.block_id:id('block/'+row.stable_key+'/'+zone+'/'+position),zone,kind,position,visible,
      ...(key?{ref_item_id:ref(key)}:{}),...other});
  }
  function button(row,zone,slot,extra) {
    if(slot?.ctaId) block(row,zone,'cta','cta.'+slot.ctaId,!slot.hidden,extra);
  }
  function picture(row,slot,name,alt) {
    ensure(name && !name.includes('/') && !name.includes('..'),'Controleer de afbeelding bij '+row.stable_key);
    const asset_id=id('asset/'+name);
    files.set(name,asset_id);
    add(row,'media_uses',{asset_id,slot,decorative:false});
    for(const text of languages(i=>({slot,alt:checkedText(alt,slot)[i]}))) add(row,'media_texts',text);
  }
  function source(row,s,index) {
    if(!s?.[0]) return;
    const source_id=id('source/'+row.stable_key+'/'+index);
    add(row,'sources',{source_id,url:s[0],position:index+1});
    for(const text of languages(i=>({source_id,label:s[i+1]}))) add(row,'source_texts',text);
  }
  function document(row,paths,seoTitle,seoDescription,extra={}) {
    row.documents=[{show_in_footer:false,indexable:true,...extra}];
    row.document_locales=languages(i=>({path:paths[i],seo_title:seoTitle?.[i]||null,seo_description:seoDescription?.[i]||null}));
  }
  const docKeys=new Map(d.docs.map(a=>[a.id,a.kind+'.'+a.id]));
  const serviceIds=new Set(d.services.map(s=>s.id));
  const plans=new Map();
  for(const s of d.services) for(const plan of s.plans) {
    ensure(!serviceIds.has(plan.id) && !plans.has(plan.id),'Dubbel pakket '+plan.id);
    plans.set(plan.id,s.id);
  }
  function target(value,url) {
    if(value==='phone'||value==='email') return {kind:value};
    if(value==='external') return {kind:'external',url};
    if(value.startsWith('#')) {
      const key=layout[value.slice(1)]?.[0];
      ensure(key?.startsWith('section.'),'Onbekende sectie '+value);
      return {kind:'section',target_id:ref(key)};
    }
    const [type,key]=value.split(':');
    if(type==='contact') return {kind:'contact',target_id:ref('topic.'+key)};
    if(type==='doc' && docKeys.has(key)) return {kind:'document',target_id:ref(docKeys.get(key))};
    if(type==='info') {
      if(['privacy','crov'].includes(key)) return {kind:'dialog',target_id:ref('interface.'+key)};
      if(serviceIds.has(key)) return {kind:'service',target_id:ref('service.'+key)};
      if(plans.has(key)) return {kind:'plan',target_id:ref('service.'+plans.get(key)),plan_id:id('plan/'+key)};
    }
    throw Error('Onbekend klikdoel '+value);
  }
  function action(row,name,target) {
    const action_id=id('action/'+row.stable_key+'/'+name);
    add(row,'actions',{action_id,...target});
    return action_id;
  }
  for(const c of d.ctas) {
    const style=c.type==='link'?'button':'callout';
    const row=item('cta.'+c.id,style,c.name);
    copy(row,'label',c.label);
    if(style==='callout') {
      copy(row,'question',c.question);
      copy(row,'explanation',c.explanation);
    }
    row.cta_versions=[{style,action_id:action(row,'target',target(c.target,c.url)),show_phone:Boolean(c.phone)}];
  }
  for(const [key,pair] of Object.entries(d.topics)) copy(item('topic.'+key,'topic',pair[0]),'title',pair);
  ensure(Object.keys(d.sections).length===Object.keys(layout).length,'Onbekende versie van de vaste secties.');
  for(const [name,[key,textList,buttonList]] of Object.entries(layout)) {
    const section=d.sections[name];
    const row=items.get(key)?.data||item(key,key.split('.')[1]);
    const texts=fields(textList),zones=fields(buttonList);
    ensure(section && texts.length===section.texts.length && zones.length===section.actions.length,'Onverwachte velden bij '+name);
    if(section.phone!==undefined) row.show_phone=section.phone;
    texts.forEach((field,i)=>{
      const pair=section.texts[i];
      if(field.startsWith('media.')) {
        picture(row,field.slice(6),section.image,pair);
        if(name==='hero') picture(row,'hero_mobile',section.image==='gesprek.webp'?'gesprek-sm.webp':section.image,pair);
      } else if(!field.includes('.')) copy(row,field,pair);
    });
    zones.forEach((zone,i)=>button(row,zone,section.actions[i]));
    if(name==='contact') for(const group of ['errors','responses']) {
      row.translations.forEach((tr,i)=>{
        tr.copy[group]=Object.fromEntries(Object.entries(d[group]).sort(([a],[b])=>a.localeCompare(b)).map(([k,p])=>[k,checkedText(p,k)[i]]));
      });
    }
  }
  const home=items.get('page.home').data, library=item('page.library','library','Kennisbank');
  document(home,['/','/en/'],...d.sections.meta.texts);
  document(library,['/kennisbank/','/en/knowledge-base/'],d.archive.name,d.archive.description);
  for(const [k,v] of Object.entries(d.archive))
    copy(library,k==='name'?'title':k==='description'?'intro':k+'_label',v);
  for(const name of d.order) block(home,'sections','section',layout[name][0],d.sections[name].visible);
  block(library,'sections','section','section.closing',d.sections.closing.visible);
  const site=item('site.main','site.main','Verzuimproof');
  site.site_versions=[{brand_name:'Verzuimproof',phone_e164:d.phone.replace(/[^\d+]/g,'').replace(/^00/,'+').replace(/^0/,'+31'),
    phone_display:d.phone,email:d.email||null,...legalColumns(d),timezone:'Europe/Amsterdam',home_id:ref('page.home'),library_id:ref('page.library')}];
  site.site_languages=languages(i=>({is_default:locales[i]===d.language,position:i+1})).filter(l=>!d.single||l.is_default);

  // The navigation uses links, group headings and dynamic lists. Mobile labels share identities.
  function menu(row,name,labels,mobile,destination,variant='link',parent_id=null,display_on='all') {
    const entry_id=id('menu/'+row.stable_key+'/'+name);
    add(row,'menu_entries',{entry_id,parent_id,position:(row.menu_entries?.length||0)+1,variant,display_on,
      visible:destination?.kind!=='section'||Object.entries(layout).some(([part,[key]])=>
        ids.get('item/'+key)===destination.target_id && d.sections[part].visible),
      action_id:destination?action(row,name,destination):null});
    if(labels) for(const text of languages(i=>({entry_id,label:labels[i],mobile_label:mobile?.[i]||null}))) add(row,'menu_texts',text);
    return entry_id;
  }
  const main=items.get('menu.main').data,foot=items.get('menu.footer').data;
  const h=d.sections.header.texts,m=d.sections.mobile.texts,f=d.sections.footer.texts;
  const group=menu(main,'services',h[0],m[0],null,'group');
  menu(main,'overview',h[1],m[1],target('#diensten'),'link',group);
  menu(main,'cards',null,null,null,'services_auto',group);
  menu(main,'training',d.sections.trainingen.texts[0],null,target('#trainingen'),'link',group);
  menu(main,'information',m[2],null,null,'group',null,'mobile');
  menu(main,'method',h[2],m[3],target('#werkwijze'));
  menu(main,'library',h[3],m[4],{kind:'document',target_id:ref('page.library')});
  menu(main,'faq',h[4],m[5],target('#vragen'));
  menu(main,'phone',[d.phone,d.phone],null,target('phone'));
  for(const [i,t] of ['#diensten','#vragen','info:crov','info:privacy'].entries()) menu(foot,t,f[i],null,target(t));
  menu(foot,'pages',null,null,null,'pages_auto');
  if(d.email) menu(foot,'email',[d.email,d.email],null,target('email'));

  for(const s of d.services) {
    const mode=s.detail?'single':'comparison',key='service.'+s.id;
    const row=item(key,mode,s.name[0]);
    block(items.get('section.services').data,'cards','service',key,s.visible);
    for(const field of ['name','description','note']) copy(row,field,s[field]);
    copy(row,'section_label',s.section);
    row.translations.forEach((tr,i)=>{tr.copy.points=s.points.map(p=>p[i]);});
    button(row,'card.action',s.action);
    const [icon_key,theme_key]=new Map([['dossier',['file','mint']],['abonnementen',['layers','blue']]]).get(s.id)||['users','sand'];
    row.service_versions=[{mode,icon_key,theme_key,show_card:s.visible,show_in_menu:s.visible,
      show_phone:s.detail?s.detail.phone!==false:true,single_rate:s.detail?'on_request':null}];
    copy(row,'unit_label',s.unit);
    if(s.detail) {
      copy(row,'rate_label',s.rate);
      copy(row,'detail_description',s.detail.description);
      copy(row,'detail_rate_label',s.detail.rate);
      row.translations.forEach((tr,i)=>{tr.copy.detail_points=s.detail.points.map(p=>p[i]);});
      button(row,'detail.action',s.detail.action);
    }
    for(const [index,p] of s.plans.entries()) {
      const plan_id=id('plan/'+p.id);
      const rateUnit=p.unit[0]==='per maand' && s.unit[0]==='per maand, excl. btw'?s.unit[0]:p.unit[0];
      const unit=p.period||new Map([['per dossier, excl. btw','file'],['per maand, excl. btw','month'],['excl. btw','once'],['per uur','hour'],['per jaar','year'],['per sessie','session'],['per maand','month'],['per dossier','file']]).get(rateUnit);
      ensure(unit && /^\d{1,7}$/.test(p.price),'Controleer prijs en eenheid van '+p.id);
      add(row,'plans',{id:plan_id,stable_key:'plan.'+p.id});
      add(row,'plan_versions',{plan_id,position:index+1,visible:true,price_cents:Number(p.price)*100,unit,vat:p.vat||'excluded'});
      for(const text of languages(i=>({plan_id,unit_label:p.unit[i],title:p.name[i],short_title:p.tab[i],description:p.description[i],points:p.points.map(t=>t[i])})))
        add(row,'plan_texts',text);
      button(row,'plan.action',p.action,{plan_id});
    }
  }
  for(const [index,q] of d.faq.entries()) {
    const key='faq.'+(q.id||index+1),row=item(key,'faq',q.question[0]);
    copy(row,'question',q.question);
    copy(row,'answer',q.answer);
    source(row,q.source,0);
    button(row,'faq.action',q.action);
    block(items.get('section.faq').data,'questions','faq',key);
  }
  const categories=categoryOptions(d);
  for(const [key,pair] of categories) copy(item(key,'category',pair[0]),'title',pair);
  for(const a of d.docs) {
    const key=docKeys.get(a.id), row=item(key,a.kind==='page'?'standard':'article',a.title[0]);
    const article=a.kind==='article';
    items.get(key).draft=a.status!=='published';
    for(const name of ['title','accent','summary']) copy(row,name,a[name]);
    let category_id=null;
    if(a.category[0].trim()) {
      const cat=categoryKey(a.category[0]);
      const [name,english]=categories.get(cat);
      ensure(!a.category[1].trim() || english.trim()===a.category[1].trim(),
        'De categorie ‘'+name+'’ heeft al de Engelse naam ‘'+english+'’. Kies de bestaande categorie of voeg een andere toe.');
      category_id=ref(cat);
    }
    if(a.compact) {items.get(key).compact=true;continue;}
    const paths=article?['/kennisbank/','/en/knowledge-base/']:['/','/en/'];
    document(row,paths.map(base=>a.slug?base+a.slug+'/':null),null,a.summary,{
      category_id,show_in_footer:!!a.footer,article_date:a.date||null,local_time:a.time||null,
      sort_time:article&&a.date?a.date+(a.time||'T00:00:00'):null
    });
    if(a.image) picture(row,'card',a.image,a.alt);
    a.body.forEach((b,index)=>{
      const identity={block_id:b.blockId||id('body/'+key+'/'+index)};
      if(b.type==='link'||b.type==='cta') return button(row,'body',b,identity);
      const type={p:'paragraph',blockquote:'quote',h2:'heading'}[b.type];
      ensure(type,'Onbekend artikelblok in '+key);
      const {block_id}=block(row,'body',type,null,!b.hidden,identity);
      for(const text of languages(i=>({block_id,body:checkedText(b.text,key)[i]}))) add(row,'block_texts',text);
    });
    button(row,'end',a.contact);
    a.sources.forEach((s,i)=>source(row,s,i));
  }
  for(const name of d.uploads) {
    ensure(previous['asset/'+name] || typeof input.media?.[name]==='string' && input.media[name].startsWith('data:image/'),'Ontbrekende upload '+name);
    files.set(name,id('asset/'+name));
  }
  for(const key of required) ensure(items.has(key),'Ontbrekende verwijzing '+key);
  const records=[...items.values()];
  ensure(new Set(ids.values()).size===ids.size,'De importkaart bevat dubbele ID’s.');
  return {records,files:Object.fromEntries(files),manifest:Object.fromEntries(ids)};
}
