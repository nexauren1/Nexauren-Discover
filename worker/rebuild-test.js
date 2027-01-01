import { handleRebuildApi, reconcilePendingPaypalCaptures } from "./rebuild/api.js";
import { handleDiscoverApi } from "./discover/api.js";

const security = {
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"strict-origin-when-cross-origin",
  "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
  "X-Frame-Options":"DENY",
  "Cache-Control":"no-store"
};
function json(data,status=200){return Response.json(data,{status,headers:security})}

async function proxyFirebaseAuth(request,env){
  const projectId=String(env.FIREBASE_PROJECT_ID||"");
  if(!/^[a-z0-9-]+$/i.test(projectId)){
    return json({error:"Sign-in is temporarily unavailable."},503);
  }
  const incoming=new URL(request.url);
  const allowedPath=incoming.pathname.startsWith("/__/auth/")||
    incoming.pathname.startsWith("/__/firebase/");
  if(!allowedPath)return new Response("Not found",{status:404,headers:security});
  if(!["GET","HEAD","POST","OPTIONS"].includes(request.method)){
    return new Response("Method not allowed",{status:405,headers:{...security,"Allow":"GET, HEAD, POST, OPTIONS"}});
  }

  const upstreamUrl=new URL(incoming.pathname+incoming.search,"https://"+projectId+".firebaseapp.com");
  let upstreamResponse;
  try{
    upstreamResponse=await fetch(new Request(upstreamUrl.toString(),request));
  }catch{
    return json({error:"Sign-in is temporarily unavailable."},503);
  }
  const headers=new Headers(upstreamResponse.headers);
  headers.set("X-Content-Type-Options","nosniff");
  headers.set("Referrer-Policy","strict-origin-when-cross-origin");
  // Firebase's same-domain helper iframe must be allowed to frame itself.
  headers.set("X-Frame-Options","SAMEORIGIN");
  return new Response(upstreamResponse.body,{
    status:upstreamResponse.status,
    statusText:upstreamResponse.statusText,
    headers
  });
}

export default {
  async scheduled(_controller,env,ctx){
    ctx.waitUntil(
      reconcilePendingPaypalCaptures(env).catch(error=>{
        console.error("paypal_auto_reconcile_failed",String(error?.code||"unknown"));
      })
    );
  },
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname.startsWith("/__/auth/")||url.pathname.startsWith("/__/firebase/")){
      return await proxyFirebaseAuth(request,env);
    }
    if((url.pathname==="/"||url.pathname==="")&&(request.method==="GET"||request.method==="HEAD")){ return Response.redirect(new URL("/explore/",request.url),301); }
    if(url.pathname==="/__health"||url.pathname==="/api/health"||url.pathname==="/api/status"){
      return json({ok:true});
    }
    if(url.pathname === "/api/v1/discover" || url.pathname.startsWith("/api/v1/discover/")){
      const response=await handleDiscoverApi(request,env);
      const headers=new Headers(response.headers);
      for(const [key,value] of Object.entries(security))headers.set(key,value);
      return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
    }
    if(url.pathname==="/api/client-diagnostics"){
      if(request.method!=="POST")return new Response("Method not allowed",{status:405,headers:{...security,"Allow":"POST"}});
      const origin=request.headers.get("Origin");
      if(origin&&origin!==url.origin)return json({ok:false},403);
      const length=Number(request.headers.get("Content-Length")||0);
      if(length>2048)return json({ok:false},413);
      let input={};
      try{input=await request.json();}catch{return json({ok:false},400);}
      const allowed=new Set(["window-error","unhandled-rejection","boot-timeout"]);
      const kind=String(input?.kind||"").slice(0,32);
      if(!allowed.has(kind))return json({ok:false},400);
      const message=String(input?.message||"").replace(/[\\r\\n\\t]+/g," ").slice(0,240);
      const source=String(input?.source||"").replace(/[\\r\\n\\t]+/g," ").slice(0,180);
      const line=Math.max(0,Math.min(100000,Number(input?.line)||0));
      console.error("discover_client_diagnostic",JSON.stringify({kind,message,source,line,at:new Date().toISOString()}));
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
    let body=response.body;
    if(url.hostname==="discover.nexaurenstory.com"&&(headers.get("content-type")||"").includes("text/html")){
      let html=await response.text();
      const privatePage=/^\/(?:admin|studio|login|register|forgot-password|welcome)(?:\/|$)/.test(url.pathname);
      const robots=privatePage?"noindex,nofollow":"index,follow,max-image-preview:large";
      html=html.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="'+robots+'">');
      html=html.replace(/\s*<link rel="canonical" href="[^"]*">/g,"");
      if(!privatePage){
        const canonical="https://discover.nexaurenstory.com"+url.pathname;
        html=html.replace("</head>", '<link rel="canonical" href="'+canonical+'"><meta property="og:url" content="'+canonical+'"></head>');
      }
      body=html;
      headers.set("X-Robots-Tag",robots);
    }
    return new Response(body,{status:response.status,statusText:response.statusText,headers});
  }
};