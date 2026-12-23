import {assemble} from './workspace.js';
import {routeForURL,translatePath,isCanonicalPath} from './routes.js';
import {mount} from './preview.js';
import {rememberImage} from './repository.js';

// On localhost an open dashboard tab can request the live edition as the
// owner. Production does this directly with its HttpOnly cookie on the server.
async function localOwnerView(url) {
  if(!['127.0.0.1','localhost'].includes(url.hostname)||!('BroadcastChannel' in window)) return;
  const views=new BroadcastChannel('vp-local-site'),id=crypto.randomUUID();
  try {
    return await new Promise(resolve=>{
      const timer=setTimeout(resolve,9500);
      views.onmessage=({data})=>{
        if(data?.id===id && data.page) {clearTimeout(timer);resolve(data.page);}
      };
      views.postMessage({id,url:url.href});
    });
  } finally { views.close(); }
}

export function visitorWork(result) {
  const snapshot={items:result.items,assets:result.assets.map(a=>({...a,path:a.custom?'uploads/'+a.name:a.name}))};
  const work=assemble(snapshot,false);
  const keys=new Map(snapshot.items.map(row=>[row.id,row.key]));
  const order=result.order.map(id=>keys.get(id)?.slice(8));
  for (const doc of work.docs) doc.rank=order.indexOf(doc.id);
  return work;
}
export async function publishedSite(url,config) {
  const payload=routeForURL(url);
  const preview=config.mode==='browser';
  const address=preview?config.project+'/rest/v1/rpc/vp_website':'/api/site?'+new URLSearchParams(payload);
  let result;
  const template=document.querySelector('#vp-publication');
  if(template) {
    result=JSON.parse(template.content.textContent||template.textContent);
  } else {
    const response=await fetch(address,preview?{
      method:'POST',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(9000),
      headers:{apikey:config.apikey,'content-type':'application/json'},body:JSON.stringify(payload)
    }:{cache:'no-store',signal:AbortSignal.timeout(9000)});
    if(!response.ok && response.status!==503) throw Error('Kan de website niet ophalen.');
    result=await response.json();
  }
  if(result.status===503 && result.maintenance===true) {
    const {maintenancePage}=await import('./maintenance.js');
    const page=maintenancePage(url,result);
    document.documentElement.lang=page.language;
    document.title=page.title;
    document.body.innerHTML=page.body;
    if(!preview||payload.requested==='maintenance') return;
    result=await localOwnerView(url);
    if(!result) return;
  }
  if(result.status===301 && isCanonicalPath(result.path)) {
    location.replace(result.path+url.hash);
    return;
  }
  if([404,410].includes(result.status)) {
    const {missingPage}=await import('./missing.js');
    const page=missingPage(url,result.status);
    document.documentElement.lang=page.language;
    document.title=page.title;
    document.querySelector('meta[name=robots]')?.setAttribute('content','noindex');
    document.body.innerHTML=page.body;
    return;
  }
  if(result.status!==200) throw Error('Onverwacht antwoord bij het ophalen van de website.');
  const work=visitorWork(result);
  for(const a of result.assets.filter(a=>a.custom)) {
    if(!/^[a-f0-9-]{36}$/.test(a.id)) continue;
    if(!preview) rememberImage(a.name,'/api/site?image='+a.id);
    else {
      const res=await fetch(config.project+'/storage/v1/object/authenticated/vp-images/uploads/'+a.id+'.webp',
        {credentials:'omit',headers:{apikey:config.apikey},signal:AbortSignal.timeout(7000)});
      if(res.ok) rememberImage(a.name,URL.createObjectURL(await res.blob()));
    }
  }
  const params=new URLSearchParams();
  if(result.library) params.set('pagina','overzicht'+(result.number>1?'-'+result.number:''));
  else if(result.slug) params.set('pagina',result.slug);
  const settings=mount(params,{work,publication:result});
  const delivery=preview?'preview':config.mail==='enabled'?'send':'off';
  return {...settings,translatePath,locale:result.language,delivery,email:work.email,
    production:config.mode==='embedded' && config.production==='true',measurementId:result.measurementId};
}
