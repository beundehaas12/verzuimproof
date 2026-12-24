import {mediaRequest,MediaError,removeExpertCv} from '../src/cms/media.js';
import {deliver,mailConfigured} from '../src/server/contact-mail.mjs';
import {burstLimit} from '../src/server/forms.mjs';
// Only the project's publishable API key. Privileged credentials are never needed here.
export const project = 'https://nosdxjvxfibcbcsjchms.supabase.co';
export const apikey = 'sb_publishable_7bnzzp457iRP24CanvqwLQ_ZxRSwz3i';
const limit = 3*1024*1024;
const localHost = /^(127\.0\.0\.1|localhost)(:\d+)?$/;
const error = (status,message) => Object.assign(new Error(message), {status});
const invalid = 'Controleer je e-mailadres en wachtwoord.';

async function input(req) {
  if (Number(req.headers['content-length']) > limit) throw error(413,'Het verzoek is te groot.');
  let data=req.body;
  if (data===undefined) {
    const chunks=[];
    let size=0;
    for await (const chunk of req) {
      size+=chunk.length;
      if(size>limit) throw error(413,'Het verzoek is te groot.');
      chunks.push(chunk);
    }
    data=Buffer.concat(chunks).toString('utf8');
  }
  if (typeof data==='string') {
    try { data=JSON.parse(data); } catch { data=null; }
  }
  if (!data || typeof data!=='object' || JSON.stringify(data).length>limit)
    throw error(400,'Ongeldig verzoek.');
  return data;
}

export function parseCookies(header='') {
  return Object.fromEntries(header.split(/;\s*/).map(pair=>{
    const i=pair.indexOf('=');
    return [pair.slice(0,i),pair.slice(i+1)];
  }));
}

export function sessionCookies(session,local=false) {
  const prefix=local?'vp-':'__Host-vp-';
  return ['access','refresh'].map(name=>{
    const token=session?.[name+'_token']||'';
    const age=name==='access'?Math.max(1,Math.floor(session?.expires_in||3600)-60):28800;
    return prefix+name+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(token?age:0)+(local?'':'; Secure');
  });
}

// No session cookies or passwords are returned to JavaScript. No public registration URL.
export function adminApi({transport=fetch,preview=false,env=process.env,createTransport}={}) {
  const limitTests=burstLimit(3);
  async function post(path,body,access) {
    const response=await transport(project+path,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{apikey,'content-type':'application/json',...(access?{authorization:'Bearer '+access}:{})},
      body:JSON.stringify(body)
    });
    const data=await response.json().catch(()=>null);
    if(response.status===429) throw error(429,'Te veel pogingen. Wacht even en probeer het opnieuw.');
    if(response.status>=500 || response.status===404)
      throw error(503,'De aanmeldservice is tijdelijk niet bereikbaar. Probeer het opnieuw.');
    return {ok:response.ok,status:response.status,data};
  }
  const allowed=async token=>{
    const res=await post('/rest/v1/rpc/vp_admin_session',{},token);
    if(!res.ok && res.status!==401 && res.status!==403) throw error(503,'De toegangscontrole is niet beschikbaar.');
    return res.ok && res.data===true;
  };
  return async function handle(req,res) {
    const host=req.headers.host||'';
    const local=localHost.test(host) && !process.env.VERCEL;

    const prefix=local?'vp-':'__Host-vp-';
    const cookies=parseCookies(req.headers.cookie);
    let access=cookies[prefix+'access'],refresh=cookies[prefix+'refresh'];
    const send=(status,body,session)=>{
      const headers={'Cache-Control':'private, no-store','Content-Type':'application/json; charset=utf-8',
        'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
      if(session!==undefined) headers['Set-Cookie']=sessionCookies(session,local);
      res.writeHead(status,headers);
      res.end(JSON.stringify(body));
    };
    const locked={authenticated:false};
    const mediaFailure=(err,session)=>err instanceof MediaError
      ? send(400,{message:err.message},session)
      : send(503,{message:'De mediaservice is tijdelijk niet bereikbaar. Probeer het opnieuw.'},session);
    let op;
    try {
      if(req.method!=='POST') return send(405,{message:'Gebruik POST.'});
      const origin=(local?'http://':'https://')+host;
      if(!host || req.headers.origin!==origin || req.headers['x-vp-admin']!=='1' ||
         req.headers['content-type']?.split(';')[0]!=='application/json' ||
         (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))
          return send(403,{message:'Open het beheer op het eigen websiteadres.'});
      const data=await input(req);
      op=data.action;
      if(op!=='cms' && op!=='media' && JSON.stringify(data).length>4096) throw error(413,'Het verzoek is te groot.');
      if (preview) {
        if(!local || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress))
          return send(403,{message:'Open het beheer op deze computer via het lokale adres.'});
        if(op!=='session') return send(409,{message:'Ververs de pagina om de nieuwe aanmelding te gebruiken.'});
        return send(200,{...locked,preview:{project,apikey}});
      }
      if (op==='logout') {
        try {
          if (!access && refresh) {
            const updated=await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:refresh});
            if(updated.ok) access=updated.data?.access_token;
          }
          if(access) await post('/auth/v1/logout?scope=local',{},access);
        } finally {
          send(200,locked,null);
        }
        return;
      }
      if(op==='cms'||op==='media'||op==='test-mail') {
        let session;
        if(!access && refresh) {
          const updated=await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:refresh});
          if(updated.ok) {session=updated.data; access=session.access_token;}
        }
        if(!access) return send(200,locked,null);
        if(op==='test-mail') {
          if(!await allowed(access)) return send(200,locked,null);
          if(limitTests(req)) return send(429,{message:'Wacht een minuut voor de volgende test.'},session);
          if(!mailConfigured(env)) return send(503,{message:'De mailserver is nog niet ingesteld.'},session);
          const route=await post('/rest/v1/rpc/vp_contact_route',{topic_key:'algemeen',route_token:env.VP_CONTACT_KEY},access);
          if(!route.ok || !route.data?.recipient)
            return send(503,{message:'Controleer de koppelsleutel in Vercel en het opgeslagen e-mailadres.'},session);
          if(route.data.recipient!==data.expected)
            return send(409,{message:'Controleer het opgeslagen e-mailadres en ververs de pagina.'},session);
          try {
            await deliver(env,route.data,null,createTransport);
            return send(200,{authenticated:true,sent:true},session);
          } catch {
            return send(503,{message:'STRATO heeft de testmail niet bevestigd. Controleer de mailbox en de instellingen in Vercel.'},session);
          }
        }
        if(op==='media') {
          if(!await allowed(access)) return send(200,locked,null);
          try {
            const result=await mediaRequest({project,apikey,token:access,transport},data);
            return send(200,{authenticated:true,...result},session);
          } catch(err) {return mediaFailure(err,session);}
        }
        const result=await post('/rest/v1/rpc/vp_cms',{command:data.command,payload:data.payload},access);
        if(result.status===401 || result.data?.message==='cms.access_denied') return send(200,locked,null);
        if(result.status===403) {
          if(!await allowed(access)) return send(200,locked,null);
          return send(200,{authenticated:true,error:{message:'cms.permission_error'}},session);
        }
        if(result.ok && data.command==='expert_remove' && result.data?.removed===true) {
          result.data.cvRemoved=await removeExpertCv({project,apikey,token:access,transport},data.payload?.id);
        }
        const message=result.data?.message;
        const body=result.ok?{workspace:result.data}:{error:{message:typeof message==='string'&&message.startsWith('cms.')?message.slice(0,180):''}};
        return send(200,{authenticated:true,mailConfigured:mailConfigured(env),...body},session);
      }
      if(op==='session' && !access && !refresh) return send(200,locked);
      let session;
      if (op==='session') {
        if (access && await allowed(access)) return send(200,{authenticated:true});
        if (!refresh) return send(200,locked,null);
        const updated=await post('/auth/v1/token?grant_type=refresh_token',{refresh_token:refresh});
        if(!updated.ok) return send(200,locked,null);
        session=updated.data;
      } else if (op==='login') {
        const email=typeof data.email==='string'?data.email.trim().toLowerCase():'';
        const password=data.password;
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 ||
          typeof password!=='string' || !password || password.length>512)
          throw error(400,'Vul je e-mailadres en wachtwoord in.');
        const signed=await post('/auth/v1/token?grant_type=password',{email,password});
        if(!signed.ok) throw error(401,invalid);
        session=signed.data;
      } else throw error(400,'Onbekende actie.');
      if(!session?.access_token || !session.refresh_token || !(await allowed(session.access_token))) {
        if(session?.access_token) await post('/auth/v1/logout?scope=local',{},session.access_token).catch(()=>{});
        return send(op==='session'?200:403,{...locked,message:'Dit account heeft geen toegang tot het beheer.'},null);
      }
      return send(200,{authenticated:true},session);
    } catch (e) {
      if(res.headersSent) return;
      return send(e.status||503,{message:e.status?e.message:'De aanmeldservice is niet bereikbaar. Controleer je verbinding.'});
    }
  };
}

export default adminApi();
