import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir} from 'node:fs/promises';
import {decode} from '@stacksjs/ts-webp';
import {webpPrefix} from '../src/cms/media.js';

const files=await readdir(new URL('../dist/assets/',import.meta.url));
const {prepareImage}=await import('../dist/assets/'+files.find(name=>name.startsWith('prepare.')&&name.endsWith('.js')));
const jpg={type:'image/jpeg',size:12*1024*1024};

// Exercise the exact browser modules, including the hashed dynamic import.
function browser(t,encode,{width=32,height=24,alpha=255}={}) {
  const calls=[];
  const image={width,height,close(){this.closed=true;}};
  const canvas={
    getContext:()=>({
      drawImage(){},
      getImageData(){
        const data=new Uint8ClampedArray(canvas.width*canvas.height*4).fill(255);
        data[3]=alpha;
        return {data};
      }
    }),
    toBlob(done,type,quality){
      calls.push([this.width,this.height,type,quality]);
      done(encode(calls.length));
    }
  };
  globalThis.createImageBitmap=async()=>image;
  globalThis.document={createElement:()=>canvas};
  globalThis.FileReader=class {
    async readAsDataURL(blob) {
      this.result='data:'+blob.type+';base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onload();
    }
  };
  t.after(()=>{delete globalThis.createImageBitmap;delete globalThis.document;delete globalThis.FileReader;});
  return {calls,image};
}

test('Weiger ongeschikte of te grote foto’s vóór de verwerking',async()=>{
  for(const type of ['image/heic','image/gif','image/svg+xml','application/pdf',''])
    await assert.rejects(prepareImage({type,size:10}),/JPG.*PNG.*WebP/);
  await assert.rejects(prepareImage({...jpg,size:jpg.size+1}),/12 MB/);
  await assert.rejects(prepareImage(jpg),/gelezen/);
});

test('JPG, PNG en WebP t/m 12 MB gaan via de browser, met maximaal 1800 pixels op de lange zijde',async t=>{
  const {calls,image}=browser(t,()=>new Blob(['webp'],{type:'image/webp'}),{width:2400,height:3600});
  for(const type of ['image/jpeg','image/png','image/webp']) {
    const result=await prepareImage({...jpg,type});
    assert.equal(result.width,1200);
    assert.equal(result.height,1800);
    assert.ok(result.image.startsWith(webpPrefix));
  }
  assert.equal(image.closed,true);
  assert.deepEqual(calls,Array(3).fill([1200,1800,'image/webp',0.84]));
});

test('Te zware WebP wordt opnieuw gecomprimeerd en zo nodig verkleind',async t=>{
  const {calls}=browser(t,i=>new Blob([new Uint8Array(i<3?2200000:42)],{type:'image/webp'}));
  const result=await prepareImage(jpg);
  assert.equal(calls.length,3);
  assert.ok(calls[0][3]>calls[1][3]);
  assert.ok(result.width<32&&result.height<24);
});

for(const alpha of [255,64]) test('Browser geeft PNG terug, lokale WebP-encoder behoudt dekking '+alpha,async t=>{
  const {image}=browser(t,()=>new Blob(['png'],{type:'image/png'}),{alpha});
  const result=await prepareImage({...jpg,type:'image/png'});
  assert.ok(result.image.startsWith(webpPrefix));
  const output=decode(new Uint8Array(Buffer.from(result.image.slice(webpPrefix.length),'base64')));
  assert.equal(output.width,image.width);
  assert.equal(output.height,image.height);
  assert.equal(output.data[3],alpha);
  assert.equal(image.closed,true);
});
