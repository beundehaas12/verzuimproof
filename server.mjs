import {createServer} from 'node:http';
import {readFile,readdir} from 'node:fs/promises';
import {extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const dev = process.argv.includes('--dev');
const root = new URL(dev?'./src/':'./dist/', import.meta.url);
const rules = JSON.parse(await readFile(new URL('./vercel.json',import.meta.url),'utf8')).headers;
const headers = Object.fromEntries(rules[0].headers.map(({key,value})=>[key,value]));
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml'};
const paths = new Set((await readdir(root)).filter(name=>/^(index\.html|robots\.txt|app\.js|theme\.js|style\.css)$/.test(name)).map(name=>'/'+name));
for (const name of await readdir(new URL('assets/',root))) paths.add('/assets/' + name);
export const serve = async (request, response) => {
  const page = request.url.split('?')[0];
  const route = page === '/' ? '/index.html' : page;
  if (!['GET','HEAD'].includes(request.method)) return response.writeHead(405).end();
  if (!paths.has(route)) return response.writeHead(404).end('Pagina niet gevonden.');
  try {
    const data = await readFile(new URL(route.slice(1),root));
    response.writeHead(200, {
      'Content-Type':types[extname(route)] || 'application/octet-stream',
      'Content-Length':data.length,
      ...headers,
      'Cache-Control': dev ? 'no-store' : route.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch {
    response.writeHead(500).end('Laden is niet gelukt.');
  }
};
export async function start(port=4173) {
  const server = createServer(serve);
  await new Promise((resolve,reject) => {
    server.once('error',reject);
    server.listen(port,'127.0.0.1',resolve);
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/';
  console.log('Verzuimproof draait op ' + url);
  return {server, url};
}
if (typeof process !== 'undefined' && process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(pathToFileURL(process.argv[1]))) {
  start(Number(process.env.PORT || 4173)).catch(err => {
    console.error('De lokale server kon niet starten.', err.message);
    process.exitCode = 1;
  });
}
