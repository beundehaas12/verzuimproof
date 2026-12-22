import {createServer} from 'node:http';
import {networkInterfaces} from 'node:os';
import {readFile,lstat} from 'node:fs/promises';
import {extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readArticles,renderPages} from './articles.mjs';

const dev = process.argv.includes('--dev');
const root = new URL(dev?'./src/':'./dist/', import.meta.url);
const rules = JSON.parse(await readFile(new URL('./vercel.json',import.meta.url),'utf8')).headers;
const headers = Object.fromEntries(rules[0].headers.map(({key,value})=>[key,value]));
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
const pages = new Set(dev ? ['/index.html','/style.css','/app.js'] : ['/index.html','/robots.txt']);
const notFound = response => response.writeHead(404).end('Pagina niet gevonden.');
export const serve = async (request, response) => {
  const page = request.url.split('?')[0];
  const route = page === '/' ? '/index.html' : page;
  if (!['GET','HEAD'].includes(request.method)) return response.writeHead(405).end();
  // Een nieuwe build vervangt dist en geeft gewijzigde bestanden een nieuwe naam.
  const asset = /^\/assets\/[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(route) && Object.hasOwn(types,extname(route));
  const article = /^\/artikelen\/[a-z0-9-]+\.html$/.test(route);
  if (!pages.has(route) && !asset && !article) return notFound(response);
  try {
    let data;
    if (dev && (article || route === '/index.html')) {
      const template = await readFile(new URL('index.html',root),'utf8');
      const page = renderPages(template, await readArticles()).get(route.slice(1));
      if (!page) return notFound(response);
      data = Buffer.from(page.html);
    } else {
      const file = new URL(route.slice(1),root);
      if (!(await lstat(file)).isFile()) return notFound(response);
      data = await readFile(file);
    }
    response.writeHead(200, {
      'Content-Type':types[extname(route)] || 'application/octet-stream',
      'Content-Length':data.length,
      ...headers,
      'Cache-Control': dev ? 'no-store' : asset ? 'public, max-age=31536000, immutable' : 'no-cache'
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch (error) {
    if (error.code === 'ENOENT') return notFound(response);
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
export async function start(port=4173,host='127.0.0.1') {
  const server = createServer(serve);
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
    await start(Number(process.env.PORT || 4173),host);
  } catch (err) {
    console.error('De lokale server kon niet starten.', err.message);
    process.exitCode = 1;
  }
}
