// Produce a rollback-only database test for the stock website, including real image metadata.
// Usage: node scripts/check-import.mjs path-to-export.json > .build/preflight.sql
import {readFile} from 'node:fs/promises';
import {convert} from './convert-cms.mjs';
if(!process.argv[2]) throw Error('Geef het pad naar een v2-export op.');
const {files,records}=convert(JSON.parse(await readFile(process.argv[2],'utf8')));
const media=await Promise.all(Object.entries(files).map(async ([name,id])=>{
  if(!/^[a-z0-9-]+\.webp$/.test(name)) throw Error('Alleen meegeleverde foto’s worden ondersteund.');
  const bytes=await readFile(new URL('../src/assets/'+name,import.meta.url));
  if(bytes.toString('ascii',8,16)!=='WEBPVP8 ') throw Error('Onverwacht WebP-formaat voor '+name);
  return {id,name,bytes:bytes.length,width:bytes.readUInt16LE(26)&16383,height:bytes.readUInt16LE(28)&16383};
}));
let template=await readFile(new URL('../supabase/tests/import_preview.sql',import.meta.url),'utf8');
// Opt-in bootstrap runs once on an empty CMS, after the rollback rehearsal.
if(process.argv[3]==='--baseline') {
  if(records.length!==91 || media.length!==9 || records.some(r=>r.draft))
    throw Error('Onverwachte basisinhoud. Controleer eerst de proefimport.');
  template=template.replace(/  insert into cms\.members[^;]+;/,
    "  select id into strict actor from cms.members where disabled_at is null and role='owner' and user_id is not null;")
    .replace("'test',media", "'bundled',media")
    .replace('perform cms.stage_release(release);',
      "perform cms.activate_release(release,null);\n  insert into cms.activity(event,release_id) values('import.baseline',release);")
    .replace('rollback;', 'commit;');
  if(template.includes("insert into cms.members") || !template.includes('activate_release') || !template.endsWith('commit;\n'))
    throw Error('Controleer de importprocedure.');
}
const json=JSON.stringify({media,records});
if(json.includes('$preflight$') || json.includes('$payload$')) throw Error('Ongeldige invoer.');
process.stdout.write(template.replace('/*CONVERSION*/ null',()=>'$payload$'+json+'$payload$::jsonb'));
