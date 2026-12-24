import {emailAddress} from './email.js';
import {readLegal,legalError} from './legal.js';
import {withFooter} from './footer.js';
import seed from './seed.js';
import {topics,responses,errors} from './labels.js';

export const assets = seed.assets;
export const pageTemplate=({company,business,email}={})=>withFooter(seed.template,{company,business,email});
export const template = pageTemplate();
export const home = ['hero','diensten','werkwijze','trainingen','artikelen','vragen','closing'];
export const groups = {
  meta:['Paginatitel en beschrijving','head'],
  header:['Hoofdnavigatie','.masthead'],
  mobile:['Mobiel menu','#mobile-menu'],
  hero:['Introductie','.hero'],
  diensten:['Diensten','#diensten > .center, .service-help'],
  werkwijze:['Werkwijze','#werkwijze'],
  trainingen:['Trainingen','#trainingen'],
  artikelen:['Kennisbank','#artikelen .center'],
  vragen:['Veelgestelde vragen','#vragen > div:first-child'],
  closing:['Contactblok','.closing'],
  footer:['Voettekst','footer'],
  crov:['CROV-certificering','#crov-title, #crov'],
  privacy:['Privacy','#privacy-title, #privacy'],
  cookies:['Cookiebanner','#cookie-banner, .cookie-settings, #cookie-details'],
  contact:['Contactformulier','#contact'],
  compare:['Vergelijkingen','#info .call-alternative']
};
export const serviceTypes = {
  dossier:['.review',['verzuim','wia']],
  abonnementen:['.subscription',['basis','plus','compleet']],
  samenwerking:['.freelance',[]]
};
export function planSubject(service,plan,lang) {
  const name=service.name[lang].trim();
  const prefix=service.id==='abonnementen' && name===['Abonnementen','Subscriptions'][lang]
    ? ['Abonnement','Subscription'][lang]
    : service.id==='dossier' && name==='Dossier Check'?'Dossiercheck':name;
  return [prefix,plan.tab[lang].trim()||plan.name[lang].trim()].filter(Boolean).join(' · ');
}
const all = (root,sel) => [...root.querySelectorAll(sel)];
export const pair = (node,attr='') => {
  const nl = attr ? node.getAttribute(attr) : node.textContent.trim();
  return [nl,node.getAttribute(attr ? 'data-en-'+attr : 'data-en') ?? nl];
};
export function actionOf(el) {
  const target = el.dataset.contact ? 'contact:'+el.dataset.contact :
    el.dataset.info ? 'info:'+el.dataset.info : el.getAttribute('href');
  if (el.matches('.review-cta')) return {
    question:pair(el.querySelector('strong')),explanation:pair(el.querySelector('.review-benefit')),
    type:'cta',label:pair(el.querySelector('.review-ask [data-en]')),target,phone:false,hidden:false
  };
  const label = el.querySelector('[data-en]') || el;
  return {label:pair(label),target:target.startsWith('artikelen/')?'doc:'+target.slice(10,-5):target,hidden:false};
}
function fieldTitle(el) {
  if (el.matches('#cookie-copy span')) return 'Uitleg';
  if (el.matches('.cookie-warning')) return 'Melding bij geblokkeerde cookies';
  if (el.closest('#cookie-details')) return el.matches('h3')?'Kop in privacyverklaring':'Toelichting in privacyverklaring';
  if (el.closest('.cookie-settings')) return 'Knop in voettekst';
  if (el.closest('.cookie-actions')) return el.closest('[data-consent="allow"]')?'Knop voor toestemming':'Knop voor weigeren';
  if (el.matches('title')) return 'Paginatitel';
  if (el.matches('meta')) return 'Metabeschrijving';
  if (el.matches('img')) return 'Alternatieve tekst';
  if (el.matches('em')) return 'Titel in cursief';
  if (el.matches('.eyebrow,.dialog-section')) return 'Sectienaam';
  if (el.closest('h1,h2,h3')) return 'Titel';
  if (el.matches('blockquote')) return 'Citaat';
  if (el.matches('p')) return 'Tekst';
  if (el.closest('summary')) return 'Vraag';
  if (el.closest('button,a')) return 'Link of knop';
  return 'Label';
}
// Keep the existing document as the single source for the initial bilingual copy.
// Each selector scopes the text order to one independently editable section.
export function bindings(doc,id) {
  const nodes = selector => all(doc,groups[id][1]).flatMap(root=>all(root,selector));
  const buttons = nodes('.btn[data-contact],.text-btn,.ask,.credential,.actions a,.reading-link,.quick-link');
  const texts = nodes('[data-en],[data-en-content],[data-en-alt],.foot-inner small')
    .filter(el=>!el.closest('[data-newsletter-privacy],[data-cookie-options],[data-expert-privacy],[data-info="expert-pool"],.foot-heading,.policy-link'))
    .filter(el=>!el.closest('[data-info="bedrijf"],.legal-terms,.foot-numbers'))
    .filter(el=>id==='cookies'||!el.closest(groups.cookies[1]))
    // Older hero revisions store the subtitle on the section, separately from the button.
    .filter(el=>(el.matches('.review-benefit') || !buttons.some(button=>button.contains(el))) && !el.closest('[data-info]:is(.menu-services button,.nav-popup button)') &&
      !el.closest('.menu-services > a[href$="#trainingen"],.nav-popup > a[href$="#trainingen"]'))
    .map(el=>({el,attr:el.matches('meta')?'content':el.matches('img')?'alt':'',label:fieldTitle(el)}));
  return {texts,buttons,calls:nodes('[data-call]')};
}
function readPoints(node) {
  return all(node,'.ticks li span').map(el=>pair(el));
}
function readService(doc,id) {
  const [selector,plans] = serviceTypes[id];
  const card = doc.querySelector(selector);
  const section = doc.getElementById(id);
  const from = (root,selector)=>pair(root.querySelector(selector));
  const action = root=>actionOf(root.querySelector('.btn'));
  return {id,visible:true,name:from(card,'h3'),description:from(card,'p'),unit:from(card,'.type small'),
    rate:from(card,'.type > span'),points:readPoints(card),action:action(card),
    section:from(doc,'#'+id+'-title .dialog-section'),
    note:from(section,plans.length?'.small':'.assignment-rate span'),
    plans:plans.map(plan=>{
      const panel = doc.getElementById(plan+'-panel');
      return {id:plan,name:from(panel,'h3'),tab:from(doc,'#'+plan+'-tab span'),
        price:panel.querySelector('.price strong').textContent.replace(/[^\d]/g,''),
        unit:from(panel,'.price span'),description:from(panel,'.price+p'),points:readPoints(panel),action:action(panel)};
    }),
    detail:plans.length?null:{description:from(section,'p'),points:readPoints(section),rate:from(section,'.assignment-rate strong'),action:action(section),phone:true}
  };
}
export function initial() {
  const doc = new DOMParser().parseFromString(template,'text/html');
  const sections = {};
  for (const id of Object.keys(groups)) {
    const {texts,buttons,calls}=bindings(doc,id);
    sections[id]={texts:texts.map(({el,attr})=>pair(el,attr)),actions:buttons.map(actionOf),visible:true};
    if (calls.length) sections[id].phone=true;
    if (id==='hero' || id==='werkwijze') sections[id].image=doc.querySelector(groups[id][1]+' img').getAttribute('src').split('/').pop();
  }
  const faq = all(doc,'.faq details').map(item=>{
    const button=item.querySelector('button');
    const source=item.querySelector('a');
    return {question:pair(item.querySelector('summary span')),answer:pair(item.querySelector('p')),
      action:button?actionOf(button):{target:'contact:vragen',label:['Stel je vraag','Ask a question'],hidden:true},
      source:source?[source.getAttribute('href'),...pair(source)]:['','','']};
  });
  return {sections,order:[...home],faq,services:Object.keys(serviceTypes).map(id=>readService(doc,id)),
    phone:doc.querySelector('.head-actions .call-link span').textContent,email:'',...readLegal(),
    language:'nl',single:false,topics:structuredClone(topics),responses:structuredClone(responses),errors:structuredClone(errors),uploads:[],
    archive:{name:['Kennisbank','Knowledge base'],description:['Praktische tips voor werkgevers over verzuim en werkhervatting.','Practical guidance on sickness absence and returning to work for employers.'],
      more:['Bekijk de kennisbank','Explore the knowledge base'],read:['Lees artikel','Read article'],next:['Lees verder','Read next'],
      back:['Terug naar de startpagina','Back to home'],sources:['Bronnen','Sources in Dutch']},
    docs:seed.articles.map(a=>({
      ...a,id:a.slug,kind:'article',status:'published',date:a.date.slice(0,10),time:a.date.slice(10),title:a.heading.map(h=>h[0]),
      accent:a.heading.map(h=>h[1]||''),heading:undefined,
      body:a.body.map(([type,...data])=>type==='service' ? {type:'link',target:data[0]==='trainingen'?'#trainingen':'info:'+data[0],label:data.slice(1)} : {type,text:data}),
      contact:{...a.contact,target:'contact:'+a.contact.topic,phone:true},sources:a.sources||[]
    })).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)||a.slug.localeCompare(b.slug))
  };
}
export function contactBlock(){
  return {type:'cta',question:['Even overleggen?','Have a question?'],explanation:['We denken graag met je mee.','We’re happy to help.'],
    label:['Stel je vraag','Ask a question'],target:'contact:algemeen',phone:true};
}
export function fullTitle(doc,index=0) {
  return [doc.title[index],doc.accent[index]].filter(Boolean).join(' ').trim();
}
export const slugify = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const uid = () => 'item-'+Math.random().toString(36).slice(2,12);
export function duplicateDocument(source,docs) {
  const copy=structuredClone(source);
  copy.id=uid();
  copy.status='draft';
  for(const block of copy.body) delete block.blockId;

  const suffix=/\s+\((?:kopie|copy)(?: \d+)?\)$/i;
  const slugBase=slugify(source.slug||fullTitle(source));
  const base=suffix.test(fullTitle(source))?slugBase.replace(/-kopie(?:-\d+)?$/,''):slugBase;
  const slug=base?base+'-kopie':'kopie';
  const used=new Set(docs.map(doc=>doc.slug));
  let number=1;
  copy.slug=slug;
  while(used.has(copy.slug)) copy.slug=slug+'-'+(++number);

  // The italic part can be present in one language and absent in the other.
  for(const [index,label] of ['kopie','copy'].entries()) {
    for(const field of [copy.title,copy.accent])
      field[index]=field[index].trimEnd().replace(suffix,'');
    const last=copy.accent[index]?copy.accent:copy.title;
    if(last[index]) last[index]+=' ('+label+(number>1?' '+number:'')+')';
  }
  return copy;
}
export function createDocument(kind) {
  return {kind,id:uid(),title:['',''],accent:['',''],summary:['',''],category:['',''],slug:'',status:'draft',
    image:'notitie.webp',alt:['',''],date:new Date().toLocaleDateString('sv-SE'),time:'T'+new Date().toTimeString().slice(0,8),sources:[],footer:kind==='page',
    body:[{type:'p',text:['','']}],contact:contactBlock()};
}
export const value = pair => [pair[0],pair[1]?.trim()||pair[0]];
export function actionTarget(item) {
  return item.target==='external' ? item.url : item.target;
}
export function asEntry(doc) {
  const title = value(doc.title);
  const accent = value(doc.accent);
  const box = item=>item.type==='link'
    ? {...item,target:actionTarget(item),label:value(item.label)}
    : {...item,target:actionTarget(item),question:value(item.question),explanation:value(item.explanation),label:value(item.label)};
  return {...doc,date:doc.date+(doc.time||''),title:title.map((t,i)=>[t,accent[i]].filter(Boolean).join(' ')),heading:title.map((t,i)=>[t,accent[i]].filter(Boolean)),
    summary:value(doc.summary),alt:value(doc.alt),category:value(doc.category),contact:box(doc.contact),
    sources:doc.sources.filter(([url])=>url).map(([url,nl,en])=>[url,nl,en||nl]),
    body:doc.body.flatMap(block=>{
      if (block.hidden) return [];
      if (block.type==='link') return [['link',actionTarget(block),...value(block.label)]];
      if (block.type==='cta') return [['cta',box(block)]];
      return [[block.type,...value(block.text)]];
    })};
}
export function destinations(data,lang=0) {
  const choices = [
    ...data.services.flatMap(s=>[['info:'+s.id,s.name[0]],...s.plans.map(p=>['info:'+p.id,s.name[0]+' · '+p.tab[0]])]),
    ['info:crov','CROV-certificering'],['info:privacy','Privacy']
  ];
  const subjects=Object.entries(data.topics).map(([k,v])=>['contact:'+k,v[lang]||v[0]]);
  return {'Contactformulier':subjects.sort((a,b)=>a[1].localeCompare(b[1],lang?'en':'nl')),
    'Venster':choices, 'Website':[['#diensten','Diensten'],['#werkwijze','Werkwijze'],['#trainingen','Trainingen'],['#artikelen','Kennisbank'],['#vragen','Veelgestelde vragen'],['phone','Bellen'],['external','Externe link']],
    'Pagina’s en artikelen':data.docs.map(d=>['doc:'+d.id,fullTitle(d)||'Zonder titel'])};
}
export function validSource(url) {
  try {return new URL(url).protocol==='https:';} catch {return false;}
}
// Publication needs real copy in every active language. Drafts and previews
// can still use the renderer's fallback while the translation is in progress.
export function publicationGaps(doc,settings) {
  const gaps=[];
  if(!doc || doc.compact) return gaps;
  const kinds={p:'Alinea',h2:'Tussenkop',blockquote:'Citaat'};
  const languages=settings.single?[settings.language==='en'?1:0]:[0,1];
  for(const lang of languages) {
    function requireText(path,label,pair,offset=0) {
      if(!pair[lang+offset]?.trim()) gaps.push({
        field:path+'.'+(lang+offset),lang,label,source:pair[1-lang+offset]?.trim()||''
      });
    }
    requireText('title','Titel',doc.title);
    if(doc.kind==='article') requireText('summary','Inleiding',doc.summary);
    doc.body.forEach((block,index)=>{
      if(!block.hidden && kinds[block.type])
        requireText('body.'+index+'.text','Blok '+(index+1)+' · '+kinds[block.type],block.text);
    });
    doc.sources.forEach((source,index)=>{
      if(source[0]) requireText('sources.'+index,'Bron '+(index+1)+' · Linktekst',source,1);
    });
    // One choice supplies both languages, so an empty selection is one task.
    if(doc.kind==='article' && !doc.category[0].trim()) {
      if(lang===languages[0]) gaps.push({field:'category.'+lang,lang,label:'Categorie',source:'',choice:true});
    } else if(doc.category[0].trim())
      requireText('category',doc.kind==='article'?'Categorie':'Boventitel',doc.category);
    if(doc.kind==='article' && doc.image) requireText('alt','Artikelkaart · Alternatieve tekst',doc.alt);
  }
  return gaps;
}
export function validate(data,previewId) {
  const error=legalError(data);
  if(error) return error;
  if (data.sections?.cookies?.texts.some(([nl])=>!nl.trim())) return ['paginas/cookies','Vul alle Nederlandse teksten voor de cookiekeuze in.'];
  if (!/^\+?[\d\s().-]+$/.test(data.phone) || !/^\d{7,15}$/.test(data.phone.replace(/\D/g,''))) return ['contact','Controleer het telefoonnummer.'];
  if (data.email && (!emailAddress(data.email) || data.email!==data.email.trim())) return ['contact','Controleer het openbare e-mailadres.'];
  if (data.recipient && !emailAddress(data.recipient)) return ['contact','Controleer het e-mailadres voor contactaanvragen.'];
  for(const s of data.services) {
    if (!s.name[0].trim() || s.plans.some(p=>!p.name[0].trim() || !/^\d{1,7}$/.test(p.price))) return ['diensten/'+s.id,'Vul de dienstnaam, pakketnamen en prijzen in hele euro’s in.'];
  }
  if (data.faq.some(f=>!f.question[0].trim()||!f.answer[0].trim()||(f.source[0]&&!validSource(f.source[0])))) return ['vragen','Vul de vraag en het antwoord in en gebruik HTTPS voor de bron.'];
  if (Object.values(data.topics).some(t=>!t[0].trim())) return ['contact','Vul alle Nederlandse formulieronderwerpen in.'];
  if (Object.values({...data.errors,...data.responses}).some(t=>!t[0].trim())) return ['contact','Vul de foutmeldingen en bevestigingen in.'];
  const paths=new Set();
  for(const d of data.docs) {
    if(d.compact) continue;
    const path=(d.kind==='article'?'kennisbank':'paginas')+'/'+d.id;
    if (d.slug && (slugify(d.slug)!==d.slug || /^(overzicht(-\d+)?|start|admin|api|en|assets|artikelen|kennisbank|legacy|pagina)$/.test(d.slug) || paths.has(d.slug))) return [path,'Kies een uniek webadres met kleine letters, cijfers en streepjes.'];
    if (d.slug) paths.add(d.slug);
    if (d.status!=='published' && d.id!==previewId) continue;
    if (!d.title[0].trim() || !d.slug || !d.date || !d.summary[0].trim()) return [path,'Vul de Nederlandse titel, het webadres, de datum en de inleiding in.'];
    if (d.sources.some(([url,label])=>!validSource(url)||!label.trim())) return [path,'Geef elke bron een HTTPS-link en een naam.'];
    if (!d.body.some(b=>b.text?.[0].trim())) return [path,'Voeg eerst tekst toe aan de inhoud.'];
    for (const b of [...d.body,d.contact]) {
      if (!b.hidden && [b.question,b.label,b.text].some(field=>field&&!field[0].trim())) return [path,'Vul de lege tekstblokken, CTA-titels en knopteksten in of verwijder ze.'];
    }
  }
}
