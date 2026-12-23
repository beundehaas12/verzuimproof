import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBlockLanguages,gapAt,insertAt,moveBlock} from '../src/cms/blocks.js';

test('De taal hoort bij het blok en verandert de inhoud of andere blokken niet',()=>{
  const languages=createBlockLanguages();
  const first={type:'p',text:['Voorbeeld','Example']};
  const second={type:'cta',ctaId:'gedeeld'};
  const before=structuredClone(first);
  const blocks=[first,second];
  languages.set(first,1);
  assert.equal(languages.get(second,0),0);
  moveBlock(blocks,0,2);
  insertAt(blocks,{type:'p',text:['','']},0);
  assert.equal(languages.get(blocks[2],0),1);
  assert.equal(languages.get(blocks[1],0),0);
  assert.deepEqual(blocks[2],before);
  languages.clear();
  assert.equal(languages.get(first,0),0);
  assert.equal(languages.get(second,1),1);
});

test('Taalkeuzes blijven bij het opslaan behouden en gaan niet mee naar een ander artikel',()=>{
  const languages=createBlockLanguages();
  const doc={id:'een',body:[{blockId:'a'},{type:'h2'}],contact:{ctaId:'contact'}};
  languages.set(doc.body[0],0);
  languages.set(doc.body[1],1);
  languages.set(doc.contact,1);
  const saved=structuredClone(doc);
  saved.body[1].blockId='nieuw';
  languages.transfer(doc,saved);
  assert.equal(languages.get(saved.body[0],1),0);
  assert.equal(languages.get(saved.body[1],0),1);
  assert.equal(languages.get(saved.contact,0),1);
  const other={...structuredClone(saved),id:'twee'};
  languages.transfer(saved,other);
  assert.equal(languages.get(other.body[1],0),0);
  assert.equal(languages.get(other.contact,0),0);
});

test('Blokken invoegen op de eerste, tussenliggende en laatste plek',()=>{
  const body=[];
  const paragraph={type:'p',text:['Inhoud','Body']};
  const intro={type:'h2',text:['Titel','Title']};
  const quote={type:'blockquote',text:['Citaat','Quote']};
  assert.equal(insertAt(body,paragraph),0);
  assert.equal(insertAt(body,intro,0),0);
  assert.equal(insertAt(body,quote,1),1);
  assert.deepEqual(body,[intro,quote,paragraph]);
  assert.throws(()=>insertAt(body,paragraph,4),/plek/);
  assert.equal(body.length,3);
});

test('Verslepen gebruikt de invoegplek van voor het verplaatsen en behoudt de CTA-koppeling',()=>{
  const first={type:'p',text:['Eerste','First']};
  const second={type:'h2',text:['Tweede','Second']};
  const action={type:'cta',ctaId:'reusable',hidden:false};
  const body=[first,action,second];
  assert.equal(moveBlock(body,1,3),2);
  assert.deepEqual(body,[first,second,action]);
  assert.equal(moveBlock(body,2,0),0);
  assert.strictEqual(body[0],action);
  assert.equal(moveBlock(body,0,2),1);
  assert.deepEqual(body,[first,action,second]);
  for(const [from,gap] of [[1,1],[1,2],[-1,0],[0,-1],[0,4],[3,0]]) {
    assert.equal(moveBlock(body,from,gap),-1);
    assert.deepEqual(body,[first,action,second]);
  }
});

test('Het midden van elk blok bepaalt de invoegplek, ook bij ongelijke hoogtes en scrollen',()=>{
  let scroll=0;
  const blocks=[[60,70],[170,410],[620,180]].map(([start,height])=>({
    getBoundingClientRect:()=>({top:start-scroll,height})
  }));
  assert.equal(gapAt(blocks,55),0);
  assert.equal(gapAt(blocks,150),1);
  assert.equal(gapAt(blocks,320),1);
  assert.equal(gapAt(blocks,610),2);
  assert.equal(gapAt(blocks,825),3);
  scroll=375;
  assert.equal(gapAt(blocks,320),2);
});
