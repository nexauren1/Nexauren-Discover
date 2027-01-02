import { handleRebuildApi, reconcilePendingPaypalCaptures } from "./rebuild/api.js";
import { handleDiscoverApi } from "./discover/api.js";
import { handleSitemapRoute, getProductSlug, legacyProductSlug, findLegacyProductDestination, getPublicProduct, renderProductPrerender, getListingPrerender, injectProductPrerender, applyProductMetadata, applySiteMetadata, missingProductResponse } from "./seo.js";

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

    if(url.pathname==="/explore"&&(request.method==="GET"||request.method==="HEAD")){
      return Response.redirect(new URL("/explore/"+url.search,request.url),301);
    }
    const legacySlug=legacyProductSlug(url.pathname);
    if(legacySlug&&(request.method==="GET"||request.method==="HEAD")){
      const destination=await findLegacyProductDestination(env,legacySlug);
      return Response.redirect(new URL(destination+url.search,request.url),301);
    }
    const productSlug=getProductSlug(url.pathname);
    if(productSlug&&!url.pathname.endsWith("/")&&(request.method==="GET"||request.method==="HEAD")){
      return Response.redirect(new URL("/item/"+encodeURIComponent(productSlug)+"/"+url.search,request.url),301);
    }
    const sitemapResponse=await handleSitemapRoute(request,env,url.pathname);
    if(sitemapResponse)return sitemapResponse;
    if(url.pathname==="/__health"||url.pathname==="/api/health"||url.pathname==="/api/status"){
      return json({ok:true});
    }
    if(url.pathname === "/api/v1/discover" || url.pathname.startsWith("/api/v1/discover/")){
      const response=await handleDiscoverApi(request,env);
      const headers=new Headers(response.headers);
      for(const [key,value] of Object.entries(security))headers.set(key,value);
      return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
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
    if(response.ok&&/^\/(?:favicon[^/]*\.(?:png|ico|svg)|apple-touch-icon\.png|brand-icon\.png)$/.test(url.pathname))headers.set("Cache-Control","public, max-age=86400");
    let body=response.body;
    if(url.hostname==="discover.nexaurenstory.com"&&(headers.get("content-type")||"").includes("text/html")){
      let html=await response.text();
      const privatePage=/^\/(?:admin|studio|login|register|forgot-password|welcome)(?:\/|$)/.test(url.pathname);
      const canonical="https://discover.nexaurenstory.com"+url.pathname;
      const robots=privatePage?"noindex,nofollow":"index,follow,max-image-preview:large";
      html=html.replace(/<meta name="robots" content="[^"]*">/, '<meta name="robots" content="'+robots+'">');
      html=html.replace(/\s*<link rel="canonical" href="[^"]*">/g,"");
      const slug=getProductSlug(url.pathname);
      if(!privatePage&&slug){
        const product=await getPublicProduct(env,slug);
        if(!product)return missingProductResponse();
        html=applyProductMetadata(html,product,canonical);
        // Same HTML for people and search engines; the app replaces it once loaded.
        html=injectProductPrerender(html,await renderProductPrerender(env,product));
      }else{
        const listing=privatePage?null:await getListingPrerender(env,url.pathname);
        html=applySiteMetadata(html,canonical,privatePage,listing);
        if(listing)html=injectProductPrerender(html,listing.markup);
      }
      body=html;
      headers.set("X-Robots-Tag",robots);
      headers.set("Cache-Control",privatePage?"no-store":"public, max-age=300, s-maxage=600");
    }
    return new Response(body,{status:response.status,statusText:response.statusText,headers});
  }
};