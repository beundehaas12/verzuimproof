import {mediaRequest,removeExpertCv} from './media.js';
// Local preview only. Revalidate the tab's session with Supabase on every reload.
// The hosted dashboard keeps using the same-origin HttpOnly session instead.
function tabStorage() {
  try {return globalThis.sessionStorage;} catch {return null;}
}
export function previewAuth({project,apikey}, transport=fetch, now=Date.now, storage=tabStorage()) {
  if(project!=='https://nosdxjvxfibcbcsjchms.supabase.co'||!apikey?.startsWith('sb_publishable_'))
    throw Error('De Supabase-instellingen van het beheer kloppen niet.');
  const key='vp.preview.auth.v1';
  let session=null;
  function remember(value) {
    session=value;
    try {
      if(value) storage?.setItem(key,JSON.stringify(value));
      else storage?.removeItem(key);
    } catch { /* Private browsing can disable storage. Keep the in-memory session. */ }
  }
  try {
    const saved=JSON.parse(storage?.getItem(key)||'null');
    if(saved && typeof saved.access==='string' && typeof saved.refresh==='string'
      && Number.isFinite(saved.renewAt) && Number.isFinite(saved.until) && saved.until>now()) session=saved;
    else if(saved) remember(null);
  } catch {remember(null);}
  const locked={authenticated:false};
  const credentials='Controleer je e-mailadres en wachtwoord.';
  const denied='Dit account is niet gekoppeld aan het beheer van Verzuimproof.';
  const unavailable='Supabase is niet bereikbaar. Controleer je verbinding en probeer het opnieuw.';
  async function post(path,payload,token) {
    const response=await transport(project+path,{
      method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
      referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000),
      headers:{'content-type':'application/json',apikey,...(token?{authorization:'Bearer '+token}:{})},
      body:JSON.stringify(payload)
    }).catch(()=>null);
    if(!response||response.status>=500) throw Error(unavailable);
    if(response.status===429) throw Error('Te veel pogingen. Wacht even en probeer het opnieuw.');
    const data=await response.json().catch(()=>null);
    if(response.status===404||data?.code==='PGRST202') throw Error('De toegangscontrole is niet beschikbaar.');
    return {ok:response.ok,status:response.status,data};
  }
  async function revoke(token) {
    if(token) await post('/auth/v1/logout?scope=local',{},token);
  }
  function parseSession(data,until=now()+8*60*60*1000) {
    if(!data?.access_token||!data?.refresh_token||!(data.expires_in>0))
      throw Error('De aanmeldservice gaf geen geldige sessie terug.');
    return {access:data.access_token,refresh:data.refresh_token,until,renewAt:now()+Math.max(1,data.expires_in-60)*1000};
  }
  return async function account(action,values={}) {
    if(action==='logout') {
      const current=session;
      remember(null);
      await revoke(current?.access);
      return locked;
    }
    const original=session;
    let candidate=original;
    if(action==='login'){
      const email=values.email?.trim().toLowerCase();
      if(!email||!values.password) throw Error('Vul je e-mailadres en wachtwoord in.');
      const result=await post('/auth/v1/token?grant_type=password',{email,password:values.password});
      if(!result.ok) {
        if(result.data?.error_code==='email_not_confirmed') throw Error('Je e-mailadres is nog niet bevestigd in Supabase.');
        if(result.status===401||result.status===403) throw Error('Supabase heeft de aanvraag geweigerd. Controleer de projectinstellingen.');
        throw Error(credentials);
      }
      candidate=parseSession(result.data);
    } else if(action==='session'||action==='cms'||action==='media'||action==='website'){
      if(!original) return locked;
      if(now()>=original.until) {remember(null);return locked;}
      if(now()>=original.renewAt) {
        const updated=await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:original.refresh});
        if(session!==original) return locked;
        if(!updated.ok) {remember(null);return locked;}
        candidate=parseSession(updated.data,original.until);
        // Keep a rotated refresh token if the following role check hits a network failure.
        remember(candidate);
      }
    } else throw Error('Onbekende actie.');
    if(action==='website') {
      const result=await post('/rest/v1/rpc/vp_website',values,candidate.access);
      return result.ok && session===candidate?result.data:null;
    }
    if(action==='media') {
      const result=await mediaRequest({project,apikey,token:candidate.access,transport},values);
      return session===candidate?{authenticated:true,...result}:locked;
    }
    if(action==='cms') {
      const result=await post('/rest/v1/rpc/vp_cms',{command:values.command,payload:values.payload},candidate.access);
      if(session!==candidate) return locked;
      if(!result.ok) {
        if(result.status===401 || result.data?.message==='cms.access_denied') {remember(null);return locked;}
        if(result.status===403) {
          const check=await post('/rest/v1/rpc/vp_admin_session',{},candidate.access);
          if(session!==candidate) return locked;
          if(check.ok && check.data===true) return {authenticated:true,error:{message:'cms.permission_error'}};
          if(!check.ok && ![401,403].includes(check.status)) throw Error('De toegangscontrole is niet beschikbaar.');
          remember(null);
          return locked;
        }
        return {authenticated:true,error:{message:result.data?.message}};
      }
      if(values.command==='expert_remove' && result.data?.removed===true) {
        result.data.cvRemoved=await removeExpertCv({project,apikey,token:candidate.access,transport},values.payload?.id);
        if(session!==candidate) return locked;
      }
      return {authenticated:true,workspace:result.data};
    }
    const check=await post('/rest/v1/rpc/vp_admin_session',{},candidate.access);
    if(action==='session' && session!==candidate) return locked;
    if(!check.ok||check.data!==true) {
      remember(null);
      await revoke(candidate.access).catch(()=>{});
      if(action==='login') throw Error(check.ok?denied:'De toegangscontrole is mislukt. Probeer het opnieuw.');
      return locked;
    }
    remember(candidate);
    return {authenticated:true};
  };
}
