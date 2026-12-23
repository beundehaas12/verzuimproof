import {project,apikey} from './admin.mjs';
import {newsletterEmail} from '../src/newsletter.js';

const maxBytes=2048;
async function body(req) {
  if(Number(req.headers['content-length'])>maxBytes) return null;
  let input=req.body;
  if(input===undefined) {
    const chunks=[];
    let size=0;
    for await(const chunk of req) {
      size+=chunk.length;
      if(size>maxBytes) return null;
      chunks.push(chunk);
    }
    input=Buffer.concat(chunks).toString('utf8');
  }
  if(typeof input==='string') input=JSON.parse(input);
  return input && Buffer.byteLength(JSON.stringify(input))<=maxBytes ? input : null;
}

export function newsletterApi(transport=fetch) {
  // Best-effort burst limit per running instance. No email or IP is stored in the list for this.
  const attempts=new Map();
  function limited(req) {
    const ip=(process.env.VERCEL && req.headers['x-forwarded-for'])||req.socket?.remoteAddress;
    if(!ip) return false;
    const now=Date.now();
    const entry=attempts.get(ip);
    if(entry && entry.until>now) return ++entry.count>10;
    if(attempts.size>=4096) attempts.delete(attempts.keys().next().value);
    attempts.set(ip,{count:1,until:now+60000});
    return false;
  }
  return async function newsletter(req,res) {
    function send(code,status) {
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',...(code===429?{'Retry-After':'60'}:{})});
      res.end(JSON.stringify({status}));
    }
    if(req.method!=='POST') return send(405,'invalid');
    const {host,origin}=req.headers;
    const local=!process.env.VERCEL && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
    if(!host || origin!==(local?'http://':'https://')+host ||
        req.headers['content-type']?.split(';')[0]!=='application/json' ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin')) return send(403,'invalid');
    if(limited(req)) return send(429,'limited');
    const input=await body(req).catch(()=>null);
    const unsubscribe=input?.action==='unsubscribe';
    if(!input || input.website || (input.action!==undefined && !unsubscribe) ||
       (!unsubscribe && !['nl','en'].includes(input.language))) return send(400,'invalid');
    const email=newsletterEmail(input.email);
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
