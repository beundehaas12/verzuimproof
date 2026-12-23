import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTransport} from 'nodemailer';
import {contactApi} from '../api/contact.mjs';
import {adminApi} from '../api/admin.mjs';
import {deliver} from '../src/server/contact-mail.mjs';

const env={VERCEL_ENV:'production',VP_SMTP_USER:'website@example.org',VP_SMTP_PASSWORD:'fixture-only',VP_CONTACT_KEY:'00000000-0000-4000-abcd-000000000000'};
const route={recipient:'info@example.org',subject:'Dossiercheck · WIA'};
const valid={name:'Renée',phone:'+31 (0) 85 123 4567',email:'someone@example.org',website:'',channel:'phone',
  message:'Graag advies.\nBedankt!',source:'Artikel · WIA',topic:'wia',language:'en'};
async function request(handle,body,headers={},method='POST') {
  const response={};
  await handle({method,body,socket:{remoteAddress:'127.0.0.1'},headers:{host:'example.org',origin:'https://example.org',
    'content-type':'application/json','sec-fetch-site':'same-origin',...headers}},{
    writeHead(code,h){response.code=code;response.headers=h;},
    end(text){response.data=JSON.parse(text);}
  });
  return response;
}
function fixture(options={}) {
  const messages=[],calls=[];
  const settings={env,transport:async(url,params)=>{
    calls.push({url,params});
    if(url.endsWith('vp_admin_session')) return Response.json(true);
    return Response.json(route);
  },createTransport:config=>({async sendMail(message){
    messages.push({config,message});
    return {accepted:[message.to.address]};
  }}),...options};
  return {handle:contactApi(settings),admin:adminApi(settings),messages,calls};
}

test('Contact haalt alleen de gepubliceerde route op en gebruikt het adres van de bezoeker uitsluitend als antwoordadres',async()=>{
  const {handle,messages,calls}=fixture();
  const response=await request(handle,{...valid,to:'other@example.org',recipient:'other@example.org',subject:'Van de browser',cc:'other@example.org'});
  assert.equal(response.code,200);
  assert.deepEqual(response.data,{status:'sent'});
  assert.equal(response.headers['Cache-Control'],'no-store');
  assert.match(calls[0].url,/\/rpc\/vp_contact_route$/);
  assert.deepEqual(JSON.parse(calls[0].params.body),{topic_key:'wia',route_token:env.VP_CONTACT_KEY});
  assert.ok(!JSON.stringify(response).includes(route.recipient));
  assert.ok(!JSON.stringify(response).includes(env.VP_CONTACT_KEY));
  assert.equal(messages.length,1);
  const {config,message}=messages[0];
  assert.equal(config.host,'smtp.strato.de');
  assert.equal(config.secure,true);
  assert.equal(config.port,465);
  assert.equal(message.from.address,env.VP_SMTP_USER);
  assert.equal(message.to.address,route.recipient);
  assert.equal(message.replyTo.address,valid.email);
  assert.equal(message.cc,undefined);
  assert.equal(message.html,undefined);
  assert.equal(message.subject,'Verzuimproof · '+route.subject);
  for(const field of ['name','email','phone','source','message']) assert.ok(message.text.includes(valid[field]));
  assert.equal(message.text,[
    'Graag advies.','Bedankt!','',
    'Renée','+31 (0) 85 123 4567 (voorkeur)','someone@example.org','',
    'Dossiercheck · WIA','Via Artikel · WIA · EN'
  ].join('\n'));
});

test('De aanvraag begint met het bericht, gevolgd door het voorkeursadres en de herkomst',async()=>{
  const {handle,messages}=fixture();
  await request(handle,{...valid,channel:'email',language:'nl',source:'Diensten',message:'Beste team,\n\nKunnen jullie dit dossier controleren?'});
  const {message}=messages[0];
  assert.equal(message.text,[
    'Beste team,','','Kunnen jullie dit dossier controleren?','',
    'Renée','someone@example.org (voorkeur)','+31 (0) 85 123 4567','',
    'Dossiercheck · WIA','Via Diensten · NL'
  ].join('\n'));
  assert.equal(message.replyTo.address,valid.email);
  assert.equal(message.html,undefined);
});

test('Zonder bericht staat het soort contactverzoek bovenaan',async()=>{
  for(const [channel,heading] of [['phone','Terugbelverzoek'],['email','Contactverzoek per e-mail']]) {
    const {handle,messages}=fixture();
    await request(handle,{...valid,channel,message:'  '});
    assert.ok(messages[0].message.text.startsWith(heading+'\n\n'+valid.name+'\n'));
  }
});

test('De echte mailbibliotheek maakt één leesbare tekstmail, ook met accenten en regeleinden',async()=>{
  let raw;
  await deliver(env,route,valid,()=>({async sendMail(message){
    raw=(await createTransport({streamTransport:true,buffer:true}).sendMail(message)).message.toString();
    return {accepted:[route.recipient]};
  }}));
  assert.match(raw,/^To: info@example.org/m);
  assert.match(raw,/^Reply-To: someone@example.org/m);
  assert.match(raw,/Content-Type: text\/plain/i);
  assert.doesNotMatch(raw,/fixture-only/);
});

test('Ongeldige invoer, spam en verzoeken vanaf een ander domein bereiken geen mailserver of database',async()=>{
  for(const changes of [{name:''},{email:'a@example.org,b@example.org'},{email:'b@example.org\r\nCC: test'},
    {phone:'abc'},{channel:'fax'},{topic:''},{source:'x\nBCC: test'},{website:'spam'},{message:'a'.repeat(4001)},{language:'fr'}]){
    const {handle,calls,messages}=fixture();
    assert.equal((await request(handle,{...valid,...changes})).code,400);
    assert.equal(calls.length+messages.length,0);
  }
  const {handle,calls}=fixture();
  assert.equal((await request(handle,valid,{origin:'https://other.invalid'})).code,403);
  assert.equal((await request(handle,valid,{},'GET')).code,405);
  assert.equal((await request(handle,valid,{'content-length':'65000'})).code,400);
  assert.equal(calls.length,0);
});

test('Geen schijnsucces bij ontbrekende configuratie, testomgeving, onbekend onderwerp, weigering of storing',async()=>{
  for(const options of [{env:{}},{env:{...env,VP_CONTACT_KEY:''}},{env:{...env,VERCEL_ENV:'preview'}},{transport:async()=>Response.json(null)},
    {transport:async()=>Response.json({...route,recipient:'bad'})},{transport:async()=>new Response(null,{status:503})},
    {createTransport:()=>({sendMail:async()=>({accepted:[]})})},
    {createTransport:()=>({sendMail:async()=>{throw Error('SMTP: '+valid.email);}})}]) {
    const {handle,messages}=fixture(options);
    const response=await request(handle,valid);
    assert.equal(response.code,503);
    assert.deepEqual(response.data,{status:'unavailable'});
    assert.equal(messages.length,0);
  }
});

test('Beperkt herhaalde inzendingen en geeft de beheerderssessie alleen door aan de eigen publicatiefunctie',async()=>{
  const {handle,calls,messages}=fixture();
  for(let n=0;n<5;n++) assert.equal((await request(handle,valid,{cookie:'__Host-vp-access=owner'})).code,200);
  assert.equal((await request(handle,valid)).code,429);
  assert.equal(calls.length,5);
  assert.equal(messages.length,5);
  assert.equal(calls[0].params.headers.authorization,'Bearer owner');
  assert.doesNotMatch(JSON.stringify(messages),/Bearer owner/);
});

test('Testmail is alleen voor de ingelogde beheerder en het actuele, opgeslagen adres',async()=>{
  const {admin,messages}=fixture();
  const action={action:'test-mail',expected:route.recipient,to:'other@example.org'};
  const headers={'x-vp-admin':'1',cookie:'__Host-vp-access=owner'};
  assert.equal((await request(admin,action,{'x-vp-admin':'1'})).data.authenticated,false);
  assert.equal((await request(admin,{...action,expected:'stale@example.org'},headers)).code,409);
  assert.equal(messages.length,0);
  assert.deepEqual((await request(admin,action,headers)).data,{authenticated:true,sent:true});
  assert.equal(messages[0].message.to.address,route.recipient);
  assert.match(messages[0].message.subject,/Testmail/);
  assert.equal(messages[0].message.replyTo,undefined);
});
