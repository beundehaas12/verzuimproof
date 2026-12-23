import {apikey,project,parseCookies} from './admin.mjs';
import {emailAddress} from '../src/cms/email.js';
import {deliver,mailConfigured} from '../src/server/contact-mail.mjs';
import {jsonBody,burstLimit,sameOriginPost} from '../src/server/forms.mjs';

const line=(value,max)=>typeof value==='string' && value.length<=max &&
  !/[\p{Cc}\u2028\u2029]/u.test(value) && value.trim();
function submission(raw) {
  if(!raw || raw.website || !['email','phone'].includes(raw.channel) || !['nl','en'].includes(raw.language)) return;
  const name=line(raw.name,100),phone=line(raw.phone,30),email=emailAddress(raw.email);
  const source=line(raw.source,512),topic=line(raw.topic,120);
  if(!name || !email || !source || !topic || !phone || !/^\+?[\d ().-]+$/.test(phone) ||
     !/^\d{7,15}$/.test(phone.replace(/\D/g,''))) return;
  if(typeof raw.message!=='string' || raw.message.length>4000 || raw.message.includes('\0')) return;
  return {name,email,phone,source,topic,language:raw.language,channel:raw.channel,message:raw.message.trim()};
}

export function contactApi({transport=fetch,env=process.env,createTransport}={}) {
  const limited=burstLimit(5);
  return async (req,res)=>{
    const send=(code,status)=>{
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',...(code===429?{'Retry-After':'60'}:{})});
      res.end(JSON.stringify({status}));
    };
    if(req.method!=='POST') return send(405,'invalid');
    if(!sameOriginPost(req)) return send(403,'invalid');
    if(limited(req)) return send(429,'limited');
    if(!mailConfigured(env)) return send(503,'unavailable');
    const contact=submission(await jsonBody(req,32768).catch(()=>null));
    if(!contact) return send(400,'invalid');
    try {
      // Only a signed-in owner can use the published form during maintenance.
      const access=parseCookies(req.headers.cookie)['__Host-vp-access'];
      const lookup=token=>transport(project+'/rest/v1/rpc/vp_contact_route',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(4500),
        headers:{apikey,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
        body:JSON.stringify({topic_key:contact.topic,route_token:env.VP_CONTACT_KEY})
      });
      let result=await lookup(access);
      if(access && [401,403].includes(result.status)) result=await lookup();
      if(!result.ok) return send(503,'unavailable');
      const route=await result.json();
      if(!route) return send(503,'unavailable');
      await deliver(env,route,contact,createTransport);
      return send(200,'sent');
    } catch {
      // Never log a submission, mailbox credentials or raw SMTP responses.
      return send(503,'unavailable');
    }
  };
}
export default contactApi();
