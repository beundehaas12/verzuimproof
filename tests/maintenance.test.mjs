import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pageApi} from '../api/page.mjs';
import {siteApi} from '../api/site.mjs';
import {readFile} from 'node:fs/promises';
import {serve} from '../server.mjs';

const shell=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const paused={status:503,maintenance:true,phone:'085-8008533',tel:'+31858008533',languages:['nl','en']};
const home={status:200,language:'nl',path:'/',items:[{live:{
  template:'home',translations:[{locale:'nl',copy:{}}],document_locales:[{locale:'nl',path:'/',seo_title:'Eigenaar'}]
}}]};

function fixture() {
  const calls=[];
  const transport=async(url,{headers,body})=>{
    const data=JSON.parse(body);
    calls.push({url,headers,data});
    if(url.includes('grant_type=refresh_token'))
      return data.refresh_token==='valid'?Response.json({access_token:'owner',refresh_token:'new',expires_in:3600}):new Response(null,{status:400});
    if(headers.authorization==='Bearer expired') return new Response(null,{status:401});
    if(data.requested==='maintenance'||headers.authorization!=='Bearer owner') return Response.json(paused);
    return Response.json(home);
  };
  const handle=pageApi(transport,async()=>shell,{VP_SITE:'server'});
  const load=async(url,cookie='',method='GET',handler=handle)=>{
    const result={writeHead(status,headers){this.status=status;this.headers=headers;return this;},end(body){this.body=body;}};
    await handler({method,url,headers:{cookie}},result);
    return result;
  };
  return {calls,transport,load};
}

test('Onderhoud vervangt alle gepubliceerde routes door een zelfstandige melding in de juiste taal',async()=>{
  const {calls,load}=fixture();
  for(const path of ['/','/kennisbank/','/kennisbank/test/','/over-ons/','/en/knowledge-base/article/']) {
    const result=await load('/api/page?route='+path);
    assert.equal(result.status,503);
    assert.equal(result.headers['Retry-After'],'3600');
    assert.match(result.headers['Cache-Control'],/private, no-store/);
    assert.equal(result.headers.Vary,'Cookie');
    assert.match(result.body,path.startsWith('/en/')?/<html lang="en">/:/<html lang="nl">/);
    assert.match(result.body,/href="tel:\+31858008533"/);
    assert.doesNotMatch(result.body,/href=""|Opnieuw proberen|Try again/);
    assert.match(result.body,/href="\/assets\/style\.[\da-f]+\.css"/);
    assert.doesNotMatch(result.body,/<script|vp-publication|Grip op verzuim/);
  }
  assert.equal(calls.length,5);
  assert.ok(calls.every(call=>!call.headers.authorization));
  const head=await load('/api/page?route=/','','HEAD');
  assert.equal(head.status,503);
  assert.equal(head.body,undefined);
});

test('De gecontroleerde beheerder krijgt de echte website, behalve bij Bekijk als bezoeker',async()=>{
  const {calls,load}=fixture();
  const owner='__Host-vp-access=owner; __Host-vp-refresh=valid';
  const admin=await load('/api/page?route=/',owner);
  assert.equal(admin.status,200);
  assert.match(admin.body,/vp-publication/);
  assert.equal(admin.headers.Vary,'Cookie');
  assert.match(admin.headers['Cache-Control'],/private, no-store/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].headers.authorization,'Bearer owner');
  const visitor=await load('/api/page?route=/&onderhoud=voorbeeld',owner);
  assert.equal(visitor.status,503);
  assert.equal(calls.at(-1).data.requested,'maintenance');
  assert.match(visitor.body,/href="\/en\/\?onderhoud=voorbeeld"/);
  assert.equal(calls.length,2);
  assert.equal((await load('/api/page?route=/','__Host-vp-access=other')).status,503);
  assert.equal((await load('/api/page?route=/','vp-access=owner')).status,503);
});

test('Een verlopen beheerlogin geeft alleen met een geldige vernieuwing toegang',async()=>{
  const {load}=fixture();
  const refreshed=await load('/api/page?route=/','__Host-vp-refresh=valid');
  assert.equal(refreshed.status,200);
  assert.equal(refreshed.headers['Set-Cookie'].length,2);
  for(const c of refreshed.headers['Set-Cookie']) assert.match(c,/HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/);
  const expired=await load('/api/page?route=/','__Host-vp-access=expired; __Host-vp-refresh=invalid');
  assert.equal(expired.status,503);
  assert.equal(expired.headers['Set-Cookie'],undefined);
  assert.doesNotMatch(expired.body,/vp-publication|expired|invalid/);
});

test('Beheer en privévoorbeeld blijven bereikbaar zonder openbare inhoud mee te sturen',async()=>{
  const {calls,load}=fixture();
  const login=await load('/api/page?route=/&admin');
  assert.equal(login.headers.Location,'/admin/');
  const preview=await load('/api/page?route=/&voorbeeld='+crypto.randomUUID());
  assert.equal(preview.status,200);
  assert.match(preview.body,/<body><\/body>/);
  assert.match(preview.body,/<script defer/);
  assert.equal(calls.length,0);
  assert.equal((await load('/api/page?route=/&voorbeeld=1')).status,503);
});

test('De publieke gegevensroute en sitemap houden de onderhoudsstatus aan',async()=>{
  const {load,transport}=fixture();
  for(const path of ['sitemap','/kennisbank/']) {
    const result=await load('/api/site?requested='+path,'__Host-vp-access=owner','GET',siteApi(transport));
    assert.equal(result.status,503);
    assert.equal(result.headers['Retry-After'],'3600');
    assert.equal(JSON.parse(result.body).maintenance,true);
  }
  const local=await load('/kennisbank/test/','','GET',(req,res)=>serve(req,res,{connected:true,transport}));
  assert.equal(local.status,503);
  assert.match(local.body.toString(),/vp-publication/);
  assert.doesNotMatch(local.body.toString(),/class="hero-copy"/);
});
