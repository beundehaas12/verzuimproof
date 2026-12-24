import {pathFor,resolveTemplateLink} from './routes.js';
import {resolveCtas} from './ctas.js';
import {template,groups,assets,bindings,initial,asEntry,serviceTypes,value,actionTarget,validSource} from './content.js';
import {imageUrl,rememberImage} from './repository.js';
import {renderPages} from './render.js';
import {businessGroups,privacyGroups,fieldsOf,publicRows,translated,privacyDefaults,registrationNumbers,termsLink,companyFields} from './legal.js';

const all=(root,sel)=>[...root.querySelectorAll(sel)];
function put(el,text,attr='') {
  if (!el) return;
  const [nl,en]=value(text);
  if (attr) el.setAttribute(attr,nl); else el.textContent=nl;
  el.setAttribute(attr?'data-en-'+attr:'data-en',en);
}
function points(root,items) {
  const list=root.querySelector('.ticks'), sample=list.firstElementChild;
  list.replaceChildren(...items.map(text=>{
    const row=sample.cloneNode(true);
    put(row.querySelector('span'),text);
    return row;
  }));
}
function mark(el,action) {
  if (action.hidden) { el.hidden=true; return; }
  if (el.matches('.review-cta')) {
    const block=action.type==='cta';
    put(el.querySelector('strong'),block?action.question:action.label);
    el.querySelector('.review-ask').hidden=!block;
    if (block) {
      put(el.querySelector('.review-benefit'),action.explanation);
      put(el.querySelector('.review-ask [data-en]'),action.label);
    }
  } else put(el.querySelector('[data-en]')||el,action.label);
  el.dataset.target=actionTarget(action);
}
function applyServices(doc,data) {
  const get=sel=>doc.querySelector(sel);
  const base = ['.offer.freelance','#samenwerking-title','#samenwerking','#service-menu [data-info="samenwerking"]','.menu-services [data-info="samenwerking"]'].map(sel=>get(sel)?.cloneNode(true));
  const comparison=get('#dossier').cloneNode(true);
  const tabList=get('.plan-tabs').cloneNode(true);
  for (const service of data.services) {
    const {id,name,detail,plans,visible}=service;
    const standard=serviceTypes[id];
    let card,heading,section,links;
    if (standard) {
      card=get(standard[0]);
      heading=doc.getElementById(id+'-title');
      section=doc.getElementById(id);
      links=all(doc,`#service-menu [data-info="${id}"],.menu-services [data-info="${id}"]`);
    } else {
      const [copy,title,body,...menu]=base.map(el=>el?.cloneNode(true));
      card=copy; heading=title; section=detail?body:comparison.cloneNode(true); links=menu;
      heading.id=id+'-title';
      section.id=id;
      if (detail) section.classList.add('service-detail');
      else {
        const tabs=tabList.cloneNode(true);
        tabs.dataset.section=id;
        get('#info .dialog-body').before(tabs);
      }
      get('#info .close').before(heading);
      // Keep the shared phone link after every service, including custom ones.
      get('#info .call-alternative').before(section);
    }
    links.forEach((el,i)=>{
      el.dataset.info=id;
      put(el.querySelector('span'),name);
      el.hidden=!visible;
      get((i?'.menu-services':'#service-menu')+' > a[href$="#trainingen"]').before(el);
    });
    put(heading.lastElementChild,name);
    put(heading.firstElementChild,service.section);
    if (card) {
      card.hidden=!visible;
      get('.service-grid').append(card);
      put(card.querySelector('h3'),name);
      put(card.querySelector('p'),service.description);
      put(card.querySelector('.type small'),service.unit);
      const min=Math.min(...plans.map(p=>Number(p.price)));
      put(card.querySelector('.type > span'),plans.length?['Vanaf € '+min,'From € '+min]:service.rate);
      points(card,service.points);
      mark(card.querySelector('.btn'),service.action);
    }
    put(section.querySelector(detail?'.assignment-rate span':'.small'),service.note);
    if (detail) {
      put(section.querySelector('p'),detail.description);
      put(section.querySelector('.assignment-rate strong'),detail.rate);
      points(section,detail.points);
      mark(section.querySelector('.btn'),detail.action);
      if (!detail.phone) section.querySelector('[data-call]')?.remove();
    }
    if (detail) continue;
    const tabs=get('.plan-tabs[data-section="'+id+'"]'), comparisonGrid=section.querySelector('.compare');
    tabs.setAttribute('aria-label',name[0]);
    tabs.setAttribute('data-en-label',name[1]||name[0]);
    tabs.replaceChildren();
    comparisonGrid.replaceChildren();
    for (const [index,p] of plans.entries()) {
      const tab=tabList.firstElementChild.cloneNode(true);
      const panel=comparison.querySelector('.price-block').cloneNode(true);
      tab.id=p.id+'-tab';
      panel.id=p.id+'-panel';
      tab.setAttribute('aria-controls',panel.id);
      tab.setAttribute('aria-selected',String(index===0));
      tab.tabIndex=index===0?0:-1;
      tabs.append(tab);
      comparisonGrid.append(panel);
      put(tab.querySelector('span'),p.tab);
      const price='€ '+p.price;
      put(tab.querySelector('small'),(p.period==='month'||(!p.period&&id==='abonnementen'))?[price+' / mnd',price+' / mo']:[price,price]);
      panel.querySelector('strong').textContent=price;
      put(panel.querySelector('h3'),p.name);
      put(panel.querySelector('.price span'),p.unit);
      put(panel.querySelector('.price+p'),p.description);
      points(panel,p.points);
      mark(panel.querySelector('.btn'),p.action);
    }
  }
  for(const a of all(doc,'.menu-services > a[href$="#trainingen"] span, #service-menu a[href$="#trainingen"] span')) put(a,data.sections.trainingen.texts[0]);
}
function applyQuestions(doc,faq) {
  const list=doc.querySelector('.faq');
  if (!list) return;
  const sample=list.firstElementChild;
  list.replaceChildren(...faq.map(f=>{
    const row=sample.cloneNode(true);
    put(row.querySelector('summary span'),f.question);
    put(row.querySelector('p'),f.answer);
    mark(row.querySelector('button'),f.action);
    if (f.source[0]?.startsWith('https://')) {
      const link=doc.createElement('a');
      link.className='source'; link.href=f.source[0]; link.target='_blank'; link.rel='noopener noreferrer';
      put(link,[f.source[1]||f.source[0],f.source[2]]);
      row.append(link);
    }
    return row;
  }));
}
function applyTargets(doc,data,docs) {
  for (let el of all(doc,'[data-target]')) {
    const target=el.dataset.target;
    const [type,key]=target.split(':');
    const modal=['info','contact'].includes(type);
    const tag=modal?'button':'a';
    if (!el.matches(tag)) {
      const replacement=doc.createElement(tag);
      for (const attr of el.attributes) replacement.setAttribute(attr.name,attr.value);
      replacement.append(...el.childNodes);
      el.replaceWith(replacement);
      el=replacement;
    }
    for (const attr of ['data-contact','data-info','data-option','href','type','aria-haspopup','data-target']) el.removeAttribute(attr);
    if (modal) {
      el.setAttribute('aria-haspopup','dialog');
      el.type='button';
      if (type==='contact') el.dataset.contact=Object.hasOwn(data.topics,key)?key:'algemeen';
      else {
        const owner=data.services.find(s=>s.plans.some(p=>p.id===key));
        if (owner) el.dataset.option=key;
        el.dataset.info=owner?.id||key;
        if (!doc.getElementById(el.dataset.info) || data.services.some(s=>s.id===el.dataset.info&&!s.visible)) el.hidden=true;
      }
    } else if (type==='phone') el.href=doc.querySelector('.head-actions .call-link').getAttribute('href');
    else if (validSource(target)) {
      el.href=target;
      el.rel='noopener noreferrer';
      el.target='_blank';
    } else if (type==='doc') {
      const entry=docs.find(d=>d.id===key);
      if (entry) el.href='/?pagina='+entry.slug;
      else el.hidden=true;
    } else if (target.startsWith('#')) el.href=target;
    else el.hidden=true;
    if (el.classList.contains('credential')) {
      el.removeAttribute('aria-label');
      el.removeAttribute('data-en-label');
    }
    if (el.hidden && el.parentElement.classList.contains('plan-action')) el.parentElement.hidden=true;
  }
}
function applyLegal(doc,data) {
  const get=selector=>doc.querySelector(selector);
  const node=(tag,text)=>{
    const el=doc.createElement(tag);
    if(text) put(el,text);
    return el;
  };
  const details=privacy=>{
    const list=node('dl');
    list.className='public-details';
    for(const {label,value,href} of publicRows(data,privacy)) {
      const line=node('dd');
      if(href) {
        const link=node('a');
        link.href=href;
        link.textContent=value;
        if(href.startsWith('https:')) {link.target='_blank';link.rel='noopener noreferrer';}
        line.append(link);
      } else line.textContent=value;
      list.append(node('dt',label),line);
    }
    return list;
  };
  function notice(key,group='privacy') {
    const pair=translated(data[group][key]);
    if(!pair[0]) return null;
    const paragraph=node('p',pair);
    paragraph.className='public-notice';
    return paragraph;
  }
  const footer=get('.foot-legal');
  const terms=termsLink(data.company.terms_url);
  if(terms) {
    const link=node('a',companyFields.terms_url);
    link.href=terms;
    link.target='_blank';
    link.rel='noopener noreferrer';
    footer.querySelector('.cookie-settings').before(link);
  }
  const numbers=registrationNumbers(data.company);
  if(numbers.length) {
    const row=node('div');
    row.className='foot-numbers';
    for(const text of numbers) row.append(node('span',text));
    get('.foot-meta').append(row);
  }
  const heading=['Bedrijfsgegevens','Company details'];
  const button=node('button',heading);
  button.type='button';
  button.dataset.info='bedrijf';
  button.setAttribute('aria-haspopup','dialog');
  if(data.email||Object.values(data.company).some(Boolean)||Object.values(data.business).some(pair=>pair.some(Boolean)))
    footer.querySelector('[data-info="privacy"]').before(button);
  const title=get('#privacy-title').cloneNode(false);
  title.id='bedrijf-title';
  title.append(node('span',heading));
  get('#privacy-title').after(title);
  const company=node('section');
  company.id='bedrijf';
  company.hidden=true;
  company.append(details(false));
  for(const [key,nl,en] of fieldsOf(businessGroups)) {
    const paragraph=notice(key,'business');
    if(paragraph) company.append(node('h3',[nl,en]),paragraph);
  }
  const privacy=get('#privacy');
  privacy.before(company);
  const contact=privacy.querySelector('h3 + p');
  const employee=get('#cookie-details').previousElementSibling;
  const newsletter=get(privacyDefaults.newsletter_intro);
  const who=node('div');
  who.append(node('h3',['Organisatie en contact','Organisation and contact']),details(true));
  privacy.prepend(who);
  const contactExtra=node('div'),employeeExtra=node('div'),newsletterExtra=node('div');
  contact.after(contactExtra);
  employee.after(employeeExtra);
  newsletter.after(newsletterExtra);
  const general=node('div');
  // The final visit paragraph is also used by the automatic Analytics explanation.
  privacy.querySelector(':scope > h3:last-of-type').before(general);
  for(const [key,nl,en] of fieldsOf(privacyGroups)) {
    if(key==='maintenance') continue;
    const p=notice(key);
    if(!p) continue;
    if(privacyDefaults[key]) get(privacyDefaults[key]).replaceWith(p);
    else if(key==='controller') who.append(p);
    else if(key.startsWith('contact_')||key==='phone') contactExtra.append(p);
    else if(key.startsWith('newsletter_')) newsletterExtra.append(p);
    else if(key.startsWith('expert_')) get('#privacy [data-expert-privacy]').append(p);
    else if(key.startsWith('employee_')) employeeExtra.append(p);
    else if(key==='cookies'||key==='analytics') get('#cookie-details').append(p);
    else general.append(node('h3',[nl,en]),p);
  }
  // The newsletter sits directly above the footer's privacy button.
  const signupNotice=notice('newsletter_summary');
  if(signupNotice) get('#newsletter-form .newsletter-fields').append(signupNotice);
  // Open the policy separately from the other dialogs to keep entered data intact.
  for(const [selector,key] of [['#contact .form-error','contact_summary'],['#expert-form [data-privacy-copy]',null]]) {
    const block=node('div');
    block.className='policy-link';
    const summary=key&&notice(key);
    if(summary) block.append(summary);
    const link=node('a',['Privacyverklaring','Privacy policy']);
    link.href='#privacy';
    link.target='_blank';
    link.rel='noopener';
    block.append(link);
    get(selector).before(block);
  }
}
function applyDocument(doc,data,docs,slug) {
  const get=sel=>doc.querySelector(sel);
  const onHome=!!get('.hero');
  for (const [id,section] of Object.entries(data.sections)) {
    if (id==='meta' && !onHome) continue;
    const {texts,buttons,calls}=bindings(doc,id);
    texts.forEach(({el,attr},i)=>put(el,section.texts[i],attr));
    buttons.forEach((el,i)=>mark(el,section.actions[i]));
    if (section.phone===false) calls.forEach(el=>el.remove());
    if (onHome && section.image) {
      const img=get(groups[id][1]+' img');
      img.setAttribute('src','assets/'+section.image);
      if (id==='hero' && section.image!=='gesprek.webp') get('.hero-image source')?.remove();
    }
  }
  const phone=get('.head-actions .call-link');
  const tel=data.phone.replace(/[^\d+]/g,'').replace(/^00/,'+').replace(/^0/,'+31');
  phone.href='tel:'+tel;
  phone.querySelector('span').textContent=data.phone;
  phone.setAttribute('aria-label','Bel Verzuimproof op '+data.phone);
  phone.setAttribute('data-en-label','Call Verzuimproof on '+data.phone);
  if (data.email) {
    const a=get('.foot-email');
    a.href='mailto:'+data.email;
    a.querySelector('span').textContent=data.email;
    a.hidden=false;
  }
  for (const page of docs.filter(d=>d.kind==='page' && d.footer)) {
    const a=doc.createElement('a'); a.href='/?pagina='+page.slug;
    put(a,page.title); get('.foot-primary').append(a);
  }
  applyServices(doc,data);
  applyQuestions(doc,data.faq);
  const archive=data.archive;
  if (get('.archive')) {
    put(get('.archive h1'),archive.name);
    put(get('.archive > .wrap > .back span'),archive.back);
    put(get('title'),archive.name.map(t=>t+' | Verzuimproof'));
    put(get('meta[name=description]'),archive.description,'content');
  }
  if (docs.find(d=>d.slug===slug)?.kind==='article') put(get('.story .back span'),archive.name);
  put(get('.all-articles span'),archive.more);
  put(get('.read-next span'),archive.next);
  put(get('.story-sources strong'),archive.sources);
  for (const el of all(doc,'.article-card .reading-link span')) put(el,archive.read);
  if (onHome) for (const id of data.order) {
    const section=get(groups[id][1].split(',')[0]).closest('section');
    section.hidden=!data.sections[id].visible || (id==='artikelen'&&!docs.some(d=>d.kind==='article'));
    // Keep visible sections adjacent even if an intermediate one is hidden.
    if(section.hidden) get('main').prepend(section);
    else get('main').append(section);
  }
  if (data.single) {
    get('#language').hidden=true;
    get('.menu-language-row').hidden=true;
  }
  applyTargets(doc,data,docs);
  applyLegal(doc,data);
}
function applyPaths(doc,data,pages,slug,preview,published) {
  for (const img of all(doc,'img,source')) {
    const attr=img.matches('source')?'srcset':'src';
    const name=img.getAttribute(attr).split('/').pop();
    const url=imageUrl(name,assets);
    if(preview && !url && data.uploads.includes(name)) {
      img.removeAttribute(attr);
      img.dataset.previewPhoto=name;
    } else img.setAttribute(attr,url);
  }
  for (const a of all(doc,'a[href]')) {
    const href=a.getAttribute('href');
    if (/^(https?:|tel:|mailto:)/.test(href)) continue;
    const {page,hash}=resolveTemplateLink(href,slug);
    const id=hash.slice(1);
    if (id && data.sections[id]?.visible===false) a.hidden=true;
    if (href.startsWith('#') && (!slug || !data.order.includes(id))) continue;
    if(published) {
      const match=data.docs.find(d=>d.slug===page);
      a.setAttribute('href',pathFor(page,match?.kind)+hash);
      continue;
    }
    if (page && !pages.has('artikelen/'+page+'.html') && !pages.has('paginas/'+page+'.html')) {
      a.hidden=true; continue;
    }
    const params=new URLSearchParams();
    if (preview) params.set('voorbeeld',preview);
    if (page) params.set('pagina',page);
    a.setAttribute('href','/'+(params.size?'?'+params:'')+hash);
  }
}

function previewPhotos(key) {
  const images=all(document,'img[data-preview-photo]');
  if(!images.length) return;
  const pending=new Set(images.map(el=>el.dataset.previewPhoto));
  const channel=new BroadcastChannel('vp-preview-'+key);
  const timer=setTimeout(()=>channel.close(),30000);
  channel.onmessage=({data})=>{
    if(data?.type!=='image'||!pending.delete(data.name)) return;
    if(data.image) for(const img of images)
      if(img.dataset.previewPhoto===data.name) img.src=data.image;
    if(!pending.size) {clearTimeout(timer);channel.close();}
  };
  for(const name of pending) channel.postMessage({type:'photo',name});
}

export async function receivePreview(key) {
  if(!/^[a-f0-9-]{36}$/.test(key)) throw Error('Ongeldig voorbeeld.');
  const channel=new BroadcastChannel('vp-preview-'+key);
  try {
    return await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Dit voorbeeld is verlopen. Open een nieuw voorbeeld vanuit het beheer.')),4000);
      channel.onmessage=({data})=>{if(data?.work){clearTimeout(timer);resolve(data);}};
      channel.postMessage({type:'ready',slug:new URLSearchParams(location.search).get('pagina')});
    });
  } finally {channel.close();}
}
export function mount(params,record) {
  const preview=params.get('voorbeeld');
  if(preview) for(const [name,image] of Object.entries(record?.media||{})) rememberImage(name,image);
  const data=resolveCtas(record?.work || initial());
  const direct=location.pathname.match(/^\/artikelen\/([a-z0-9-]+)\.html$/)?.[1];
  const slug=params.get('pagina') || data.docs.find(d=>d.id===direct)?.slug || direct;
  const docs=data.docs.filter(d=>d.status==='published'||(preview && d.id===record?.selected));
  const pages=renderPages(template,docs.map(asEntry),record?.publication);
  const page=slug && (pages.get('artikelen/'+slug+'.html') || pages.get('paginas/'+slug+'.html'));
  const doc=new DOMParser().parseFromString((page||pages.get('index.html')).html,'text/html');
  applyDocument(doc,data,docs,page?slug:null);
  applyPaths(doc,data,pages,page?slug:null,preview,!!record?.publication);
  for (const selector of ['title','meta[name=description]']) document.querySelector(selector).replaceWith(doc.querySelector(selector));
  // The freshly mounted template starts in Dutch, even on an English server route.
  document.documentElement.lang=doc.documentElement.lang;
  document.body.replaceWith(doc.body);
  if(preview) previewPhotos(preview);
  const open=params.get('venster');
  const messages=group=>Object.fromEntries(Object.entries(group).map(([id,text])=>[id,value(text)]));
  return {topics:messages(data.topics),responses:messages(data.responses),errors:messages(data.errors),
    language:data.language,single:data.single,preview:!!preview,previewCookies:preview && open==='cookies',
    measurementId:preview ? record?.measurementId : undefined,
    email:data.email,privacyEmail:data.company.privacy_email,
    open:location.hash==='#privacy'?'privacy':preview && (open==='contact'||['crov','privacy','bedrijf'].includes(open)||data.services.some(s=>s.id===open)) ? open : null,
    option:params.get('optie')};
}
