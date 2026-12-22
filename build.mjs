import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile, mkdir, mkdtemp, rename, rm, chmod} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {join, parse, resolve} from 'node:path';
import {Script} from 'node:vm';
import {readArticles,renderPages} from './articles.mjs';

const project = fileURLToPath(new URL('.',import.meta.url));
const src = join(project,'src');
const read = file=>readFile(join(src,file),'utf8');

export function publicOrigin(env) {
  const setting = env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL);
  if (!setting) return '';
  const site = new URL(setting);
  if (site.protocol !== 'https:' || site.pathname !== '/' || site.search || site.hash || site.username || site.password) {
    throw Error('SITE_URL moet een HTTPS-domein zijn zonder pad of inloggegevens.');
  }
  return site.origin;
}

export async function build({env=process.env,output=join(project, 'dist')}={}) {
  const origin = publicOrigin(env);
  const stage = await mkdtemp(join(project,'.build-'));
  const published = new Map();
  async function asset(name,content) {
    const {name:base,ext} = parse(name);
    const hash = createHash('sha256').update(content).digest('hex').slice(0,12);
    const target = `assets/${base}.${hash}${ext}`;
    await writeFile(join(stage,target),content);
    published.set(name,target);
    return target;
  }
  const linkAssets = source => {
    for (const [file,target] of published) source=source.replaceAll(file,target);
    return source;
  };
  try {
    await mkdir(join(stage,'assets'));
    for (const file of await readdir(join(src,'assets'))) {
      if (!/\.(svg|webp|woff2|txt)$/.test(file)) continue;
      await asset('assets/'+file,await readFile(join(src,'assets',file)));
    }
    const script = await read('app.js');
    const styles = await read('style.css');
    new Script(script,{filename:'src/app.js'});
    await asset('app.js', script);
    // In de build staat de stylesheet in dezelfde map als de lettertypen en beelden.
    await asset('style.css',linkAssets(styles).replaceAll('url(assets/', 'url('));
    const pages = renderPages(await read('index.html'), await readArticles());
    await mkdir(join(stage,'artikelen'));
    for (const [path,page] of pages) {
      const image = published.get('assets/' + (page.image || 'gesprek.webp'));
      if (!image) throw Error('Ontbrekende afbeelding voor ' + path);
      const metadata = [
        `<meta property="og:type" content="${page.type || 'website'}">`,
        '<meta property="og:locale" content="nl_NL">',
        '<meta property="og:site_name" content="Verzuimproof">',
        `<meta property="og:title" content="${page.title || 'Grip op verzuim. Rust in je bedrijf.'}">`,
        `<meta property="og:description" content="${page.description || 'Verzuimbegeleiding voor werkgevers in Nederland. Bekijk dossierchecks, begeleiding en trainingen voor leidinggevenden en HR.'}">`,
        '<meta name="twitter:card" content="summary_large_image">',
        '<meta name="robots" content="noindex,nofollow">'
      ];
      if (origin) {
        const url = origin + '/' + (path === 'index.html' ? '' : path);
        metadata.push(`<link rel="canonical" href="${url}">`,
          `<meta property="og:url" content="${url}">`,
          `<meta property="og:image" content="${origin}/${image}">`);
        if (page.alt || path === 'index.html') metadata.push(`<meta property="og:image:alt" content="${page.alt || 'Een werkgever en verzuimadviseur in gesprek'}">`);
      }
      const html = linkAssets(page.html).replace('<!-- public metadata -->', () => metadata.join('\n  '));
      if(!html.includes('og:title') || !html.includes(published.get('app.js'))) throw Error('Onvolledige website.');
      await writeFile(join(stage,path),html);
    }
    // Sta ophalen van de pagina toe, zodat zoekmachines de noindex-instructie zien.
    await writeFile(join(stage,'robots.txt'),'User-agent: *\nAllow: /\n');
    // De map bevat uitsluitend gegenereerde bestanden. Vervang die pas na een geslaagde build.
    await chmod(stage,0o755);
    const backup = stage+'-old';
    let previous = false;
    try {
      await rename(output,backup);
      previous = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      await rename(stage,output);
    } catch (error) {
      if (previous) await rename(backup,output);
      throw error;
    }
    if (previous) await rm(backup,{recursive:true,force:true});
    return {output,files:published};
  } finally {
    await rm(stage,{recursive:true,force:true});
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = await build();
  console.log('Verzuimproof is gebouwd in',result.output);
}
