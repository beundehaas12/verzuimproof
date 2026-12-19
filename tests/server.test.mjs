import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serve} from '../server.mjs';
import {readFile, readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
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
test('Alleen leesbare websitebestanden',async()=>{
  for (const path of ['/geen-pagina','/server.mjs','/../package.json','/assets','/README.md']) {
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
    for(const name of ['duinen','newsreader','newsreader-italic','dm-sans','outfit','ondernemer']) {
      assert.ok(refs.some(ref=>ref.startsWith(name+'.')), name);
    }
    for(const ref of refs) {
      assert.equal((await request('/assets/'+ref)).status,200,ref);
    }
  }
  const main=await request('/?thema=studio');
  assert.match(main.headers['Content-Security-Policy'],/script-src 'self'/);
  assert.match(main.body.toString(),/noindex,nofollow/);
  assert.match(main.body.toString(),/data-studio="assets\/studio\./);
  const horizon=await request('/?thema=horizon');
  assert.match(horizon.body.toString(),/data-horizon="assets\/horizon\./);
  assert.match(horizon.body.toString(),/Verzuim is <em>mensenwerk\.<\/em>/);
  for (const theme of ['rust','studio','horizon']) {
    assert.ok(horizon.body.toString().includes('data-choice="'+theme+'"'));
  }
  assert.equal(publicOrigin({}),'');
  assert.equal(publicOrigin({SITE_URL:'https://example.org/'}),'https://example.org');
  assert.throws(()=>publicOrigin({SITE_URL:'http://example.org/'}));
});
test('Geen actieve gegevensverzending of externe scripts in de demo',async()=>{
  const js=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
  assert.match(js,/const bookingUrl = '';/);
  assert.match(js,/event.preventDefault\(\)/);
  assert.doesNotMatch(js,/fetch\(|sendBeacon\(|XMLHttpRequest|localStorage/);
  assert.doesNotMatch((await request('/')).body.toString(),/<script[^>]+src="https?:/);
});
