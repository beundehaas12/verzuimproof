import {project,apikey} from './admin.mjs';
import {emailAddress} from '../src/cms/email.js';
import {jsonBody,burstLimit,sameOriginPost} from '../src/server/forms.mjs';

export function newsletterApi(transport=fetch) {
  const limited=burstLimit(10);
  return async function newsletter(req,res) {
    function send(code,status) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',...(code===429?{'Retry-After':'60'}:{})});
      res.end(JSON.stringify({status}));
    }
    if(req.method!=='POST') return send(405,'invalid');
    if(!sameOriginPost(req)) return send(403,'invalid');
    if(limited(req)) return send(429,'limited');
    const input=await jsonBody(req,2048).catch(()=>null);
    const unsubscribe=input?.action==='unsubscribe';
    if(!input || input.website || (input.action!==undefined && !unsubscribe) ||
       (!unsubscribe && !['nl','en'].includes(input.language))) return send(400,'invalid');
    const email=emailAddress(input.email);
    if(!email) return send(400,'invalid');
    try {
      const rpc=unsubscribe?'vp_newsletter_unsubscribe':'vp_newsletter_signup';
      const result=await transport(project+'/rest/v1/rpc/'+rpc,{
        method:'POST',headers:{apikey,'content-type':'application/json'},
        body:JSON.stringify(unsubscribe?{address:email}:{address:email,locale:input.language}),
        redirect:'error',signal:AbortSignal.timeout(9000)
      });
      if(result.status===429) return send(429,'limited');
      const value=await result.json();
      if(result.ok && typeof value==='boolean') {
        if(unsubscribe) return send(200,'unsubscribed');
        return send(200,value?'subscribed':'duplicate');
      }
      if(value?.message==='newsletter.invalid') return send(400,'invalid');
    } catch { /* Do not return or log the submitted data or upstream error. */ }
    return send(503,'unavailable');
  };
}

export default newsletterApi();
