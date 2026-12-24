import {createHash} from 'node:crypto';
import {project,apikey,parseCookies} from './admin.mjs';
import {jsonBody,burstLimit,sameOriginPost} from '../src/server/forms.mjs';
import {expertDetails,expertConsent,cvLimit} from '../src/expert-input.js';

// Basic format and active-content checks only. Downloads remain untrusted files.
function pdf(value) {
  if(typeof value!=='string' || value.length>cvLimit*4/3) return;
  const bytes=Buffer.from(value,'base64');
  if(bytes.toString('base64')!==value || !/^%PDF-(1\.[0-7]|2\.0)[\r\n]/.test(bytes.toString('latin1',0,10))) return;
  const end=/startxref\s+(\d+)\s+%%EOF\s*$/.exec(bytes.subarray(-1024).toString('latin1'));
  if(!end || !/^(?:xref\s|\d+\s+\d+\s+obj\b)/.test(bytes.toString('latin1',Number(end[1]),Number(end[1])+64))) return;
  const contents=bytes.toString('latin1');
  if(!/\/Root\b/.test(contents) || !contents.includes('endobj') ||
    /\/(?:Encrypt|EmbeddedFiles?|Launch|JavaScript|JS|XFA)\b/.test(contents)) return;
  return bytes;
}

export function expertApi({transport=fetch,env=process.env}={}) {
  const limited=burstLimit(4);
  return async function register(req,res) {
    const send=(code,status)=>{
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',...(code===429?{'Retry-After':'60'}:{})});
      res.end(JSON.stringify({status}));
    };
    if(req.method!=='POST') return send(405,'invalid');
    if(!sameOriginPost(req)) return send(403,'invalid');
    if(env.VERCEL_ENV && env.VERCEL_ENV!=='production') return send(403,'unavailable');
    if(limited(req)) return send(429,'limited');
    const data=await jsonBody(req,cvLimit*4/3+8192).catch(()=>null);
    if(!data || data.website || data.consent!==true || data.version!==expertConsent ||
      !['nl','en'].includes(data.language)) return send(400,'invalid');
    const details=expertDetails(data);
    if(details.error) return send(400,'invalid');
    const file=pdf(data.cv);
    if(!file) return send(400,'pdf');
    if(!env.VP_CONTACT_KEY) return send(503,'unavailable');
    try {
      // Only a scoped proof reaches the intake function. It cannot retrieve the contact address.
      const proof=createHash('sha256').update('vp-experts-v1:'+env.VP_CONTACT_KEY).digest('hex');
      const access=parseCookies(req.headers.cookie)['__Host-vp-access'];
      const reserve=token=>transport(project+'/rest/v1/rpc/vp_expert_registration',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
        headers:{apikey,'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
        body:JSON.stringify({proof,details:{...details,language:data.language,consent:data.consent,version:data.version}})
      });
      let result=await reserve(access);
      if(access && [401,403].includes(result.status)) result=await reserve();
      if(result.status===429) return send(429,'limited');
      const id=result.ok && await result.json();
      if(id==='limited') return send(429,'limited');
      if(typeof id!=='string'|| !/^[0-9a-f-]{36}$/.test(id)) return send(503,'unavailable');
      const upload=await transport(project+'/storage/v1/object/vp-expert-cvs/'+id+'.pdf',{
        method:'POST',headers:{apikey,'content-type':'application/pdf','x-upsert':'false','cache-control':'0'},
        body:file,redirect:'error',signal:AbortSignal.timeout(15000)
      });
      if(upload.ok) return send(201,'registered');
    } catch { /* No applicant data, session or storage response in logs. */ }
    return send(503,'unavailable');
  };
}
export default expertApi();
