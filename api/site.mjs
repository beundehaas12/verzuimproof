import {apikey,project} from './admin.mjs';
import {isCanonicalPath} from '../src/cms/routes.js';
import {publicOrigin} from '../src/site-config.mjs';

export function siteApi(transport=fetch) {
  return async (req,res)=>{
    const params=new URL(req.url,'http://localhost').searchParams;
    function send(code,body,type='application/json; charset=utf-8') {
      res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      res.end(body);
    }
    if(req.method!=='GET') return send(405,'{}');
    try {
      const image=params.get('image');
      if(image) {
        if(!/^[a-f0-9-]{36}$/.test(image)) return send(404,'{}');
        const result=await transport(project+'/storage/v1/object/authenticated/vp-images/uploads/'+image+'.webp',
          {headers:{apikey},signal:AbortSignal.timeout(7000),redirect:'error'});
        if(!result.ok || result.headers.get('content-type')!=='image/webp') return send(404,'{}');
        return send(200,Buffer.from(await result.arrayBuffer()),'image/webp');
      }
      const requested=params.get('requested')||'/',number=Number(params.get('number')||1);
      if((!isCanonicalPath(requested)&&requested!=='sitemap')||!Number.isInteger(number)||number<1||number>100000)
        return send(400,'{}');
      const result=await transport(project+'/rest/v1/rpc/vp_website',{
        method:'POST',headers:{apikey,'content-type':'application/json'},body:JSON.stringify({requested,number}),
        signal:AbortSignal.timeout(8500),redirect:'error'});
      if(!result.ok) return send(503,'{}');
      const page=await result.json();
      if(page.status===503 && page.maintenance===true) {
        res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Retry-After':'3600'});
        return res.end(JSON.stringify(page));
      }
      if(requested==='sitemap') {
        const base=publicOrigin(process.env);
        if(!base) return send(404,'{}');
        const links=page.paths.filter(isCanonicalPath).map(p=>'<url><loc>'+base+p+'</loc></url>');
        return send(200,'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+links.join('')+'</urlset>','application/xml; charset=utf-8');
      }
      send(200,JSON.stringify(page));
    } catch {send(503,'{}');}
  };
}
export default siteApi();
