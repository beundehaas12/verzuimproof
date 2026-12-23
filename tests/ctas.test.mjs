import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {renderPages} from '../articles.mjs';

const root=new URL('../dist/assets/',import.meta.url);
const files=await readdir(root);
const load=name=>import(new URL(files.find(file=>file.startsWith(name+'.')&&file.endsWith('.js')),root));
const {asEntry,createDocument,contactBlock,template,planSubject}=await load('content');
const {connect,usage,resolveCtas,withLibrary,slotFor,templateCta,ctaError,subjectChange}=await load('ctas');
const {topics}=await load('labels');

test('Onderwerpen voor pakketten gebruiken de dienst en korte pakketnaam in beide talen',()=>{
  function subject(service,tab) {
    return [0,1].map(lang=>planSubject(service,{tab},lang));
  }
  const dossier={id:'dossier',name:['Dossier Check','Case file review']};
  assert.deepEqual(subject(dossier,['Verzuim','Sick leave']),topics.verzuim);
  assert.deepEqual(subject(dossier,['WIA','WIA']),topics.wia);
  assert.deepEqual(subject({id:'abonnementen',name:['Abonnementen','Subscriptions']},['Basis','Basic']),topics.basis);
  assert.deepEqual(subject({id:'extra',name:['Coaching','Coaching']},['Groep','Group']),['Coaching · Groep','Coaching · Group']);
});

test('Alleen het gekozen formulieronderwerp telt, met controle op lege en dubbele namen',()=>{
  const state={draft:{target:'contact:wia'},subjects:structuredClone(topics)};
  const change=()=>subjectChange({topics},state);
  state.subjects.verzuim[0]='Mag niet mee';
  assert.deepEqual(change(),{});
  state.draft.target='contact:nieuw';
  state.subjects.nieuw=[' ','Example'];
  assert.match(change().error,/Nederlandse onderwerp/);
  state.subjects.nieuw=[' dossiercheck · wia ',''];
  assert.match(change().error,/bestaat al/);
  state.subjects.nieuw=[' Advies ',''];
  assert.deepEqual(change(),{key:'nieuw',text:['Advies','Advies']});
  state.draft.target='info:wia';
  assert.deepEqual(change(),{});
});

function legacyContent() {
  const button={type:'link',target:'info:wia',label:['Vraag advies','Ask for advice']};
  const docs=['article','article','page'].map((kind,i)=>({
    ...createDocument(kind),status:i===1?'draft':'published',slug:'test-'+i,id:'test-'+i,
    title:['Test '+i,'Example '+i],summary:['Inleiding','Introduction'],
    body:[{type:'p',text:['Tekst','Text']},structuredClone(button)]
  }));
  return {docs,sections:{hero:{actions:[structuredClone(button)]}},services:[],faq:[]};
}

test('Bestaande knoppen en blokken migreren eenmalig en behouden hun tekst en bestemming',()=>{
  const existing=legacyContent();
  existing.docs[0].contact.hidden=true;
  const data=withLibrary(structuredClone(existing));
  assert.deepEqual(withLibrary(structuredClone(existing)),data);
  assert.deepEqual(withLibrary(structuredClone(data)),data);
  assert.notEqual(data.docs[0].body[1].ctaId,data.docs[1].body[1].ctaId);
  assert.equal(data.docs[0].contact.hidden,true);
  const expanded=resolveCtas(data);
  const html=work=>renderPages(template,work.docs.map(asEntry)).get('artikelen/test-0.html').html;
  assert.equal(html(expanded),html(existing));
  assert.deepEqual(expanded.sections.hero.actions[0].label,existing.sections.hero.actions[0].label);
});

test('De gele kaart gebruikt een volledig CTA-blok en de andere introductieknoppen blijven losse knoppen',()=>{
  const content=legacyContent(),actions=content.sections.hero.actions;
  actions.push(actions[0],actions[0],{...contactBlock(),target:'info:dossier',phone:false});
  const data=withLibrary(content);
  const card=data.ctas.find(c=>c.id==='original-section-hero-3');
  const [slot]=usage(data).get(card.id);
  assert.equal(slot.href,'paginas/hero');
  assert.equal(slot.heroCard,true);
  assert.equal(ctaError(card,[slot]),undefined);
  assert.match(ctaError({...card,explanation:['','Test']},[slot]),/omschrijving/);
  assert.throws(()=>connect(data,'sections.hero.actions.1',card),/past niet/);
  assert.throws(()=>connect(data,slot.path,data.ctas.find(c=>c.type==='link')),/past niet/);
  const other=data.ctas.find(c=>c.id===data.docs[0].contact.ctaId);
  connect(data,slot.path,other);
  assert.equal(resolveCtas(data).sections.hero.actions[3].id,other.id);
});

test('Eén wijziging werkt door naar tekst, afsluiting en concept met behoud van de herkomst',()=>{
  const data=withLibrary(legacyContent());
  const item={...contactBlock(),id:'advies',name:'Advies',target:'info:wia'};
  data.ctas.push(item);
  connect(data,'docs.0.body',item);
  connect(data,'docs.1.contact',item);
  connect(data,'docs.2.contact',item);
  assert.equal(usage(data).get(item.id).length,3);
  assert.equal(usage(data).get(item.id).filter(place=>place.draft).length,1);
  item.question=['Nieuw <advies>','Updated advice'];
  item.label=['Kies WIA','Choose WIA'];
  const stored=JSON.parse(JSON.stringify(data));
  assert.deepEqual(stored.docs[0].body.at(-1),{type:'cta',ctaId:'advies',hidden:false});
  const expanded=resolveCtas(stored);
  const pages=renderPages(template,expanded.docs.map(asEntry));
  for (const [i,path] of ['artikelen/test-0.html','artikelen/test-1.html','paginas/test-2.html'].entries()) {
    const {html}=pages.get(path);
    assert.ok(html.includes('data-source="'+(i===2?'Pagina':'Artikel')+' · Test '+i+'"'));
    assert.match(html,/data-en="Updated advice">Nieuw &lt;advies&gt;/);
    assert.match(html,/data-target="info:wia"[^>]+data-en="Choose WIA">Kies WIA/);
  }
  assert.equal(stored.docs[1].contact.label,undefined);
});

test('Volgorde, dupliceren, lokaal verbergen en loskoppelen wijzigen de bibliotheek niet',()=>{
  const data=withLibrary(legacyContent());
  const item=data.ctas.find(c=>c.id===data.docs[0].contact.ctaId);
  const ref=connect(data,'docs.2.body',item);
  assert.equal(ref,'docs.2.body.2');
  data.docs[2].body.reverse();
  data.docs[2].body[0].hidden=true;
  data.docs[2].body.push(structuredClone(data.docs[2].body[0]));
  assert.equal(usage(data).get(item.id).length,3);
  assert.equal(resolveCtas(data).docs[0].contact.hidden,false);
  assert.equal(resolveCtas(data).docs[2].body[0].hidden,true);
  connect(data,'docs.0.contact',null);
  data.docs[2].body=data.docs[2].body.filter(block=>block.ctaId!==item.id);
  assert.equal(usage(data).get(item.id).length,0);
  assert.ok(data.ctas.includes(item));
  assert.equal(resolveCtas(data).docs[0].contact.hidden,true);
});

test('Een losse knop werkt ook als afsluiting en de bibliotheek bewaakt geschikte bestemmingen',()=>{
  const data=withLibrary(legacyContent());
  const button=data.ctas.find(c=>c.id===data.docs[0].body[1].ctaId);
  const box=data.ctas.find(c=>c.id===data.docs[0].contact.ctaId);
  assert.throws(()=>connect(data,'sections.hero.actions.0',box),/past niet/);
  assert.ok(ctaError(button,[{modal:true}]));
  assert.ok(ctaError({...button,target:'external',url:'javascript:void(0)'}));
  assert.ok(ctaError({...box,question:['','Only English']}));
  connect(data,'docs.0.contact',button);
  const article=asEntry(resolveCtas(data).docs[0]);
  const html=renderPages(template,[article]).get('artikelen/test-0.html').html;
  assert.equal(html.match(/data-target="info:wia"/g).length,2);
  assert.doesNotMatch(html,/class="story-contact"/);
});

test('Sjablonen hergebruiken hun vaste CTA en een ontbrekende verwijzing wordt gemeld',()=>{
  const data=withLibrary(legacyContent());
  const first=templateCta(data,'guide');
  assert.deepEqual(templateCta(data,'guide'),first);
  assert.equal(data.ctas.filter(item=>item.id===first.ctaId).length,1);
  data.docs[0].contact=slotFor({id:'missing',type:'cta'});
  assert.throws(()=>resolveCtas(data),/ontbreekt/);
});

test('Een bestaande of nieuwe CTA wordt op de gekozen plek ingevoegd, zonder een blok te vervangen',()=>{
  const data=withLibrary(legacyContent());
  const doc=data.docs[0];
  const [first,second]=doc.body;
  const existing=data.ctas.find(c=>c.id===doc.contact.ctaId);
  const added={...contactBlock(),id:'nieuw',name:'Nieuwe CTA'};
  data.ctas.push(added);
  assert.equal(connect(data,'docs.0.body',existing,1),'docs.0.body.1');
  assert.equal(connect(data,'docs.0.body',added,0),'docs.0.body.0');
  assert.deepEqual(doc.body,[slotFor(added),first,slotFor(existing),second]);
  assert.equal(usage(data).get(existing.id).length,2);
  assert.equal(usage(data).get(added.id).length,1);
  const article=asEntry(resolveCtas(data).docs[0]);
  assert.deepEqual(article.body.map(block=>block[0]),['cta','p','cta','link']);
});
