// Same Storage requests from the local preview or the hosted same-origin endpoint.
// The caller supplies its short-lived session. No privileged key, overwrite or deletion.
export async function mediaRequest({project,apikey,token,transport=fetch},input) {
  const {id,stock,mode}=input;
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)||typeof stock!=='boolean') throw Error('Ongeldige afbeelding.');
  const path='vp-images/'+(stock?'stock':'uploads')+'/'+id+'.webp';
  const headers={apikey,authorization:'Bearer '+token};
  const send=(url,options)=>transport(project+url,{credentials:'omit',cache:'no-store',redirect:'error',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000),...options});
  if(mode==='read') {
    const response=await send('/storage/v1/object/authenticated/'+path,{headers});
    if(!response.ok) throw Error('Afbeelding ophalen mislukt.');
    const bytes=new Uint8Array(await response.arrayBuffer());
    let binary='';
    for(let i=0;i<bytes.length;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return {image:'data:image/webp;base64,'+btoa(binary)};
  }
  if(mode!=='upload'||!input.image?.startsWith('data:image/webp;base64,')) throw Error('Kies een WebP-afbeelding.');
  const content=atob(input.image.slice('data:image/webp;base64,'.length));
  if(content.length>2097152||content.slice(0,4)!=='RIFF'||content.slice(8,12)!=='WEBP')
    throw Error('Gebruik een WebP-afbeelding van maximaal 2 MB.');
  const response=await send('/storage/v1/object/'+path,{method:'POST',
    headers:{...headers,'content-type':'image/webp','x-upsert':'false'},
    body:Uint8Array.from(content,c=>c.charCodeAt(0))});
  if(!response.ok) {
    const problem=await response.json().catch(()=>({}));
    if(!['Duplicate','KeyAlreadyExists'].includes(problem.error) && response.status!==409)
      throw Error('De foto is niet opgeslagen. Probeer het opnieuw.');
  }
  const register=await send('/rest/v1/rpc/vp_register_image',{method:'POST',
    headers:{...headers,'content-type':'application/json'},
    body:JSON.stringify({asset:id,stock,w:input.width||null,h:input.height||null})});
  if(!register.ok || await register.json()!==true) throw Error('De foto kon niet aan het beheer worden gekoppeld.');
  return {uploaded:true};
}
export function imageData(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('Deze foto kon niet worden gelezen.'));
    reader.readAsDataURL(blob);
  });
}
