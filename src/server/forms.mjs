export async function jsonBody(req,maxBytes) {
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

export function burstLimit(maxRequests) {
  // Best-effort burst limit per running instance. No email or IP is stored in the CMS for this.
  const attempts=new Map();
  return function limited(req) {
    const ip=(process.env.VERCEL && req.headers['x-forwarded-for'])||req.socket?.remoteAddress;
    if(!ip) return false;
    const now=Date.now();
    const entry=attempts.get(ip);
    if(entry && entry.until>now) return ++entry.count>maxRequests;
    if(attempts.size>=4096) attempts.delete(attempts.keys().next().value);
    attempts.set(ip,{count:1,until:now+60000});
    return false;
  };
}

export function sameOriginPost(req) {
  const {host,origin}=req.headers;
  const local=!process.env.VERCEL && /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  return Boolean(host && origin===(local?'http://':'https://')+host &&
    req.headers['content-type']?.split(';')[0]==='application/json' &&
    (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site']==='same-origin'));
}
