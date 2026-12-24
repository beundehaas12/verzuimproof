import test from 'node:test';
import {readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {convert,layout} from '../src/cms/convert.js';
import {categoryChoice,categoryKey,categoryOptions} from '../src/cms/categories.js';
import {moveBlock} from '../src/cms/blocks.js';
import {itemPlan,itemWork,retainEdits} from '../src/cms/item-save.js';
import {assemble,changesFor,cmsError,normalizeLegacy} from '../src/cms/workspace.js';
import {legalError,legalColumns,readLegal,publicRows,translated,companyFields,fieldsOf,businessGroups,privacyGroups} from '../src/cms/legal.js';
import {pathFor,resolveTemplateLink,routeForURL,translatePath} from '../src/cms/routes.js';
import {mediaRequest} from '../src/cms/media.js';
import {siteApi} from '../api/site.mjs';

const pair=s=>[s,s+' EN'];
const slot={type:'link',ctaId:'question',hidden:false};
function fixture() {
  const sections={};
  for(const [name,[,texts,zones]] of Object.entries(layout)) {
    sections[name]={texts:texts.split(' ').map(pair),actions:zones?zones.split(' ').map(()=>slot):[],visible:true};
  }
  sections.hero.image='gesprek.webp';
  sections.werkwijze.image='werkwijze.webp';
  const content={
    sections,order:['hero','diensten','werkwijze','trainingen','artikelen','vragen','closing'],
    archive:Object.fromEntries(['name','description','more','read','next','back','sources'].map(k=>[k,pair(k)])),
    phone:'085-8008533',email:'',topics:{vragen:pair('Vraag')},responses:{phone:pair('Bellen')},errors:{email:pair('Mail')},
    single:false,language:'nl',uploads:[],
    services:[{id:'dossier',name:pair('Dossier'),visible:true,description:pair('Controle'),section:pair('Diensten'),
      unit:pair('per dossier, excl. btw'),points:[pair('Pluspunt')],note:pair('Uitleg'),action:slot,
      plans:[{id:'test',name:pair('Test'),description:pair('Details'),price:'149',unit:pair('per dossier, excl. btw'),
        points:[pair('Inbegrepen')],tab:pair('Kort'),action:slot}]}],
    faq:[{id:'faq1',question:pair('Hoe?'),answer:pair('Zo.'),action:slot,source:['https://example.org',...pair('Bron')]}],
    ctas:[{id:'question',type:'link',label:pair('Bespreken'),target:'contact:vragen',name:'Contact'}],
    docs:[{id:'test',kind:'article',date:'2026-12-22',time:'T11:00:00+01:00',title:pair('Test'),accent:pair('titel'),
      status:'published',image:'training.webp',alt:pair('Cursus'),category:pair('Trainingen'),summary:pair('Intro'),slug:'test',
      body:[{type:'p',text:pair('Eerste tekst')},slot],contact:slot,sources:[]}]
  };
  const {records,files}=convert({version:2,content});
  return {
    items:records.map(r=>({key:r.data.stable_key,id:r.id,live:r.data,lock:3,intent:'publish'})),
    assets:Object.entries(files).map(([name,id])=>({name,id,path:name,bucket:'bundled'}))
  };
}

test('Beide talen, dienstprijzen, onderwerpen, bronnen en artikelblokken blijven intact',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  assert.deepEqual(changesFor(snapshot,work),[]);
  assert.equal(work.sections.mobile.texts[5][1],'mobile.faq EN');
  assert.equal(work.services[0].plans[0].price,'149');
  assert.equal(work.docs[0].time,'T11:00:00+01:00');
  assert.equal(work.faq[0].source[0],'https://example.org');
  assert.equal(work.docs[0].body[1].ctaId,'question');
  work.sections.hero.texts[2][1]='Another title';
  const [change,...rest]=changesFor(snapshot,work);
  assert.equal(change.lock,3);
  assert.equal(change.data.stable_key,'section.hero');
  assert.equal(change.data.translations[1].copy.accent,'Another title');
  assert.equal(rest.length,0);
});
test('Een CTA verplaatsen wijzigt de volgorde en behoudt de blok-ID',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  const cta=work.docs[0].body[1];
  work.docs[0].body.reverse();
  work.docs[0].body.splice(1,0,{type:'p',text:pair('Tussenin')});
  const changes=changesFor(snapshot,work);
  assert.equal(changes.length,1);
  const blocks=changes[0].data.blocks;
  assert.equal(blocks[0].block_id,cta.blockId);
  assert.equal(new Set(blocks.map(b=>b.block_id)).size,blocks.length);
  assert.equal(blocks[0].ref_item_id,snapshot.items.find(r=>r.key==='cta.question').id);
});
test('Concepten, verwijderingen en wijzigingen komen niet in de publieke weergave terecht',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  work.docs[0].status='draft';
  work.docs[0].title[0]='Privé';
  const [change]=changesFor(snapshot,work);
  assert.equal(change.intent,'keep');
  const doc=snapshot.items.find(i=>i.id===change.id);
  doc.intent=change.intent;
  doc.draft=change.data;
  assert.equal(assemble(snapshot).docs[0].title[0],'Privé');
  assert.equal(assemble(snapshot,false).docs[0].title[0],'Test');
  doc.intent='remove';
  assert.equal(assemble(snapshot).docs.length,0);
  assert.equal(assemble(snapshot,false).docs.length,1);
});
test('Nieuwe CTA en nieuw artikel delen hetzelfde doel in één opslagverzoek',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  work.ctas.push({...work.ctas[0],id:'nieuw',target:'info:test'});
  work.docs.push({...work.docs[0],id:'nieuw',slug:'nieuw',contact:{...slot,ctaId:'nieuw'}});
  const updates=changesFor(snapshot,work);
  const article=updates.find(u=>u.data.kind==='article'),cta=updates.find(u=>u.data.kind==='cta');
  assert.equal(cta.lock,0);
  assert.equal(cta.data.actions[0].kind,'plan');
  assert.equal(article.data.blocks.at(-1).ref_item_id,cta.id);
});
test('Versieconflicten, ongeldige invoer en afgeschermde backendfouten',()=>{
  assert.match(cmsError({message:'cms.review_changed'}),/herlaad/);
  assert.doesNotMatch(cmsError({message:'database secret'}),/secret/);
  const snapshot=fixture(),work=assemble(snapshot);
  work.services[0].plans[0].price='100 €';
  assert.throws(()=>changesFor(snapshot,work),/prijs/);
});
test('Kennisbank en taalpaden begrijpen ook eerdere query- en HTML-links',()=>{
  const resolve=path=>routeForURL(new URL(path,'https://example.org'));
  assert.equal(resolve('/?pagina=wia-aanvraag&lang=en').requested,'/en/legacy/wia-aanvraag/');
  assert.equal(resolve('/artikelen/wia-aanvraag.html').requested,'/legacy/wia-aanvraag/');
  assert.deepEqual(resolve('/en/knowledge-base/page/3/'),{requested:'/en/knowledge-base/',number:3});
  assert.equal(translatePath(pathFor('overzicht-2'),'en'),'/en/knowledge-base/page/2/');
  assert.equal(translatePath('/en/knowledge-base/wia-aanvraag/','nl'),'/kennisbank/wia-aanvraag/');
  assert.equal(translatePath('/en','nl'),'/');
  assert.equal(translatePath('/kennisbank','en'),'/en/knowledge-base/');
  assert.deepEqual(resolve('/en'),{requested:'/en/',number:1});
  assert.equal(pathFor('over-ons','page'),'/over-ons/');
  assert.throws(()=>pathFor('https://example.org'));
});
test('Een CTA naar Trainingen binnen een artikel verwijst in beide talen naar de startpagina',()=>{
  for(const href of ['#trainingen','../index.html#trainingen']) {
    const {page,hash}=resolveTemplateLink(href,true);
    assert.equal(pathFor(page)+hash,'/#trainingen');
    assert.equal(translatePath(pathFor(page),'en')+hash,'/en/#trainingen');
  }
  assert.equal(resolveTemplateLink('wia-aanvraag.html',true).page,'wia-aanvraag');
  assert.equal(resolveTemplateLink('/?pagina=over-ons',true).page,'over-ons');
});
test('De publieke proxy kan uitsluitend de openbare lezer aanroepen',async()=>{
  let count=0;
  const handle=siteApi(async(url,config)=>{
    count++;
    assert(url.endsWith('/rest/v1/rpc/vp_website'));
    assert.equal(config.headers.authorization,undefined);
    assert.deepEqual(JSON.parse(config.body),{requested:'/kennisbank/',number:1});
    return Response.json({status:200});
  });
  const result={writeHead(status){this.status=status;},end(){}};
  await handle({method:'GET',url:'/api/site?requested=/kennisbank/&command=publish'},result);
  assert.equal(result.status,200);
  await handle({method:'GET',url:'/api/site?requested=//private'},result);
  assert.equal(result.status,400);
  assert.equal(count,1);
});
test('Foto’s krijgen een vaste sleutel, zonder overschrijven en registratie na een succesvolle upload',async()=>{
  const calls=[];
  const id=crypto.randomUUID();
  const client={project:'https://example.org',apikey:'publishable',token:'session',transport:async(url,options)=>{
    calls.push({url,options});return Response.json(true);
  }};
  const upload={id,mode:'upload',stock:false,width:300,height:200,image:'data:image/webp;base64,'+btoa('RIFF0000WEBP')};
  assert.deepEqual(await mediaRequest(client,upload),{uploaded:true});
  assert(calls[0].url.endsWith('uploads/'+id+'.webp'));
  assert.equal(calls[0].options.headers['x-upsert'],'false');
  assert(calls[1].url.endsWith('/vp_register_image'));
  await assert.rejects(mediaRequest(client,{...upload,id:'../foo'}));
  await assert.rejects(mediaRequest(client,{...upload,image:'data:image/svg+xml;base64,a'}));
  assert.equal(calls.length,2);
});


test('Bij een compacte artikelrij worden de originele tekstblokken niet overschreven',()=>{
  const snapshot=fixture(),doc=snapshot.items.find(i=>i.key==='article.test');
  doc.live.compact=true;
  doc.live.blocks=doc.live.blocks.filter(b=>b.kind==='cta');
  delete doc.live.block_texts;
  const work=assemble(snapshot);
  assert.equal(work.docs[0].compact,true);
  work.sections.footer.texts[2][0]='Nieuw label';
  const changes=changesFor(snapshot,work);
  assert.deepEqual(changes.map(r=>r.data.stable_key),['menu.footer']);
  work.docs[0].title[0]='Onbedoeld gewijzigd';
  assert.throws(()=>changesFor(snapshot,work),/Open het artikel/);
});

test('Een ingeplande versie blijft los van de publicatie en wordt zichtbaar in het beheer',()=>{
  const snapshot=fixture(),doc=snapshot.items.find(i=>i.key==='article.test');
  doc.scheduled=structuredClone(doc.live);
  doc.scheduled.translations[0].copy.title='Volgende week';
  assert.equal(assemble(snapshot).docs[0].title[0],'Volgende week');
  assert.equal(assemble(snapshot,false).docs[0].title[0],'Test');
});

test('Server geeft veilige metadata, robots-instructies, taalalternatieven en redirects',async()=>{
  const {publicHTML,pageApi}=await import('../api/page.mjs');
  const snapshot=fixture();
  const doc=snapshot.items.find(i=>i.key==='article.test');
  doc.live.translations[0].copy.title='A & B </title><script>1</script>';
  const page={...snapshot,language:'nl',path:'/kennisbank/test/',status:200};
  const shell='<html><head><title>Start</title><meta name="robots" content="noindex"></head><body><main id="inhoud"></main></body></html>';
  const env={VP_SITE:'server',SITE_URL:'https://example.org',VP_INDEX:'1',VERCEL_ENV:'production'};
  const html=publicHTML(shell,page,env);
  assert.match(html,/A &amp; B &lt;\/title&gt;/);
  assert.doesNotMatch(html,/<script>1/);
  assert.match(html,/href="https:\/\/example.org\/en\/knowledge-base\/test\/"/);
  assert.match(html,/index,follow/);
  assert.match(publicHTML(shell,page,{...env,VERCEL_ENV:'preview'}),/noindex,nofollow/);
  const serve=pageApi(async()=>Response.json({status:301,path:'/kennisbank/test/'}),async()=>shell,env);
  const receiver={writeHead(status,headers){this.status=status;this.headers=headers;},end(){}};
  await serve({method:'GET',url:'/api/page?route=/kennisbank/oud/'},receiver);
  assert.equal(receiver.status,301);
  assert.equal(receiver.headers.Location,'/kennisbank/test/');
});

test('De sitemap gebruikt uitsluitend geldige paden op het ingestelde domein',async t=>{
  const original=process.env.SITE_URL;
  t.after(()=>{if(original===undefined)delete process.env.SITE_URL;else process.env.SITE_URL=original;});
  process.env.SITE_URL='https://example.org';
  const handle=siteApi(async()=>Response.json({status:200,paths:['/','/en/','/kennisbank/test/','//extern.example','/</loc>']}));
  const receiver={writeHead(status,headers){this.status=status;this.headers=headers;},end(body){this.body=body;}};
  await handle({method:'GET',url:'/api/site?requested=sitemap'},receiver);
  assert.equal(receiver.status,200);
  assert.match(receiver.headers['Content-Type'],/xml/);
  assert.equal(receiver.body.match(/<loc>/g).length,3);
  assert.match(receiver.body,/https:\/\/example.org\/kennisbank\/test\//);
  assert.doesNotMatch(receiver.body,/extern/);
});

test('Een ongewijzigde browserversie veroorzaakt geen nieuwe concepten',async()=>{
  const {normalizeLegacy}=await import('../src/cms/workspace.js');
  const snapshot=fixture(),original=assemble(snapshot,false);
  for (const doc of original.docs) for (const block of doc.body) delete block.blockId;
  for (const q of original.faq) delete q.id;
  const local=normalizeLegacy(snapshot,original);
  assert.equal(changesFor(snapshot,local).length,0);
  local.sections.footer.texts[1][0]='Vragen over onze diensten';
  assert.deepEqual(changesFor(snapshot,local).map(c=>c.data.stable_key),['menu.footer']);
});

function applyPlan(snapshot,{changes,ids}) {
  for(const change of changes) {
    let item=snapshot.items.find(row=>row.id===change.id);
    if(!item) {
      item={key:change.data.stable_key,id:change.id,lock:0};
      snapshot.items.push(item);
    }
    assert.equal(item.lock,change.lock);
    item.lock++;
    item.draft=change.data;
    item.intent=change.intent;
  }
  for(const item of snapshot.items.filter(row=>ids.includes(row.id))) {
    if(item.intent==='publish') {item.live=item.draft;delete item.draft;}
    else delete item.live;
  }
}

test('Alleen het in de CTA bewerkte onderwerp gaat online, los van andere contactwijzigingen',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  const route='ctas/question';
  work.phone='085-1234567';
  work.topics.vragen=['Dossiercheck · WIA','Case file review · WIA'];
  const edited=new Map([['topics.vragen','contact']]);
  const plan=key=>itemPlan(snapshot,itemWork(snapshot,work,route,edited,key),route);
  assert.deepEqual(plan().changes,[]);
  assert.deepEqual(plan('anders').changes,[]);
  const save=plan('vragen');
  assert.deepEqual(save.changes.map(c=>c.data.stable_key),['topic.vragen']);
  applyPlan(snapshot,save);
  const live=assemble(snapshot,false);
  assert.deepEqual(live.topics.vragen,work.topics.vragen);
  assert.notEqual(live.phone,work.phone);
  assert.equal(live.ctas[0].target,'contact:vragen');
});

test('Een eigen onderwerp en de koppeling met één CTA worden samen bewaard',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  const original=structuredClone(work.topics.vragen);
  work.ctas.push({...work.ctas[0],id:'nieuw',target:'contact:speciaal'});
  work.topics.speciaal=pair('Advies');
  const route='ctas/nieuw';
  const plan=itemPlan(snapshot,itemWork(snapshot,work,route,new Map(),'speciaal'),route);
  assert.deepEqual(plan.changes.map(c=>c.data.stable_key).sort(),['cta.nieuw','topic.speciaal']);
  applyPlan(snapshot,plan);
  const live=assemble(snapshot,false);
  assert.deepEqual(live.topics.vragen,original);
  assert.deepEqual(live.topics.speciaal,work.topics.speciaal);
  assert.equal(live.ctas.find(c=>c.id==='nieuw').target,'contact:speciaal');
  assert.equal(live.ctas.find(c=>c.id==='question').target,'contact:vragen');
});

test('Vragen verslepen bewaart de volgorde met beide talen, antwoorden, bronnen en CTA’s',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  const save=local=>itemPlan(snapshot,itemWork(snapshot,local,'vragen'),'vragen');
  work.faq.push({id:'faq2',question:pair('Wanneer?'),answer:pair('Vandaag.'),
    source:['https://example.org/tijd',...pair('Planning')],action:{...slot,hidden:true}});
  applyPlan(snapshot,save(work));
  const edited=assemble(snapshot);
  const [first,second]=structuredClone(edited.faq);
  assert.equal(moveBlock(edited.faq,1,0),0);
  const reordered=save(edited);
  assert.deepEqual(reordered.changes.map(c=>c.data.stable_key),['section.faq']);
  applyPlan(snapshot,reordered);
  assert.deepEqual(assemble(snapshot).faq,[second,first]);
  assert.deepEqual(assemble(snapshot,false).faq,[second,first]);
  const refreshed=assemble(snapshot);
  assert.equal(moveBlock(refreshed.faq,0,2),1);
  applyPlan(snapshot,save(refreshed));
  assert.deepEqual(assemble(snapshot,false).faq,[first,second]);
});

test('Een duplicaat blijft na opnieuw ophalen privé en bewaart de volledige titel en CTA',async()=>{
  const files=await readdir(new URL('../dist/assets/',import.meta.url));
  const {duplicateDocument,fullTitle}=await import('../dist/assets/'+files.find(name=>name.startsWith('content.')&&name.endsWith('.js')));
  const snapshot=fixture(),local=assemble(snapshot);
  const original=structuredClone(assemble(snapshot,false));
  const copy=duplicateDocument(local.docs[0],local.docs);
  const route='kennisbank/'+copy.id;
  local.docs.unshift(copy);
  local.sections.header.texts[0][0]='Losse wijziging';
  const save=itemPlan(snapshot,itemWork(snapshot,local,route),route);
  assert.deepEqual(save.ids,[]);
  assert.deepEqual(save.changes.map(c=>[c.data.stable_key,c.intent]),[['article.'+copy.id,'keep']]);
  applyPlan(snapshot,save);
  const fresh=assemble(snapshot).docs.find(doc=>doc.id===copy.id);
  assert.equal(fresh.status,'draft');
  assert.equal(fullTitle(fresh),'Test titel (kopie)');
  assert.equal(fresh.body[1].ctaId,'question');
  assert.notEqual(fresh.body[1].blockId,original.docs[0].body[1].blockId);
  assert.deepEqual(assemble(snapshot,false),original);
});

test('Opslaan isoleert de geopende editor en bewaart ander onvoltooid werk in de tab',()=>{
  const snapshot=fixture(),local=assemble(snapshot);
  const hidden=snapshot.items.find(i=>i.key==='section.hero');
  hidden.draft=structuredClone(hidden.live);
  hidden.draft.translations[0].copy.title='Eerder bewaard';
  local.services[0].plans[0].price='geen bedrag';
  local.sections.header.texts[0][0]='Desktop';
  local.sections.mobile.texts[0][0]='Mobiel';
  local.phone='085-1234567';
  const submitted=itemWork(snapshot,local,'paginas/mobile');
  const plan=itemPlan(snapshot,submitted,'paginas/mobile');
  assert.deepEqual(plan.changes.map(c=>c.data.stable_key),['menu.main']);
  assert.deepEqual(plan.ids,plan.changes.map(c=>c.id));
  applyPlan(snapshot,plan);
  const site=assemble(snapshot,false);
  assert.equal(site.sections.mobile.texts[0][0],'Mobiel');
  assert.notEqual(site.sections.header.texts[0][0],'Desktop');
  assert.notEqual(site.phone,local.phone);
  assert.equal(hidden.draft.translations[0].copy.title,'Eerder bewaard');
  const refreshed=assemble(snapshot);
  assert.equal(retainEdits(refreshed,submitted,local),true);
  assert.equal(refreshed.sections.header.texts[0][0],'Desktop');
  assert.equal(refreshed.services[0].plans[0].price,'geen bedrag');
  assert.equal(refreshed.phone,local.phone);
});

for(const [kind,area] of [['article','kennisbank'],['page','paginas']]) {
  test((kind==='article'?'Een nieuw artikel':'Een nieuwe pagina')+' blijft privé tot expliciete publicatie en kan daarna direct worden opgeslagen',()=>{
    const snapshot=fixture(),local=assemble(snapshot);
    const route=area+'/new';
    const doc={...structuredClone(local.docs[0]),id:'new',slug:'nieuw',kind,status:'draft',category:pair('Anders')};
    doc.body.forEach(b=>delete b.blockId);
    local.docs.unshift(doc);
    const create=itemPlan(snapshot,itemWork(snapshot,local,route),route);
    assert.deepEqual(create.ids,[]);
    applyPlan(snapshot,create);
    const draft=assemble(snapshot);
    assert.equal(draft.docs.find(d=>d.id==='new').status,'draft');
    draft.sections.footer.texts[4][0]='Voettekst';
    const footer=itemPlan(snapshot,itemWork(snapshot,draft,'paginas/footer'),'paginas/footer');
    applyPlan(snapshot,footer);
    assert.deepEqual(assemble(snapshot,false).docs.map(d=>d.id),['test']);
    assert.equal(assemble(snapshot,false).sections.footer.texts[4][0],'Voettekst');
    const publish=itemPlan(snapshot,itemWork(snapshot,draft,route),route,'publish');
    assert.equal(draft.docs.find(d=>d.id==='new').status,'draft');
    assert.equal(publish.ids.length,2);
    applyPlan(snapshot,publish);
    const online=assemble(snapshot);
    online.docs.find(d=>d.id==='new').title=pair('Nieuwe titel');
    const save=itemPlan(snapshot,itemWork(snapshot,online,route),route);
    assert.deepEqual(save.changes.map(c=>c.data.stable_key),[kind+'.new']);
    assert.deepEqual(save.ids,[save.changes[0].id]);
    applyPlan(snapshot,save);
    assert.equal(assemble(snapshot,false).docs.find(d=>d.id==='new').title[0],'Nieuwe titel');
    applyPlan(snapshot,itemPlan(snapshot,itemWork(snapshot,online,route),route,'offline'));
    assert.equal(assemble(snapshot,false).docs.length,1);
    assert.equal(assemble(snapshot).docs.find(d=>d.id==='new').status,'draft');
  });
}

test('De categoriekeuze herkent bestaande namen en geeft gerichte feedback voor nieuwe namen',()=>{
  const options=categoryOptions({docs:[],categories:[['Ziekmelding','Sick leave'],['Café','Coffee'],['Oud','']]});
  assert.deepEqual(categoryChoice(options,'  zIEKmelding ','Willekeurig'),{existing:['Ziekmelding','Sick leave']});
  assert.deepEqual(categoryChoice(options,'Cafe\u0301',''),{existing:['Café','Coffee']});
  assert.equal(categoryChoice(options,'   ','Example').field,'nl');
  assert.equal(categoryChoice(options,'Nieuw','  ').field,'en');
  assert.deepEqual(categoryChoice(options,'Verzuim   en werk ',' Work  and absence '),{pair:['Verzuim en werk','Work and absence']});
  assert.deepEqual(categoryChoice(options,'oud','Old'),{pair:['Oud','Old']});
});

test('Een pagina kan de categorie van een artikel gebruiken zonder wijzigingen aan dat artikel',()=>{
  const snapshot=fixture(),local=assemble(snapshot);
  const article=structuredClone(local.docs[0]);
  const page={...structuredClone(article),id:'pagina',slug:'pagina-test',kind:'page',status:'draft'};
  page.body.forEach(b=>delete b.blockId);
  page.category=[...categoryOptions(local).get(categoryKey('trainingen'))];
  local.docs.unshift(page);
  const route='paginas/pagina';
  const save=itemPlan(snapshot,itemWork(snapshot,local,route),route);
  assert.deepEqual(save.changes.map(c=>c.data.stable_key),['page.pagina']);
  assert.equal(save.changes[0].data.documents[0].category_id,snapshot.items.find(x=>x.key==='category.trainingen').id);
  applyPlan(snapshot,save);
  const work=assemble(snapshot);
  const publish=itemPlan(snapshot,itemWork(snapshot,work,route),route,'publish');
  assert.equal(publish.ids.length,1);
  applyPlan(snapshot,publish);
  const site=assemble(snapshot,false);
  assert.deepEqual(site.docs.find(d=>d.kind==='article'),article);
  assert.deepEqual(site.docs.find(d=>d.kind==='page').category,article.category);
});

test('Een nieuwe categorie blijft herbruikbaar zonder gekoppelde artikelen of pagina’s',()=>{
  const snapshot=fixture(),local=assemble(snapshot);
  const route='kennisbank/test';
  local.docs[0].category=['Preventie','Prevention'];
  const save=itemPlan(snapshot,itemWork(snapshot,local,route),route);
  assert.deepEqual(save.changes.map(c=>c.data.stable_key).sort(),['article.test','category.preventie']);
  applyPlan(snapshot,save);
  const work=assemble(snapshot),options=categoryOptions(work);
  assert.deepEqual(options.get('category.trainingen'),pair('Trainingen'));
  assert.deepEqual(options.get('category.preventie'),['Preventie','Prevention']);
  assert.deepEqual(changesFor(snapshot,work),[]);
  work.docs[0].category=[...options.get('category.trainingen')];
  const back=itemPlan(snapshot,itemWork(snapshot,work,route),route);
  assert.deepEqual(back.changes.map(c=>c.data.stable_key),['article.test']);
  applyPlan(snapshot,back);
  assert.equal(categoryOptions(assemble(snapshot)).size,2);
});

test('Een oude lege vertaling overschrijft een bestaande categorienaam niet',()=>{
  const snapshot=fixture(),local=assemble(snapshot);
  local.docs[0].category=['trainingen',''];
  assert.deepEqual(changesFor(snapshot,local),[]);
  local.docs[0].category=['Trainingen','Ongelijke naam'];
  assert.throws(()=>changesFor(snapshot,local),/Engelse naam ‘Trainingen EN’/);
});

test('De dossierkaart bewaart titel, uitleg, knop en bestemming in één onafhankelijke CTA-revisie',()=>{
  const snapshot=fixture(),local=assemble(snapshot);
  const card={id:'review',name:'Dossiercheck',type:'cta',question:pair('Doe de dossiercheck'),
    explanation:pair('Is je dossier compleet?'),label:pair('Bekijk tarieven'),target:'info:dossier',phone:false};
  local.ctas.push(card);
  local.sections.hero.actions[3]={type:'cta',ctaId:card.id,hidden:false};
  const save=(data,route)=>itemPlan(snapshot,itemWork(snapshot,data,route),route);
  applyPlan(snapshot,save(local,'ctas/review'));
  applyPlan(snapshot,save(local,'paginas/hero'));
  const fresh=assemble(snapshot);
  assert.deepEqual(fresh.sections.hero.actions[3],local.sections.hero.actions[3]);
  const edit=fresh.ctas.find(c=>c.id===card.id);
  assert.deepEqual(edit,card);
  edit.question[0]='Laat je dossier nakijken';
  edit.label[1]='Ask for advice';
  edit.target='contact:vragen';
  const plan=save(fresh,'ctas/review');
  assert.deepEqual(plan.changes.map(c=>c.data.stable_key),['cta.review']);
  applyPlan(snapshot,plan);
  assert.deepEqual(assemble(snapshot,false).ctas.find(c=>c.id===card.id),edit);
});

test('Een gedeelde CTA en haar plaatsing zijn afzonderlijk op te slaan',()=>{
  const snapshot=fixture(),local=assemble(snapshot);
  local.docs[0].body.push({...slot,ctaId:'extra'});
  local.ctas.push({...local.ctas[0],id:'extra',label:pair('Meer')});
  const view=itemWork(snapshot,local,'ctas/extra');
  const plan=itemPlan(snapshot,view,'ctas/extra');
  assert.deepEqual(plan.changes.map(c=>c.data.stable_key),['cta.extra']);
  applyPlan(snapshot,plan);
  const fresh=assemble(snapshot);
  assert.equal(retainEdits(fresh,view,local),true);
  assert.equal(fresh.docs[0].body.length,3);
  assert.equal(assemble(snapshot,false).docs[0].body.length,2);
  assert.deepEqual(itemPlan(snapshot,itemWork(snapshot,fresh,'kennisbank/test'),'kennisbank/test').changes.map(c=>c.data.stable_key),['article.test']);
});

test('Vertalingen, zichtbaarheid en gedeelde contactvelden respecteren de editor waar ze zijn aangepast',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  work.sections.hero.texts[1][0]='Kop';
  work.sections.hero.texts[1][1]='English';
  work.sections.hero.visible=false;
  work.phone='085-5555555';
  work.language='en';
  const edited=new Map([['sections.hero.texts.1.0','paginas/hero'],['sections.hero.texts.1.1','talen'],['sections.hero.visible','paginas/home']]);
  const lang=itemWork(snapshot,work,'talen',edited);
  assert.deepEqual(lang.sections.hero.texts[1],['title','English']);
  assert.equal(lang.phone,'085-8008533');
  const hero=itemWork(snapshot,work,'paginas/hero',edited);
  assert.deepEqual(hero.sections.hero.texts[1],['Kop','title EN']);
  assert.equal(hero.sections.hero.visible,true);
  const contact=itemWork(snapshot,work,'contact',edited);
  assert.equal(contact.language,'nl');
  assert.deepEqual(itemPlan(snapshot,contact,'contact').changes.map(c=>c.data.stable_key).sort(),['menu.main','site.main']);
  assert.equal(itemWork(snapshot,work,'paginas/home',edited).sections.hero.visible,false);
});

test('De privéontvanger blijft buiten openbare inhoud, revisies en andere bewerkingen',()=>{
  const snapshot=fixture();
  snapshot.delivery={recipient:null,revision:1};
  const work=assemble(snapshot);
  work.recipient='private@example.org';
  const plan=itemPlan(snapshot,itemWork(snapshot,work,'contact'),'contact');
  assert.deepEqual(plan.delivery,{revision:1,recipient:work.recipient});
  assert.deepEqual(plan.changes,[]);
  assert.deepEqual(plan.ids,[]);
  assert.equal(itemPlan(snapshot,itemWork(snapshot,work,'talen'),'talen').delivery,undefined);
  snapshot.delivery={recipient:work.recipient,revision:2};
  assert.equal(assemble(snapshot).recipient,work.recipient);
  assert.equal(assemble(snapshot).email,'');
  work.email='other@example.org';
  const change=itemPlan(snapshot,itemWork(snapshot,work,'contact'),'contact');
  assert.equal(change.delivery,undefined);
  assert.doesNotMatch(JSON.stringify(change.changes),/private@example/);
});

test('Contact bewaart het openbare e-mailadres en de publieke voettekst samen, los van andere wijzigingen',()=>{
  const snapshot=fixture(),work=assemble(snapshot);
  work.email='info@example.org';
  work.sections.hero.texts[1][0]='Nog niet opslaan';
  const plan=itemPlan(snapshot,itemWork(snapshot,work,'contact'),'contact');
  assert.deepEqual(plan.changes.map(c=>c.data.stable_key).sort(),['menu.footer','site.main']);
  applyPlan(snapshot,plan);
  const fresh=assemble(snapshot,false);
  assert.equal(fresh.email,work.email);
  assert.notEqual(fresh.sections.hero.texts[1][0],work.sections.hero.texts[1][0]);
  assert.deepEqual(changesFor(snapshot,fresh),[]);
});

test('Bedrijf, privacy en contact bewaren eigen velden binnen dezelfde siterevisie',()=>{
  const snapshot=fixture(),old=assemble(snapshot);
  for(const key of ['company','business','privacy']) delete old[key];
  snapshot.delivery={recipient:'private@example.org',revision:1};
  const data=assemble(snapshot);
  data.email='hello@example.org';
  data.company.legal_name='Testbedrijf';
  data.company.kvk_number='01234567';
  data.company.privacy_email='privacy@example.org';
  data.business.scope=['Alleen voor werkgevers','Employers only'];
  data.privacy.rights=['Een verzoek indienen','Submit a request'];
  const company=itemPlan(snapshot,itemWork(snapshot,data,'contact/bedrijf'),'contact/bedrijf');
  assert.deepEqual(company.changes.map(c=>c.data.stable_key),['site.main']);
  assert.doesNotMatch(JSON.stringify(company.changes),/private@|hello@|Submit a request/);
  applyPlan(snapshot,company);
  const fresh=assemble(snapshot,false);
  assert.equal(fresh.company.kvk_number,'01234567');
  assert.deepEqual(fresh.privacy.rights,['','']);
  assert.deepEqual(normalizeLegacy(snapshot,old).company,fresh.company);
  assert.equal(fresh.email,'');
  applyPlan(snapshot,itemPlan(snapshot,itemWork(snapshot,data,'paginas/privacy'),'paginas/privacy'));
  applyPlan(snapshot,itemPlan(snapshot,itemWork(snapshot,data,'contact'),'contact'));
  const published=assemble(snapshot,false);
  assert.deepEqual(published.business.scope,data.business.scope);
  assert.deepEqual(published.privacy.rights,data.privacy.rights);
  assert.equal(published.email,data.email);
  assert.deepEqual(changesFor(snapshot,published),[]);
  data.company.kvk_number='';
  data.business.scope=['',''];
  applyPlan(snapshot,itemPlan(snapshot,itemWork(snapshot,data,'contact/bedrijf'),'contact/bedrijf'));
  assert.equal(assemble(snapshot).company.kvk_number,'');
  assert.deepEqual(assemble(snapshot).business.scope,['','']);
  assert.deepEqual(assemble(snapshot).privacy.rights,data.privacy.rights);
});

test('Alle openbare velden behouden beide talen en negeren onbekende of interne sleutels',()=>{
  const data=readLegal();
  for(const key of Object.keys(companyFields)) data.company[key]=key;
  for(const [key] of fieldsOf(privacyGroups)) data.privacy[key]=pair(key);
  for(const [key] of fieldsOf(businessGroups)) data.business[key]=pair(key);
  const row=legalColumns({...data,company:{...data.company,recipient:'secret'},privacy:{...data.privacy,recipient:pair('secret')}});
  assert.doesNotMatch(JSON.stringify(row),/secret/);
  assert.deepEqual(readLegal(row),data);
  assert.deepEqual(translated(['Alleen Nederlands','']),['Alleen Nederlands','Alleen Nederlands']);
  assert.deepEqual(translated(['','English only']),['English only','English only']);
});

test('Bedrijfsgegevens blijven optioneel en controleren nummers, e-mail, links en tekstlengte',()=>{
  const work=readLegal();
  assert.equal(legalError(work),undefined);
  for(const [key,value] of Object.entries({kvk_number:'102',vat_id:'123456789B01',privacy_email:'geen mail',
    dpo_email:'a@b',complaints_email:'test@example.org\nBcc: other@example.org',terms_url:'https://user:pass@example.org'}))
    assert.equal(legalError({company:{[key]:value}})[0],'contact/bedrijf');
  work.company={terms_url:'javascript:alert(1)'};
  assert(!publicRows(work).some(row=>row.href));
  work.company={terms_url:'https://example.org/voorwaarden',kvk_number:'00000012',vat_id:'NL123456789B01'};
  assert.equal(legalError(work),undefined);
  assert(publicRows(work).some(row=>row.href===work.company.terms_url));
  work.privacy.rights=['','a'.repeat(3001)];
  assert.equal(legalError(work)[0],'paginas/privacy');
});
