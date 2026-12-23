import {makeWorkspace} from './cms.mjs';
import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile, mkdir, mkdtemp, rename, rm, chmod} from 'node:fs/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {join, parse, resolve} from 'node:path';
import {Script} from 'node:vm';
import {readArticles,renderPages} from './articles.mjs';
import {publicOrigin} from './src/site-config.mjs';
import {missingPage,missingHTML} from './src/cms/missing.js';
export {publicOrigin};

const project = fileURLToPath(new URL('.',import.meta.url));
const src = join(project,'src');
const read = file=>readFile(join(src,file),'utf8');

export async function build({env=process.env,output=join(project, 'dist')}={}) {
  const origin = publicOrigin(env);
  const server = env.VP_SITE==='server';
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
    const {script,html:admin,testPage} = await makeWorkspace(asset,published,server && env.VERCEL_ENV==='production');
    await mkdir(join(stage,'admin'));
    await writeFile(join(stage,'admin/index.html'),admin);
    if(testPage) await writeFile(join(stage,'admin/testbezoek.html'),testPage);
    const styles = await read('style.css');
    new Script(script,{filename:'src/app.js'});
    await asset('app.js', script);
    // In de build staat de stylesheet in dezelfde map als de lettertypen en beelden.
    await asset('style.css',linkAssets(styles).replaceAll('url(assets/', 'url('));
    const pages = renderPages(await read('index.html'), await readArticles());
    if(!server) await mkdir(join(stage,'artikelen'));
    for (const [path,page] of pages) {
      // Vercel serves matching static files before applying the page rewrites.
      if(server && path!=='index.html') continue;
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
      let html = linkAssets(page.html).replace('<!-- public metadata -->', () => metadata.join('\n  '));
      if(server) {
        const map=Array.from(published).filter(([key])=>key.endsWith('.webp')).map(([,path])=>'/'+path).join(' ');
        html=html.replace('</head>','<meta name="vp-site" data-mode="server"><meta name="vp-images" content="'+map+'"></head>')
          .replaceAll(/(srcset|href|src)="(?:\.\.\/)?(assets\/)/g,'$1="/$2');
      }
      if(!html.includes('og:title') || !html.includes(published.get('app.js'))) throw Error('Onvolledige website.');
      await writeFile(join(stage,server?'site-shell.html':path),html);
      // Vercel also serves this file for addresses outside the CMS rewrites.
      if(path==='index.html') {
        const fallback=missingPage(new URL('https://localhost/404/'),404,!server);
        await writeFile(join(stage,'404.html'),missingHTML(fallback,html));
      }
    }
    // Sta ophalen van de pagina toe, zodat zoekmachines de noindex-instructie zien.
    const sitemap=origin && server && env.VP_INDEX==='1' && env.VERCEL_ENV==='production'
      ?'Sitemap: '+origin+'/sitemap.xml\n':'';
    await writeFile(join(stage,'robots.txt'),'User-agent: *\nAllow: /\n'+sitemap);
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
