import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {analyticsController,readGoogleTag,measurementFor,validMeasurementId} from '../src/cms/analytics.js';
import {analyticsChoice,cookieChoice} from '../src/cookies.js';

const id='G-TEST123456';

test('GA4 ontvangt alleen de ID, nooit geplakte code of een tweede bestemming',()=>{
  const snippet='<script async src="https://www.googletagmanager.com/gtag/js?id='+id+'"></script>\n'+
    '<script>gtag("config", "'+id+'");</script>';
  assert.equal(readGoogleTag(snippet),id);
  assert.equal(readGoogleTag(' \n g-test123456 \t'),id);
  for (const input of ['G-','GTM-123','UA-1234567-1','GT-12345678',id+'"><img>',snippet+' G-ANOTHER123','<script>alert(1)</script>']) {
    assert.equal(readGoogleTag(input),'');
    assert.equal(validMeasurementId(input),false);
  }
  assert.equal(validMeasurementId([id]),false);
});

test('Alleen de productiesite mag de tag gebruiken. Het voorbeeld krijgt alleen de banner.',()=>{
  const settings={production:true,measurementId:id};
  const origin='https://www.verzuimproof.nl';
  assert.equal(measurementFor(settings,{origin}),id);
  for(const other of ['http://127.0.0.1:4174','https://verzuimproof.vercel.app','https://www.verzuimproof.nl.example.org','http://www.verzuimproof.nl']) {
    assert.equal(measurementFor(settings,{origin:other}),'');
  }
  assert.equal(measurementFor({measurementId:id},{origin}),'');
  assert.equal(measurementFor({production:true},{origin}),'');
  assert.equal(measurementFor({...settings,measurementId:'invalid'},{origin}),'');
});

function cookieJar() {
  const values=new Map();
  return {
    get cookie(){return [...values.entries()].map(pair=>pair.join('=')).join('; ');},
    set cookie(line){
      const [name,value]=line.split(';')[0].split('=');
      if(line.includes('Max-Age=0;')) values.delete(name);
      else values.set(name,value);
    }
  };
}

test('Taaltoestemming en statistieken zijn onafhankelijk, ook na wisselen van GA4-property',()=>{
  const doc=cookieJar();
  const lang=cookieChoice(doc,'https:');
  lang.save('nl');
  const consent=analyticsChoice(doc,'https:',false,id);
  assert.equal(consent.read(),null);
  consent.save(true);
  lang.save('declined');
  assert.equal(consent.read(),'allow');
  assert.equal(analyticsChoice(doc,'https:',false,'G-OTHER12345').read(),null);
  const preview=analyticsChoice(doc,'https:',true,id);
  assert.equal(preview.read(),null);
  preview.save(false);
  assert.equal(consent.read(),'allow');
  lang.save('en');
  consent.save(false);
  assert.equal(lang.language(),'en');
  assert.equal(consent.read(),'declined');
  const blocked=analyticsChoice({get cookie(){throw Error()},set cookie(v){throw Error()}},'https:',false,id);
  assert.equal(blocked.read(),null);
  assert.equal(blocked.save(true),false);
});

test('Na toestemming laadt GA4 één keer met beperkte gegevens. Intrekken stopt de meting en wist GA-cookies.',()=>{
  const win={location:new URL('https://www.verzuimproof.nl/kennisbank/?email=test@example.com#test')};
  const scripts=[];
  const doc=Object.assign(cookieJar(),{
    referrer:'https://example.org/ref/?name=Test',createElement:tag=>({tag}),head:{append:node=>scripts.push(node)}
  });
  const sync=analyticsController(win,doc,id);
  sync(false);
  assert.equal(scripts.length,0);
  assert.equal(win.dataLayer,undefined);
  sync(true);
  sync(true);
  assert.equal(scripts.length,1);
  assert.equal(scripts[0].src,'https://www.googletagmanager.com/gtag/js?id='+id);
  assert.equal(scripts[0].referrerPolicy,'no-referrer');
  const commands=win.dataLayer.map(args=>[...args]);
  assert.equal(commands[0][2].analytics_storage,'denied');
  assert.equal(commands[1][2].analytics_storage,'granted');
  for(const key of ['ad_storage','ad_user_data','ad_personalization']) assert.equal(commands[1][2][key],'denied');
  assert.deepEqual(commands.at(-1),['config',id]);
  const options=commands.find(c=>c[0]==='set')[1];
  assert.equal(options.page_location,'https://www.verzuimproof.nl/kennisbank/');
  assert.equal(options.page_referrer,'https://example.org');
  assert.equal(options.allow_google_signals,false);
  assert.equal(options.allow_ad_personalization_signals,false);
  doc.cookie='_ga=123';doc.cookie='_ga_TEST123456=more';doc.cookie='vp_choice_v1=nl';
  sync(false);
  assert.equal(win['ga-disable-'+id],true);
  assert.equal(win.dataLayer.at(-1)[2].analytics_storage,'denied');
  assert.equal(doc.cookie,'vp_choice_v1=nl');
  sync(true);
  assert.equal(win['ga-disable-'+id],false);
  assert.equal(scripts.length,1);
  assert.equal(win.dataLayer.filter(args=>args[0]==='config').length,1);
});

test('De Google-tag uit de installatie-instructies laadt één container en wordt bij intrekken ontladen',()=>{
  const tag='GTM-TEST1234';
  const snippet='<script async src="https://www.googletagmanager.com/gtm.js?id='+tag+'"></script><script>window.dataLayer = window.dataLayer || [];</script>';
  assert.equal(readGoogleTag(snippet),tag);
  assert.equal(readGoogleTag(snippet+' G-TEST123456'),'');
  const scripts=[];
  let reloads=0;
  const win={location:{origin:'https://www.verzuimproof.nl',pathname:'/',reload(){reloads++}}};
  const doc=Object.assign(cookieJar(),{createElement:()=>({}),head:{append:node=>scripts.push(node)}});
  const sync=analyticsController(win,doc,tag);
  sync(false);
  assert.equal(reloads,0);
  assert.equal(scripts.length,0);
  sync(true);
  sync(true);
  assert.equal(scripts.length,1);
  assert.equal(scripts[0].src,'https://www.googletagmanager.com/gtm.js?id='+tag);
  assert.ok(win.dataLayer[0]['gtm.blocklist'].includes('customScripts'));
  assert.deepEqual(win.dataLayer.slice(1).map(a=>a[0]),['consent','consent','set','js']);
  sync(false);
  assert.equal(reloads,1);
});

test('Een testbezoek gebruikt één gewone tag met een eigen titel en afzonderlijke sessiecookies',()=>{
  const win={location:new URL('https://www.verzuimproof.nl/admin/testbezoek.html#secret')};
  const scripts=[];
  const doc={title:'Verzuimproof · Testbezoek',referrer:'https://example.org/admin/',
    createElement:()=>({}),head:{append:node=>scripts.push(node)}};
  const start=analyticsController(win,doc,id,{testVisit:true});
  assert.equal(start(true),scripts[0]);
  start(true);
  assert.equal(scripts.length,1);
  const options=win.dataLayer.find(c=>c[0]==='set')[1];
  assert.equal(options.page_title,doc.title);
  assert.equal(options.page_location,'https://www.verzuimproof.nl/admin/testbezoek.html');
  assert.equal(options.page_referrer,'');
  assert.equal(options.cookie_prefix,'vp_test');
  assert.equal(options.cookie_expires,0);
  assert.equal(win.dataLayer.filter(args=>args[0]==='config').length,1);
  assert.equal(win.dataLayer.filter(args=>args[0]==='event').length,0);
});

test('De standaard-HTML laadt geen tag en het scriptbeleid staat geen inline scripts toe',async()=>{
  for(const name of ['index.html','admin/index.html','404.html']){
    const html=await readFile(new URL('../dist/'+name,import.meta.url),'utf8');
    assert.doesNotMatch(html,/googletagmanager|google-analytics|analytics.google.com|data-test-visit/);
  }
  const rules=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8')).headers;
  const policy=rules[0].headers.find(row=>row.key==='Content-Security-Policy').value;
  assert.ok(policy.includes('https://www.googletagmanager.com/gtag/'));
  assert.ok(policy.includes('https://www.googletagmanager.com/gtm.js'));
  assert.doesNotMatch(policy,/unsafe-inline|unsafe-eval/);
});
