import {readFile,readdir} from 'node:fs/promises';
import {readArticles} from './articles.mjs';

const read = file => readFile(new URL('./src/'+file,import.meta.url),'utf8');

// The dev server and production build share the same small ES module graph.
// Only the admin and locally edited previews load the content catalog.
export async function makeWorkspace(asset,files=new Map(),enableTestVisit=false) {
  const local = new Map();
  const link = source => {
    for (const [file,url] of local) source=source.replaceAll('./'+file,'./'+url.slice('assets/'.length));
    return source;
  };
  const emit = async (file,source) => local.set(file,await asset(file,source));
  const images = (await readdir(new URL('./src/assets/',import.meta.url))).filter(name=>name.endsWith('.webp'));
  const seed = {
    template:await read('index.html'), articles:await readArticles(),
    assets:Object.fromEntries(images.map(name=>[name,'/'+(files.get('assets/'+name)||'assets/'+name)]))
  };
  await emit('seed.js','export default '+JSON.stringify(seed)+';\n');
  await emit('render.js',await read('render.js'));
  const encoder=await readFile(new URL(import.meta.resolve('@stacksjs/ts-webp')),'utf8');
  await emit('webp-encoder.js',await read('webp-license.txt')+'\n'+encoder);
  for (const file of ['email','legal','footer','analytics','labels','routes','categories','convert','workspace','item-save','media','prepare','repository','content','blocks','ctas','preview','missing','maintenance','website','icons','fields','cta-ui','editors','preview-auth','subscriber-csv','subscribers','experts','analytics-panel','admin']) {
    const source=await read('cms/'+file+'.js');
    await emit(file+'.js',link(source.replace("'@stacksjs/ts-webp'","'./webp-encoder.js'")));
  }
  if(enableTestVisit) await emit('test-visit.js',link(await read('cms/test-visit.js')));
  const css = await read('cms/admin.css');
  await emit('admin.css',css.replace(/url\(assets\/([^)]+)\)/g,(_,name)=>'url('+(files.get('assets/'+name)||name).split('/').pop()+')'));
  const paths = Object.fromEntries([...local].map(([key,url])=>[key,'/'+url]));
  const boot = (await read('cms/boot.js')).replaceAll("'/assets/admin.js'",JSON.stringify(paths['admin.js']))
    .replaceAll("'/assets/website.js'",JSON.stringify(paths['website.js']))
    .replaceAll("'/assets/preview.js'",JSON.stringify(paths['preview.js']))
    .replaceAll("'/assets/maintenance.js'",JSON.stringify(paths['maintenance.js']))
    .replaceAll("'/assets/admin.css'",JSON.stringify(paths['admin.css']));
  const admin=(await read('cms/admin.html')).replace('admin.css',paths['admin.css']).replace('admin.js',paths['admin.js']);
  return {
    html:enableTestVisit?admin.replace('<body>','<body data-test-visit>'):admin,
    testPage:enableTestVisit && (await read('cms/test-visit.html')).replace('admin.css',paths['admin.css']).replace('test-visit.js',paths['test-visit.js']),
    script:boot+'\n'+await siteScript()
  };
}

export async function siteScript() {
  const labels = (await read('cms/labels.js')).replaceAll('export const ','const ');
  const cookies = (await read('cms/analytics.js')+'\n'+await read('cookies.js')).replaceAll('export function ','function ');
  const newsletter = (await read('newsletter.js')).replace("import {emailAddress} from './cms/email.js';",await read('cms/email.js')).replaceAll('export function ','function ');
  const experts=(await read('expert-input.js')).replace("import {emailAddress} from './cms/email.js';",'').replaceAll('export ','');
  return `function startSite(settings) {\n  'use strict';\n  settings ??= {};\n  const defaults = (()=>{\n${labels}\nreturn {topics,responses,errors};})();\n${cookies}\n${await read('form-success.js')}\n${newsletter}\n${experts}\n${await read('experts.js')}\n${await read('app.js')}\n}\n`;
}
