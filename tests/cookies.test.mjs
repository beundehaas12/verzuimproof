import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cookieChoice} from '../src/cookies.js';
import {readArticles,renderPages} from '../articles.mjs';

function cookieJar(initial='') {
  let stored=initial;
  return {
    writes:[],
    get cookie() { return 'other=abc; '+stored; },
    set cookie(line) {
      this.writes.push(line);
      stored=line.split(';')[0];
    }
  };
}

test('Er wordt pas na toestaan een taal opgeslagen, weigeren wist de taal',()=>{
  const doc=cookieJar();
  const choice=cookieChoice(doc,'https:');
  assert.equal(choice.read(),null);
  choice.rememberLanguage('en');
  assert.deepEqual(doc.writes,[]);
  assert.equal(choice.save('nl'),true);
  assert.match(doc.writes[0],/^vp_choice_v1=nl; Max-Age=15552000; Path=\/; SameSite=Lax; Secure$/);
  const next=cookieChoice(doc,'https:');
  assert.equal(next.language(),'nl');
  next.rememberLanguage('en');
  assert.equal(next.language(),'en');
  assert.equal(next.save('declined'),true);
  assert.equal(choice.language(),null);
  choice.rememberLanguage('nl');
  assert.equal(doc.writes.length,3);
  assert.equal(doc.cookie,'other=abc; vp_choice_v1=declined');
});

test('Een ongeldige of geblokkeerde cookie levert geen toestemming op',()=>{
  for (const raw of ['vp_choice_v1=enough','vp_choice_v2=en','other_vp_choice_v1=nl','vp_choice_v1=']) {
    const doc=cookieJar(raw);
    const choice=cookieChoice(doc,'http:');
    assert.equal(choice.read(),null);
    assert.equal(choice.save('en; Path=/'),false);
    assert.equal(choice.save('declined'),true);
    assert.doesNotMatch(doc.writes[0],/Secure/);
  }
  for (const doc of [
    {get cookie(){throw Error('blocked');},set cookie(value){throw Error('blocked');}},
    {get cookie(){return '';},set cookie(value){}}
  ]) {
    const choice=cookieChoice(doc,'https:');
    assert.equal(choice.language(),null);
    assert.equal(choice.save('en'),false);
  }
});

test('Een voorbeeld en het losse HTML-bestand veranderen de echte keuze niet',()=>{
  const doc=cookieJar('vp_choice_v1=declined');
  for(const [protocol,preview] of [['https:',true],['file:',false]]) {
    const choice=cookieChoice(doc,protocol,preview);
    assert.equal(choice.read(),null);
    assert.ok(choice.save('en'));
    assert.equal(choice.language(),'en');
    assert.equal(cookieChoice(doc,protocol,preview).read(),null);
  }
  assert.deepEqual(doc.writes,[]);
  assert.equal(cookieChoice(doc,'https:').read(),'declined');
});

test('Alle publieke pagina’s delen één tweetalige banner en een knop in de voettekst',async()=>{
  const template=await readFile(new URL('../src/index.html',import.meta.url),'utf8');
  for (const [path,{html}] of renderPages(template,await readArticles())) {
    assert.equal(html.match(/id="cookie-banner"/g)?.length,1,path);
    assert.match(html,/<section id="cookie-banner"[^>]+ hidden>/);
    assert.match(html,/<footer[^>]*>.*?aria-controls="cookie-banner".*?<\/footer>/s);
    const banner=html.match(/<section id="cookie-banner".*?<\/section>/s)[0];
    assert.match(banner,/data-info="privacy"/);
    assert.match(banner,/data-consent="decline".*?data-en="Decline">Weigeren/s);
    assert.match(banner,/data-consent="allow".*?data-en="Allow">Toestaan/s);
    assert.doesNotMatch(banner,/autofocus|aria-pressed="true"/);
  }
});
