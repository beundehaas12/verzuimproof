import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pageApi} from '../api/page.mjs';
import {siteApi} from '../api/site.mjs';
import {readFile} from 'node:fs/promises';
import {serve} from '../server.mjs';
import {maintenancePage,maintenancePreview} from '../src/cms/maintenance.js';

const shell=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const paused={status:503,maintenance:true,phone:'085-8008533',tel:'+31858008533',languages:['nl','en']};
const footerOf=html=>html.match(/<footer class="site-footer"[^>]*>.*?<\/footer>/s)[0];

test('De bedrijfsregel en de voorwaarden zijn zonder uitklappen bereikbaar, ook bij gedeeltelijke invoer',()=>{
  const footer=(path,details)=>footerOf(maintenancePage(new URL(path,'https://example.org'),{...paused,details}).body);
  const details={kvk_number:'02345678',vat_id:'NL123456789B01',terms_url:'https://example.org/terms?a=1&b=2'};
  assert.match(footer('/',details),/KVK 02345678<\/span><span>Btw-id NL123456789B01/);
  assert.match(footer('/',details),/href="https:\/\/example.org\/terms\?a=1&amp;b=2".*Algemene voorwaarden/);
  assert.match(footer('/en/',details),/Terms and conditions/);
  assert.match(footer('/en/',details),/VAT ID NL123456789B01/);
  const partial=footer('/',{kvk_number:details.kvk_number,terms_url:'javascript:test'});
  assert.match(partial,/KVK 02345678/);
  assert.doesNotMatch(partial,/Btw-id|legal-terms|javascript/);
  assert.doesNotMatch(footer('/',{}),/foot-numbers|legal-terms/);
});

test('Dezelfde voettekst toont bij onderhoud alleen werkende links en informatievensters',()=>{
  const details={email:'info@example.org',legal_name:'Voorbeeld',recipient:'intern@example.org'};
  for(const [path,heading] of [['/','Informatie'],['/en/','Information']]) {
    const {body}=maintenancePage(new URL(path,'https://example.org'),{...paused,details});
    const footer=footerOf(body);
    for(const name of ['wrap foot-inner','foot-contact','brand','foot-top','foot-links','foot-legal','foot-heading','foot-meta']) {
      for(const html of [footerOf(shell),footer]) assert.ok(html.includes('class="'+name+'"'),name);
    }
    assert.ok(footer.includes('>'+heading+'</h2>'));
    assert.match(footer,/popovertarget="privacy"[^>]*>Privacy<\/button>/);
    assert.match(footer,/href="tel:\+31858008533"/);
    assert.match(footer,/href="mailto:info@example.org"/);
    assert.doesNotMatch(footer,/foot-primary|cookie-settings|data-info=|data-call|<details|intern@example|<script/);
    for(const [,target] of footer.matchAll(/href="#([^"]+)"/g)) assert.ok(body.includes('id="'+target+'"'));
    for(const id of ['bedrijf','privacy']) {
      assert.ok(footer.includes('popovertarget="'+id+'"'));
      assert.ok(body.includes('popover id="'+id+'"'));
      assert.ok(body.includes('popovertarget="'+id+'" popovertargetaction="hide"'));
    }
  }
  const empty=footerOf(maintenancePage(new URL('https://example.org/'),{details:{}}).body);
  assert.doesNotMatch(empty,/foot-links|foot-legal|call-link|foot-email|popovertarget/);
});

test('De belknop en footer behouden de schrijfwijze en bellen zonder de optionele nul na +31',()=>{
  const url=new URL('https://example.org/');
  const phone='+31 (0)85 800 8533';
  for(const {body} of [maintenancePage(url,{...paused,phone,tel:'+310858008533'}),
      maintenancePreview(url,{phone}),maintenancePreview(url,{phone:'0031 (0)85 800 8533'})]) {
    assert.deepEqual([...body.matchAll(/href="tel:([^"]+)"/g)].map(m=>m[1]),['+31858008533','+31858008533']);
    assert.match(footerOf(body),/\(0\)85 800 8533/);
  }
});

test('Het onderhoudsvoorbeeld toont de bewerkte selectie en behoudt de voorbeeldsleutel bij een taalwissel',()=>{
  const url=new URL('https://example.org/?voorbeeld=1234&venster=onderhoud&lang=en');
  const work={phone:paused.phone,email:'public@example.org',recipient:'internal@example.org',
    company:{legal_name:'Example'},privacy:{maintenance:['Tijdelijk','Maintenance notice'],
      newsletter_summary:['Inschrijving','Newsletter notice'],contact_summary:['Contact','Contact notice']}};
  const {body,language}=maintenancePreview(url,work);
  assert.equal(language,'en');
  assert.match(body,/voorbeeld=1234/);
  assert.match(body,/Maintenance notice/);
  assert.match(body,/mailto:public@example.org/);
  assert.doesNotMatch(body,/internal@|Newsletter notice|Contact notice/);
});

test('Onderhoud toont uitsluitend openbare gegevens, zonder scripts en in de gekozen taal',()=>{
  const details={legal_name:'A & B <test>',email:'hello@example.org',privacy_email:'privacy@example.org',
    recipient:'secret@example.org',terms_url:'javascript:alert(1)',kvk_number:'01234567',
    privacy_notices:{maintenance:['Tijdelijk <script>','Temporary <test>'],rights:['Rechten','']}};
  const render=path=>maintenancePage(new URL(path,'https://example.org'),{...paused,details}).body;
  assert.match(render('/'),/Tijdelijk &lt;script&gt;/);
  const en=render('/en/');
  assert.match(en,/Temporary &lt;test&gt;/);
  assert.match(en,/Rechten/);
  assert.match(en,/A &amp; B &lt;test&gt;/);
  assert.match(en,/01234567/);
  assert.match(en,/mailto:privacy@example.org/);
  assert.match(en,/mailto:hello@example.org/);
  assert.doesNotMatch(en,/secret@|javascript:|<script|Tijdelijk/);
  assert.doesNotMatch(maintenancePage(new URL('https://example.org/'),{...paused,details:{}}).body,/legal-panel|popovertarget/);
});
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
