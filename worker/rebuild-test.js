import { handleRebuildApi } from "./rebuild/api.js";

const security = {
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"strict-origin-when-cross-origin",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
  "X-Frame-Options":"DENY",
  "Cache-Control":"no-store"
};
function json(data,status=200){return Response.json(data,{status,headers:security})}

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==="/__health"||url.pathname==="/api/health"||url.pathname==="/api/status"){
      return json({ok:true});
    }
    if(url.pathname.startsWith("/api/")){
      if(request.method==="OPTIONS")return new Response(null,{status:204,headers:security});
      const response=await handleRebuildApi(request,env);
      const headers=new Headers(response.headers);
      for(const [key,value] of Object.entries(security))headers.set(key,value);
      return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
    }
    if(request.method!=="GET"&&request.method!=="HEAD")return new Response("Method not allowed",{status:405,headers:{...security,"Allow":"GET, HEAD"}});
    if(!env.ASSETS)return new Response("Static assets binding unavailable",{status:503,headers:security});
    const assetPath=/\.(?:css|js|svg|png|jpe?g|webp|avif|ico|txt|json|woff2?)$/i.test(url.pathname);
    const assetRequest=assetPath?request:new Request(new URL("/",request.url),request);
    const response=await env.ASSETS.fetch(assetRequest);
    const headers=new Headers(response.headers);
    for(const [key,value] of Object.entries(security))headers.set(key,value);
    if(url.pathname.startsWith("/css/")||url.pathname.startsWith("/js/"))headers.set("Cache-Control","public, max-age=300");
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
};