export const maxStored=2*1024*1024;
export const webpPrefix='data:image/webp;base64,';
export class MediaError extends Error {}

// Same Storage requests from the local preview or the hosted same-origin endpoint.
// Storage checks the caller's short-lived session and each individual path.
const validId=id=>typeof id==='string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
async function deleteFiles({project,apikey,token,transport=fetch},bucket,prefixes) {
  const response=await transport(project+'/storage/v1/object/'+bucket,{
    method:'DELETE',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(20000),headers:{apikey,authorization:'Bearer '+token,'content-type':'application/json'},
    body:JSON.stringify({prefixes})
  });
  const files=response.ok && await response.json().catch(()=>null);
  if(!Array.isArray(files)) throw new MediaError('Supabase kon het verwijderen niet bevestigen.');
  // Storage may skip individual objects under RLS even on HTTP 200.
  return new Set(files.map(file=>file?.name));
}

// Only after expert_remove commits. A failed request leaves an inaccessible PDF
// for the scheduled cleanup and must not hide that the registration was removed.
export async function removeExpertCv(session,id) {
  if(!validId(id)) return false;
  const path=id+'.pdf';
  try {
    const deleted=await deleteFiles(session,'vp-expert-cvs',[path]);
    return deleted.has(path);
  } catch {return false;}
}

export async function mediaRequest({project,apikey,token,transport=fetch},input) {
  const {id,stock,mode}=input;
  const headers={apikey,authorization:'Bearer '+token};
  const send=(url,options)=>transport(project+url,{credentials:'omit',cache:'no-store',redirect:'error',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000),...options});
  if(mode==='expert-cv') {
    if(!validId(id)) throw new MediaError('Ongeldige aanmelding.');
    const response=await send('/storage/v1/object/authenticated/vp-expert-cvs/'+id+'.pdf',{headers});
    if(!response.ok || response.headers.get('content-type')?.split(';')[0]!=='application/pdf')
      throw new MediaError('Het cv is niet beschikbaar. Vernieuw de lijst.');
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length>3*1024*1024 || String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-')
      throw new MediaError('Het cv is geen geldige pdf.');
    return {cv:base64(bytes)};
  }
  if(mode==='delete') {
    const {ids}=input;
    if(stock!==false || !Array.isArray(ids) || !ids.length || ids.length>50 || !ids.every(validId))
      throw new MediaError('Ongeldige selectie voor verwijderen.');
    const prefixes=ids.map(value=>'uploads/'+value+'.webp');
    const deleted=await deleteFiles({project,apikey,token,transport},'vp-images',prefixes);
    return {deleted:ids.filter((_,index)=>deleted.has(prefixes[index]))};
  }
  if(!validId(id)||typeof stock!=='boolean') throw new MediaError('Ongeldige afbeelding.');
  const path='vp-images/'+(stock?'stock':'uploads')+'/'+id+'.webp';
  if(mode==='read') {
    const response=await send('/storage/v1/object/authenticated/'+path,{headers});
    if(!response.ok) throw new MediaError('Afbeelding ophalen mislukt.');
    const bytes=new Uint8Array(await response.arrayBuffer());
    return {image:webpPrefix+base64(bytes)};
  }
  // An older dashboard tab can still send the browser's PNG fallback.
  if(mode==='upload' && typeof input.image==='string' && input.image.startsWith('data:image/png;base64,'))
    throw new MediaError('Je PNG is nog niet omgezet naar WebP. Bewaar je werk, ververs het dashboard en kies dezelfde foto opnieuw.');
  if(mode!=='upload'||typeof input.image!=='string'||!input.image.startsWith(webpPrefix)) throw new MediaError('De foto kon niet worden omgezet naar WebP.');
  let content;
  try {content=atob(input.image.slice(webpPrefix.length));}
  catch {throw new MediaError('De verwerkte afbeelding is geen geldige WebP.');}
  if(content.length>maxStored) throw new MediaError('De verwerkte afbeelding is groter dan 2 MB. Kies een kleinere versie.');
  if(content.slice(0,4)!=='RIFF'||content.slice(8,12)!=='WEBP') throw new MediaError('De verwerkte afbeelding is geen geldige WebP.');
  const response=await send('/storage/v1/object/'+path,{method:'POST',
    headers:{...headers,'content-type':'image/webp','x-upsert':'false'},
    body:Uint8Array.from(content,c=>c.charCodeAt(0))});
  if(!response.ok) {
    const problem=await response.json().catch(()=>({}));
    if(!['Duplicate','KeyAlreadyExists'].includes(problem.error) && response.status!==409)
      throw new MediaError('De foto kon niet worden opgeslagen. Controleer je verbinding en probeer het opnieuw.');
  }
  const register=await send('/rest/v1/rpc/vp_register_image',{method:'POST',
    headers:{...headers,'content-type':'application/json'},
    body:JSON.stringify({asset:id,stock,w:input.width||null,h:input.height||null})});
  if(!register.ok || await register.json()!==true) throw new MediaError('De foto is geüpload, maar kon niet aan de mediabibliotheek worden gekoppeld.');
  return {uploaded:true};
}
function base64(bytes) {
  let binary='';
  for(let i=0;i<bytes.length;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
}
export function imageData(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('Deze foto kon niet worden gelezen.'));
    reader.readAsDataURL(blob);
  });
}
