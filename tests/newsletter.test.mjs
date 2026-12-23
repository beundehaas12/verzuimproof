import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {newsletterApi} from '../api/newsletter.mjs';
import {subscriberCsv} from '../src/cms/subscriber-csv.js';
import {serve} from '../server.mjs';

const valid={email:' Test+nieuws@EXAMPLE.org ',language:'nl'};
const origin='https://www.verzuimproof.nl';
const request=(handle,body,headers={},method='POST')=>{
  const result={writeHead(status,headers){this.status=status;this.headers=headers;},end(text){this.data=JSON.parse(text);}};
  return handle({method,headers:{host:'www.verzuimproof.nl',origin,'content-type':'application/json',...headers},
    body,socket:{remoteAddress:'127.0.0.1'}},result).then(()=>result);
};

test('Formulier met alleen verplicht e-mailadres boven de footer op de website en artikelen',async()=>{
  for(const path of ['index.html','artikelen/verzuimtraining.html','artikelen/overzicht.html']) {
    const html=await readFile(new URL('../dist/'+path,import.meta.url),'utf8');
    assert.match(html,/<\/main>\s*<section class="newsletter"[\s\S]+?<\/section>\s*<footer/);
    const forms=[...html.matchAll(/<form id="newsletter-form"[^>]*>([\s\S]+?)<\/form>/g)];
    assert.equal(forms.length,1);
    assert.match(forms[0][1],/name="email"[^>]*required/);
    assert.doesNotMatch(forms[0][1],/voornaam|firstName|First name|Afmelden kan altijd|Unsubscribe anytime|data-info="privacy"/);
    assert.match(html,/<footer\b[^>]*>[\s\S]*?data-info="privacy"[\s\S]*?<\/footer>/);
    const privacy=html.match(/<section id="privacy"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    assert.match(privacy,/data-en="Newsletter">Nieuwsbrief<\/h3>/);
    assert.doesNotMatch(privacy,/supabase/i);
    assert.match(privacy,/aria-expanded="false" aria-controls="unsubscribe-form" data-en="Unsubscribe from the newsletter">Nieuwsbrief afmelden/);
    assert.match(privacy,/<form id="unsubscribe-form"[^>]+hidden>[\s\S]*?name="email"[^>]*required/);
  }
  const res=await request((req,r)=>serve({...req,url:'/api/newsletter'},r),{...valid,email:''});
  assert.equal(res.status,400);
});

test('Inschrijven geeft alleen de status terug en gebruikt de openbare functie zonder sessie',async()=>{
  const calls=[];
  const handle=newsletterApi(async(url,init)=>{
    assert.match(url,/\/rpc\/vp_newsletter_signup$/);
    assert.equal(init.headers.authorization,undefined);
    calls.push(JSON.parse(init.body));
    return Response.json(calls.length===1);
  });
  const result=await request(handle,valid,{cookie:'secret=test'});
  assert.equal(result.status,200);
  assert.equal(result.headers['Cache-Control'],'no-store');
  assert.deepEqual(result.data,{status:'subscribed'});
  assert.deepEqual(calls[0],{address:'test+nieuws@example.org',locale:'nl'});
  const duplicate=await request(handle,{...valid,language:'en'});
  assert.deepEqual(duplicate.data,{status:'duplicate'});
});

test('Afmelden gebruikt alleen het adres en verraadt geen eerdere inschrijving',async()=>{
  const calls=[];
  const handle=newsletterApi(async(url,init)=>{
    assert.match(url,/\/rpc\/vp_newsletter_unsubscribe$/);
    assert.equal(init.headers.authorization,undefined);
    calls.push(JSON.parse(init.body));
    return Response.json(calls.length===1);
  });
  const body={action:'unsubscribe',email:valid.email};
  for(const payload of [body,{...body,language:'nl'}]) {
    const result=await request(handle,payload);
    assert.equal(result.status,200);
    assert.equal(result.headers['Cache-Control'],'no-store');
    assert.deepEqual(result.data,{status:'unsubscribed'});
  }
  for(const patch of [{email:''},{email:'invalid'},{website:'bot'},{action:'unknown',language:'nl'}])
    assert.equal((await request(handle,{...body,...patch})).status,400);
  assert.equal((await request(handle,body,{origin:'https://example.net'})).status,403);
  assert.equal((await request(handle,body,{},'GET')).status,405);
  assert.deepEqual(calls,Array(2).fill({address:'test+nieuws@example.org'}));
  const fail=newsletterApi(async()=>Response.json({message:'unexpected'},{status:500}));
  assert.deepEqual((await request(fail,body)).data,{status:'unavailable'});
});

test('Ongeldige invoer, bots en cross-origin verzoeken komen niet bij Supabase',async()=>{
  let calls=0;
  const handle=newsletterApi(async()=>{calls++;return Response.json(true);});
  for(const patch of [{email:' '},{email:'=test@example.org'},{email:null},{email:'@example.com'},
    {email:'test..test@test.nl'},{email:'t@localhost'},{language:'fr'},{website:'spam'}]) {
    assert.equal((await request(handle,{...valid,...patch})).status,400);
  }
  assert.equal((await request(handle,valid,{origin:'https://example.net'})).status,403);
  assert.equal((await request(handle,valid,{},'GET')).status,405);
  assert.equal(calls,0);
});

test('Geen schijnsucces bij storingen, geen gegevens in fouten en begrenzing bij herhaald indienen',async()=>{
  const handle=newsletterApi(async()=>Response.json({message:valid.email},{status:500}));
  for(let n=0;n<10;n++) {
    const result=await request(handle,valid);
    assert.equal(result.status,503);
    assert.deepEqual(result.data,{status:'unavailable'});
  }
  assert.equal((await request(handle,valid)).status,429);
});

test('CSV exporteert de hele selectie, behoudt adreslabels en beschermt tegen formule-invoer',async()=>{
  const row={email:'zoe+test@example.org',language:'nl',subscribed_at:'2026-12-23T12:00:00Z'};
  const load=async payload=>{
    assert.equal(payload.language,'nl');
    assert.equal(payload.export,true);
    if(payload.before===null) return {total:2,rows:[{...row,id:7}],more:true};
    assert.equal(payload.before,7);
    return {rows:[{...row,id:4,email:'=test@example.org'}],more:false};
  };
  for(const [format,header] of Object.entries({mailchimp:'Email Address',brevo:'EMAIL',general:'email,language,subscribed_at'})) {
    const [names,one,two,end]= (await subscriberCsv(load,{language:'nl'},format,2)).split('\r\n');
    assert.equal(names,header);
    assert.ok(one.startsWith('"zoe+test@example.org"'));
    assert.equal(one.includes(row.subscribed_at),format==='general');
    assert.ok(two.includes('"\'=test@example.org"'));
    assert.equal(end,'');
  }
  await assert.rejects(subscriberCsv(load,{language:'nl'},'general',3),/gewijzigd/);
  await assert.rejects(subscriberCsv(async()=>({total:1,more:false,rows:[
    {...row,id:1,unsubscribed_at:'2026-12-24T11:00:00Z'}
  ]}),{},'general',1),/Onvolledige/);
  await assert.rejects(subscriberCsv(async()=>({total:2,more:false,rows:[]}),{},'general',2),/gewijzigd/);
});
