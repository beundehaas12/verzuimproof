import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {convert} from '../src/cms/convert.js';
export {convert};

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const path=process.argv[2];
  if(!path) throw Error('Geef het pad naar een v2-export op.');
  const {records,files}=convert(JSON.parse(await readFile(path,'utf8')));
  const blocks=records.flatMap(r=>r.data.blocks||[]);
  console.log({items:records.length,drafts:records.filter(r=>r.draft).length,images:Object.keys(files).length,
    articles:records.filter(r=>r.data.kind==='article').length,body:blocks.filter(b=>b.zone==='body').length,
    ctas:records.filter(r=>r.data.kind==='cta').length,placements:blocks.filter(b=>b.kind==='cta').length});
}
