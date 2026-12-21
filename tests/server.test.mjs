import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serve,lanHost} from '../server.mjs';
import {readFile, readdir, writeFile, unlink} from 'node:fs/promises';
import {createHash, randomUUID} from 'node:crypto';
import {publicOrigin} from '../build.mjs';

async function request(url,method='GET'){
  const output={};
  await serve({url,method},{
    writeHead(status,headers){Object.assign(output,{status,headers});return this},
    end(body){output.body=body}
  });
  return output;
}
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
    if (!path.startsWith('https:')) assert.equal((await request('/'+path)).status,200,path);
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
  assert.deepEqual(files.filter(name=>name.endsWith('.js')).map(name=>name.split('.')[0]),['app']);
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
test('Nederlandse startpagina met drie diensten, taalkeuze en passende contactonderwerpen',async()=>{
  const html=(await request('/')).body.toString();
  assert.match(html,/<html lang="nl">/);
  assert.match(html,/aria-haspopup="menu" aria-expanded="false" aria-controls="language-menu"/);
  assert.match(html,/id="language-menu" role="menu"[^>]*hidden/);
  assert.match(html,/lang="nl" aria-label="Nederlands" role="menuitemradio" aria-checked="true"/);
  assert.match(html,/lang="en" aria-label="English" role="menuitemradio" aria-checked="false"/);
  assert.match(html,/class="hamburger" aria-controls="mobile-menu" aria-haspopup="dialog"/);
  const [,mobileMenu]=html.match(/<dialog id="mobile-menu"[^>]*>(.*?)<\/dialog>/s);
  assert.match(mobileMenu,/class="menu-close"[^>]*autofocus/);
  assert.match(mobileMenu,/data-contact=""/);
  const [,mobileLanguages]=mobileMenu.match(/<div class="mobile-languages"[^>]*>(.*?)<\/div>/s);
  assert.match(mobileLanguages,/lang="nl" aria-pressed="true"/);
  assert.match(mobileLanguages,/lang="en" aria-pressed="false"/);
  assert.match(html,/data-info="crov"[^>]*>\s*<svg[^>]*><use href="#lucide-badge-check"\/><\/svg>\s*<span data-en="CROV-certified case manager">CROV-gecertificeerde casemanager<\/span>\s*<\/button>/);
  assert.doesNotMatch(html,/\b(ik|mij|mijn)\b|Crov®|Poortwachtercheck|id="moment"/i);
  const offers=[...html.matchAll(/<article class="offer [^"]+">.*?data-info="([^"]+)"/gs)];
  assert.deepEqual(offers.map(match=>match[1]),['dossier','abonnementen','samenwerking']);
  const menuOffers = [...mobileMenu.matchAll(/data-info="([^"]+)"/g)];
  assert.deepEqual(menuOffers.map(match=>match[1]),offers.map(match=>match[1]));
  for (const id of ['diensten','werkwijze','poortwachter','erd','vragen']) {
    assert.ok(mobileMenu.includes('href="#'+id+'"'),id);
  }
  for (const [,key] of html.matchAll(/data-info="([^"]+)"/g)) {
    assert.ok(html.includes('id="'+key+'" hidden'),key);
    assert.ok(html.includes('id="'+key+'-title"'),key);
  }
  for (const [,topic] of html.matchAll(/data-contact="([^"]*)"/g)) {
    assert.ok(html.includes('<option value="'+topic+'"'),topic);
  }
  assert.match(html,/class="service-help".*?Twijfel je.*?data-contact="".*?Neem contact op/s);
  for (const scheme of ['ziektewet','wga']) {
    assert.ok(html.includes('https://www.uwv.nl/nl/eigenrisicodrager/eigenrisicodrager-'+scheme));
  }
});
test('De twee dossierchecks en drie abonnementen koppelen tab, prijs en contactonderwerp',async()=>{
  const html=(await request('/')).body.toString();
  for (const [section, plans] of Object.entries({
    dossier: {verzuim:249, wia:449},
    abonnementen: {basis:149, plus:249, compleet:349}
  })) {
    const body=html.split('<section id="'+section+'" hidden>')[1].split('</section>')[0];
    const tabs=[...body.matchAll(/<button [^>]*role="tab".*?<\/button>/gs)];
    const panels=[...body.matchAll(/<article class="price-block".*?<\/article>/gs)];
    assert.equal(tabs.length,Object.keys(plans).length);
    assert.equal(panels.length,tabs.length);
    for (const [index,[id,price]] of Object.entries(plans).entries()) {
      const tab=tabs[index][0], panel=panels[index][0];
      assert.ok(tab.includes('aria-controls="'+id+'-panel"'));
      assert.ok(tab.includes('aria-selected="'+(index===0)+'"'));
      assert.ok(tab.includes('€ '+price));
      assert.ok(panel.includes('id="'+id+'-panel"'));
      assert.ok(panel.includes('<strong>€ '+price+'</strong>'));
      assert.ok(panel.includes('data-contact="'+id+'"'));
    }
  }
  assert.match(html,/Vanaf € 249/);
  assert.match(html,/Telefonische nabespreking van 30 minuten/);
  assert.match(html,/Adviesgesprek van 45 minuten/);
  assert.match(html,/class="offer freelance".*?Op aanvraag/s);
  assert.doesNotMatch(html,/op zzp-basis|€\s?(295|495)\b/i);
});
test('Contactdemo zonder agenda, gegevensverzending of externe scripts',async()=>{
  const html=(await request('/')).body.toString();
  const js=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
  assert.match(html,/<form method="dialog" autocomplete="off">/);
  assert.match(html,/type="email"/);
  assert.match(html,/type="tel"/);
  assert.doesNotMatch(html+js,/data-plan=|bookingUrl|planner|type="(?:time|date)"/i);
  assert.match(js,/form\.addEventListener\('submit', \(event\) => \{\s*event\.preventDefault\(\)/);
  assert.doesNotMatch(js,/fetch\(|sendBeacon\(|XMLHttpRequest|localStorage/);
  assert.doesNotMatch(html,/<script[^>]+src="https?:/);
});
