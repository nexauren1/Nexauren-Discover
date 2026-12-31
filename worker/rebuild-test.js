import { handleRebuildApi } from "./rebuild/api.js";

const RELEASE = "discover-rebuild-v2-2026-12-31";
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
      let database="unavailable",schema="not_applied",paypalSchema="not_applied";
      try{
        if(env.DB){
          await env.DB.prepare("SELECT 1 AS ok").first();
          database="connected";
          const migration=await env.DB.prepare("SELECT name FROM nd_schema_migrations WHERE name=? LIMIT 1").bind("0001_discover_v2_automation.sql").first();
          if(migration)schema="v2_ready";
          const paypalMigration=await env.DB.prepare("SELECT name FROM nd_schema_migrations WHERE name=? LIMIT 1").bind("0003_paypal_sandbox.sql").first();
          if(paypalMigration)paypalSchema="paypal_sandbox_ready";
        }
      }catch{database="error";}
      const firebaseConfigured=Boolean(env.FIREBASE_API_KEY&&env.FIREBASE_WEB_APP_ID);
      const paypalConfig={
        mode:String(env.PAYPAL_ENVIRONMENT||"sandbox").toLowerCase(),
        credentialsPresent:Boolean(env.PAYPAL_CLIENT_ID&&env.PAYPAL_CLIENT_SECRET)
      };
      let paypalWebhookConfigured=false;
      try{
        const webhook=await env.DB?.prepare("SELECT config_value FROM nd_payment_provider_config WHERE config_key='paypal_sandbox_webhook_id' LIMIT 1").first();
        paypalWebhookConfigured=Boolean(webhook?.config_value);
      }catch{}
      return json({
        ok:true,
        product:"Nexauren Discover",
        environment:"test",
        release:RELEASE,
        services:{
          database,
          schema,
          paypalSchema,
          authentication:firebaseConfigured?"client_configured":"configuration_required",
          firebaseProjectId:env.FIREBASE_PROJECT_ID||"studio-5739835328-3b0c7",
          paypalMode:paypalConfig.mode,
          paypalCredentialsPresent:paypalConfig.credentialsPresent,
          paypalWebhookConfigured,
          paypalCheckout:paypalConfig.mode==="sandbox"&&paypalConfig.credentialsPresent?"configured_pending_verification":"credentials_required",
          analytics:schema==="v2_ready"?"first_party_events_enabled":"migration_required",
          emailDelivery:Boolean(env.RESEND_API_KEY)
        }
      });
    }
    if(url.pathname.startsWith("/api/")){
      if(request.method==="OPTIONS")return new Response(null,{status:204,headers:security});
      const response=await handleRebuildApi(request,env);
      const headers=new Headers(response.headers);
      for(const [key,value] of Object.entries(security))headers.set(key,value);
      headers.set("X-Discover-Release",RELEASE);
      return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
    }
    if(request.method!=="GET"&&request.method!=="HEAD")return new Response("Method not allowed",{status:405,headers:{...security,"Allow":"GET, HEAD"}});
    if(!env.ASSETS)return new Response("Static assets binding unavailable",{status:503,headers:security});
    const assetPath=/\.(?:css|js|svg|png|jpe?g|webp|avif|ico|txt|json|woff2?)$/i.test(url.pathname);
    const assetRequest=assetPath?request:new Request(new URL("/",request.url),request);
    const response=await env.ASSETS.fetch(assetRequest);
    const headers=new Headers(response.headers);
    for(const [key,value] of Object.entries(security))headers.set(key,value);
    headers.set("X-Discover-Release",RELEASE);
    if(url.pathname.startsWith("/css/")||url.pathname.startsWith("/js/"))headers.set("Cache-Control","public, max-age=300");
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
};