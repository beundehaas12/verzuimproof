import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readArticles,renderPages} from '../articles.mjs';
import {serve} from '../server.mjs';
import {topics} from '../src/cms/labels.js';

const template = await readFile(new URL('../src/index.html',import.meta.url),'utf8');
const entries = await readArticles();
const links = html => Array.from(html.matchAll(/class="article-card" href="([^"]+)"/g), match => match[1]);
async function get(url, expected = 200) {
  let result;
  await serve({url,method:'GET'},{
    writeHead(status){ assert.equal(status,expected,url); return this; },
    end(data){ result=data?.toString(); }
  });
  return result;
}

test('De kennisbank toont foto’s op de kaarten en opent tekstpagina’s zonder foto', async () => {
  const html = await get('/');
  assert.match(html,/id="werkwijze".*?id="artikelen".*?id="vragen"/s);
  assert.doesNotMatch(html,/Praktijkvoorbeeld|#poortwachter|Case example|sample finding/i);
  assert.equal((html.match(/href="#artikelen"/g)||[]).length,2);
  assert.equal((html.match(/data-en="Knowledge base">Kennisbank</g)||[]).length,3);
  assert.match(html,/class="quick-link review-cta" data-info="dossier".*?>Doe de dossiercheck<.*?>Bekijk opties en tarieven</s);
  assert.doesNotMatch(html,/>Artikelen</);
  assert.equal(links(html).length,Math.min(3,entries.length));
  assert.equal(html.includes('class="all-articles"'),entries.length>3);
  const pictures=new Set(Array.from(html.matchAll(/class="article-card"[^>]+>\s*<img src="([^"]+)"/g), match=>match[1]));
  assert.equal(pictures.size,links(html).length);
  for (const href of links(html)) {
    const article = await get('/'+href+'?lang=en');
    assert.match(article,/<meta property="og:type" content="article">/);
    assert.match(article,/<article class="story"[^>]*>.*?<h1><span data-en="[^"]+">[^<]+<\/span>.*?<\/h1>.*?class="wrap story-body".*?<h2 data-en=".*?<\/article>/s);
    assert.equal(article.match(/<h1[ >]/g).length,1);
    assert.doesNotMatch(article,/<img\b|class="hero"|class="faq"|class="article-grid"/);
    assert.match(article,/href="..\/index.html#artikelen"/);
    assert.match(article,/class="reading-link back"[^>]*>.*?data-en="Knowledge base">Kennisbank<\/span>/s);
    assert.match(article,/class="story-time".*?min leestijd/s);
    assert.match(article,/data-source="Artikel · /);
    const title = article.match(/<h1>(.*?)<\/h1>/s)[1].replace(/<[^>]*>/g,'');
    assert.ok(html.includes('>'+title+'</h3>'));
    assert.ok(article.includes('>'+title+' | Verzuimproof</title>'));
    const base=new URL(href,'https://example.org/');
    for (const [,value] of article.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (value.startsWith('#')) assert.ok(article.includes('id="'+value.slice(1)+'"'),value);
      else if (!value.startsWith('https:') && !value.startsWith('tel:')) await get(new URL(value,base).pathname);
    }
  }
  for (const path of ['onbekend.html','../index.html','%2e%2e/index.html','overzicht.json']) {
    await get('/artikelen/'+path,404);
  }
});

test('Vanaf vier artikelen toont de startpagina de drie nieuwste en een link naar het overzicht', () => {
  const samples = Array.from({length:10},(_,i)=>({
    ...entries[0],slug:'stuk-'+i,date:'2026-03-'+String(i+1).padStart(2,'0')
  }));
  const three = renderPages(template,samples.slice(0,3));
  assert.doesNotMatch(three.get('index.html').html,/class="all-articles"/);
  assert.match(three.get('artikelen/stuk-0.html').html,/class="reading-link back" href="\.\.\/index.html#artikelen"/);
  const four = renderPages(template,samples.slice(0,4));
  const home = four.get('index.html').html;
  assert.deepEqual(links(home),['artikelen/stuk-3.html','artikelen/stuk-2.html','artikelen/stuk-1.html']);
  assert.match(home,/href="artikelen\/overzicht.html".*?>Bekijk de kennisbank</);
  const overview = four.get('artikelen/overzicht.html').html;
  assert.deepEqual(links(overview),['stuk-3.html','stuk-2.html','stuk-1.html','stuk-0.html']);
  assert.doesNotMatch(overview,/class="archive-nav"/);
  const ten = renderPages(template,samples);
  const first = ten.get('artikelen/overzicht.html').html;
  const second = ten.get('artikelen/overzicht-2.html').html;
  assert.equal(links(first).length,9);
  assert.deepEqual(links(second),['stuk-0.html']);
  assert.match(first,/href="overzicht-2.html"/);
  assert.match(second,/href="overzicht.html"/);
  assert.match(ten.get('artikelen/stuk-0.html').html,/class="reading-link back" href="overzicht-2.html"/);
  assert.equal(new Set([...links(first),...links(second)]).size,10);
});

test('Trainingen heeft twee menulinks en een eigen sectie zonder extra dienstkaart', async () => {
  const home=await get('/');
  const links=[...home.matchAll(/<a [^>]*href="#trainingen"[^>]*>.*?<\/a>/gs)];
  assert.equal(links.length,2);
  assert.match(home,/id="service-menu"[^>]*>.*?href="#trainingen"/s);
  const offers=home.match(/<section class="services wrap".*?<\/section>/s)[0];
  assert.doesNotMatch(offers,/workshop|#trainingen|Trainingen/);
  assert.doesNotMatch(home,/data-info="trainingen"/);
  assert.match(home,/id="trainingen"[^>]+>.*?data-contact="trainingen".*?href="artikelen\/verzuimtraining.html".*?id="artikelen"/s);
  assert.match(home,/class="all-articles"/);
  const overview=await get('/artikelen/overzicht.html');
  assert.match(overview,/href="\.\.\/index.html#trainingen"/);
  assert.ok(overview.includes('href="verzuimtraining.html"'));
});

test('Elk artikel koppelt een geschikte dienst en contactonderwerp aan de herkomst', async () => {
  for(const entry of entries) {
    const page=await get('/artikelen/'+entry.slug+'.html');
    const body=page.match(/<article class="story".*?<\/article>/s)[0];
    assert.ok(body.includes('data-source="Artikel · '+entry.title[0]+'"'));
    assert.doesNotMatch(body,/<img\b/);
    assert.ok(body.includes('data-contact="'+entry.contact.topic+'"'));
    assert.ok(Object.hasOwn(topics,entry.contact.topic));
    assert.match(body,/class="story-contact".*?data-call/s);
    assert.match(body,/class="reading-link" (?:data-info="[^"]+"|href="\.\.\/index.html#trainingen")/);
    for(const [,key] of body.matchAll(/data-info="([^"]+)"/g)) {
      assert.ok(page.includes('id="'+key+'" hidden'),key);
    }
    for(const [,key] of body.matchAll(/data-option="([^"]+)"/g)) {
      assert.ok(page.includes('id="'+key+'-panel"'),key);
    }
    if (entry.slug==='wia-aanvraag') assert.match(body,/data-info="dossier" data-option="wia"/);
    if (entry.slug==='verzuimtraining') assert.match(body,/href="\.\.\/index.html#trainingen"/);
  }
});

test('Het telefoonnummer kan direct worden gebeld vanaf startpagina en kennisbank', async () => {
  for(const path of ['/','/artikelen/overzicht.html','/artikelen/verzuimtraining.html']) {
    const page=await get(path);
    assert.match(page,/<div class="menu-contact">\s*<span data-call="Bel ons" data-en-call="Call us"><\/span>/);
    assert.match(page,/<a class="call-link" href="tel:\+31858008533"[^>]*>.*?<span>085-8008533<\/span>/s);
    assert.doesNotMatch(page,/0800-XXX|Telefoonnummer volgt/);
  }
});
