import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {expertApi} from '../api/experts.mjs';
import {expertConsent,cvLimit} from '../src/expert-input.js';
import {mediaRequest} from '../src/cms/media.js';

const pdfHeader='%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
const pdfObjects=pdfHeader+'2 0 obj\n<< /Type /Pages /Count 0 /Kids [] >>\nendobj\n';
const file=Buffer.from(pdfObjects+'xref\n0 3\n0000000000 65535 f \n0000000009 00000 n \n'+
  String(pdfHeader.length).padStart(10,'0')+' 00000 n \ntrailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n'+pdfObjects.length+'\n%%EOF\n');
const application={firstName:'Sam',lastName:'van Dijk',email:'Sam@example.org ',phone:'+31 6 12345678',
  cv:file.toString('base64'),language:'nl',consent:true,version:expertConsent,website:''};
const id='c269a045-3410-46f8-b9c6-824e2e284cee';
const env={VP_CONTACT_KEY:'test-only'};
const ok=value=>Response.json(value);
const origin='https://www.verzuimproof.nl';
async function submit(api,body=application,headers={},method='POST') {
  const result={writeHead(code,h){this.code=code;this.headers=h;},end(text){this.data=JSON.parse(text);}};
  await api({method,body,headers:{host:'www.verzuimproof.nl',origin,'content-type':'application/json',...headers}},result);
  return result;
}

test('Aanmelding vraagt toestemming, een pdf en contactgegevens op elke publieke pagina',async()=>{
  for(const path of ['index.html','artikelen/verzuimtraining.html','artikelen/overzicht.html']) {
    const html=await readFile(new URL('../dist/'+path,import.meta.url),'utf8');
    assert.match(html,/<footer[\s\S]*?data-info="expert-pool"[\s\S]*?<\/footer>/);
    const form=html.match(/<form id="expert-form"[\s\S]*?<\/form>/)?.[0];
    for(const name of ['firstName','lastName','email','phone','cv','consent'])
      assert.match(form,new RegExp('name="'+name+'"[^>]*required'));
    assert.doesNotMatch(form,/checked/);
    assert.match(form,/maximaal één jaar/);
    assert.doesNotMatch(form,/<summary|data-privacy-copy|toestemming intrekken/i);
    assert.match(form,/data-info="privacy"/);
    const privacy=html.match(/<section id="privacy"[^>]*>(.*?)<\/section>/s)?.[1];
    const expert=privacy.match(/<div data-expert-privacy>(.*?)<\/div>/s)?.[1];
    assert.match(expert,/<h4 data-en="Withdrawing consent">Toestemming intrekken<\/h4>\s*<p>.*?je toestemming intrekken.*?data-expert-contact/s);
    assert.equal(html.match(/data-expert-contact/g)?.length,1);
  }
});
test('Alleen een geldige aanmelding reserveert een privépad. Bestandsnaam en sleutel blijven buiten het verzoek',async()=>{
  const calls=[];
  const api=expertApi({env,transport:async(url,init)=>{
    calls.push({url,init});
    return ok(calls.length===1?id:{});
  }});
  const result=await submit(api,{...application,name:'cv-van-sam.pdf',extra:'ignored'});
  assert.equal(result.code,201);
  assert.deepEqual(result.data,{status:'registered'});
  assert.equal(result.headers['Cache-Control'],'no-store');
  assert.equal(calls.length,2);
  assert.match(calls[0].url,/vp_expert_registration$/);
  const {proof,details}=JSON.parse(calls[0].init.body);
  assert.match(proof,/^[0-9a-f]{64}$/);
  assert.deepEqual(details,{firstName:'Sam',lastName:'van Dijk',email:'sam@example.org',phone:application.phone,
    language:'nl',consent:true,version:expertConsent});
  assert.ok(calls[1].url.endsWith('vp-expert-cvs/'+id+'.pdf'));
  assert.equal(calls[1].init.headers['x-upsert'],'false');
  assert.equal(calls[1].init.headers['content-type'],'application/pdf');
  assert.deepEqual(calls[1].init.body,file);
});
test('Geen opslag bij ontbrekende toestemming, verkeerd formaat, te groot bestand, misbruik of ongeldige invoer',async()=>{
  let count=0;
  const api=expertApi({env,transport:async()=>{count++;return ok(id);}});
  for(const change of [{consent:false},{consent:'true'},{consent:undefined},{version:'oud'},{language:'fr'},
    {firstName:' '},{lastName:'<b>Sam'},{email:'x'},{phone:'123'},{website:'spam'},{cv:''},
    {cv:Buffer.from('%PDF-1.7\nthis is not a PDF\n%%EOF').toString('base64')},
    {cv:Buffer.from(file.toString().replace('/Size 3','/Size 3 /Encrypt 3 0 R')).toString('base64')},
    {cv:Buffer.from(file.toString().replace('/Size 3','/Size 3 /JavaScript 3 0 R')).toString('base64')},
    {cv:Buffer.alloc(cvLimit+1).toString('base64')},{cv:application.cv+'!'}]) {
    assert.equal((await submit(api,{...application,...change})).code,400);
  }
  assert.equal((await submit(api,application,{origin:'https://example.org'})).code,403);
  assert.equal((await submit(api,application,{},'GET')).code,405);
  assert.equal(count,0);
});
test('Geen bevestiging na onderhoud, limiet, ontbrekende configuratie of mislukte upload',async()=>{
  for(const [result,code] of [[null,503],['limited',429],[id,503],['../x',503]]) {
    let calls=0;
    const api=expertApi({env,transport:async()=>++calls===1?ok(result):new Response('private',{status:400})});
    const response=await submit(api);
    assert.equal(response.code,code);
    assert.equal(calls,result===id?2:1);
    assert.ok(!JSON.stringify(response.data).includes('private'));
  }
  assert.equal((await submit(expertApi({env:{}}))).code,503);
});
test('Beheer haalt uitsluitend een geldige privé-pdf met sessie op',async()=>{
  let calls=0;
  const config={project:origin,apikey:'pk',token:'session',transport:async(url,opts)=>{
    calls++;
    assert.equal(url,origin+'/storage/v1/object/authenticated/vp-expert-cvs/'+id+'.pdf');
    assert.equal(opts.headers.authorization,'Bearer session');
    assert.equal(opts.cache,'no-store');
    return new Response(file,{headers:{'content-type':'application/pdf'}});
  }};
  const mode='expert-cv';
  await assert.rejects(mediaRequest(config,{mode,id:'../path'}));
  assert.deepEqual(await mediaRequest(config,{mode,id}),{cv:file.toString('base64')});
  assert.equal(calls,1);
  await assert.rejects(mediaRequest({...config,transport:async()=>new Response('',{status:403})},{mode,id}));
});
