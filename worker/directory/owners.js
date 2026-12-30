import { requireDiscoverUser } from "../discover/auth.js";
import { normalizeWebsiteUrl } from "./validation.js";
import { normalizeOwnerSeoInput } from "./owner-seo.js";
import { normalizeOwnerListingChanges, createOwnerListingEdit, listOwnerListingEdits } from "./listing-edits.js";
import { isPublicIpAddress } from "./verification-security.js";
import { calculatePromotionBenefits } from "./promotion-benefits.js";

function json(data,status=200) {
  return new Response(JSON.stringify(data),{
    status,
    headers:{
      "content-type":"application/json; charset=utf-8",
      "cache-control":"no-store",
      "x-content-type-options":"nosniff"
    }
  });
}
function fail(status,code,message) {
  const error=new Error(code);
  error.status=status;
  error.publicMessage=message;
  throw error;
}
function originAllowed(request) {
  const origin=request.headers.get("origin");
  if(!origin)return true;
  try{return new URL(origin).origin===new URL(request.url).origin;}catch{return false;}
}
async function bodyJson(request) {
  const length=Number(request.headers.get("content-length")||0);
  if(length>10000)fail(413,"request_too_large","The request is too large.");
  try{
    const body=await request.json();
    if(!body||typeof body!=="object"||Array.isArray(body))fail(400,"invalid_json","Invalid request data.");
    return body;
  }catch(error){
    if(error?.status)throw error;
    fail(400,"invalid_json","Invalid request data.");
  }
}
async function hashHex(value) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(value)));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
}
function safePublicHttps(value) {
  try{
    const url=new URL(String(value||""));
    const host=url.hostname.toLowerCase();
    if(url.protocol!=="https:"||url.username||url.password)return null;
    if(url.port&&url.port!=="443")return null;
    if(!host.includes(".")||host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal"))return null;
    if(host.includes(":")||host.includes("%")||/^(\d{1,3}\.){3}\d{1,3}$/.test(host))return null;
    return url;
  }catch{return null;}
}
function sameRegistrableHost(a,b) {
  const clean=value=>String(value||"").toLowerCase().replace(/^www\./,"");
  return clean(a)===clean(b);
}
async function readLimitedHtml(response,limit=262144) {
  const declared=Number(response.headers.get("content-length")||0);
  if(declared>limit)fail(422,"verification_page_too_large","The website page is too large to verify safely.");
  if(!response.body)return "";
  const reader=response.body.getReader(),parts=[];
  let total=0;
  try{
    while(total<limit){
      const item=await reader.read();
      if(item.done)break;
      const bytes=item.value.subarray(0,Math.max(0,limit-total));
      parts.push(bytes);total+=bytes.byteLength;
      if(bytes.byteLength<item.value.byteLength||total>=limit){await reader.cancel();break;}
    }
  }finally{try{reader.releaseLock();}catch{}}
  const merged=new Uint8Array(total);let offset=0;
  for(const part of parts){merged.set(part,offset);offset+=part.byteLength;}
  return new TextDecoder("utf-8").decode(merged);
}
function decodeAttribute(value) {
  return String(value||"").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">");
}
function attributes(tag) {
  const result={};
  for(const match of String(tag).matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)){
    result[match[1].toLowerCase()]=decodeAttribute(match[2]??match[3]??match[4]??"");
  }
  return result;
}
function verificationHashFromHtml(html) {
  for(const match of String(html||"").matchAll(/<meta\b[^>]*>/gi)){
    const attrs=attributes(match[0]);
    if(String(attrs.name||"").toLowerCase()==="nexauren-verify"&&attrs.content)return attrs.content;
  }
  return "";
}
async function lookupDnsAddresses(hostname,type,signal,visited=new Set(),depth=0) {
  const host=String(hostname||"").toLowerCase().replace(/\.$/,"");
  if(!host||depth>5||visited.has(host))return [];
  visited.add(host);
  const endpoint=new URL("https://cloudflare-dns.com/dns-query");
  endpoint.searchParams.set("name",host);
  endpoint.searchParams.set("type",String(type));
  let response,data;
  try{
    response=await fetch(endpoint.toString(),{headers:{accept:"application/dns-json"},signal});
    if(!response.ok)fail(502,"verification_dns_failed","Discover could not safely resolve the website domain.");
    data=await response.json();
  }catch(error){
    if(error?.status)throw error;
    fail(502,"verification_dns_failed","Discover could not safely resolve the website domain.");
  }
  if(Number(data?.Status)!==0)fail(422,"verification_dns_unavailable","The website domain does not have a valid public DNS response.");
  const answers=Array.isArray(data.Answer)?data.Answer:[];
  const addresses=answers.filter(item=>Number(item.type)===type).map(item=>String(item.data||""));
  const aliases=answers.filter(item=>Number(item.type)===5).map(item=>String(item.data||"").replace(/\.$/,"")).filter(Boolean);
  const nested=await Promise.all(aliases.map(alias=>lookupDnsAddresses(alias,type,signal,visited,depth+1)));
  return [...addresses,...nested.flat()];
}
async function assertPublicDnsHost(hostname,signal) {
  const [ipv4,ipv6]=await Promise.all([
    lookupDnsAddresses(hostname,1,signal),
    lookupDnsAddresses(hostname,28,signal)
  ]);
  const addresses=[...ipv4,...ipv6];
  if(!addresses.length)fail(422,"verification_dns_unavailable","The website domain does not resolve to a public IP address.");
  if(addresses.some(address=>!isPublicIpAddress(address))) {
    fail(422,"unsafe_verification_address","The website domain resolves to a private or reserved IP address and cannot be verified.");
  }
}
async function fetchVerificationHtml(websiteUrl) {
  const original=safePublicHttps(websiteUrl);
  if(!original)fail(422,"unsafe_verification_url","The registered website does not have a safe HTTPS address.");
  const allowedHost=original.hostname;
  let target=new URL("https://"+original.host+"/");
  for(let redirects=0;redirects<3;redirects++){
    if(!safePublicHttps(target.toString())||!sameRegistrableHost(target.hostname,allowedHost))fail(422,"unsafe_redirect","The website redirected outside its verified domain.");
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),7000);
    try{
      await assertPublicDnsHost(target.hostname,controller.signal);
      const response=await fetch(target.toString(),{
        method:"GET",
        redirect:"manual",
        signal:controller.signal,
        headers:{accept:"text/html,application/xhtml+xml;q=0.9"}
      });
      if([301,302,303,307,308].includes(response.status)){
        const location=response.headers.get("location");
        if(!location||redirects===2)fail(422,"verification_redirect_limit","The website redirected too many times.");
        try{target=new URL(location,target);}catch{fail(422,"invalid_redirect","The website returned an invalid redirect.");}
        continue;
      }
      const contentType=(response.headers.get("content-type")||"").toLowerCase();
      if(!response.ok||!contentType.includes("text/html"))fail(422,"verification_html_required","The website homepage must return an HTML page.");
      return await readLimitedHtml(response);
    }catch(error){
      if(error?.status)throw error;
      fail(502,"verification_fetch_failed","Discover could not safely retrieve the website. Check the domain and try again.");
    }finally{clearTimeout(timeout);}
  }
  fail(422,"verification_redirect_limit","The website redirected too many times.");
}

async function paypalAccessToken(env) {
  const clientId=String(env.PAYPAL_CLIENT_ID||"").trim();
  const clientSecret=String(env.PAYPAL_CLIENT_SECRET||"").trim();
  if(!clientId||!clientSecret)fail(503,"paypal_not_configured","PayPal is not configured on the test Worker yet. Add the PayPal test credentials as Worker secrets.");
  const live=String(env.PAYPAL_ENV||"sandbox").toLowerCase()==="live";
  const base=live?"https://api-m.paypal.com":"https://api-m.sandbox.paypal.com";
  const response=await fetch(base+"/v1/oauth2/token",{
    method:"POST",
    headers:{
      authorization:"Basic "+btoa(clientId+":"+clientSecret),
      "content-type":"application/x-www-form-urlencoded",
      accept:"application/json"
    },
    body:"grant_type=client_credentials"
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.access_token)fail(502,"paypal_auth_failed","PayPal rejected the server credentials. Check the test app keys.");
  return {token:result.access_token,base};
}
async function ownedSite(db,userId,siteId) {
  const site=await db.prepare(
    "SELECT s.id,s.slug,s.website_url,s.website_name,s.category_slug FROM directory_sites s JOIN directory_site_owners o ON o.site_id=s.id WHERE o.user_id=? AND s.id=? AND s.status='published' LIMIT 1"
  ).bind(userId,siteId).first();
  if(!site)fail(404,"owned_listing_not_found","This published listing is not connected to your account.");
  return site;
}
async function ownerSites(db,userId) {
  const result=await db.prepare(
    "SELECT s.id,s.slug,s.website_url,s.website_name,s.category_slug,s.description,s.tagline,s.short_description,s.long_description,s.tags_json,s.features_json,s.platforms_json,s.pricing_model,s.github_url,s.documentation_url,s.social_url,s.image_url,s.favicon_url,s.published_at,COALESCE(st.ga4_measurement_id,'') AS ga4_measurement_id,COALESCE(st.seo_title,'') AS seo_title,COALESCE(st.seo_description,'') AS seo_description,COALESCE(st.og_title,'') AS og_title,COALESCE(st.og_description,'') AS og_description,(SELECT p.badge FROM directory_promotions p WHERE p.site_id=s.id AND p.status='active' AND datetime(p.ends_at)>datetime('now') ORDER BY p.amount_cents DESC,p.ends_at DESC LIMIT 1) AS promotion_badge,(SELECT MAX(p.ends_at) FROM directory_promotions p WHERE p.site_id=s.id AND p.status='active' AND datetime(p.ends_at)>datetime('now')) AS promotion_ends_at FROM directory_sites s JOIN directory_site_owners o ON o.site_id=s.id LEFT JOIN directory_site_settings st ON st.site_id=s.id WHERE o.user_id=? AND s.status='published' ORDER BY s.website_name"
  ).bind(userId).all();
  return Array.isArray(result.results)?result.results:[];
}
export async function recordDirectorySiteEvent(env,request,siteId,eventType) {
  if(!env?.DB||!["listing_view","listing_impression","website_click"].includes(eventType))return;
  const userAgent=(request.headers.get("user-agent")||"").slice(0,400);
  if(/bot|crawler|spider|slurp|preview|headless|lighthouse|pagespeed|monitoring|uptime/i.test(userAgent))return;
  try{
    const day=new Date().toISOString().slice(0,10);
    const ip=request.headers.get("cf-connecting-ip")||"";
    const agent=userAgent;
    const pepper=String(env.DIRECTORY_ANALYTICS_SECRET||"").trim();
    const visitorHash=await hashHex([pepper,siteId,day,ip,agent].join("|"));
    await env.DB.prepare(
      "INSERT INTO directory_site_analytics_daily(site_id,metric_date,event_type,event_count) VALUES(?,?,?,1) ON CONFLICT(site_id,metric_date,event_type) DO UPDATE SET event_count=event_count+1"
    ).bind(siteId,day,eventType).run();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO directory_site_analytics_uniques(site_id,metric_date,event_type,visitor_hash) VALUES(?,?,?,?)"
    ).bind(siteId,day,eventType,visitorHash).run();
  }catch(error){console.warn("Directory analytics event failed",error?.message||"unknown_error");}
}
async function handleAnalyticsEvent(request,env) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const body=await bodyJson(request);
  const siteId=String(body.site_id||"").slice(0,80);
  const eventType=String(body.event_type||"");
  if(!siteId||!["listing_impression","website_click"].includes(eventType))return json({error:"invalid_event"},422);
  const site=await env.DB.prepare("SELECT id FROM directory_sites WHERE id=? AND status='published' LIMIT 1").bind(siteId).first();
  if(!site)return json({error:"listing_not_found"},404);
  await recordDirectorySiteEvent(env,request,siteId,eventType);
  return json({ok:true});
}
async function handleClaimCreate(request,env) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const user=await requireDiscoverUser(request,env);
  if(Number(user.email_verified)!==1||!user.email)fail(403,"verified_email_required","Sign in with a Google account that has a verified email address.");
  const body=await bodyJson(request);
  const normalized=normalizeWebsiteUrl(String(body.website_url||""));
  const email=String(body.email||"").trim().toLowerCase();
  if(!normalized)fail(422,"invalid_website_url","Enter the HTTPS address of the published website.");
  if(!email||email!==String(user.email).trim().toLowerCase())fail(403,"claim_email_mismatch","Use the same verified email address as your signed-in account.");
  const site=await env.DB.prepare("SELECT id,website_url,website_name FROM directory_sites WHERE url_key=? AND status='published' LIMIT 1").bind(normalized.key).first();
  if(!site)fail(404,"listing_not_found","No published Nexauren Discover listing matches that website address.");
  const owner=await env.DB.prepare("SELECT user_id FROM directory_site_owners WHERE site_id=? LIMIT 1").bind(site.id).first();
  if(owner?.user_id===user.id)return json({ok:true,already_claimed:true,message:"This listing is already connected to your account."});
  if(owner)return json({error:"listing_already_claimed",message:"This listing is already claimed. Contact Nexauren Discover support if you believe this is incorrect."},409);
  const token=crypto.randomUUID().replace(/-/g,"")+crypto.randomUUID().replace(/-/g,"");
  const tokenHash=await hashHex(token);
  const claimId=crypto.randomUUID();
  const expiresAt=new Date(Date.now()+48*60*60*1000).toISOString();
  await env.DB.prepare("UPDATE directory_owner_claims SET status='expired' WHERE site_id=? AND user_id=? AND status='pending'").bind(site.id,user.id).run();
  await env.DB.prepare(
    "INSERT INTO directory_owner_claims(id,site_id,user_id,claim_email,token_hash,expires_at) VALUES(?,?,?,?,?,?)"
  ).bind(claimId,site.id,user.id,email,tokenHash,expiresAt).run();
  const tag='<meta name="nexauren-verify" content="'+token+'">';
  return json({
    ok:true,claim_id:claimId,website_name:site.website_name,expires_at:expiresAt,verification_tag:tag,
    instructions:"Add this exact meta tag inside the <head> section of your website homepage, publish the change, then select Verify domain. The claim is optional and expires in 48 hours."
  },201);
}
async function handleClaimVerify(request,env) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const user=await requireDiscoverUser(request,env);
  if(Number(user.email_verified)!==1||!user.email)fail(403,"verified_email_required","A verified account email is required.");
  const body=await bodyJson(request);
  const claimId=String(body.claim_id||"");
  if(!/^[a-f0-9-]{36}$/i.test(claimId))fail(422,"invalid_claim_id","The claim request is invalid.");
  const claim=await env.DB.prepare(
    "SELECT c.id,c.site_id,c.user_id,c.claim_email,c.token_hash,c.expires_at,s.website_url,s.website_name FROM directory_owner_claims c JOIN directory_sites s ON s.id=c.site_id WHERE c.id=? AND c.user_id=? AND c.status='pending' AND datetime(c.expires_at)>datetime('now') AND s.status='published' LIMIT 1"
  ).bind(claimId,user.id).first();
  if(!claim)fail(404,"claim_not_found_or_expired","This claim request has expired or is no longer available. Start the claim again.");
  if(String(claim.claim_email).toLowerCase()!==String(user.email).toLowerCase())fail(403,"claim_email_mismatch","The signed-in verified email no longer matches this claim.");
  const html=await fetchVerificationHtml(claim.website_url);
  const token=verificationHashFromHtml(html);
  if(!token||await hashHex(token)!==claim.token_hash)fail(422,"verification_code_not_found","The verification meta tag was not found. Publish the exact tag in the homepage <head> and try again.");
  try{
    await env.DB.prepare(
      "INSERT INTO directory_site_owners(site_id,user_id,claim_email) VALUES(?,?,?)"
    ).bind(claim.site_id,user.id,user.email).run();
  }catch(error){
    fail(409,"listing_already_claimed","This listing was claimed by another account before verification completed.");
  }
  await env.DB.prepare("UPDATE directory_owner_claims SET status='verified',verified_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").bind(claim.id,user.id).run();
  await env.DB.prepare(
    "INSERT INTO directory_site_settings(site_id,owner_user_id,ga4_measurement_id) VALUES(?,?, '') ON CONFLICT(site_id) DO NOTHING"
  ).bind(claim.site_id,user.id).run();
  return json({ok:true,site_id:claim.site_id,website_name:claim.website_name,message:"Domain verified. This listing is now connected to your account; you will not need to add the verification tag again for normal sign-ins."});
}
async function handleOwnerSites(request,env) {
  if(request.method!=="GET")return json({error:"method_not_allowed"},405);
  const user=await requireDiscoverUser(request,env);
  return json({sites:await ownerSites(env.DB,user.id)});
}
async function handleOwnerPromotions(request,env,url) {
  if(request.method!=="GET")return json({error:"method_not_allowed"},405);
  const user=await requireDiscoverUser(request,env);
  const siteId=String(url.searchParams.get("site_id")||"").slice(0,80);
  if(!siteId)fail(422,"site_required","Choose a listing to view its promotion history.");
  await ownedSite(env.DB,user.id,siteId);
  const result=await env.DB.prepare(
    "SELECT p.id,p.amount_cents,p.badge,p.placement,p.duration_days,p.status,p.starts_at,p.ends_at,p.included_articles,p.articles_used,p.created_at,s.id AS slot_id,s.slot_number,s.status AS slot_status,a.title AS article_title,a.slug AS article_slug FROM directory_promotions p LEFT JOIN directory_promotion_article_slots s ON s.promotion_id=p.id LEFT JOIN directory_articles a ON a.id=s.article_id WHERE p.site_id=? AND p.user_id=? ORDER BY p.created_at DESC,s.slot_number ASC LIMIT 250"
  ).bind(siteId,user.id).all();
  const campaigns=new Map();
  for(const row of result.results||[]){
    if(!campaigns.has(row.id)){
      campaigns.set(row.id,{
        id:row.id,amount_cents:Number(row.amount_cents||0),badge:row.badge,placement:row.placement,
        duration_days:Number(row.duration_days||0),status:row.status,starts_at:row.starts_at,ends_at:row.ends_at,
        included_articles:Number(row.included_articles||0),articles_used:Number(row.articles_used||0),
        created_at:row.created_at,article_slots:[]
      });
    }
    if(row.slot_id)campaigns.get(row.id).article_slots.push({
      id:row.slot_id,slot_number:Number(row.slot_number),status:row.slot_status,
      article_title:row.article_title||"",article_slug:row.article_slug||""
    });
  }
  return json({promotions:[...campaigns.values()]});
}
async function handleOwnerListingEdits(request,env,url) {
  const user=await requireDiscoverUser(request,env);
  if(request.method==="GET"){
    const siteId=String(url.searchParams.get("site_id")||"").slice(0,80);
    if(!siteId)fail(422,"site_required","Choose a listing to view its edit history.");
    await ownedSite(env.DB,user.id,siteId);
    return json({edits:await listOwnerListingEdits(env.DB,user.id,siteId)});
  }
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  if(Number(user.email_verified)!==1||!user.email)fail(403,"verified_email_required","A verified account email is required.");
  const body=await bodyJson(request);
  const siteId=String(body.site_id||"").slice(0,80);
  await ownedSite(env.DB,user.id,siteId);
  const normalized=normalizeOwnerListingChanges(body.changes||{});
  if(!normalized.ok)fail(422,"invalid_listing_changes",normalized.message);
  if(normalized.changes.category_slug){
    const category=await env.DB.prepare("SELECT slug FROM directory_categories WHERE slug=? AND is_active=1 LIMIT 1").bind(normalized.changes.category_slug).first();
    if(!category)fail(422,"invalid_category","Choose an active Discover category.");
  }
  const result=await createOwnerListingEdit(env.DB,user.id,siteId,normalized.changes);
  if(result.conflict)return json({error:"edit_already_pending",message:"This listing already has an edit awaiting editorial review. Wait for the current request to be reviewed."},409);
  return json({ok:true,edit:result,message:"Your changes were submitted for editorial review. The public listing stays unchanged until approval."},201);
}
async function handleOwnerAnalytics(request,env,url) {
  if(request.method!=="GET")return json({error:"method_not_allowed"},405);
  const user=await requireDiscoverUser(request,env);
  const siteId=String(url.searchParams.get("site_id")||"").slice(0,80);
  if(!siteId)fail(422,"site_required","Choose a listing to view its analytics.");
  await ownedSite(env.DB,user.id,siteId);
  const [totals,uniques,series]=await Promise.all([
    env.DB.prepare("SELECT event_type,SUM(event_count) AS total FROM directory_site_analytics_daily WHERE site_id=? AND metric_date>=date('now','-29 days') GROUP BY event_type").bind(siteId).all(),
    env.DB.prepare("SELECT event_type,COUNT(*) AS total FROM directory_site_analytics_uniques WHERE site_id=? AND metric_date>=date('now','-29 days') GROUP BY event_type").bind(siteId).all(),
    env.DB.prepare("SELECT metric_date,event_type,event_count FROM directory_site_analytics_daily WHERE site_id=? AND metric_date>=date('now','-29 days') ORDER BY metric_date,event_type").bind(siteId).all()
  ]);
  const totalMap=Object.fromEntries((totals.results||[]).map(row=>[row.event_type,Number(row.total||0)]));
  const uniqueMap=Object.fromEntries((uniques.results||[]).map(row=>[row.event_type,Number(row.total||0)]));
  return json({
    period_days:30,
    totals:{listing_views:totalMap.listing_view||0,card_impressions:totalMap.listing_impression||0,website_clicks:totalMap.website_click||0},
    unique_visitors:{listing_views:uniqueMap.listing_view||0,card_impressions:uniqueMap.listing_impression||0,website_clicks:uniqueMap.website_click||0},
    series:series.results||[]
  });
}
async function handleOwnerSettings(request,env) {
  if(request.method!=="PATCH")return json({error:"method_not_allowed"},405);
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const user=await requireDiscoverUser(request,env);
  const body=await bodyJson(request);
  const siteId=String(body.site_id||"");
  await ownedSite(env.DB,user.id,siteId);
  const current=await env.DB.prepare("SELECT ga4_measurement_id,seo_title,seo_description,og_title,og_description FROM directory_site_settings WHERE site_id=? AND owner_user_id=? LIMIT 1").bind(siteId,user.id).first();
  const measurementId=Object.hasOwn(body,"ga4_measurement_id")
    ?String(body.ga4_measurement_id||"").trim().toUpperCase()
    :String(current?.ga4_measurement_id||"");
  if(measurementId&&!/^G-[A-Z0-9]{6,20}$/.test(measurementId))fail(422,"invalid_ga4_id","Enter a valid GA4 measurement ID such as G-XXXXXXXXXX.");
  const seo=normalizeOwnerSeoInput(body);
  if(!seo.ok)fail(422,"invalid_seo_field",seo.message);
  const fields={
    seo_title:seo.values.seo_title??String(current?.seo_title||""),
    seo_description:seo.values.seo_description??String(current?.seo_description||""),
    og_title:seo.values.og_title??String(current?.og_title||""),
    og_description:seo.values.og_description??String(current?.og_description||"")
  };
  await env.DB.prepare(
    "INSERT INTO directory_site_settings(site_id,owner_user_id,ga4_measurement_id,seo_title,seo_description,og_title,og_description,updated_at) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(site_id) DO UPDATE SET owner_user_id=excluded.owner_user_id,ga4_measurement_id=excluded.ga4_measurement_id,seo_title=excluded.seo_title,seo_description=excluded.seo_description,og_title=excluded.og_title,og_description=excluded.og_description,updated_at=CURRENT_TIMESTAMP"
  ).bind(siteId,user.id,measurementId,fields.seo_title,fields.seo_description,fields.og_title,fields.og_description).run();
  return json({
    ok:true,
    ga4_measurement_id:measurementId,
    seo:fields,
    message:"Owner settings saved. SEO metadata applies to this Nexauren Discover listing only."
  });
}
async function handlePromotionQuote(request,env) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  const user=await requireDiscoverUser(request,env);
  const body=await bodyJson(request);
  await ownedSite(env.DB,user.id,String(body.site_id||""));
  const amount=Number(body.amount_usd);
  if(!Number.isFinite(amount)||Math.round(amount*100)!==amount*100||amount<1||amount>60)fail(422,"invalid_promotion_amount","Choose a promotion amount between $1 and $60.");
  const benefits=calculatePromotionBenefits(Math.round(amount*100));
  return json({quote:benefits});
}
async function handlePromotionCreateOrder(request,env,url) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const user=await requireDiscoverUser(request,env);
  const body=await bodyJson(request);
  const site=await ownedSite(env.DB,user.id,String(body.site_id||""));
  const amount=Number(body.amount_usd);
  if(!Number.isFinite(amount)||Math.round(amount*100)!==amount*100||amount<1||amount>60)fail(422,"invalid_promotion_amount","Choose a promotion amount between $1 and $60.");
  const amountCents=Math.round(amount*100);
  const benefits=calculatePromotionBenefits(amountCents);
  const localId=crypto.randomUUID();
  const paypal=await paypalAccessToken(env);
  await env.DB.prepare(
    "INSERT INTO directory_payment_orders(id,user_id,site_id,amount_cents,currency,status,benefits_json) VALUES(?,?,?,?,'USD','creating',?)"
  ).bind(localId,user.id,site.id,amountCents,JSON.stringify(benefits)).run();
  try{
    const response=await fetch(paypal.base+"/v2/checkout/orders",{
      method:"POST",
      headers:{
        authorization:"Bearer "+paypal.token,
        "content-type":"application/json",
        accept:"application/json",
        "PayPal-Request-Id":localId
      },
      body:JSON.stringify({
        intent:"CAPTURE",
        purchase_units:[{
          reference_id:localId,
          custom_id:site.id,
          description:"Nexauren Discover promotional placement",
          amount:{currency_code:"USD",value:benefits.amount_usd}
        }],
        application_context:{
          brand_name:"Nexauren Discover",
          user_action:"PAY_NOW",
          shipping_preference:"NO_SHIPPING",
          return_url:new URL("/owners?paypal=return",url.origin).toString(),
          cancel_url:new URL("/owners?paypal=cancel",url.origin).toString()
        }
      })
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.id)throw new Error("PayPal could not create the order.");
    const approve=(data.links||[]).find(link=>link.rel==="approve"||link.rel==="payer-action")?.href;
    if(!approve)throw new Error("PayPal did not return an approval URL.");
    await env.DB.prepare("UPDATE directory_payment_orders SET paypal_order_id=?,status='created',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(data.id,localId).run();
    return json({ok:true,order_id:data.id,approve_url:approve,quote:benefits});
  }catch(error){
    await env.DB.prepare("UPDATE directory_payment_orders SET status='failed',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(localId).run();
    fail(502,"paypal_order_failed",error.message||"PayPal order creation failed.");
  }
}
async function handlePromotionCapture(request,env) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405);
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const user=await requireDiscoverUser(request,env);
  const body=await bodyJson(request);
  const orderId=String(body.order_id||"").slice(0,128);
  if(!orderId)fail(422,"paypal_order_required","The PayPal order ID is missing.");
  const order=await env.DB.prepare("SELECT * FROM directory_payment_orders WHERE paypal_order_id=? AND user_id=? LIMIT 1").bind(orderId,user.id).first();
  if(!order)fail(404,"paypal_order_not_found","This PayPal order is not associated with your account.");
  if(order.status==="captured"){
    const promotion=await env.DB.prepare("SELECT id,badge,placement,duration_days,included_articles,articles_used,ends_at FROM directory_promotions WHERE payment_order_id=? LIMIT 1").bind(order.id).first();
    const slots=promotion?await env.DB.prepare("SELECT id,slot_number,status,article_id FROM directory_promotion_article_slots WHERE promotion_id=? ORDER BY slot_number").bind(promotion.id).all():{results:[]};
    return json({ok:true,already_captured:true,promotion,article_slots:slots.results||[]});
  }
  if(order.status!=="created")fail(409,"paypal_order_not_ready","This PayPal order is not ready to capture.");
  const paypal=await paypalAccessToken(env);
  const response=await fetch(paypal.base+"/v2/checkout/orders/"+encodeURIComponent(orderId)+"/capture",{
    method:"POST",
    headers:{
      authorization:"Bearer "+paypal.token,
      "content-type":"application/json",
      accept:"application/json",
      "PayPal-Request-Id":"capture-"+order.id
    },
    body:"{}"
  });
  const data=await response.json().catch(()=>({}));
  const capture=data.purchase_units?.[0]?.payments?.captures?.[0];
  const capturedCents=Math.round(Number(capture?.amount?.value)*100);
  if(!response.ok||data.status!=="COMPLETED"||capture?.status!=="COMPLETED"||capturedCents!==Number(order.amount_cents)||capture?.amount?.currency_code!==order.currency){
    await env.DB.prepare("UPDATE directory_payment_orders SET status='review',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(order.id).run();
    fail(502,"paypal_capture_not_verified","PayPal did not confirm the exact expected amount. The promotion was not activated.");
  }
  const benefits=JSON.parse(order.benefits_json||"{}");
  const start=new Date();
  const durationDays=Math.max(1,Math.min(60,Number(benefits.duration_days)||1));
  const end=new Date(start.getTime()+durationDays*86400000);
  const includedArticles=Math.max(0,Math.min(5,Number(benefits.included_articles)||0));
  const promotionId=crypto.randomUUID();
  const statements=[
    env.DB.prepare(
      "INSERT INTO directory_promotions(id,site_id,user_id,payment_order_id,amount_cents,badge,placement,duration_days,status,starts_at,ends_at,included_articles,articles_used) VALUES(?,?,?,?,?,?,?,?, 'active',?,?,?,0)"
    ).bind(promotionId,order.site_id,user.id,order.id,order.amount_cents,benefits.badge||"",benefits.placement||"category",durationDays,start.toISOString(),end.toISOString(),includedArticles),
    env.DB.prepare("UPDATE directory_payment_orders SET status='captured',captured_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='created'").bind(order.id)
  ];
  for(let slot=1;slot<=includedArticles;slot++){
    statements.push(env.DB.prepare(
      "INSERT INTO directory_promotion_article_slots(id,promotion_id,site_id,user_id,slot_number,status) VALUES(?,?,?,?,?,'available')"
    ).bind(crypto.randomUUID(),promotionId,order.site_id,user.id,slot));
  }
  try{
    await env.DB.batch(statements);
  }catch(error){
    const existing=await env.DB.prepare("SELECT id,badge,placement,duration_days,included_articles,articles_used,ends_at FROM directory_promotions WHERE payment_order_id=? LIMIT 1").bind(order.id).first();
    if(existing){
      const slots=await env.DB.prepare("SELECT id,slot_number,status,article_id FROM directory_promotion_article_slots WHERE promotion_id=? ORDER BY slot_number").bind(existing.id).all();
      return json({ok:true,already_captured:true,promotion:existing,article_slots:slots.results||[]});
    }
    fail(502,"promotion_activation_failed","PayPal confirmed payment, but Discover could not finish activating the campaign. The transaction has been retained for review.");
  }
  const articleSlots=await env.DB.prepare("SELECT id,slot_number,status,article_id FROM directory_promotion_article_slots WHERE promotion_id=? ORDER BY slot_number").bind(promotionId).all();
  return json({ok:true,promotion:{id:promotionId,badge:benefits.badge||"",placement:benefits.placement,duration_days:durationDays,included_articles:includedArticles,articles_used:0,ends_at:end.toISOString()},article_slots:articleSlots.results||[]});
}
export async function handleDirectoryOwnerApi(request,env,url) {
  const path=url.pathname;
  try{
    if(path==="/api/v2/directory/analytics/event")return await handleAnalyticsEvent(request,env);
    if(path==="/api/v2/directory/owner/claims")return await handleClaimCreate(request,env);
    if(path==="/api/v2/directory/owner/claims/verify")return await handleClaimVerify(request,env);
    if(path==="/api/v2/directory/owner/sites")return await handleOwnerSites(request,env);
    if(path==="/api/v2/directory/owner/analytics")return await handleOwnerAnalytics(request,env,url);
    if(path==="/api/v2/directory/owner/listing-edits")return await handleOwnerListingEdits(request,env,url);
    if(path==="/api/v2/directory/owner/settings")return await handleOwnerSettings(request,env);
    if(path==="/api/v2/directory/owner/promotions")return await handleOwnerPromotions(request,env,url);
    if(path==="/api/v2/directory/owner/promotions/quote")return await handlePromotionQuote(request,env);
    if(path==="/api/v2/directory/owner/promotions/create-order")return await handlePromotionCreateOrder(request,env,url);
    if(path==="/api/v2/directory/owner/promotions/capture")return await handlePromotionCapture(request,env);
    return null;
  }catch(error){
    return json({error:error.message||"request_failed",message:error.publicMessage||error.message||"The request could not be completed."},error.status||500);
  }
}
