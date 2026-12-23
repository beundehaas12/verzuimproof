import {isCanonicalPath} from './src/cms/routes.js';
import {missingPage,missingHTML} from './src/cms/missing.js';
import {lookupPublication,snapshotHTML} from './api/page.mjs';
import {adminApi,project,apikey} from './api/admin.mjs';
import newsletter from './api/newsletter.mjs';
import {makeWorkspace} from './cms.mjs';
import {createServer} from 'node:http';
import {networkInterfaces} from 'node:os';
import {readFile,lstat} from 'node:fs/promises';
import {extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readArticles,renderPages} from './articles.mjs';

const handleAdmin=adminApi({preview:true});
const defaultPort=4174;
const dev = process.argv.includes('--dev');
const root = new URL(dev?'./src/':'./dist/', import.meta.url);
const rules = JSON.parse(await readFile(new URL('./vercel.json',import.meta.url),'utf8')).headers;
const headers = Object.fromEntries(rules[0].headers.map(({key,value})=>[key,value]));
// Local builds never load analytics. Keep their network permissions local too.
headers['Content-Security-Policy']=headers['Content-Security-Policy'].replace(/ https:\/\/[^ ;]+/g,'');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
const pages = new Set(dev ? ['/index.html','/style.css','/app.js'] : ['/index.html','/robots.txt']);
export const serve = async (request, response, {connected=false,transport=fetch}={}) => {
  const page = request.url.split('?')[0];
  const url = new URL('http://localhost'+request.url);
  const notFound = async (status=404) => {
    const shell=dev?'':await readFile(new URL('404.html',root),'utf8').catch(()=>'');
    const html=missingHTML(missingPage(url,status,!connected),shell);
    response.writeHead(status,{...headers,'Content-Type':types['.html'],'Cache-Control':'no-store'});
    response.end(request.method==='HEAD'?undefined:html);
  };
  if (page==='/api/admin') return handleAdmin(request,response);
  if (page==='/api/newsletter') return newsletter(request,response);
  const admin = ['/admin','/admin/','/admin/index.html'].includes(page);
  const adminShell=admin || (['/','/index.html'].includes(page) && url.searchParams.has('admin'));
  const path=page==='/index.html'?'/':page.replace(/\/?$/,'/');
  const web=connected&&!adminShell && !page.startsWith('/assets/') && !page.startsWith('/api/') &&
    (isCanonicalPath(path)||/^\/artikelen\/[a-z0-9-]+\.html$/.test(page));
  const responseHeaders=adminShell||web?{...headers,
    'Content-Security-Policy':headers['Content-Security-Policy'].replace("connect-src 'self'","connect-src 'self' "+project).replace("img-src 'self' data:","img-src 'self' data: blob:"),
    'Referrer-Policy':'no-referrer'}:headers;
  const route = admin ? '/admin/index.html' : web || page === '/' ? '/index.html' : page;
  if (!['GET','HEAD'].includes(request.method)) return response.writeHead(405).end();
  if(path==='/404/'||path==='/en/404/') return notFound();
  // Een nieuwe build vervangt dist en geeft gewijzigde bestanden een nieuwe naam.
  const asset = /^\/assets\/[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(route) && Object.hasOwn(types,extname(route));
  const article = /^\/artikelen\/[a-z0-9-]+\.html$/.test(route);
  if (!admin && !pages.has(route) && !asset && !article) return notFound();
  try {
    let data;
    if (dev && (admin || route === '/app.js' || (asset && /\.(js|css)$/.test(route)))) {
      const modules = new Map();
      const {html,script} = await makeWorkspace((name,source) => {
        modules.set('/assets/'+name,source);
        return 'assets/'+name;
      });
      const source = admin ? html : route === '/app.js' ? script : modules.get(route);
      if (!source) return notFound();
      data = Buffer.from(source);
    } else if (dev && (article || route === '/index.html')) {
      const template = await readFile(new URL('index.html',root),'utf8');
      const page = renderPages(template, await readArticles()).get(route.slice(1));
      if (!page) return notFound();
      data = Buffer.from(page.html);
    } else {
      const file = new URL(route.slice(1),root);
      if (!(await lstat(file)).isFile()) return notFound();
      data = await readFile(file);
    }
    if(web) {
      // Resolve variable URLs before sending a 200. Reuse that edition in the browser.
      const fixed=['/','/en/','/kennisbank/','/en/knowledge-base/'].includes(path);
      let status=200;
      if((!fixed||url.searchParams.has('pagina')||url.searchParams.has('onderhoud'))&&!url.searchParams.has('voorbeeld')) {
        const result=await lookupPublication(url,transport).catch(()=>null);
        if(result?.status===404||result?.status===410) return notFound(result.status);
        if(result?.status===301&&isCanonicalPath(result.path))
          return response.writeHead(301,{...headers,Location:result.path,'Cache-Control':'no-store'}).end();
        if(result?.status===503&&result.maintenance===true) {
          status=503;
          responseHeaders['Retry-After']='3600';
        } else if(result?.status!==200) return response.writeHead(503,headers).end('De website is tijdelijk niet bereikbaar.');
        data=Buffer.from(data.toString('utf8').replace('</body>',()=>snapshotHTML(result)+'</body>'));
      }
      const marker='<meta name="vp-site" data-mode="browser" data-project="'+project+'" data-apikey="'+apikey+'">';
      data=Buffer.from(data.toString('utf8').replace(/<body[^>]*>[\s\S]*?(?=<template id="vp-publication">|<\/body>)/,'<body>')
        .replace('</head>',marker+'</head>')
        .replaceAll(/(srcset|href|src)="(assets\/|app\.js|style\.css)/g,'$1="/$2'));
      responseHeaders['Cache-Control']='private, no-store';
      response.writeHead(status,{'Content-Type':types['.html'],'Content-Length':data.length,...responseHeaders});
      return response.end(request.method==='HEAD'?undefined:data);
    }
    response.writeHead(200, {
      'Content-Type':types[extname(route)] || 'application/octet-stream',
      'Content-Length':data.length,
      ...responseHeaders,
      'Cache-Control': dev ? 'no-store' : asset ? 'public, max-age=31536000, immutable' : 'no-cache'
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch (error) {
    if (error.code === 'ENOENT') return notFound();
    response.writeHead(500).end('Laden is niet gelukt.');
  }
};
export function lanHost(interfaces=networkInterfaces()) {
  const addresses = Object.values(interfaces).flat().filter(({family,internal,address}) =>
    family === 'IPv4' && !internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)
  );
  if (addresses.length !== 1) throw Error('Geen uniek lokaal adres gevonden. Controleer je netwerkverbinding.');
  return addresses[0].address;
}
export async function start(port=defaultPort,host='127.0.0.1') {
  // The public site and the dashboard use the same project even on a fallback port.
  const options={connected:process.env.VP_SITE!=='static'};
  const server = createServer((request,response)=>serve(request,response,options));
  await new Promise((resolve,reject) => {
    server.once('error',reject);
    server.listen(port,host,resolve);
  });
  const url = 'http://' + host + ':' + server.address().port + '/';
  console.log('Verzuimproof draait op ' + url);
  return {server, url};
}
if (typeof process !== 'undefined' && process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(pathToFileURL(process.argv[1]))) {
  try {
    const host = dev && process.argv.includes('--lan') ? lanHost() : '127.0.0.1';
    await start(Number(process.env.PORT || defaultPort),host);
  } catch (err) {
    console.error('De lokale server kon niet starten.', err.message);
    process.exitCode = 1;
  }
}
