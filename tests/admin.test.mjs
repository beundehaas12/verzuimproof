import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {serve} from '../server.mjs';
import {makeWorkspace} from '../cms.mjs';
import {readArticles,renderPages} from '../articles.mjs';
import * as repository from '../src/cms/repository.js';

const files=await readdir(new URL('../dist/assets/',import.meta.url));
const fileFor=name=>files.find(file=>file.startsWith(name+'.')&&file.endsWith('.js'));
const content=await import('../dist/assets/'+fileFor('content'));
const seed=(await import('../dist/assets/'+fileFor('seed'))).default;
const {mountExpiryNotice,mountExperts}=await import('../dist/assets/'+fileFor('experts'));

test('Het overzicht vraagt alleen het aantal bijna verlopen cv’s op en toont de selectie bij een positief aantal',async()=>{
  const root={isConnected:true};
  const commands=[];
  for(const expiring of [1,32,0]) {
    await mountExpiryNotice(root,async command=>{
      commands.push(command);
      return {expiring};
    });
    if(expiring===0) assert.equal(root.innerHTML,'');
    else {
      assert.match(root.innerHTML,/href="#experts\/binnenkort"/);
      assert.match(root.innerHTML,expiring===1?/1 cv verloopt binnen 2 maanden/:/32 cv’s verlopen binnen 2 maanden/);
    }
  }
  assert.deepEqual(commands,['expert_expiry','expert_expiry','expert_expiry']);
  await mountExpiryNotice(root,async()=>{throw Error();});
  assert.match(root.innerHTML,/Vervaldata niet opgehaald/);
});

test('De selectie vraagt bijna verlopen cv’s op, markeert de datum en toont geen ongefilterde resultaten',async()=>{
  const row={first_name:'Test',last_name:'Voorbeeld',email:'test@example.invalid',phone:'0612345678',
    consented_at:'2026-01-03T11:00:00Z',expires_at:'2027-01-03T02:15:00Z',expiring:true};
  const results={setAttribute(){}};
  const fields={h2:{},input:{value:' test '},'.expert-results':results};
  const root={isConnected:true,querySelector:key=>fields[key],addEventListener(){}};
  const calls=[];
  const render=rows=>mountExperts(root,{expiring:true,request:async(command,payload)=>{
    calls.push({command,payload});
    return {rows,total:rows.length};
  }});
  await render([row]);
  assert.deepEqual(calls,[{command:'experts',payload:{query:'test',offset:0,expiring:true}}]);
  assert.match(results.innerHTML,/class="expert-soon".*Vervalt op 3 jan\.? 2027/);
  await render([{...row,expiring:false}]);
  assert.doesNotMatch(results.innerHTML,/test@example/);
  assert.match(results.innerHTML,/role="alert"/);
  fields.input.value='';
  await render([]);
  assert.match(results.innerHTML,/Er verlopen geen cv’s binnen 2 maanden/);
});

async function get(path) {
  let body;
  await serve({url:path,method:'GET'},{
    writeHead(status){assert.equal(status,200,path);return this;},
    end(data){body=data.toString();}
  });
  return body;
}

test('Beheer werkt op alle lokale instaproutes en laadt alleen eigen modules',async()=>{
  const shell=await get('/admin');
  assert.equal(await get('/admin/'),shell);
  assert.equal(await get('/admin/index.html'),shell);
  assert.match(shell,/noindex,nofollow/);
  assert.ok(shell.includes('/assets/'+fileFor('admin')));
  for (const [,url] of shell.matchAll(/(?:src|href)="([^"]+)"/g)) await get(url);
  for(const name of files.filter(file=>file.endsWith('.js'))) {
    const source=await get('/assets/'+name);
    for(const [,dependency] of source.matchAll(/from '\.\/([^']+\.js)'/g)) assert.ok(files.includes(dependency),dependency);
  }
  const main=await get('/assets/'+fileFor('app'));
  assert.ok(main.includes('/assets/'+fileFor('admin')));
  assert.ok(main.includes('/assets/'+fileFor('preview')));
  const admin=await get('/assets/'+fileFor('admin'));
  const login=admin.match(/<form id="login".*?<\/form>/s)[0];
  assert.match(login,/type="password"/);
  assert.match(login,/name="email" type="email".*required/);
  assert.match(login,/autocomplete="username"/);
  assert.match(login,/name="password".*required/);
  assert.match(admin,/fetch\('\/api\/admin'/);
  assert.doesNotMatch(admin,/Activeren|Activeer je account|Bevestigingsmail|vp\.session|sessionStorage|beide velden leeg|sb_secret_|sb_publishable_/);
});
test('Dev en productie gebruiken dezelfde pagina en artikelen als uitgangspunt',async()=>{
  const modules=new Map();
  const dev=await makeWorkspace((name,body)=>{modules.set(name,body);return 'assets/'+name;});
  assert.match(dev.html,/src="\/assets\/admin.js"/);
  assert.match(dev.script,/import\('?"?\/assets\/preview.js/);
  assert.ok(modules.get('admin.css').includes('url(dm-sans.woff2)'));
  assert.deepEqual(seed.articles,await readArticles());
  assert.equal(seed.template,await readFile(new URL('../src/index.html',import.meta.url),'utf8'));
  for(const src of Object.values(seed.assets)) await get(src);
});
test('Dupliceren zet het label per taal achter de volledige titel en houdt het origineel intact',()=>{
  const source=content.createDocument('article');
  Object.assign(source,{status:'published',slug:'verzuimtraining',
    title:['Zo oefen je een','How to practise a sick call'],accent:['verzuimgesprek','']});
  source.body[0].blockId='origineel';
  source.body.push({type:'cta',blockId:'tweede',ctaId:'gedeeld'});
  const before=structuredClone(source);
  const copy=content.duplicateDocument(source,[source]);
  assert.equal(content.fullTitle(copy),'Zo oefen je een verzuimgesprek (kopie)');
  assert.equal(content.fullTitle(copy,1),'How to practise a sick call (copy)');
  assert.equal(copy.title[0],source.title[0]);
  assert.equal(copy.status,'draft');
  assert.notEqual(copy.id,source.id);
  assert.equal(copy.slug,'verzuimtraining-kopie');
  assert.ok(copy.body.every(block=>!block.blockId));
  assert.equal(copy.body[1].ctaId,'gedeeld');
  copy.body[0].text[0]='Aangepast';
  assert.deepEqual(source,before);
  const second=content.duplicateDocument(copy,[source,copy]);
  assert.equal(content.fullTitle(second),'Zo oefen je een verzuimgesprek (kopie 2)');
  assert.equal(second.slug,'verzuimtraining-kopie-2');
  const third=content.duplicateDocument(source,[source,copy,second]);
  assert.equal(third.slug,'verzuimtraining-kopie-3');
  assert.equal(content.fullTitle(third,1),'How to practise a sick call (copy 3)');
});

test('Een paginakopie houdt een ontbrekende vertaling leeg',()=>{
  const page=content.createDocument('page');
  page.title=['Onze aanpak',''];
  const copy=content.duplicateDocument(page,[page]);
  assert.deepEqual(copy.title,['Onze aanpak (kopie)','']);
  assert.deepEqual(copy.accent,['','']);
  assert.equal(copy.slug,'onze-aanpak-kopie');
  assert.equal(copy.status,'draft');
});

test('Een nieuw artikel ondersteunt tekst, losse CTA’s, extra contactblokken en de afsluiting',()=>{
  const d=content.createDocument('article');
  assert.equal(d.status,'draft');
  d.title=['Welk <advies>','Which advice'];
  d.accent=['helpt?','helps?'];
  d.slug=content.slugify('Welk àdvies helpt?');
  d.summary=['Intro & test',''];
  d.body=[
    {type:'p',text:['Inhoud','Content']},
    {type:'link',label:['Vraag over WIA','Ask about WIA'],target:'info:wia'},
    {...content.contactBlock(),question:['Extra vraag','Extra question'],target:'contact:trainingen',phone:false},
    {type:'link',label:['Verborgen','Hidden'],target:'info:plus',hidden:true}
  ];
  const entries=[content.asEntry(d)];
  const pages=renderPages(seed.template,entries);
  const html=pages.get('artikelen/welk-advies-helpt.html').html;
  const story=html.match(/<article class="story".*?<\/article>/s)[0];
  assert.match(story,/Welk &lt;advies&gt;/);
  assert.match(story,/data-en="Intro &amp; test"/);
  assert.match(story,/data-target="info:wia"/);
  assert.match(story,/data-target="contact:trainingen"/);
  assert.equal(story.match(/<aside /g).length,2);
  assert.equal(story.match(/data-call/g).length,1);
  assert.doesNotMatch(story,/Verborgen|<advies>/);
  d.contact.hidden=true;
  const noClosing=renderPages(seed.template,[content.asEntry(d)]).get('artikelen/'+d.slug+'.html').html;
  assert.equal(noClosing.match(/class="story-contact"/g).length,1);
});
test('Een losse pagina verschijnt buiten de kennisbank',()=>{
  const d=content.createDocument('page');
  d.slug='onze-mensen';
  d.title=['Onze mensen','Our team'];
  const pages=renderPages(seed.template,[...seed.articles,content.asEntry(d)]);
  const html=pages.get('paginas/onze-mensen.html').html;
  assert.match(html,/data-source="Pagina · Onze mensen"/);
  assert.doesNotMatch(html,/class="story-time"|class="read-next"/);
  assert.doesNotMatch(pages.get('artikelen/overzicht.html').html,/onze-mensen/);
});
test('Publicatie benoemt de ontbrekende vertalingen op hun plek tussen de andere blokken',()=>{
  const article=content.createDocument('article');
  Object.assign(article,{title:['Oefenen','Practice'],summary:['Intro','Intro'],category:['Training','Training'],
    alt:['Een groep','A group'],body:[
      {type:'p',text:['Start','Start']},{type:'link',ctaId:'library'},
      {type:'h2',text:['Voorbereiden',' ']},{type:'p',text:['Vervolg','Next']},
      {type:'cta',ctaId:'extra'},{type:'blockquote',text:['Citaat','']},
      {type:'p',text:['Slot','']},{type:'h2',hidden:true,text:['','']}
    ]});
  const before=structuredClone(article);
  const gaps=content.publicationGaps(article,{single:false});
  assert.deepEqual(gaps.map(g=>[g.label,g.field,g.lang]),[
    ['Blok 3 · Tussenkop','body.2.text.1',1],
    ['Blok 6 · Citaat','body.5.text.1',1],
    ['Blok 7 · Alinea','body.6.text.1',1]
  ]);
  assert.equal(gaps[0].source,'Voorbereiden');
  assert.deepEqual(content.publicationGaps(article,{single:true,language:'nl'}),[]);
  assert.deepEqual(content.publicationGaps(article,{single:true,language:'en'}),gaps);
  assert.deepEqual(article,before);
  for(const block of article.body) if(block.text) block.text[1]='Complete';
  assert.deepEqual(content.publicationGaps(article,{}),[]);
});

test('De publicatiecontrole volgt de taal van de velden en slaat optionele tekst over',()=>{
  const doc=content.createDocument('page');
  Object.assign(doc,{title:['','Team'],body:[{type:'p',text:['Team','Team']}],
    sources:[['https://example.org','Bron','']]});
  assert.deepEqual(content.publicationGaps(doc,{}).map(g=>g.field),['title.0','sources.0.2']);
  doc.kind='article';
  assert.deepEqual(content.publicationGaps(doc,{single:true,language:'en'}).map(g=>g.field),
    ['summary.1','sources.0.2','category.1','alt.1']);
  assert.deepEqual(content.publicationGaps({...doc,compact:true},{}),[]);
});

test('Publiceren vraagt één categoriekeuze voor beide talen en laat de boventitel van pagina’s vrij',()=>{
  const doc=content.createDocument('article');
  const categories=()=>content.publicationGaps(doc,{}).filter(g=>g.field.startsWith('category.'));
  assert.equal(categories().length,1);
  assert.equal(categories()[0].choice,true);
  doc.category=['Ziekmelding','Sick leave'];
  assert.deepEqual(categories(),[]);
  doc.kind='page';
  doc.category=['',''];
  assert.deepEqual(categories(),[]);
  doc.category=['Ziekmelding',''];
  assert.equal(categories()[0].field,'category.1');
});

test('Validatie bewaart onvoltooide concepten en weigert ongeldige publicatie',()=>{
  const doc=content.createDocument('article');
  const data={phone:'085-8008533',email:'',topics:{},faq:[],services:[],docs:[doc]};
  assert.equal(content.validate(data),undefined);
  assert.ok(content.validate(data,doc.id));
  doc.status='published';
  doc.slug='overzicht';
  assert.match(content.validate(data)[1],/webadres/);
  doc.slug='aanpak';
  doc.title[0]='Onze aanpak';
  doc.summary[0]='Intro';
  doc.body[0].text[0]='Tekst';
  doc.sources=[['javascript:void(0)','Klik','Click']];
  assert.match(content.validate(data)[1],/HTTPS/);
  doc.sources=[];
  assert.equal(content.validate(data),undefined);
  data.docs.push(structuredClone(doc));
  assert.match(content.validate(data)[1],/webadres/);
  data.phone='geen telefoonnummer';
  assert.equal(content.validate(data)[0],'contact');
});
test('Opslaan, voorbeeld en publicatie blijven gescheiden en beschermen tegen een verouderd tabblad',()=>{
  const values=new Map();
  const prev=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(key,val)=>values.set(key,val),getItem:key=>values.get(key),removeItem:key=>values.delete(key)
  }});
  try {
    const record=repository.save({phone:'085-8008533'},undefined,['Contact']);
    assert.equal(repository.read('live'),null);
    repository.publish(record.revision);
    repository.write('preview',{work:{phone:'085-1234567'}});
    assert.equal(repository.read('live').work.phone,'085-8008533');
    assert.equal(repository.read('preview').work.phone,'085-1234567');
    assert.throws(()=>repository.save({},undefined,[]),/ander tabblad/);
    assert.throws(()=>repository.publish(0),/gewijzigd/);
  } finally {
    if(prev)Object.defineProperty(globalThis,'localStorage',prev);
    else delete globalThis.localStorage;
  }
});
