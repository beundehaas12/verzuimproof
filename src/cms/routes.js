// Paths in the two published languages. Only known patterns become an RPC lookup.
export function routeForURL(url) {
  if(url.searchParams.get('onderhoud')==='voorbeeld') return {requested:'maintenance',number:1};
  const match=url.pathname.match(/^\/artikelen\/([a-z0-9-]+)\.html$/);
  let page=url.searchParams.get('pagina')||match?.[1];
  const en=url.searchParams.get('lang')==='en'||/^\/en(?:\/|$)/.test(url.pathname);
  const root=en?'/en/':'/',library=en?'/en/knowledge-base/':'/kennisbank/';
  if(page && /^[a-z0-9-]+$/.test(page)) {
    const overview=page.match(/^overzicht(?:-(\d+))?$/);
    if(overview) return {requested:library,number:Number(overview[1]||1)};
    return {requested:root+'legacy/'+page+'/',number:1};
  }
  let path=url.pathname.replace(/index\.html$/,'').replace(/\/?$/,'/');
  if(!/^\/(?:[a-z0-9-]+\/){0,4}$/.test(path)) return {requested:'/unknown-route/',number:1};
  const listing=path.match(/^\/(kennisbank|en\/knowledge-base)\/(pagina|page)\/(\d+)\/$/);
  if(listing) return {requested:library,number:Number(listing[3])};
  if(en && !path.startsWith('/en/')) path=translatePath(path,'en');
  return {requested:path,number:1};
}
export function translatePath(path,language) {
  if(!path.endsWith('/')) path+='/';
  const nl=path.replace(/^\/en\/knowledge-base\//,'/kennisbank/').replace(/^\/en\//,'/').replace(/^\/kennisbank\/page\/(\d+)\/$/,'/kennisbank/pagina/$1/');
  return language==='en'?('/en'+nl).replace(/^\/en\/kennisbank\//,'/en/knowledge-base/').replace(/^\/en\/knowledge-base\/pagina\/(\d+)\/$/,'/en/knowledge-base/page/$1/'):nl;
}
// Section CTAs are added after the article template has been rendered.
// Only an actual HTML filename identifies another article.
export function resolveTemplateLink(href,detail) {
  const url=new URL(href,detail?'https://local.invalid/artikelen/':'https://local.invalid/');
  const file=url.pathname.match(/^\/artikelen\/([a-z0-9-]+)\.html$/);
  return {page:file?.[1]||url.searchParams.get('pagina'),hash:url.hash};
}
export function pathFor(slug,kind) {
  if(!slug) return '/';
  const listing=slug.match(/^overzicht(?:-(\d+))?$/);
  if(listing) return '/kennisbank/'+(listing[1]?'pagina/'+listing[1]+'/':'');
  if(!/^[a-z0-9-]+$/.test(slug)) throw Error('Onbekend webadres.');
  return (kind==='page'?'/':'/kennisbank/')+slug+'/';
}
export const isCanonicalPath=value=>typeof value==='string' && /^\/(?:[a-z0-9-]+\/){0,4}$/.test(value);
