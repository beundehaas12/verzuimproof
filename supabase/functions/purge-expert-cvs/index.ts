// The scheduler supplies a dedicated Vault ticket. No request can specify an object path.
Deno.serve(async req => {
  const ticket=req.headers.get('x-cleanup-ticket');
  if(req.method!=='POST' || !ticket || !/^[a-f0-9-]{36}$/.test(ticket)) return new Response(null,{status:403});
  const project=Deno.env.get('SUPABASE_URL')!;
  const key=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!key) return new Response(null,{status:503});
  const headers=new Headers({apikey:key,'content-type':'application/json'});
  if(!key.startsWith('sb_secret_')) headers.set('authorization','Bearer '+key);
  try {
    const response=await fetch(project+'/rest/v1/rpc/vp_cleanup_paths',{
      method:'POST',headers,body:JSON.stringify({ticket}),redirect:'error',signal:AbortSignal.timeout(5000)
    });
    if(!response.ok) throw Error();
    const paths=await response.json();
    if(paths===null) return new Response(null,{status:403});
    if(!Array.isArray(paths)||!paths.every(name=>/^[0-9a-f-]{36}\.pdf$/.test(name))) throw Error();
    // A week of expired applications can exceed Storage's limit per request.
    for(let start=0;start<paths.length;start+=1000) {
      const prefixes=paths.slice(start,start+1000);
      const removed=await fetch(project+'/storage/v1/object/vp-expert-cvs',{
        method:'DELETE',headers,body:JSON.stringify({prefixes}),redirect:'error',signal:AbortSignal.timeout(8000)
      });
      if(!removed.ok || (await removed.json()).length!==prefixes.length) throw Error();
    }
    return new Response(null,{status:204});
  } catch {
    return new Response(null,{status:503});
  }
});
