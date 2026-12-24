import test from 'node:test';
import assert from 'node:assert/strict';
import {previewAuth} from '../src/cms/preview-auth.js';
import {adminApi,project} from '../api/admin.mjs';
import {readFile} from 'node:fs/promises';
import {maxStored,webpPrefix} from '../src/cms/media.js';

const creds={email:'admin@example.invalid',password:'test-password-only'};
const tokens={access_token:'access-value',refresh_token:'refresh-value',expires_in:3600};
function fixture(responses=[],local=true) {
  const calls=[];
  const handle=adminApi({transport:async(url,opts)=>{
    calls.push([new URL(url).pathname,opts]);
    if(!responses.length) throw Error('unexpected network request');
    const [status,data]=responses.shift();
    return new Response(data===undefined?null:JSON.stringify(data),{status});
  }});
  async function send(body,extra={}) {
    const host=local?'127.0.0.1:4174':'site.example.invalid';
    const headers={host,origin:(local?'http://':'https://')+host,'content-type':'application/json','x-vp-admin':'1',...extra};
    const out={};
    const req={method:'POST',headers,body,socket:{remoteAddress:'127.0.0.1'}};
    await handle(req,{
      writeHead(status,h){out.status=status;out.headers=h;this.headersSent=true;},
      end(text){out.data=JSON.parse(text);}
    });
    assert.match(out.headers['Cache-Control'],/no-store/);
    assert.doesNotMatch(JSON.stringify(out.data),/access-value|refresh-value|test-password|sb_publishable/);
    return out;
  }
  return {send,calls};
}

test('De upload onderscheidt limiet, opslag en registratie zonder interne foutdetails',async()=>{
  const file=await readFile(new URL('../src/assets/gesprek-sm.webp',import.meta.url));
  const request={action:'media',mode:'upload',stock:false,id:crypto.randomUUID(),width:10,height:12,image:webpPrefix+file.toString('base64')};
  const headers={cookie:'vp-access=access-value'};
  const error=[400,{message:'test-password-only'}];
  for(const [changes,answers,pattern] of [
    [{image:'data:image/svg+xml;base64,YQ=='},[],/WebP/],
    [{image:'data:image/png;base64,YQ=='},[],/PNG.*ververs het dashboard.*dezelfde foto/],
    [{image:webpPrefix+Buffer.alloc(maxStored+1).toString('base64')},[],/2 MB/],
    [{},[error],/opgeslagen/],
    [{},[[200,{}],error],/mediabibliotheek/]
  ]) {
    const {send,calls}=fixture([[200,true],...answers]);
    const res=await send({...request,...changes},headers);
    assert.equal(res.status,400);
    assert.match(res.data.message,pattern);
    assert.equal(calls.length,1+answers.length);
  }
});

test('Geen toegang met de lokale demovlag, lege invoer of een ander domein',async()=>{
  const {send,calls}=fixture();
  const state=await send({action:'session'},{cookie:'vp.session=yes'});
  assert.equal(state.data.authenticated,false);
  assert.equal((await send({action:'login'})).status,400);
  assert.equal((await send({action:'login',...creds},{origin:'https://ander.example'})).status,403);
  assert.equal((await send({action:'login',...creds},{'x-vp-admin':''})).status,403);
  assert.equal(calls.length,0);
});
test('De aanmeldroute biedt geen registratie of activering aan',async()=>{
  for (const local of [true,false]){
    const {send,calls}=fixture([],local);
    assert.equal((await send({action:'activate',...creds})).status,400);
    assert.equal((await send({action:'session'})).data.activation,undefined);
    assert.equal(calls.length,0);
  }
});
test('Een geldig Auth-account zonder beheerderskoppeling komt niet binnen',async()=>{
  const {send,calls}=fixture([[200,tokens],[200,false],[204]]);
  const response=await send({action:'login',...creds});
  assert.equal(response.status,403);
  assert.equal(response.data.authenticated,false);
  assert.match(response.headers['Set-Cookie'][0],/Max-Age=0/);
  assert.deepEqual(calls.map(c=>c[0]),['/auth/v1/token','/rest/v1/rpc/vp_admin_session','/auth/v1/logout']);
});
test('De server verifieert de sessie en houdt beide tokens buiten de pagina',async()=>{
  const {send,calls}=fixture([[200,tokens],[200,true],[200,true],[204]],false);
  const response=await send({action:'login',...creds});
  assert.deepEqual(response.data,{authenticated:true});
  assert.equal(calls[1][1].headers.authorization,'Bearer access-value');
  const cookies=response.headers['Set-Cookie'];
  for(const entry of cookies) assert.match(entry,/^__Host-vp-.*; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+; Secure$/);
  const cookie=cookies.map(c=>c.split(';')[0]).join('; ');
  assert.equal((await send({action:'session'},{cookie})).data.authenticated,true);
  const logout=await send({action:'logout'},{cookie});
  assert.ok(logout.headers['Set-Cookie'].every(c=>c.includes('Max-Age=0')));
  assert.equal(calls.at(-1)[0],'/auth/v1/logout');
});
test('Verlopen toegang wordt alleen verlengd na nieuwe controle',async()=>{
  const {send}=fixture([[200,tokens],[200,true],[400,{}]]);
  const headers={cookie:'vp-refresh=refresh-value'};
  assert.equal((await send({action:'session'},headers)).data.authenticated,true);
  const expired=await send({action:'session'},headers);
  assert.equal(expired.data.authenticated,false);
  assert.ok(expired.headers['Set-Cookie'].every(c=>c.includes('Max-Age=0')));
});
test('Een mislukte login lekt de Supabase-fout niet',async()=>{
  const {send}=fixture([[400,{message:'test-password-only'}],[429,{}],[500,{}]]);
  for(const status of [401,429,503]){
    const response=await send({action:'login',...creds});
    assert.equal(response.status,status);
    assert.ok(response.data.message);
  }
});

test('De lokale server stuurt beheerrequests door en houdt lokale bestanden privé',async t=>{
  const {start}=await import('../server.mjs');
  const {server,url}=await start(0);
  t.after(()=>server.close());
  const state=await fetch(url+'api/admin',{method:'POST',
    headers:{origin:new URL(url).origin,'x-vp-admin':'1','content-type':'application/json'},
    body:JSON.stringify({action:'session'})});
  assert.equal(state.status,200);
  const config=await state.json();
  assert.equal(config.authenticated,false);
  assert.equal(config.preview.project,project);
  assert.match(config.preview.apikey,/^sb_publishable_/);
  for (const path of ['admin/','?admin','admin/index.html']) {
    const response=await fetch(url+path);
    const policy=response.headers.get('content-security-policy');
    assert.ok(policy.includes("connect-src 'self' "+project+';'));
    assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  }
  // start(0) uses a free port, just like the Mac launcher when 4174 is taken.
  for(const path of ['','kennisbank/','en/']) {
    const response=await fetch(url+path);
    assert.equal(response.status,200);
    assert.ok(response.headers.get('content-security-policy').includes("connect-src 'self' "+project+';'));
    const html=await response.text();
    assert.ok(html.includes('name="vp-site" data-mode="browser" data-project="'+config.preview.project+'"'));
    assert.ok(html.includes('data-apikey="'+config.preview.apikey+'"'));
  }
  assert.ok(!(await fetch(url+'robots.txt')).headers.get('content-security-policy').includes(project));
  const stale=await fetch(url+'api/admin',{method:'POST',
    headers:{origin:new URL(url).origin,'x-vp-admin':'1','content-type':'application/json'},
    body:JSON.stringify({action:'login',...creds})});
  assert.equal(stale.status,409);
  assert.match((await stale.json()).message,/Ververs/);
  for(const name of ['.env.owner','api/admin.mjs','supabase/README.md','ROADMAP.md']){
    assert.equal((await fetch(url+name)).status,404);
  }
});

function previewFixture(replies,storage=null){
  let time=0;
  const calls=[];
  const account=previewAuth({project,apikey:'sb_publishable_example'},async(url,options)=>{
    calls.push({url,options});
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    const [status,data]=replies.shift();
    return new Response(data===undefined?null:JSON.stringify(data),{status});
  },()=>time,storage);
  return {calls,account,advance:ms=>{time+=ms;}};
}

test('Het dashboard wist het juiste cv direct via Storage met dezelfde beheersessie',async()=>{
  const id=crypto.randomUUID(), name=id+'.pdf';
  const request={action:'cms',command:'expert_remove',payload:{id}};
  const {send,calls}=fixture([[200,{removed:true}],[200,[{name}]]],false);
  const result=await send(request,{cookie:'__Host-vp-access=access-value'});
  assert.deepEqual(result.data.workspace,{removed:true,cvRemoved:true});
  assert.deepEqual(calls.map(([path])=>path),['/rest/v1/rpc/vp_cms','/storage/v1/object/vp-expert-cvs']);
  const deletion=calls[1][1];
  assert.equal(deletion.method,'DELETE');
  assert.equal(deletion.headers.authorization,'Bearer access-value');
  assert.deepEqual(JSON.parse(deletion.body),{prefixes:[name]});

  const preview=previewFixture([[200,tokens],[200,true],[200,{removed:true}],[200,[{name}]]]);
  await preview.account('login',creds);
  assert.deepEqual((await preview.account('cms',request)).workspace,result.data.workspace);
  assert.equal(preview.calls[3].url,project+calls[1][0]);
  assert.equal(preview.calls[3].options.body,deletion.body);
});

test('Een geweigerde of ontbrekende aanmelding leidt niet tot een Storage-verzoek',async()=>{
  const headers={cookie:'vp-access=access-value'};
  for(const [status,data,id] of [[401,{},crypto.randomUUID()],[200,{removed:false},crypto.randomUUID()],
    [200,{removed:true},'../other'],[400,{message:'cms.invalid_selection'},crypto.randomUUID()]]) {
    const {send,calls}=fixture([[status,data]]);
    const result=await send({action:'cms',command:'expert_remove',payload:{id}},headers);
    assert.equal(calls.length,1);
    assert.notEqual(result.data.workspace?.cvRemoved,true);
  }
});

test('Alleen bevestiging van het juiste bestand telt als een verwijderd cv',async()=>{
  for(const reply of [[200,[]],[200,[{name:'other.pdf'}]],[403,{}],[500,{}],null]) {
    const {send,calls}=fixture([[200,{removed:true}],...(reply?[reply]:[])]);
    const result=await send({action:'cms',command:'expert_remove',payload:{id:crypto.randomUUID()}},
      {cookie:'vp-access=access-value'});
    assert.equal(calls.length,2);
    assert.deepEqual(result.data.workspace,{removed:true,cvRemoved:false});
  }
});

test('Lokale preview gebruikt alleen Supabase Auth en de gekoppelde eigenaar',async()=>{
  const {calls,account,advance}=previewFixture([[200,tokens],[200,true],[200,{...tokens,access_token:'renewed'}],[200,true],[204]]);
  assert.deepEqual(await account('session'),{authenticated:false});
  assert.deepEqual(await account('login',creds),{authenticated:true});
  assert.equal(calls[0].url,project+'/auth/v1/token?grant_type=password');
  assert.equal(calls[1].url,project+'/rest/v1/rpc/vp_admin_session');
  assert.equal(calls[1].options.headers.authorization,'Bearer access-value');
  assert.equal(calls[1].options.body,'{}');
  advance(3600000);
  assert.deepEqual(await account('session'),{authenticated:true});
  assert.equal(calls[2].url,project+'/auth/v1/token?grant_type=refresh_token');
  assert.equal(calls[3].options.headers.authorization,'Bearer renewed');
  assert.deepEqual(await account('logout'),{authenticated:false});
  assert.equal(calls[4].url,project+'/auth/v1/logout?scope=local');
  assert.deepEqual(await account('session'),{authenticated:false});
  assert.equal(calls.length,5);
});

test('Geen toegang bij een onjuist wachtwoord, onjuist project, ontbrekende koppeling of vervallen rechten',async()=>{
  assert.throws(()=>previewAuth({project:'https://example.invalid',apikey:'sb_publishable_x'}),/instellingen/);
  const {account}=previewFixture([[400,{}],[200,tokens],[200,false],[204],[200,tokens],[200,true],[200,false],[204]]);
  await assert.rejects(account('login',creds),/wachtwoord/);
  await assert.rejects(account('login',creds),/niet gekoppeld/);
  assert.equal((await account('session')).authenticated,false);
  assert.equal((await account('login',creds)).authenticated,true);
  assert.equal((await account('session')).authenticated,false);
  assert.equal((await account('session')).authenticated,false);
  await assert.rejects(account('activate',creds),/Onbekende actie/);
});

test('Beheer gebruikt de geldige sessie voor inhoud en verstuurt alleen het gevraagde commando',async()=>{
  const workspace={items:[{key:'page.home'}],version:'first'};
  const {send,calls}=fixture([[200,workspace],[400,{message:'cms.review_changed'}],[403,{}],[200,false]]);
  const body={action:'cms',command:'read',payload:{}};
  assert.equal((await send(body)).data.authenticated,false);
  assert.equal(calls.length,0);
  const headers={cookie:'vp-access=access-value'};
  assert.deepEqual((await send(body,headers)).data.workspace,workspace);
  assert.equal(calls[0][0],'/rest/v1/rpc/vp_cms');
  assert.equal(calls[0][1].headers.authorization,'Bearer access-value');
  assert.deepEqual(JSON.parse(calls[0][1].body),{command:'read',payload:{}});
  const failed=await send({...body,command:'save',payload:{changes:[],version:'old'}},headers);
  assert.equal(failed.data.error.message,'cms.review_changed');
  assert.equal((await send(body,headers)).data.authenticated,false);
});

test('De lokale editor verliest bij intrekking ook direct de inhoudstoegang',async()=>{
  const {account,calls}=previewFixture([[200,tokens],[200,true],[200,{version:'a'}],[403,{message:'cms.access_denied'}]]);
  assert.equal((await account('cms',{command:'read'})).authenticated,false);
  await account('login',creds);
  const response=await account('cms',{command:'read',payload:{}});
  assert.equal(response.workspace.version,'a');
  assert.equal(calls[2].url,project+'/rest/v1/rpc/vp_cms');
  assert.equal((await account('cms',{command:'read',payload:{}})).authenticated,false);
  assert.equal((await account('session')).authenticated,false);
  assert.equal(calls.length,4);
});

test('Een geweigerde databaseactie verbreekt een geldige beheersessie niet',async()=>{
  const answers=()=>[[403,{message:'permission denied for schema cms'}],[200,true],[200,{version:'saved'}]];
  const {send}=fixture(answers());
  const headers={cookie:'vp-access=access-value'};
  const body={action:'cms',command:'commit',payload:{}};
  const denied={authenticated:true,error:{message:'cms.permission_error'}};
  assert.deepEqual((await send(body,headers)).data,denied);
  assert.equal((await send(body,headers)).data.workspace.version,'saved');
  const {account}=previewFixture([[200,tokens],[200,true],...answers()]);
  await account('login',creds);
  assert.deepEqual(await account('cms',body),denied);
  assert.equal((await account('cms',body)).workspace.version,'saved');
});

test('Een lokale refresh controleert de sessie, bewaart rotaties en respecteert uitloggen',async()=>{
  const values=new Map();
  const storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const first=previewFixture([[200,tokens],[200,true]],storage);
  await first.account('login',creds);
  assert.equal(values.size,1);
  assert.ok(![...values.values()][0].includes(creds.password));
  const reload=previewFixture([[200,true],[200,{...tokens,access_token:'renewed'}],[200,true]],storage);
  assert.equal((await reload.account('session')).authenticated,true);
  assert.equal(reload.calls[0].url,project+'/rest/v1/rpc/vp_admin_session');
  reload.advance(3600000);
  assert.equal((await reload.account('session')).authenticated,true);
  const next=previewFixture([[200,true],[204]],storage);
  assert.equal((await next.account('session')).authenticated,true);
  assert.equal(next.calls[0].options.headers.authorization,'Bearer renewed');
  await next.account('logout');
  assert.equal(values.size,0);
  assert.equal((await previewFixture([],storage).account('session')).authenticated,false);
});

test('Ingetrokken, beschadigde of te oude lokale sessies worden opgeruimd',async()=>{
  let raw='{';
  const storage={getItem:()=>raw,setItem:(k,v)=>raw=v,removeItem:()=>raw=null};
  assert.equal((await previewFixture([],storage).account('session')).authenticated,false);
  assert.equal(raw,null);
  await previewFixture([[200,tokens],[200,true]],storage).account('login',creds);
  assert.equal((await previewFixture([[200,false],[204]],storage).account('session')).authenticated,false);
  assert.equal(raw,null);
  const expired=previewFixture([[200,tokens],[200,true]],storage);
  await expired.account('login',creds);
  expired.advance(8*3600000);
  assert.equal((await expired.account('session')).authenticated,false);
  assert.equal(raw,null);
});

test('Alleen bevestigde uploads worden als verwijderd gemeld, ook bij gedeeltelijke Storage-antwoorden',async()=>{
  const ids=[crypto.randomUUID(),crypto.randomUUID()];
  const paths=ids.map(id=>'uploads/'+id+'.webp');
  const body={action:'media',mode:'delete',stock:false,ids};
  const headers={cookie:'vp-access=access-value'};
  const {send,calls}=fixture([[200,true],[200,[{name:paths[0]},{name:'stock/'+ids[1]+'.webp'}]]]);
  const result=await send(body,headers);
  assert.deepEqual(result.data,{authenticated:true,deleted:[ids[0]]});
  assert.equal(calls.length,2);
  assert.equal(calls[1][0],'/storage/v1/object/vp-images');
  assert.equal(calls[1][1].method,'DELETE');
  assert.deepEqual(JSON.parse(calls[1][1].body),{prefixes:paths});
  for(const changes of [{stock:true},{ids:[]},{ids:['../stock/photo.webp']},{ids:[ids[0],null]},{ids:Array(51).fill(ids[0])}]) {
    const bad=fixture([[200,true]]);
    assert.equal((await bad.send({...body,...changes},headers)).status,400);
    assert.equal(bad.calls.length,1);
  }
  const denied=fixture([[200,false]]);
  assert.equal((await denied.send(body,headers)).data.authenticated,false);
  assert.equal(denied.calls.length,1);
  const failed=fixture([[200,true],[403,{error:'private'}]]);
  assert.equal((await failed.send(body,headers)).status,400);
  const skipped=fixture([[200,true],[200,[]]]);
  assert.deepEqual((await skipped.send(body,headers)).data.deleted,[]);
});
