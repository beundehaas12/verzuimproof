import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serve,lanHost} from '../server.mjs';
import {pageApi} from '../api/page.mjs';
import {readFile, readdir, writeFile, unlink, rm} from 'node:fs/promises';
import {createHash, randomUUID} from 'node:crypto';
import {topics} from '../src/cms/labels.js';
import {build,publicOrigin} from '../build.mjs';

test('De Vercel-build laat zowel de homepage als oude artikeladressen door de server afhandelen',async t=>{
  const output='.build-server-'+randomUUID();
  t.after(()=>rm(output,{recursive:true,force:true}));
  const env={VP_SITE:'server',VERCEL_ENV:'production',VERCEL_PROJECT_PRODUCTION_URL:'site.example.org'};
  await build({env,output});
  const files=await readdir(output);
  assert.ok(!files.includes('index.html') && !files.includes('artikelen'));
  const config=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  const name=config.functions['api/page.mjs'].includeFiles.replace(/^dist\//,'');
  const shell=await readFile(output+'/'+name,'utf8');
  assert.match(shell,/name="vp-site" data-mode="server"/);
  const fallback=await readFile(output+'/404.html','utf8');
  assert.match(fallback,/Pagina niet gevonden \(404\)/);
  assert.match(fallback,/href="\/kennisbank\/"/);
  assert.ok(fallback.includes(shell.match(/<link rel="stylesheet"[^>]+>/)[0]));
  assert.doesNotMatch(fallback,/<script|vp-site|rel="canonical"/);
  assert.match(shell,/href="https:\/\/site\.example\.org\/"/);
  assert.ok(config.rewrites.some(rule=>rule.source==='/' && rule.destination==='/api/page?route=/'));
  assert.ok(config.rewrites.some(rule=>rule.source.startsWith('/artikelen/') && rule.destination.includes('pagina=:slug')));
  const routes=new Map(config.rewrites.map(({source,destination})=>[source,destination]));
  for(const path of ['/en','/en/:path+','/kennisbank','/kennisbank/:path+','/:slug([a-z0-9-]+)']) {
    assert.ok(routes.has(path));
    assert.equal(routes.get(path+'/'),routes.get(path),path);
  }
  const admin=await readFile(output+'/admin/index.html','utf8');
  assert.match(admin,/<body data-test-visit>/);
  assert.match(admin,/script-src 'self'"/);
  const visit=await readFile(output+'/admin/testbezoek.html','utf8');
  assert.match(visit,/<title>Verzuimproof · Testbezoek<\/title>/);
  assert.match(visit,/noindex,nofollow/);
  assert.doesNotMatch(visit,/src="https:|\/assets\/admin\..*\.js/);
  const module=visit.match(/src="(\/assets\/test-visit\.[a-f0-9]+\.js)"/)[1];
  assert.match(await readFile(output+module,'utf8'),/from '\.\/analytics\.[a-f0-9]+\.js'/);
});

async function request(url,method='GET',options){
  const output={};
  await serve({url,method},{
    writeHead(status,headers){Object.assign(output,{status,headers});return this},
    end(body){output.body=body}
  },options);
  return output;
}
test('De lokale foutpagina werkt zonder scripts op diepe URLs en in beide talen',async()=>{
  for(const [path,lang] of [['/oud/link.html','nl'],['/en/404/','en'],['/onbekend?lang=en','en']]) {
    const {status,body,headers}=await request(path);
    assert.equal(status,404);
    assert.match(headers['Content-Type'],/text\/html/);
    assert.match(headers['Content-Security-Policy'],/script-src 'self'/);
    assert.ok(body.includes('<html lang="'+lang+'">'));
    assert.match(body,/name="robots" content="noindex,follow"/);
    const footer=body.match(/<footer class="site-footer"[^>]*>.*?<\/footer>/s)[0];
    assert.match(footer,/class="foot-top" href="#top"/);
    for (const hash of ['diensten','werkwijze','vragen']) assert.ok(footer.includes('#'+hash+'"'));
    assert.doesNotMatch(footer,/data-call|<button|cookie-settings/);
    assert.doesNotMatch(body,/<script|data-apikey|rel="canonical"/);
    const css=body.match(/href="(\/assets\/style\.[a-f0-9]+\.css)"/)[1];
    assert.equal((await request(css)).status,200);
    for (const [,link] of body.matchAll(/<a class="btn[^"]*" href="([^"]+)"/g))
      assert.equal((await request(link)).status,200,link);
    const head=await request(path,'HEAD');
    assert.equal(head.status,404);
    assert.equal(head.body,undefined);
  }
});

test('De gekoppelde preview stuurt de juiste status en hergebruikt de opgehaalde publicatie',async()=>{
  for(const status of [404,410,200]) {
    let reads=0;
    const result=await request('/kennisbank/proef','GET',{connected:true,transport:async(_,init)=>{
      reads++;
      assert.equal(JSON.parse(init.body).requested,'/kennisbank/proef/');
      return Response.json({status,path:'/kennisbank/proef/'});
    }});
    assert.equal(result.status,status);
    assert.equal(reads,1);
    const body=result.body.toString();
    if(status===200) assert.match(body,/<template id="vp-publication">/);
    else {
      assert.ok(body.includes('Foutcode '+status));
      assert.doesNotMatch(body,/<script|vp-publication|data-apikey/);
    }
  }
});

test('Vercel geeft een echte 404 of 410 in de gevraagde taal en houdt storingen apart',async()=>{
  const shell=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  for(const [path,reply,expected,language,reads] of [
    ['/404/',null,404,'nl',0],['/en/404/',null,404,'en',0],
    ['/en/<test>/',null,404,'en',0],['/kennisbank/onbekend/',404,404,'nl',1],
    ['/en/knowledge-base/unknown/',404,404,'en',1],['/verwijderd/',410,410,'nl',1],
    ['/en/removed/',410,410,'en',1],['/storing/',null,503,'nl',1]
  ]) {
    let calls=0;
    const handle=pageApi(async()=>{
      calls++;
      return reply?Response.json({status:reply}):new Response(null,{status:503});
    },async()=>shell,{VP_SITE:'server'});
    const url='/api/page?route='+encodeURIComponent(path);
    const res={writeHead(status){this.status=status;},end(body){this.body=body;}};
    await handle({method:'GET',url},res);
    assert.equal(res.status,expected,path);
    assert.equal(calls,reads);
    if(expected===503) assert.doesNotMatch(res.body,/Foutcode 404/);
    else {
      assert.ok(res.body.includes('<html lang="'+language+'">'));
      assert.ok(res.body.includes((language==='nl'?'Foutcode ':'Error ')+expected));
      assert.ok(res.body.includes(language==='nl'?'href="/kennisbank/"':'href="/en/knowledge-base/"'));
      assert.doesNotMatch(res.body,/<test>|<script|vp-publication/);
    }
    await handle({method:'HEAD',url},res);
    assert.equal(res.status,expected);
    assert.equal(res.body,undefined);
  }
});

test('Startpagina en verwijzingen zijn beschikbaar',async()=>{
  const {status,body,headers}=await request('/');
  assert.equal(status,200);
  assert.match(headers['Content-Type'],/text\/html/);
  const html=body.toString();
  assert.ok(html.includes('Grip op verzuim.'));
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,target] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(target),target);
  for(const [,path] of html.matchAll(/(?:srcset|src|href)="([^#][^"]+)"/g)) {
    if (!path.startsWith('https:') && !path.startsWith('tel:')) assert.equal((await request('/'+path)).status,200,path);
  }
});
test('Stijlen, scripts, afbeeldingen en lettertypen',async()=>{
  const assets=await readdir(new URL('../dist/assets/',import.meta.url));
  for (const item of ['/robots.txt',...assets.map(x=>'/assets/'+x)]){
    const res=await request(item+'?version=1');
    assert.equal(res.status,200);
    assert.equal(res.body.length,res.headers['Content-Length']);
    assert.ok(res.body.length>0);
    assert.ok(!res.headers['Content-Type'].includes('octet-stream'));
    const head=await request(item,'HEAD');
    assert.equal(head.status,200);
    assert.deepEqual(head.headers,res.headers);
    assert.equal(head.body,undefined);
  }
});
test('De preview vindt nieuwe CSS na een build zonder herstart',async()=>{
  const route = '/assets/style.' + randomUUID() + '.css';
  const file = new URL('../dist' + route, import.meta.url);
  assert.equal((await request(route)).status,404);
  await writeFile(file,'body { color: teal }',{flag:'wx'});
  try {
    const response = await request(route);
    assert.equal(response.status,200);
    assert.match(response.headers['Content-Type'],/^text\/css/);
    assert.equal(response.body.toString(),'body { color: teal }');
  } finally {
    await unlink(file);
  }
  assert.equal((await request(route)).status,404);
});
test('Alleen leesbare websitebestanden',async()=>{
  for (const path of ['/geen-pagina','/server.mjs','/../package.json','/assets','/README.md','/assets/../index.html','/assets/%2e%2e/index.html','/assets/.hidden.css']) {
    assert.equal((await request(path)).status,404);
  }
  assert.equal((await request('/','POST')).status,405);
});

test('Productie verwijst naar de juiste cacheversies, inclusief CSS-paden',async()=>{
  const files=await readdir(new URL('../dist/assets/',import.meta.url));
  for (const file of files) {
    const {headers,body}=await request('/assets/'+file);
    assert.ok(file.includes('.'+createHash('sha256').update(body).digest('hex').slice(0,12)+'.'));
    assert.match(headers['Cache-Control'],/immutable/);
    if (!file.endsWith('.css')) continue;
    const refs=[...body.toString().matchAll(/url\(([^)]+)\)/g)].map(m=>m[1]).filter(x=>!x.includes('data:'));
    for(const name of ['newsreader-italic','dm-sans']) {
      assert.ok(refs.some(ref=>ref.startsWith(name+'.')), name);
    }
    for(const ref of refs) {
      assert.equal((await request('/assets/'+ref)).status,200,ref);
    }
  }
  const main=await request('/');
  assert.match(main.headers['Content-Security-Policy'],/script-src 'self'/);
  assert.match(main.body.toString(),/noindex,nofollow/);
  assert.equal(publicOrigin({}),'');
  assert.equal(publicOrigin({SITE_URL:'https://example.org/'}),'https://example.org');
  assert.throws(()=>publicOrigin({SITE_URL:'http://example.org/'}));
});

test('De wifi-preview kiest alleen een eenduidig privéadres',()=>{
  const ipv4 = address=>({address, family:'IPv4',internal:false});
  const interfaces = {lo0:[{...ipv4('127.0.0.1'),internal:true}],other:[ipv4('203.0.113.1')]};
  assert.throws(()=>lanHost(interfaces),/lokaal adres/);
  for (const address of ['192.168.1.2','10.0.1.2','172.31.0.4']) {
    assert.equal(lanHost({...interfaces,en1:[ipv4(address)]}),address);
  }
  assert.throws(()=>lanHost({en0:[ipv4('192.168.1.2')],en1:[ipv4('10.0.0.2')]}),/lokaal adres/);
});

test('Oude themalinks tonen dezelfde Rust-pagina zonder themakiezer',async()=>{
  const html=(await request('/')).body.toString();
  for (const name of ['studio','horizon','rust']) {
    assert.equal((await request('/?thema='+name)).body.toString(),html);
  }
  assert.match(html,/Grip op verzuim\.<\/span><br><em[^>]*>Rust in je bedrijf\.<\/em>/);
  const brands = [...html.matchAll(/<a class="brand"[^>]*>(.*?)<\/a>/g)];
  assert.equal(brands.length, 3);
  for (const [,brand] of brands) assert.equal(brand,'Verzuim<span>proof</span>');
  assert.doesNotMatch(html,/beeldmerk/);
  assert.doesNotMatch(html,/data-(default-)?theme|data-choice|theme-switch|theme-picker|studio|horizon/i);
  const files=await readdir(new URL('../dist/assets/',import.meta.url));
  const publicScripts=[...html.matchAll(/<script[^>]+src="assets\/([^."]+)/g)].map(match=>match[1]);
  assert.deepEqual(publicScripts,['app']);
  assert.doesNotMatch(files.join(' '),/studio|horizon|duinen|overleg|ondernemer|outfit|newsreader\./);
});

test('Alleen licht vanaf het laden, ook bij een donkere systeemvoorkeur',async()=>{
  const html=(await request('/')).body.toString();
  const [head] = html.split('<link rel="stylesheet"');
  assert.match(head,/<meta name="color-scheme" content="only light">/);
  assert.match(head,/<meta name="theme-color" content="#ffffff">/);
  assert.match(head,/viewport-fit=cover/);
  const [,url]=html.match(/<link rel="stylesheet" href="([^"]+)"/);
  const css=(await request('/'+url)).body.toString();
  assert.match(css,/:root\s*\{[^}]*color-scheme:\s*only light\s*;/);
  assert.doesNotMatch(css,/prefers-color-scheme|data-theme|theme-switch|theme-picker/);
  assert.match(css,/env\(safe-area-inset-top/);
  assert.doesNotMatch(css,/\.masthead::?before/);
});
test('Nederlandse startpagina met drie dienstkaarten, taalkeuze en passende contactonderwerpen',async()=>{
  const html=(await request('/')).body.toString();
  assert.match(html,/<html lang="nl">/);
  assert.match(html,/aria-haspopup="menu" aria-expanded="false" aria-controls="language-menu"/);
  assert.match(html,/id="language-menu" role="menu"[^>]*hidden/);
  assert.match(html,/lang="nl" aria-label="Nederlands" role="menuitemradio" aria-checked="true"/);
  assert.match(html,/lang="en" aria-label="English" role="menuitemradio" aria-checked="false"/);
  assert.match(html,/class="hamburger" aria-controls="mobile-menu" aria-haspopup="dialog"/);
  const [,mobileMenu]=html.match(/<dialog id="mobile-menu"[^>]*>(.*?)<\/dialog>/s);
  assert.match(mobileMenu,/class="menu-close"[^>]*aria-label="Menu sluiten"/);
  assert.match(mobileMenu,/data-contact="algemeen"/);
  const [,mobileLanguages]=mobileMenu.match(/<div class="mobile-languages"[^>]*>(.*?)<\/div>/s);
  assert.match(mobileLanguages,/lang="nl" aria-pressed="true"/);
  assert.match(mobileLanguages,/lang="en" aria-pressed="false"/);
  assert.match(html,/data-info="crov"[^>]*>\s*<svg[^>]*><use href="#lucide-badge-check"\/><\/svg>\s*<span data-en="CROV-certified">CROV-gecertificeerd<\/span>\s*<svg[^>]*><use href="#lucide-info"\/><\/svg>\s*<\/button>/);
  assert.doesNotMatch(html,/\b(ik|mij|mijn)\b|Crov®|Poortwachtercheck|id="moment"/i);
  const cards=[...html.matchAll(/<article class="offer [^"]+">(.*?)<\/article>/gs)];
  assert.equal(cards.length,3);
  const offers=cards.map(([,card])=>card.match(/data-info="([^"]+)"/)).filter(Boolean);
  assert.deepEqual(offers.map(match=>match[1]),['dossier','abonnementen','samenwerking']);
  const menuOffers = [...mobileMenu.matchAll(/data-info="([^"]+)"/g)];
  assert.deepEqual(menuOffers.map(match=>match[1]),offers.map(match=>match[1]));
  for (const id of ['diensten','werkwijze','trainingen','artikelen','vragen']) {
    assert.ok(mobileMenu.includes('href="#'+id+'"'),id);
  }
  for (const [,key] of html.matchAll(/data-info="([^"]+)"/g)) {
    if (key==='privacy') assert.match(html,/<dialog id="privacy-dialog"[^>]*>.*?<section id="privacy">/s);
    else assert.ok(html.includes('id="'+key+'" hidden'),key);
    assert.ok(html.includes('id="'+key+'-title"'),key);
  }
  assert.match(html,/class="service-help".*?Hulp nodig bij je keuze.*?data-contact="keuzehulp".*?Stel je vraag/s);
  assert.doesNotMatch(html,/\berd\b|eigenrisicodrager|self-insurance|CROV-gecertificeerde casemanager|CROV-certified case manager/i);
});

test('Elk venster opent met focus op het venster en een aparte sluitknop naast de kop',async()=>{
  const html=(await request('/')).body.toString();
  const dialogs=[...html.matchAll(/<dialog ([^>]*)>(.*?)<\/dialog>/gs)];
  assert.equal(dialogs.length,4);
  for (const [,attributes,body] of dialogs) {
    assert.match(attributes,/\bautofocus\b/);
    assert.doesNotMatch(body,/\bautofocus\b/);
    const head=body.split(/<div class="(?:menu-scroll|dialog-body)">/)[0];
    assert.match(head,/class="(?:menu-head wrap|dialog-head)"/);
    assert.match(head,/class="(?:menu-close|close)".*?href="#lucide-x"/s);
    assert.equal(body.match(/href="#lucide-x"/g).length,1);
  }
});
test('De formulieren en footer gebruiken gewone knoppen voor één gedeeld privacyvenster',async()=>{
  const html=(await request('/')).body.toString();
  const privacy=html.match(/<dialog id="privacy-dialog" aria-labelledby="privacy-title"[^>]*>(.*?)<\/dialog>/s)?.[1];
  assert.match(privacy,/<section id="privacy">/);
  assert.equal(html.match(/id="privacy"/g)?.length,1);
  for (const block of [/<form method="dialog".*?<\/form>/s,/<form id="expert-form".*?<\/form>/s,/<footer\b.*?<\/footer>/s]) {
    const body=html.match(block)?.[0];
    assert.match(body,/<button type="button" data-info="privacy" aria-haspopup="dialog"/);
    assert.doesNotMatch(body,/href="#privacy"/);
    if (body.startsWith('<form')) {
      assert.match(body,/<div class="policy-link">\s*<button [^>]*data-info="privacy"[^>]*>[^<]+<\/button>\s*<\/div>\s*<\/form>$/);
    }
  }
});
test('Alle vensterkoppen tonen de sectie en het onderdeel in beide talen',async()=>{
  const html=(await request('/')).body.toString();
  const headings={};
  for (const [,head] of html.matchAll(/<div class="dialog-head">(.*?)<\/div>/gs)) {
    assert.match(head,/<button type="button" class="dialog-back" hidden>/);
    for (const [,key,content] of head.matchAll(/<h2 id="([^"]+)-title"[^>]*>(.*?)<\/h2>/gs)) {
      const parts=[...content.matchAll(/<span([^>]*) data-en="([^"]+)">([^<]+)<\/span>/g)];
      assert.equal(parts.length,2,key);
      assert.match(parts[0][1],/class="dialog-section"/);
      headings[key]=parts.map(([, ,en,nl])=>[nl,en]);
    }
  }
  const services=['Diensten','Services'], info=['Informatie','Information'], contact=['Contact','Contact'];
  assert.deepEqual(headings,{
    dossier:[services,['Dossier Check','Case file review']],
    abonnementen:[services,['Abonnementen','Subscriptions']],
    samenwerking:[services,['Casemanagement','Case management']],
    crov:[info,['CROV-certificering','CROV certification']],
    'expert-pool':[['Samenwerken','Work with us'],['Aanmelden als expert','Join as an expert']],
    'expert-sent':[['Samenwerken','Work with us'],['Aanmelding ontvangen','Registration received']],
    privacy:[info,['Privacy','Privacy']],
    contact:[contact,['Je gegevens','Your details']],
    sent:[contact,['Aanvraag verstuurd','Request sent']]
  });
});
test('Alle formulieren delen één vinkje en beide vensters dezelfde bevestiging met optionele details',async()=>{
  const html=(await request('/')).body.toString();
  assert.equal((html.match(/class="success-icon"/g)||[]).length,1);
  assert.match(html,/<template id="success-icon">\s*<span class="success-icon" aria-hidden="true">.*href="#lucide-check"/);
  const [,receipt]=html.match(/<template id="dialog-receipt">(.*?)<\/template>/s);
  assert.match(receipt,/class="form-success".*class="success-message".*class="receipt-details" hidden.*<button class="btn" type="button"/s);
  assert.doesNotMatch(receipt,/<dialog|<form|<input|<h2|\bid=/);
  for(const name of ['sent','expert-sent']) {
    assert.ok(html.includes('id="'+name+'-title" tabindex="-1" aria-describedby="'+name+'-message" hidden'));
  }
  for(const id of ['newsletter-form','unsubscribe-form']) {
    const form=html.split('<form id="'+id+'"')[1].split('</form>')[0];
    assert.match(form,/class="form-success" role="status" hidden tabindex="-1"/);
  }
});
test('De vaste keuze boven het scrollgebied koppelt elke tab aan de juiste prijs, inhoud en actie',async()=>{
  const html=(await request('/')).body.toString();
  const [,dialog]=html.match(/<dialog id="info"[^>]*>(.*?)<\/dialog>/s);
  const [controls,content]=dialog.split('<div class="dialog-body">');
  assert.doesNotMatch(content,/role="tablist"/);
  // Extra diensten worden vóór deze gedeelde beloptie ingevoegd.
  assert.equal(content.match(/class="call-alternative"/g)?.length,1);
  assert.match(content,/<\/section>\s*<p class="call-alternative" hidden>[\s\S]*?<span data-call><\/span>\s*<\/p>\s*<\/div>\s*$/);
  for (const [section, plans] of Object.entries({
    dossier: {verzuim:249, wia:449},
    abonnementen: {basis:149, plus:249, compleet:349}
  })) {
    const body=content.split('<section id="'+section+'" hidden>')[1].split('</section>')[0];
    const list=controls.split('class="plan-tabs" data-section="'+section+'"')[1].split('</div>')[0];
    assert.match(list,/role="tablist"[^>]*hidden/);
    const tabs=[...list.matchAll(/<button [^>]*role="tab".*?<\/button>/gs)];
    const panels=[...body.matchAll(/<article class="price-block".*?<\/article>/gs)];
    assert.equal(tabs.length,Object.keys(plans).length);
    assert.equal(panels.length,tabs.length);
    for (const [index,[id,price]] of Object.entries(plans).entries()) {
      const tab=tabs[index][0], panel=panels[index][0];
      assert.ok(tab.includes('aria-controls="'+id+'-panel"'));
      assert.ok(tab.includes('aria-selected="'+(index===0)+'"'));
      assert.match(tab,/<span data-en="[^"]+">[^<]+<\/span><small[^>]*>€ [^<]+<\/small>/);
      assert.ok(tab.includes('>€ '+price));
      assert.ok(tab.includes('id="'+id+'-tab"'));
      assert.ok(panel.includes('id="'+id+'-panel"'));
      assert.ok(panel.includes('<strong>€ '+price+'</strong>'));
      assert.ok(panel.includes('class="plan-action"><button class="btn" data-contact="'+id+'"'));
    }
  }
  assert.match(html,/Vanaf € 249/);
  assert.match(html,/Telefonische nabespreking van 30 minuten/);
  assert.match(html,/Adviesgesprek van 45 minuten/);
  assert.match(html,/class="offer freelance".*?Op aanvraag/s);
  assert.doesNotMatch(html,/op zzp-basis|€\s?(295|495)\b/i);
});
test('Contact met vast onderwerp, herkomst, validatie en verzending via de eigen website',async()=>{
  const html=(await request('/')).body.toString();
  const js=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
  const [,form]=html.match(/<form method="dialog" novalidate>(.*?)<\/form>/s);
  assert.doesNotMatch(html,/\bdemo|<select/i);
  assert.match(form,/id="subject".*?type="hidden" name="topic".*?type="hidden" name="source".*?name="name"/s);
  for (const [,topic] of html.matchAll(/data-contact="([^"]*)"/g)) {
    assert.ok(topic && Object.hasOwn(topics,topic),topic);
  }
  for (const field of ['name','email','phone','channel']) {
    assert.ok(form.includes('aria-describedby="'+field+'-error"'));
    assert.ok(form.includes('id="'+field+'-error" aria-live="polite"'));
  }
  assert.doesNotMatch(html,/zakelijk|business (?:phone|email)/i);
  assert.match(form,/name="email" type="email"[^>]*required/);
  assert.match(form,/name="phone" type="tel"[^>]*required/);
  assert.doesNotMatch(form,/<input[^>]*(?:disabled|checked)/);
  assert.equal((form.match(/type="radio" name="channel"[^>]*required/g) || []).length,2);
  assert.match(form,/<textarea id="contact-message" name="message"[^>]+aria-describedby="message-hint"><\/textarea>/);
  assert.doesNotMatch(form,/<textarea[^>]*required/);
  assert.match(form,/id="message-hint".*?medische gegevens/);
  assert.match(form,/role="alert"/);
  assert.match(html,/<dialog id="contact" aria-labelledby="contact-title"/);
  assert.match(html,/<h2 id="sent-title"[^>]*aria-describedby="sent-message"[^>]*hidden>/);
  assert.doesNotMatch(html+js,/data-plan=|bookingUrl|planner|type="(?:time|date)"/i);
  assert.match(js,/form\.addEventListener\('submit', async \(event\) => \{\s*event\.preventDefault\(\)/);
  assert.match(js,/settings\.delivery==='send' && !settings\.preview[\s\S]+fetch\('\/api\/contact'/);
  assert.match(js,/!response\.ok \|\| \(await response\.json\(\)\)\.status!=='sent'/);
  assert.doesNotMatch(js,/sendBeacon\(|XMLHttpRequest|localStorage|smtp\.strato|VP_SMTP/);
  assert.doesNotMatch(html,/<script[^>]+src="https?:/);
});
