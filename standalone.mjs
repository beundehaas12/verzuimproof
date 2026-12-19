import {readFile, readdir, writeFile} from 'node:fs/promises';
const dist = new URL('./dist/',import.meta.url);
const read = file=>readFile(new URL(file,dist),'utf8');
const types={'woff2':'font/woff2','svg':'image/svg+xml','webp':'image/webp'};
let source=await read('index.html');
const files=await readdir(new URL('assets/',dist));
const file=base=>'assets/'+files.find(name=>name.startsWith(base+'.'));
const js=await read(file('app'));
const theme=await read(file('theme'));
const css=await read(file('style'));
source=source.replace(/ *<link rel="preload".*?>\n/g,'')
  .replace('<link rel="stylesheet" href="'+file('style')+'">',()=>'<style>\n'+css+'</style>')
  .replace('<script src="'+file('theme')+'"></script>',()=>'<script>\n'+theme+'</script>')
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
source=source.replace('</head>',()=>'<script type="text/plain" id="font-licenses">\n'+notices.join('\n')+'</script>\n</head>');
if (source.includes('assets/') || /url\((?!["']?data:)/.test(source) || notices.length!==3) throw Error('Controleer de ingesloten bestanden.');
const startTheme=process.argv.includes('--horizon')?'Horizon':process.argv.includes('--studio')?'Studio':null;
if (startTheme) source=source.replace('data-default-theme="rust"','data-default-theme="'+startTheme.toLowerCase()+'"');
const name='Verzuimproof-'+(startTheme||'themas')+'.html';
await writeFile(name,source);
console.log(name+' gereed.');
