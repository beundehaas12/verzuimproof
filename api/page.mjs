import {readFile} from 'node:fs/promises';
import {project,apikey,parseCookies,sessionCookies} from './admin.mjs';
import {isCanonicalPath,routeForURL,translatePath} from '../src/cms/routes.js';
import {missingPage,missingHTML} from '../src/cms/missing.js';
import {maintenancePage} from '../src/cms/maintenance.js';
import {publicOrigin} from '../src/site-config.mjs';
import {mailConfigured} from '../src/server/contact-mail.mjs';

const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const getShell=()=>readFile(new URL('../dist/site-shell.html',import.meta.url),'utf8');

export async function lookupPublication(url,transport=fetch,access) {
  const response=await transport(project+'/rest/v1/rpc/vp_website',{
    method:'POST',headers:{apikey,'content-type':'application/json',...(access?{authorization:'Bearer '+access}:{})},
    body:JSON.stringify(routeForURL(url)),
    signal:AbortSignal.timeout(8500),redirect:'error'});
  if(access && [401,403].includes(response.status)) return lookupPublication(url,transport);
  if(!response.ok) throw Error('Publicatie ophalen mislukt.');
  return response.json();
}

// The publication RPC checks the session and owner in the same query. Never use
// the presence of a cookie or a preview parameter as proof of access.
async function visitorPage(url,transport,cookie,headers) {
  const cookies=parseCookies(cookie);
  const page=await lookupPublication(url,transport,cookies['__Host-vp-access']);
  const refresh=cookies['__Host-vp-refresh'];
  if(!page.maintenance||!refresh||url.searchParams.get('onderhoud')==='voorbeeld') return page;
  // An expired access cookie should not lock out a still signed-in owner.
  try {
    const response=await transport(project+'/auth/v1/token?grant_type=refresh_token',{
      method:'POST',headers:{apikey,'content-type':'application/json'},body:JSON.stringify({refresh_token:refresh}),
      signal:AbortSignal.timeout(6500),redirect:'error'});
    if(response.ok) {
      const session=await response.json();
      if(session.access_token && session.refresh_token) {
        headers['Set-Cookie']=sessionCookies(session);
        return await lookupPublication(url,transport,session.access_token);
      }
    }
  } catch { /* An unverifiable session only gets the visitor response. */ }
  return page;
}

export const snapshotHTML=page=>'<template id="vp-publication">'+escape(JSON.stringify(page))+'</template>';

export function publicHTML(shell,page,env) {
  const language=page.language;
  const item=page.items.find(i=>i.live.document_locales?.some(l=>l.path===page.path));
  const row=item.live;
  const listing=page.library && page.number>1;
  const path=listing?page.path+(language==='en'?'page/':'pagina/')+page.number+'/':page.path;
  const localized=lang=>{
    const translation=row.translations.find(t=>t.locale===lang)?.copy||{};
    const meta=row.document_locales.find(t=>t.locale===lang);
    const heading=[translation.title,translation.accent].filter(Boolean).join(' ');
    const title=row.template==='home'?meta?.seo_title:(meta?.seo_title||heading)+(listing?' · '+page.number:'')+' | Verzuimproof';
    return {heading:heading||title,title,description:meta?.seo_description||translation.summary||''};
  };
  const full=localized(language);
  const domain=publicOrigin(env);
  const published=!!domain && env.VERCEL_ENV==='production' && env.VP_INDEX==='1' && row.documents[0].indexable;
  const metadata=[
    '<title>'+escape(full.title)+'</title>',
    '<meta name="description" content="'+escape(full.description)+'">',
    '<meta name="robots" content="'+(published?'index,follow':'noindex,nofollow')+'">',
    '<meta property="og:type" content="'+(row.kind==='article'?'article':'website')+'">',
    '<meta property="og:locale" content="'+(language==='en'?'en_GB':'nl_NL')+'">',
    '<meta property="og:site_name" content="Verzuimproof">',
    '<meta property="og:title" content="'+escape(full.title)+'">',
    '<meta property="og:description" content="'+escape(full.description)+'">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="vp-site" data-mode="embedded" data-mail="'+(mailConfigured(env)?'enabled':'off')+'"'+
      (env.VERCEL_ENV==='production'?' data-production="true"':'')+'>'
  ];
  if(domain) {
    const site=page.items.find(i=>i.key==='site.main').live;
    metadata.push('<link rel="canonical" href="'+escape(domain+path)+'">',
      '<meta property="og:url" content="'+escape(domain+path)+'">');
    for(const {locale} of site.site_languages) metadata.push('<link rel="alternate" hreflang="'+escape(locale)+
      '" href="'+escape(domain+translatePath(path,locale))+'">');
    const card=row.media_uses?.find(m=>m.slot==='card');
    const file=page.assets.find(a=>a.id===card?.asset_id);
    const image=file?.custom?'/api/site?image='+file.id:
      shell.match(new RegExp('(?:[ "])(/?assets/'+(file?.name||'gesprek.webp').replace(/[^a-z0-9-].*/,'')+'\\.[a-f0-9]+\\.webp)(?:[ "])'))?.[1];
    if(image) metadata.push('<meta property="og:image" content="'+escape(new URL(image,domain).href)+'">');
  }
  // Ship the same edition for the header, listing and interactive page. No second database read.
  let output=shell.replace('<html lang="nl">',language==='en'?'<html lang="en">':'<html lang="nl">')
    .replace(/<title[^>]*>.*?<\/title>/,'')
    .replace(/<meta (?:name="(?:description|robots|vp-site|twitter:card)"|property="og:[^"]+")[^>]*>|<link rel="canonical"[^>]*>/g,'')
    .replace('</head>',()=>metadata.join('\n  ')+'</head>')
    .replace('</body>',()=>snapshotHTML(page)+'</body>')
    .replaceAll(/(srcset|href|src)="assets\//g,'$1="/assets/');
  if(row.template!=='home') {
    const paragraphs=(row.blocks||[]).filter(b=>b.zone==='body' && b.visible && !b.ref_item_id)
      .sort((a,b)=>a.position-b.position).map(b=>{
        const text=row.block_texts?.find(t=>t.block_id===b.block_id && t.locale===language)?.body;
        const tag=b.kind==='heading'?'h2':b.kind==='quote'?'blockquote':'p';
        return '<'+tag+'>'+escape(text)+'</'+tag+'>';
      }).join('');
    const cards=page.library?page.order.map(id=>{
      const doc=page.items.find(i=>i.id===id).live;
      const title=doc.translations.find(t=>t.locale===language).copy;
      return '<p><a href="'+escape(doc.document_locales.find(l=>l.locale===language).path)+'">'+
        escape([title.title,title.accent].filter(Boolean).join(' '))+'</a></p>';
    }).join(''):'';
    output=output.replace(/<main id="inhoud">[\s\S]*?<\/main>/,()=>'<main id="inhoud" lang="'+language+
      '"><article class="wrap story-body"><h1>'+escape(full.heading)+'</h1><p>'+escape(full.description)+'</p>'+
      paragraphs+cards+'</article></main>');
  }
  return output;
}

export function pageApi(transport=fetch,shell=getShell,env=process.env) {
  return async (req,res)=>{
    const headers={'Cache-Control':'private, no-store','Content-Type':'text/html; charset=utf-8',Vary:'Cookie'};
    const send=(code,html='',extra={})=>{
      res.writeHead(code,{...headers,...extra});
      res.end(req.method==='HEAD'?undefined:html);
    };
    if(!['GET','HEAD'].includes(req.method)) return send(405);
    const url=new URL(req.url,'http://localhost');
    const path=(url.searchParams.get('route')||'/').replace(/\/+$/,'/');
    url.pathname=path;
    const missing=async(status=404)=>send(status,req.method==='HEAD'?'':missingHTML(missingPage(url,status,env.VP_SITE==='static'),await shell()));
    try {
      if(!isCanonicalPath(path)||path==='/404/'||path==='/en/404/') return await missing();
      if(url.searchParams.has('admin')) return send(307,'',{Location:'/admin/'});
      if(/^[a-f0-9-]{36}$/.test(url.searchParams.get('voorbeeld')||'')) {
        // A preview gets its content from the dashboard, never from the public shell.
        return send(200,(await shell()).replace(/<body[^>]*>[\s\S]*<\/body>/,'<body></body>'));
      }
      if(env.VP_SITE==='static') return path==='/'?send(200,await shell()):await missing();
      const page=await visitorPage(url,transport,req.headers?.cookie,headers);
      if(page.status===503 && page.maintenance===true)
        return send(503,req.method==='HEAD'?'':missingHTML(maintenancePage(url,page),await shell()),{'Retry-After':'3600'});
      if(page.status===301 && isCanonicalPath(page.path)) return send(301,'',{Location:page.path});
      if(page.status===410||page.status===404) return await missing(page.status);
      if(page.status!==200 || !isCanonicalPath(page.path)) return send(503);
      return send(200,publicHTML(await shell(),page,env));
    } catch {return send(503,'De website is tijdelijk niet bereikbaar.');}
  };
}
export default pageApi();
