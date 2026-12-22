import {siteScript} from './cms.mjs';
import {readFile, readdir, writeFile} from 'node:fs/promises';
const dist = new URL('./dist/',import.meta.url);
const read = file=>readFile(new URL(file,dist),'utf8');
const types={'woff2':'font/woff2','svg':'image/svg+xml','webp':'image/webp'};
let source=await read('index.html');
const files=await readdir(new URL('assets/',dist));
const file=base=>'assets/'+files.find(name=>name.startsWith(base+'.'));
// In het losse bestand opent elke interne paginalink ditzelfde bestand opnieuw.
// Alleen de inhoud en de paginatitel verschillen per artikel of overzicht.
const templates=[];
for (const name of await readdir(new URL('artikelen/',dist))) {
  const html=await read('artikelen/'+name);
  const title=html.match(/<title .*?<\/title>/)[0];
  const main=html.match(/<main .*?<\/main>/s)[0]
    .replaceAll('../assets/','assets/')
    .replaceAll('../index.html#','?pagina=start#')
    .replaceAll(/href="([a-z0-9-]+)\.html"/g,'href="?pagina=$1"');
  templates.push(`<template id="page-${name.slice(0,-5)}">${title}${main}</template>`);
}
source=source.replaceAll(/href="artikelen\/([a-z0-9-]+)\.html"/g,'href="?pagina=$1"')
  .replace('</body>',()=>templates.join('\n')+'\n</body>');
function openPage() {
  const page=new URLSearchParams(location.search).get('pagina');
  const template=document.getElementById('page-'+page);
  if (!template?.content) return;
  document.querySelector('main').replaceWith(template.content.querySelector('main'));
  document.querySelector('title').replaceWith(template.content.querySelector('title'));
  for (const link of document.querySelectorAll('a.brand, #navigation a, .menu-links a, .foot-links a')) {
    link.setAttribute('href','?pagina=start'+link.getAttribute('href'));
  }
}
const js=`'use strict';\n(${openPage})();\n`+await siteScript()+'\nstartSite();';
const css=await read(file('style'));
source=source.replace(/ *<link rel="preload".*?>\n/g,'')
  .replace('<link rel="stylesheet" href="'+file('style')+'">',()=>'<style>\n'+css+'</style>')
  .replace('<script defer src="'+file('app')+'"></script>','')
  .replace('</body>',()=>'<script>\n'+js+'</script>\n</body>');
const notices=[];
for (const name of files) {
  const path='assets/'+name;
  if (name.endsWith('.txt')) notices.push(await read(path));
  const type=types[name.split('.').at(-1)];
  if (!type) continue;
  const content='data:'+type+';base64,'+(await readFile(new URL(path,dist))).toString('base64');
  source=source.replaceAll(path,content).replaceAll('url('+name+')','url('+content+')');
}
source=source.replace('</head>',()=>'<script type="text/plain" id="asset-licenses">\n'+notices.join('\n')+'</script>\n</head>');
if (source.includes('assets/') || /url\((?!["']?data:)/.test(source) || notices.length!==3) throw Error('Controleer de ingesloten bestanden.');
const name='Verzuimproof-Rust.html';
await writeFile(name,source);
console.log(name+' gereed.');
