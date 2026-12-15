import { assets } from './assets.generated.mjs';
const common = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex, nofollow','Referrer-Policy':'no-referrer'};
function deny(status, message) {
  return new Response(message,{status,headers:{...common,'Content-Type':'text/plain; charset=utf-8'}});
}
export function makeHandler(files) {
  return {
    async fetch(request, env, ctx) {
      const owner=typeof env.OWNER_EMAIL==='string'?env.OWNER_EMAIL.trim().toLowerCase():'';
      if(!owner || !owner.includes('@'))return deny(503,'Private app: owner configuration required.');
      // Trust only the authenticated runtime context, never a caller-supplied header.
      if(!ctx?.access)return deny(403,'Cloudflare Access sign-in required.');
      let identity;
      try { identity=await ctx.access.getIdentity(); } catch { return deny(403,'Access verification failed.'); }
      if(typeof identity?.email!=='string'||identity.email.trim().toLowerCase()!==owner)return deny(403,'Access denied.');
      if(!['GET','HEAD'].includes(request.method))return deny(405,'Method not allowed.');
      const pathname=new URL(request.url).pathname;
      const path=pathname==='/'?'/index.html':pathname;
      if(!Object.prototype.hasOwnProperty.call(files,path))return deny(404,'Not found.');
      const asset=files[path];
      return new Response(request.method==='HEAD'?null:asset.body,{headers:{...common,'Content-Type':asset.type,'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
    }
  };
}
export default makeHandler(assets);
