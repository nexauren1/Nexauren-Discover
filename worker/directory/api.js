import { requireDiscoverUser } from "../discover/auth.js";
import { handleDirectoryOwnerApi, recordDirectorySiteEvent } from "./owners.js";
import { normalizeWebsiteUrl, validateDirectorySubmission, detectTextLanguage } from "./validation.js";
import { prepareEnglishListingMetadata } from "./translation.js";
import { captureAndStoreWebsiteScreenshot } from "./screenshot.js";
import { listAdminListingEdits, reviewDirectoryListingEdit } from "./listing-edits.js";
import { createEditorialArticle, listEditorialArticles, updateEditorialArticle } from "./editorial.js";

function siteOrigin(env,url) { try { return new URL(env.DIRECTORY_CANONICAL_ORIGIN || url.origin).origin; } catch { return url.origin; } }
const CATEGORIES = [
  ["tools-software","Productivity & Utilities","Productivity tools, practical utilities and software that make everyday work simpler."],
  ["ai-technology","AI & Developer Tools","Artificial intelligence products, developer software, APIs and technical resources."],
  ["websites-platforms","Websites & Platforms","Useful websites, online platforms and independent digital destinations."],
  ["apps-games","Mobile Apps","Android, iOS and cross-platform applications that solve practical problems."],
  ["business-services","Business & Finance","Business software, finance tools, professional services and operational resources."],
  ["education-resources","Education & Learning","Learning platforms, courses, study tools and educational resources."],
  ["design-creativity","Design & Creative","Design software, visual tools, creative platforms and resources for makers."],
  ["marketing-seo","Marketing & SEO","Marketing platforms, SEO tools, analytics and audience growth resources."],
  ["security-privacy","Security & Privacy","Privacy, account security, encryption and digital safety tools."],
  ["lifestyle","Lifestyle","Useful digital products for personal organization, everyday life and hobbies."],
  ["music-audio","Music & Audio","Music production, audio editing, sound libraries and listening tools."],
  ["other","Other Projects","Useful independent projects that do not fit another category yet."]
];
const CATEGORY_MAP = new Map(CATEGORIES.map(([slug,name,description]) => [slug,{slug,name,description}]));
const DIRECTORY_LAUNCH_MINIMUM = 1;


function json(data,status=200,headers={}) {
  return new Response(JSON.stringify(data),{
    status,
    headers:{
      "content-type":"application/json; charset=utf-8",
      "cache-control":"no-store",
      "x-content-type-options":"nosniff",
      ...headers
    }
  });
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
function shortHost(value) {
  try { return new URL(value).hostname.replace(/^www\./,""); } catch { return ""; }
}
function isPublicWebsiteUrl(value) {
  try {
    const url=new URL(value);
    const host=url.hostname.toLowerCase();
    if(url.protocol!=="https:"||url.username||url.password) return false;
    if(host==="localhost"||host.endsWith(".localhost")||host.endsWith(".local")||host.endsWith(".internal")) return false;
    if(host.includes(":")||/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return false;
    return true;
  } catch { return false; }
}
function decodeHtml(value) {
  return String(value||"").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">");
}
function htmlAttributes(tag) {
  const attrs={};
  for(const match of String(tag).matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[match[1].toLowerCase()]=decodeHtml(match[2]??match[3]??match[4]??"");
  return attrs;
}
function metaValue(html,key,attribute=null) {
  const target=String(key).toLowerCase();
  for(const match of String(html).matchAll(/<meta\b[^>]*>/gi)){
    const attrs=htmlAttributes(match[0]),value=String(attribute?attrs[attribute]:(attrs.property||attrs.name||attrs.itemprop)||"").toLowerCase();
    if(value===target&&attrs.content)return attrs.content;
  }
  return "";
}
function linkValue(html,rels) {
  const accepted=new Set(rels.map(value=>value.toLowerCase()));
  for(const match of String(html).matchAll(/<link\b[^>]*>/gi)){
    const attrs=htmlAttributes(match[0]),rel=String(attrs.rel||"").toLowerCase().split(/\s+/);
    if(rel.some(value=>accepted.has(value))&&attrs.href)return attrs.href;
  }
  return "";
}
function resolveExternalUrl(value,base) {
  try{const url=new URL(String(value||""),base);return url.protocol==="https:"&&!url.username&&!url.password?url.toString():null;}catch{return null;}
}
async function readLimitedText(response,maxBytes=900000) {
  if(!response.body)return "";
  const reader=response.body.getReader(),chunks=[];let total=0;
  try{while(total<maxBytes){const {done,value}=await reader.read();if(done)break;const part=value.subarray(0,Math.max(0,maxBytes-total));chunks.push(part);total+=part.byteLength;if(part.byteLength<value.byteLength||total>=maxBytes){await reader.cancel();break;}}}
  finally{try{reader.releaseLock();}catch{}}
  const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return new TextDecoder("utf-8").decode(bytes);
}
function firstContentImage(html,base) {
  for(const match of String(html).matchAll(/<img\b[^>]*>/gi)){
    const attrs=htmlAttributes(match[0]),raw=attrs.src||attrs["data-src"]||attrs["data-lazy-src"]||"";
    const candidate=resolveExternalUrl(raw,base);if(!candidate)continue;
    const lower=candidate.toLowerCase();if(/(logo|avatar|favicon|sprite|icon|pixel|tracking)/.test(lower)||/\.svg(?:\?|$)/.test(lower))continue;
    const width=Number(attrs.width||0);if(width>0&&width<180)continue;return candidate;
  }
  return null;
}
async function verifyImageUrl(value,base) {
  const candidate=resolveExternalUrl(value,base);
  if(!candidate||!isPublicWebsiteUrl(candidate))return null;
  const headers={accept:"image/avif,image/webp,image/apng,image/svg+xml,image/*;q=0.9"};
  for(const method of ["HEAD","GET"]){
    try{
      const response=await fetch(candidate,{method,redirect:"follow",headers:method==="GET"?{...headers,range:"bytes=0-0"}:headers});
      const contentType=(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
      const finalUrl=response.url||candidate;
      if(method==="GET")try{await response.body?.cancel();}catch{}
      if(response.ok&&contentType.startsWith("image/")&&isPublicWebsiteUrl(finalUrl))return finalUrl;
      if(method==="GET")return null;
    }catch{
      if(method==="GET")return null;
    }
  }
  return null;
}
function nameFromUrl(value){
  try{return new URL(value).hostname.replace(/^www\\./,"").replace(/[^a-z0-9.-]+/gi,"-").slice(0,80)||"website";}
  catch{return "website";}
}
async function fetchWebsiteMetadata(websiteUrl) {
  let target=new URL(websiteUrl);
  for(let redirects=0;redirects<=3;redirects++){
    if(!isPublicWebsiteUrl(target.toString()))return {};
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);let response;
    try{
      response=await fetch(target.toString(),{method:"GET",redirect:"manual",signal:controller.signal,headers:{accept:"text/html,application/xhtml+xml;q=0.9","user-agent":"NexaurenDiscoverBot/2.0 (+https://discover.nexaurenstory.com/about)"}});
    }catch{return {};}finally{clearTimeout(timer);}
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get("location");if(!location||redirects===3)return {};
      const next=resolveExternalUrl(location,target);if(!next||!isPublicWebsiteUrl(next))return {};
      target=new URL(next);continue;
    }
    if(!response.ok||!(response.headers.get("content-type")||"").toLowerCase().includes("text/html"))return {};
    const html=await readLimitedText(response);
    const rawTitle=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"").replace(/<[^>]+>/g," ");
    const title=decodeHtml(rawTitle).replace(/\s+/g," ").trim().slice(0,160)||metaValue(html,"og:title");
    const h1Match=html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
    const h1=decodeHtml(String(h1Match?.[1]||"").replace(/<[^>]+>/g," ")).replace(/\s+/g," ").trim().slice(0,180);
    let heroParagraph="";
    if(h1Match?.index!=null){
      const afterHeading=html.slice(h1Match.index+h1Match[0].length);
      const paragraph=afterHeading.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
      heroParagraph=decodeHtml(String(paragraph?.[1]||"").replace(/<[^>]+>/g," ")).replace(/\s+/g," ").trim().slice(0,600);
    }
    const metaDescription=(metaValue(html,"description","name")||metaValue(html,"og:description")||metaValue(html,"twitter:description","name")).replace(/\s+/g," ").trim().slice(0,600);
    const contentRoot=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||html;
    const cleanContent=contentRoot.replace(/<(script|style|noscript|svg|nav|footer|header)\b[\s\S]*?<\/\1>/gi," ");
    const bodyText=decodeHtml(cleanContent.replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ")).replace(/\s+/g," ").trim().slice(0,2400);
    const declaredLanguage=(html.match(/<html\b[^>]*\blang\s*=\s*['"]([^'"]+)['"]/i)?.[1]||
      response.headers.get("content-language")||metaValue(html,"og:locale")||"").toLowerCase().slice(0,12).replace("_","-");
    const textLanguage=detectTextLanguage([title,h1,heroParagraph,metaDescription,bodyText].join(" "));
    const language=textLanguage!=="unknown"?textLanguage:(declaredLanguage||"unknown");
    const rawImage=metaValue(html,"og:image")||metaValue(html,"twitter:image","name")||firstContentImage(html,target);
    const image=await verifyImageUrl(rawImage,target);
    const rawFavicon=linkValue(html,["icon","shortcut icon","apple-touch-icon","mask-icon"])||iconUrl(target.toString());
    const favicon=await verifyImageUrl(rawFavicon,target);
    const tags=metaValue(html,"keywords","name").split(",").map(value=>value.trim()).filter(Boolean).slice(0,5);
    const canonical=resolveExternalUrl(linkValue(html,["canonical"]),target);
    const features=[...cleanContent.matchAll(/<(?:h2|h3)\b[^>]*>([\s\S]*?)<\/(?:h2|h3)>/gi)]
      .map(match=>decodeHtml(match[1].replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()))
      .filter(value=>value.length>8&&value.length<120).slice(0,5);
    const shortDescription=heroParagraph.length>=40?heroParagraph:(metaDescription||bodyText.slice(0,600));
    return {
      title:h1||title,
      page_title:title,
      tagline:heroParagraph.slice(0,100),
      description:metaDescription||shortDescription,
      short_description:shortDescription,
      long_description:bodyText.slice(0,2400),
      image_url:image,favicon_url:favicon,gallery_urls:image?[image]:[],tags,features,
      language_code:language,declared_language:declaredLanguage||null,canonical_url:canonical,source_url:target.toString()
    };
  }
  return {};
}
async function sendDirectoryEmail(env,{to,subject,text,html,idempotencyKey}) {
  if(!env.RESEND_API_KEY)return "not_configured";
  const from=env.DIRECTORY_FROM_EMAIL||"Nexauren Discover <discover@mail.nexaurenstory.com>";
  try {
    const response=await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{
        "authorization":"Bearer "+env.RESEND_API_KEY,
        "content-type":"application/json",
        ...(idempotencyKey?{"Idempotency-Key":idempotencyKey}:{})
      },
      body:JSON.stringify({from,to:[to],...(env.DIRECTORY_REPLY_TO_EMAIL?{reply_to:[env.DIRECTORY_REPLY_TO_EMAIL]}:{}),subject,text,html})
    });
    const result=await response.json().catch(()=>null);
    return response.ok&&typeof result?.id==="string"?"accepted":"failed";
  } catch { return "failed"; }
}

function iconUrl(websiteUrl) { try{return new URL("/favicon.ico",websiteUrl).toString();}catch{return "";} }
function jsonArray(value) { try{const parsed=JSON.parse(value||"[]");return Array.isArray(parsed)?parsed:[];}catch{return [];} }
function pricingLabel(value) { return ({free:"Gratuito",freemium:"Freemium",paid:"Pago","open-source":"Código aberto",unknown:"Preço não informado"})[value]||"Preço não informado"; }
function promotionBadgeMarkup(value) {
  const badge=String(value||"").toLowerCase();
  if(!["blue","gold","diamond"].includes(badge))return "";
  const labels={blue:"Blue · Sponsored",gold:"Gold · Sponsored",diamond:"Diamond · Sponsored"};
  const symbols={blue:"✦",gold:"✧",diamond:"◇"};
  return '<span class="promo-badge promo-badge--'+badge+'" aria-label="'+labels[badge]+'"><span class="promo-badge-symbol" aria-hidden="true">'+symbols[badge]+'</span>'+labels[badge]+'</span>';
}
function card(site) {
  const name=escapeHtml(site.website_name),tagline=escapeHtml(site.tagline||""),description=escapeHtml(site.short_description||site.description||"");
  const category=escapeHtml(CATEGORY_MAP.get(site.category_slug)?.name||"Independent product");
  const host=escapeHtml(shortHost(site.website_url)),slug=encodeURIComponent(site.slug);
  const icon=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
  const gallery=jsonArray(site.gallery_json),coverUrl=site.image_url||gallery[0]||"";
  const cover=coverUrl
    ?'<div class="site-card-cover-frame"><img class="site-card-cover" src="'+escapeHtml(coverUrl)+'" alt="'+name+' product image" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="site-card-cover-empty" hidden><span class="site-card-fallback-logo">'+icon+'</span><small>Product preview unavailable</small></div></div>'
    :'<div class="site-card-cover site-card-cover-empty"><span class="site-card-fallback-logo">'+icon+'</span><small>Product preview</small></div>';
  const tags=jsonArray(site.tags_json).slice(0,3).map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("");
  const badge=String(site.promotion_badge||"").toLowerCase();
  const cardClass=["blue","gold","diamond"].includes(badge)?" site-card--"+badge:"";
  return '<article class="site-card'+cardClass+'" data-site-id="'+escapeHtml(site.id)+'">'+cover+'<div class="site-card-content"><div class="site-card-top"><div class="site-icon">'+icon+'<span>'+escapeHtml((site.website_name||"N").slice(0,1).toUpperCase())+'</span></div><span class="category-pill">'+category+'</span></div>'+promotionBadgeMarkup(badge)+'<h3><a href="/website/'+slug+'">'+name+'</a></h3>'+(tagline?'<p class="site-tagline">'+tagline+'</p>':"")+'<p class="site-host">'+host+'</p><p class="site-description">'+description+'</p><div class="site-card-tags">'+tags+'</div><div class="site-card-bottom"><span class="pricing-pill">'+pricingLabel(site.pricing_model)+'</span><a class="text-link" href="/website/'+slug+'">View product ↗</a></div></div></article>';
}
function categoryCard(category,count=0) {
  return '<a class="category-card" href="/category/'+encodeURIComponent(category.slug)+'"><span class="category-symbol">'+escapeHtml(String(category.name||"").slice(0,1))+'</span><span class="category-name">'+escapeHtml(category.name)+'</span><span class="category-count">'+Number(count)+' '+(Number(count)===1?"projeto":"projetos")+'</span><span class="category-arrow" aria-hidden="true">↗</span></a>';
}

async function getCategories(db) {
  try {
    const result=await db.prepare("SELECT slug,name,description FROM directory_categories WHERE is_active=1 ORDER BY sort_order,name").all();
    if(Array.isArray(result.results)&&result.results.length) return result.results;
  } catch {}
  return CATEGORIES.map(([slug,name,description])=>({slug,name,description}));
}
async function getSites(db,{query="",category="",limit=12,offset=0,sort="default",featuredOnly=false,promotionMin=0}={}) {
  const where=["status='published'"],values=[];
  if(category){where.push("category_slug=?");values.push(category);}
  if(query){where.push("(website_name LIKE ? OR tagline LIKE ? OR short_description LIKE ? OR long_description LIKE ? OR description LIKE ? OR tags_json LIKE ? OR website_url LIKE ?)");const term="%"+query.replace(/[\\%_]/g,"")+"%";values.push(term,term,term,term,term,term,term);}
  if(featuredOnly||Number(promotionMin)>0){
    where.push("EXISTS (SELECT 1 FROM directory_promotions active_promo WHERE active_promo.site_id=directory_sites.id AND active_promo.status='active' AND datetime(active_promo.ends_at)>datetime('now')"+(Number(promotionMin)>0?" AND active_promo.amount_cents>=?":"")+")");
    if(Number(promotionMin)>0)values.push(Math.round(Number(promotionMin)));
  }
  const clause=where.join(" AND ");
  const totalRow=await db.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE "+clause).bind(...values).first();
  const defaultOrder=`CASE WHEN EXISTS(
      SELECT 1 FROM directory_promotions active_promo
      WHERE active_promo.site_id=directory_sites.id
        AND active_promo.status='active'
        AND datetime(active_promo.ends_at)>datetime('now')
    ) THEN 0 ELSE 1 END ASC,
    COALESCE((
      SELECT active_promo.amount_cents FROM directory_promotions active_promo
      WHERE active_promo.site_id=directory_sites.id
        AND active_promo.status='active'
        AND datetime(active_promo.ends_at)>datetime('now')
      ORDER BY active_promo.amount_cents DESC,active_promo.ends_at DESC LIMIT 1
    ),0) DESC,
    published_at DESC`;
  const orderBy=sort==="newest"?"published_at DESC,website_name ASC":defaultOrder;
  const result=await db.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at,(SELECT p.badge FROM directory_promotions p WHERE p.site_id=directory_sites.id AND p.status='active' AND datetime(p.ends_at)>datetime('now') ORDER BY p.amount_cents DESC,p.ends_at DESC LIMIT 1) AS promotion_badge FROM directory_sites WHERE "+clause+" ORDER BY "+orderBy+" LIMIT ? OFFSET ?").bind(...values,limit,offset).all();
  return {items:Array.isArray(result.results)?result.results:[],total:Number(totalRow?.total||0)};
}
async function shell(env,requestUrl) {
  if(!env.ASSETS) return null;
  const assetUrl=new URL("/index.html",requestUrl);
  const response=await env.ASSETS.fetch(new Request(assetUrl,{headers:{accept:"text/html"}}));
  if(!response.ok) return null;
  return response.text();
}
function updateMeta(html,{title,description,ogTitle=title,ogDescription=description,canonical,image,type="website",jsonLd,robots="index,follow"}) {
  const set=(source,pattern,replacement,close="</head>") => pattern.test(source)?source.replace(pattern,replacement):source.replace(close,replacement+"\n"+close);
  const tag=(name,value)=>'<meta name="'+name+'" content="'+escapeHtml(value)+'">';
  const property=(name,value)=>'<meta property="'+name+'" content="'+escapeHtml(value)+'">';
  html=html.replace(/<title>[\s\S]*?<\/title>/i,"<title>"+escapeHtml(title)+"</title>");
  html=set(html,/<meta\s+name=["']description["'][^>]*>/i,tag("description",description));
  html=set(html,/<meta\s+name=["']robots["'][^>]*>/i,tag("robots",robots));
  html=set(html,/<link\s+rel=["']canonical["'][^>]*>/i,'<link rel="canonical" href="'+escapeHtml(canonical)+'">');
  html=set(html,/<meta\s+property=["']og:title["'][^>]*>/i,property("og:title",ogTitle||title));
  html=set(html,/<meta\s+property=["']og:description["'][^>]*>/i,property("og:description",ogDescription||description));
  html=set(html,/<meta\s+property=["']og:url["'][^>]*>/i,property("og:url",canonical));
  html=set(html,/<meta\s+property=["']og:type["'][^>]*>/i,property("og:type",type));
  html=set(html,/<meta\s+name=["']twitter:title["'][^>]*>/i,tag("twitter:title",ogTitle||title));
  html=set(html,/<meta\s+name=["']twitter:description["'][^>]*>/i,tag("twitter:description",ogDescription||description));
  if(image) {
    html=set(html,/<meta\s+property=["']og:image["'][^>]*>/i,property("og:image",image));
    html=set(html,/<meta\s+name=["']twitter:image["'][^>]*>/i,tag("twitter:image",image));
    html=set(html,/<meta\s+property=["']og:image:alt["'][^>]*>/i,property("og:image:alt",title));
    html=set(html,/<meta\s+name=["']twitter:image:alt["'][^>]*>/i,tag("twitter:image:alt",title));
    let imageType="image/jpeg";
    try {
      const pathname=new URL(image).pathname.toLowerCase();
      if(pathname.endsWith(".svg")) imageType="image/svg+xml";
      else if(pathname.endsWith(".webp")) imageType="image/webp";
      else if(pathname.endsWith(".png")) imageType="image/png";
      else if(pathname.endsWith(".gif")) imageType="image/gif";
    } catch {}
    html=set(html,/<meta\s+property=["']og:image:type["'][^>]*>/i,property("og:image:type",imageType));
  }
  if(jsonLd) html=html.replace("</head>",'<script type="application/ld+json">'+JSON.stringify(jsonLd).replace(/</g,"\\u003c")+'</script>\n</head>');
  return html;
}
async function htmlResponse(env,url,{title,description,ogTitle,ogDescription,content,canonical,robots,jsonLd,image}={}) {
  const origin=siteOrigin(env,url);
  const source=await shell(env,url);
  if(!source) return new Response("Directory site assets are unavailable.",{status:503});
  const robotsValue=robots==="noindex,nofollow"?robots:(env.DIRECTORY_ROBOTS||robots||"index,follow");
  const html=updateMeta(source,{
    title:title||"Nexauren Discover",
    description:description||"Discover useful websites and independent projects.",
    ogTitle:ogTitle||title,
    ogDescription:ogDescription||description,
    canonical:canonical||origin+url.pathname,
    robots:robotsValue,
    jsonLd,image
  }).replace("<!--APP_CONTENT-->",content||"");
  return new Response(html,{
    status:200,
    headers:{
      "content-type":"text/html; charset=utf-8",
      "cache-control":url.pathname==="/admin"||url.pathname.startsWith("/review/")?"no-store":"public, max-age=60, s-maxage=300, stale-while-revalidate=900",
      "x-content-type-options":"nosniff",
      "referrer-policy":"strict-origin-when-cross-origin",
      "x-robots-tag":robotsValue
    }
  });
}
function renderEditorialBody(markdown) {
  const blocks=String(markdown||"").replace(/\r\n?/g,"\n").split(/\n\s*\n/).map(value=>value.trim()).filter(Boolean);
  return blocks.map(block=>{
    const lines=block.split("\n");
    if(lines.every(line=>/^\s*[-*]\s+/.test(line))){
      return "<ul>"+lines.map(line=>"<li>"+escapeHtml(line.replace(/^\s*[-*]\s+/,""))+"</li>").join("")+"</ul>";
    }
    if(lines.length===1&&/^###\s+/.test(lines[0]))return "<h3>"+escapeHtml(lines[0].replace(/^###\s+/,""))+"</h3>";
    if(lines.length===1&&/^##\s+/.test(lines[0]))return "<h2>"+escapeHtml(lines[0].replace(/^##\s+/,""))+"</h2>";
    if(lines.length===1&&/^#\s+/.test(lines[0]))return "<h2>"+escapeHtml(lines[0].replace(/^#\s+/,""))+"</h2>";
    return "<p>"+lines.map(line=>escapeHtml(line)).join("<br>")+"</p>";
  }).join("");
}
function pageIntro(eyebrow,title,description) {
  return '<section class="page-intro"><p class="eyebrow">'+escapeHtml(eyebrow)+'</p><h1>'+title+'</h1><p>'+escapeHtml(description)+'</p></section>';
}
function siteGrid(items,emptyTitle="The directory is just getting started",emptyText="Discover useful independent products and websites.") {
  return items.length
    ? '<div class="site-grid">'+items.map(card).join("")+'</div>'
    : '<div class="empty-state"><div class="empty-icon">✳</div><h2>'+escapeHtml(emptyTitle)+'</h2><p>'+escapeHtml(emptyText)+'</p><a class="button button-primary" href="/submit">Submit a website</a></div>';
}
async function adminUser(request,env) {
  const user=await requireDiscoverUser(request,env);
  const membership=await env.DB.prepare("SELECT role FROM admin_memberships WHERE user_id=? AND is_active=1 LIMIT 1").bind(user.id).first();
  if(!membership || !["owner","administrator"].includes(membership.role)) {
    const error=new Error("admin_access_required");error.status=403;throw error;
  }
  return user;
}
function makeSlug(name,id) {
  const base=String(name||"website").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,48).replace(/-+$/g,"")||"website";
  return base+"-"+String(id).replace(/-/g,"").slice(0,6).toLowerCase();
}
function originAllowed(request) {
  const origin=request.headers.get("origin");
  if(!origin) return true;
  try { return new URL(origin).origin===new URL(request.url).origin; } catch { return false; }
}

async function sha256Hex(value) {
  const bytes=new TextEncoder().encode(String(value));
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
}
function guessCategory(metadata) {
  const text=(String(metadata?.title||"")+" "+String(metadata?.tagline||"")+" "+String(metadata?.short_description||"")+" "+String(metadata?.description||"")+" "+(metadata?.tags||[]).join(" ")).toLowerCase();
  if(/\b(ai|artificial intelligence|machine learning|llm|developer|api|code|programming|cloud|data science)\b/.test(text))return "ai-technology";
  if(/\b(invoice|accounting|business|finance|crm|sales|marketing|commerce|ecommerce|booking|hr|payroll|operations)\b/.test(text))return "business-services";
  if(/\b(course|learning|education|school|university|lesson|training|tutorial)\b/.test(text))return "education-resources";
  if(/\b(design|creative|illustration|graphic|photo|video|branding|font)\b/.test(text))return "design-creativity";
  if(/\b(game|gaming|mobile app|android app|ios app)\b/.test(text))return "apps-games";
  if(/\b(platform|community|directory|marketplace|website builder|website platform)\b/.test(text))return "websites-platforms";
  return "tools-software";
}
function listingNameFromTitle(value,websiteUrl) {
  const title=String(value||"").trim();
  const first=title.split(/\s[|–—:]\s/)[0].trim();
  return (first.length>=2?first:shortHost(websiteUrl)).slice(0,80);
}
function validOwnerEmail(value) {
  const email=String(value||"").trim().toLowerCase();
  return email.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)?email:null;
}
async function submitWebsite(request,env) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405,{allow:"POST"});
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const length=Number(request.headers.get("content-length")||0);if(length>16000)return json({error:"payload_too_large"},413);
  let input;try{input=await request.json();}catch{return json({error:"invalid_json"},400);}
  const checked=validateDirectorySubmission(input);
  if(!checked.ok)return json({error:"validation_error",field:checked.field||null,message:checked.error},422);
  const value=checked.value;
  try{
    const duplicate=await env.DB.prepare("SELECT id,status FROM directory_submissions WHERE url_key=? LIMIT 1").bind(value.url_key).first();
    const published=await env.DB.prepare("SELECT id FROM directory_sites WHERE url_key=? LIMIT 1").bind(value.url_key).first();
    if(duplicate||published)return json({error:"already_submitted",message:"This website has already been submitted."},409);
    const recent=await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_submissions WHERE lower(contact_email)=? AND submitted_at>=datetime('now','-24 hours')").bind(value.contact_email).first();
    if(Number(recent?.total||0)>=3)return json({error:"submission_limit",message:"You have reached the submission limit. Please try again later."},429);
    const metadata=await fetchWebsiteMetadata(value.website_url);
    if(!metadata||!metadata.source_url)return json({error:"website_unavailable",message:"We could not read this website. Check the URL and try again."},422);
    const id=crypto.randomUUID();
    const shortDescription=value.short_description;
    const submittedTags=JSON.parse(value.tags_json||"[]");
    const tags=JSON.stringify(submittedTags);
    await env.DB.prepare("INSERT INTO directory_submissions (id,website_url,url_key,website_name,category_slug,description,contact_email,status,consent_at,metadata_json,metadata_fetched_at,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,source_type,owner_approval_status,detected_language,features_json) VALUES (?,?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,?,CURRENT_TIMESTAMP,?,?,?,?,?,?,?,?,?,?,?,?,?,'not_sent','en','[]')")
      .bind(id,value.website_url,value.url_key,value.website_name,value.category_slug,shortDescription,value.contact_email,JSON.stringify(metadata),
        value.tagline,shortDescription,value.long_description||"",tags,value.pricing_model,value.platforms_json,
        metadata.favicon_url||iconUrl(value.website_url),metadata.image_url||null,JSON.stringify(metadata.gallery_urls||[]),
        value.github_url,value.documentation_url,value.social_url,"submitter").run();
    const receipt=await sendDirectoryEmail(env,{
      to:value.contact_email,idempotencyKey:"discover-submission-received-"+id,
      subject:"We received your Nexauren Discover submission",
      text:"Hello,\\n\\nThank you for submitting "+value.website_name+" to Nexauren Discover. Your English-language listing is now in our editorial review queue. Your official website may be in another language; the directory listing itself must be in English.\\n\\nWhat happens next:\\n1. Our team checks that the website is accessible and that the listing information is accurate and written in English.\\n2. We review the product name, category, tagline, description, logo and preview image.\\n3. If the listing is ready, we email you a private preview link. Nothing is published until you open that link and approve it.\\n\\nPlease keep this email. If you have questions or need to correct your contact details, reply to this message.\\n\\nNexauren Discover Editorial Team",
      html:"<p>Hello,</p><p>Thank you for submitting <strong>"+escapeHtml(value.website_name)+"</strong> to Nexauren Discover. Your English-language listing is now in our editorial review queue.</p><p>Your official website may be in another language; the directory listing itself must be in English.</p><h3>What happens next?</h3><ol><li>Our team checks that the website is accessible and that the listing information is accurate and written in English.</li><li>We review the product name, category, tagline, description, logo and preview image.</li><li>If the listing is ready, we email you a private preview link. <strong>Nothing is published until you open that link and approve it.</strong></li></ol><p>Please keep this email. Reply to this message if you have questions or need to correct your contact details.</p><p>Best regards,<br>Nexauren Discover Editorial Team</p>"
    });
    await env.DB.prepare("UPDATE directory_submissions SET receipt_email_status=? WHERE id=?").bind(receipt,id).run();
    return json({ok:true,status:"pending",email_status:receipt,message:"Your submission has been received. We will email you after the editorial review."},201);
  }catch(error){
    if(String(error?.message||"").toLowerCase().includes("unique"))return json({error:"already_submitted",message:"This website has already been submitted."},409);
    return json({error:"submission_failed",message:"We could not submit your website right now. Please try again."},500);
  }
}
async function apiRequest(request,env,url) {
  if(!env.DB) return json({error:"database_unavailable"},503);
  const path=url.pathname;
  const ownerResponse=await handleDirectoryOwnerApi(request,env,url);
  if(ownerResponse)return ownerResponse;
  if(path==="/api/v2/directory/health") {
    const count=await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE status='published'").first().catch(()=>null);
    return json({ok:true,service:"nexauren-directory",published_sites:Number(count?.total||0)});
  }
  if(path==="/api/v2/directory/client-config") {
    return json({apiKey:env.FIREBASE_API_KEY||"",authDomain:env.FIREBASE_AUTH_DOMAIN||"",projectId:env.FIREBASE_PROJECT_ID||"",appId:env.FIREBASE_WEB_APP_ID||""});
  }
  if(path==="/api/v2/directory/categories" && request.method==="GET") {
    return json({categories:await getCategories(env.DB)},200, {"cache-control":"public, max-age=300, s-maxage=600"});
  }
  if(path==="/api/v2/directory/sites" && request.method==="GET") {
    const q=(url.searchParams.get("q")||"").trim().slice(0,100);
    const category=(url.searchParams.get("category")||"").trim();
    if(category&&!CATEGORY_MAP.has(category)) return json({error:"invalid_category"},400);
    const page=Math.max(1,Math.min(500,Number(url.searchParams.get("page")||1)||1));
    const limit=Math.max(1,Math.min(24,Number(url.searchParams.get("limit")||12)||12));
    const result=await getSites(env.DB,{query:q,category,limit,offset:(page-1)*limit});
    return json({...result,page,limit},200, {"cache-control":"public, max-age=60, s-maxage=180"});
  }
  const detailMatch=path.match(/^\/api\/v2\/directory\/sites\/([a-z0-9-]+)$/i);
  if(detailMatch&&request.method==="GET"){
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at,updated_at,(SELECT p.badge FROM directory_promotions p WHERE p.site_id=directory_sites.id AND p.status='active' AND datetime(p.ends_at)>datetime('now') ORDER BY p.amount_cents DESC,p.ends_at DESC LIMIT 1) AS promotion_badge FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(detailMatch[1]).first();
    return site?json({site},200,{"cache-control":"public, max-age=60, s-maxage=300"}):json({error:"not_found"},404);
  }
  if(path==="/api/v2/directory/submissions") return submitWebsite(request,env);
  if(path==="/api/v2/directory/admin/listing-edits" && request.method==="GET") {
    try{
      await adminUser(request,env);
      const status=["pending","approved","rejected"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"pending";
      return json({edits:await listAdminListingEdits(env.DB,status)});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  const listingEditReviewMatch=path.match(/^\/api\/v2\/directory\/admin\/listing-edits\/([0-9a-f-]+)\/review$/i);
  if(listingEditReviewMatch&&request.method==="PATCH"){
    try{
      if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
      const user=await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const decision=String(body.decision||"");
      const result=await reviewDirectoryListingEdit(env.DB,listingEditReviewMatch[1],user.id,decision,String(body.note||""));
      if(!result.ok)return json({error:"listing_edit_review_failed",message:result.message},result.status||422);
      return json({ok:true,status:result.status,message:decision==="approved"?"Owner changes approved and published.":"Owner changes rejected."});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/article-slots" && request.method==="GET") {
    try{
      await adminUser(request,env);
      const status=["available","draft","pending_review","published","rejected","cancelled"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"available";
      const result=await env.DB.prepare(
        "SELECT s.id,s.site_id,s.slot_number,s.status,s.promotion_id,site.website_name,site.slug AS listing_slug,p.amount_cents,p.badge,p.ends_at FROM directory_promotion_article_slots s JOIN directory_sites site ON site.id=s.site_id JOIN directory_promotions p ON p.id=s.promotion_id WHERE s.status=? ORDER BY s.created_at ASC LIMIT 100"
      ).bind(status).all();
      return json({slots:result.results||[]});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/article-slots" && request.method==="GET") {
    try{
      await adminUser(request,env);
      const [slots,listings]=await Promise.all([
        env.DB.prepare(
          "SELECT slot.id,slot.site_id,slot.slot_number,slot.status,p.badge,p.amount_cents,p.ends_at,s.website_name,s.slug AS listing_slug FROM directory_promotion_article_slots slot JOIN directory_promotions p ON p.id=slot.promotion_id JOIN directory_sites s ON s.id=slot.site_id WHERE slot.status='available' AND p.status='active' AND datetime(p.ends_at)>datetime('now') AND p.articles_used<p.included_articles ORDER BY p.ends_at ASC,slot.slot_number ASC LIMIT 100"
        ).all(),
        env.DB.prepare("SELECT id,website_name,slug,category_slug FROM directory_sites WHERE status='published' ORDER BY website_name LIMIT 500").all()
      ]);
      return json({slots:slots.results||[],listings:listings.results||[]});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/articles" && request.method==="GET") {
    try{
      await adminUser(request,env);
      const status=["draft","pending_review","published","rejected","archived"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"draft";
      return json({articles:await listEditorialArticles(env.DB,status)});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/articles" && request.method==="POST") {
    try{
      if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
      const user=await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const result=await createEditorialArticle(env.DB,body,user.id);
      if(!result.ok)return json({error:"editorial_article_invalid",message:result.message},result.status||422);
      return json(result,201);
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  const editorialArticleId=path.startsWith("/api/v2/directory/admin/articles/")?path.slice("/api/v2/directory/admin/articles/".length):"";
  if(editorialArticleId&&/^[0-9a-f-]{36}$/i.test(editorialArticleId)&&request.method==="PATCH") {
    try{
      if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
      const user=await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const result=await updateEditorialArticle(env.DB,editorialArticleId,user.id,body);
      if(!result.ok)return json({error:"editorial_article_update_failed",message:result.message},result.status||422);
      return json(result);
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/submissions" && request.method==="GET") {
    try {
      await adminUser(request,env);
      const status=["pending","awaiting_owner","published","rejected"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"pending";
      let result;
      if(status==="awaiting_owner")result=await env.DB.prepare("SELECT * FROM directory_submissions WHERE status='pending' AND owner_approval_status='awaiting_owner' ORDER BY owner_approval_sent_at DESC LIMIT 100").all();
      else if(status==="pending")result=await env.DB.prepare("SELECT * FROM directory_submissions WHERE status='pending' AND owner_approval_status IN ('not_sent','changes_requested') ORDER BY submitted_at DESC LIMIT 100").all();
      else result=await env.DB.prepare("SELECT * FROM directory_submissions WHERE status=? ORDER BY reviewed_at DESC,submitted_at DESC LIMIT 100").bind(status).all();
      return json({submissions:result.results||[]});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/candidates" && request.method==="POST"){
    try{
      await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const normalized=normalizeWebsiteUrl(body.website_url),ownerEmail=validOwnerEmail(body.owner_email);
      if(!normalized)return json({error:"invalid_website_url",message:"Enter a valid HTTPS product website."},422);
      if(!ownerEmail)return json({error:"invalid_owner_email",message:"Enter a valid public founder or product contact email."},422);
      const published=await env.DB.prepare("SELECT id FROM directory_sites WHERE url_key=? AND status='published' LIMIT 1").bind(normalized.key).first();
      if(published)return json({error:"already_published",message:"This product is already published in Nexauren Discover."},409);
      const rawMetadata=await fetchWebsiteMetadata(normalized.url);
      if(!rawMetadata||!rawMetadata.source_url)return json({error:"website_unavailable",message:"We could not read this website. Check the URL and try again."},422);
      const metadata=await prepareEnglishListingMetadata(env.AI,rawMetadata);
      if(!metadata.image_url){
        const screenshotUrl=await captureAndStoreWebsiteScreenshot(env.BROWSER,env,normalized.url,nameFromUrl(normalized.url));
        if(screenshotUrl){
          metadata.image_url=screenshotUrl;
          metadata.gallery_urls=[screenshotUrl,...(metadata.gallery_urls||[])].slice(0,5);
        }
      }
      const name=listingNameFromTitle(metadata.title,normalized.url);
      const description=String(metadata.short_description||metadata.description||"").trim().slice(0,600);
      if(description.length<40||detectTextLanguage(description)!=="en")return json({error:"english_listing_required",message:"We could not prepare a reliable English description from this website. The draft was not saved."},422);
      const category=guessCategory(metadata),tagline=String(metadata.tagline||description.slice(0,100)).slice(0,100);
      const features=JSON.stringify((metadata.features||[]).slice(0,5));
      const existing=await env.DB.prepare("SELECT id,status,owner_approval_status FROM directory_submissions WHERE url_key=? LIMIT 1").bind(normalized.key).first();
      if(existing?.status==="published")return json({error:"already_published",message:"This product has already been approved."},409);
      if(existing?.owner_approval_status==="awaiting_owner")return json({error:"owner_preview_pending",message:"A private preview has already been sent to this product contact."},409);
      let id;
      if(existing){
        id=existing.id;
        await env.DB.prepare("UPDATE directory_submissions SET website_url=?,website_name=?,category_slug=?,description=?,contact_email=?,status='pending',reviewed_at=NULL,reviewed_by=NULL,review_note=NULL,metadata_json=?,metadata_fetched_at=CURRENT_TIMESTAMP,tagline=?,short_description=?,long_description=?,tags_json=?,pricing_model='unknown',platforms_json='[]',favicon_url=?,image_url=?,gallery_json=?,github_url=NULL,documentation_url=NULL,social_url=NULL,source_type='curated',owner_approval_status='not_sent',owner_approval_token_hash=NULL,owner_approval_expires_at=NULL,owner_approval_sent_at=NULL,owner_approved_at=NULL,owner_declined_at=NULL,owner_review_note=NULL,detected_language='en',features_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
          .bind(normalized.url,name,category,description,ownerEmail,JSON.stringify(metadata),tagline,description,metadata.long_description||description,JSON.stringify(metadata.tags||[]),metadata.favicon_url||null,metadata.image_url||null,JSON.stringify(metadata.gallery_urls||[]),features,id).run();
      }else{
        id=crypto.randomUUID();
        await env.DB.prepare("INSERT INTO directory_submissions (id,website_url,url_key,website_name,category_slug,description,contact_email,status,consent_at,metadata_json,metadata_fetched_at,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,source_type,owner_approval_status,detected_language,features_json) VALUES (?,?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,?,CURRENT_TIMESTAMP,?,?,?,?,?,?,?,?,?,'curated','not_sent','en',?)")
          .bind(id,normalized.url,normalized.key,name,category,description,ownerEmail,JSON.stringify(metadata),tagline,description,metadata.long_description||description,JSON.stringify(metadata.tags||[]),"unknown","[]",metadata.favicon_url||null,metadata.image_url||null,JSON.stringify(metadata.gallery_urls||[]),features).run();
      }
      return json({ok:true,id,website_name:name,category_slug:category,source_language:metadata.source_language_code||"en",translated:metadata.translation_model!==null,has_logo:Boolean(metadata.favicon_url),has_image:Boolean(metadata.image_url),message:"The draft is ready in English. Preview the listing before sending it to the owner."},201);
    }catch(error){
      const code=String(error?.message||"");
      if(code==="english_translation_unavailable")return json({error:code,message:"English translation is not available in this staging environment yet. No draft was saved."},503);
      if(code==="source_language_unknown")return json({error:code,message:"We could not identify the website language safely. No draft was saved."},422);
      if(code==="english_translation_failed")return json({error:code,message:"We could not verify the English translation. No draft was saved; please review the source website manually."},422);
      return json({error:code||"candidate_creation_failed",message:"The product draft could not be prepared. Please check the URL and contact email."},500);
    }
  }
    const inviteMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)\/invite$/i);
  if(inviteMatch&&request.method==="POST"){
    try{
      await adminUser(request,env);
      const row=await env.DB.prepare("SELECT * FROM directory_submissions WHERE id=? AND status='pending' LIMIT 1").bind(inviteMatch[1]).first();
      if(!row)return json({error:"submission_not_found"},404);
      if(row.detected_language!=="en")return json({error:"english_only",message:"This listing has not passed the English-language check."},422);
      if(!row.image_url)return json({error:"listing_image_required",message:"A valid product screenshot or Open Graph image is required before the owner preview can be sent."},422);
      if(!row.favicon_url)return json({error:"listing_logo_required",message:"A valid product logo or favicon is required before the owner preview can be sent."},422);
      const token=crypto.randomUUID().replace(/-/g,"")+crypto.randomUUID().replace(/-/g,"");
      const tokenHash=await sha256Hex(token);
      const expiresAt=new Date(Date.now()+7*24*60*60*1000).toISOString();
      await env.DB.prepare("UPDATE directory_submissions SET owner_approval_token_hash=?,owner_approval_expires_at=?,owner_approval_sent_at=CURRENT_TIMESTAMP,owner_approval_status='awaiting_owner',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(tokenHash,expiresAt,row.id).run();
      const previewUrl=siteOrigin(env,new URL(request.url))+"/review/"+token;
      const tags=jsonArray(row.tags_json),features=jsonArray(row.features_json);
      const imageHtml='<p><img src="'+escapeHtml(row.image_url)+'" alt="Product preview" width="560" style="max-width:100%;height:auto;border-radius:12px"></p>';
      const tagsHtml=tags.length?'<p><strong>Topics:</strong> '+escapeHtml(tags.join(", "))+'</p>':"";
      const featuresHtml=features.length?'<h3>Key features</h3><ul>'+features.map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul>':"";
      const emailStatus=await sendDirectoryEmail(env,{
        to:row.contact_email,idempotencyKey:"discover-owner-preview-"+row.id+"-"+tokenHash.slice(0,12),
        subject:"Please review your prepared listing on Nexauren Discover",
        text:"Hello,\\n\\nThe Nexauren Discover editorial team found "+row.website_name+" and prepared a draft listing to help people discover it. We have not published anything.\\n\\nPlease review the private preview: "+previewUrl+"\\n\\nYour draft is written in English. The official website may remain in its original language.\\n\\nYour draft includes:\\nName: "+row.website_name+"\\nTagline: "+row.tagline+"\\nCategory: "+(CATEGORY_MAP.get(row.category_slug)?.name||row.category_slug)+"\\nDescription: "+row.short_description+"\\n\\nWhat to do:\\n1. Open the private preview and check the name, description, category, logo and screenshot.\\n2. Confirm that you own or are authorized to represent this project.\\n3. Select Approve & publish only when everything is accurate. If you do not want the listing, select Decline.\\n\\nThe link is private, expires in 7 days and can be used once. The listing is free. We will never ask for your password or payment details.\\n\\nNeed help? Reply to this email and our editorial team will assist.\\n\\nNexauren Discover Editorial Team",
        html:"<p>Hello,</p><p>The Nexauren Discover editorial team found <strong>"+escapeHtml(row.website_name)+"</strong> and prepared a draft listing to help people discover it. <strong>Nothing has been published.</strong></p>"+imageHtml+"<h3>Your prepared listing</h3><p>The listing is written in English. Your official website may remain in its original language.</p><p><strong>Name:</strong> "+escapeHtml(row.website_name)+"<br><strong>Tagline:</strong> "+escapeHtml(row.tagline||"Not detected")+"<br><strong>Category:</strong> "+escapeHtml(CATEGORY_MAP.get(row.category_slug)?.name||row.category_slug)+"</p><p>"+escapeHtml(row.short_description)+"</p>"+tagsHtml+featuresHtml+"<p><a href='"+escapeHtml(previewUrl)+"' style='display:inline-block;padding:13px 20px;border-radius:8px;background:#6957e8;color:#fff;text-decoration:none;font-weight:700'>Review your private listing</a></p><h3>What to do</h3><ol><li>Open the private preview and check the name, description, category, logo and screenshot.</li><li>Confirm that you own or are authorized to represent this project.</li><li>Select <strong>Approve &amp; publish</strong> only when everything is accurate. Otherwise, select Decline.</li></ol><p>This private link expires in 7 days and can be used once. The listing is free. We will never ask for your password or payment details.</p><p>Need help? Reply to this email and our editorial team will assist.</p><p>Best regards,<br>Nexauren Discover Editorial Team</p>"
      });
      if(emailStatus!=="accepted"){
        await env.DB.prepare("UPDATE directory_submissions SET owner_approval_status='not_sent',owner_approval_token_hash=NULL,owner_approval_expires_at=NULL WHERE id=?").bind(row.id).run();
        return json({error:"email_not_accepted",message:"The private preview could not be emailed. No active approval link was created."},502);
      }
      return json({ok:true,email_status:emailStatus,expires_at:expiresAt,message:"Resend accepted the private preview email for delivery. The owner must approve before the listing becomes public."});
    }catch(error){return json({error:error.message||"owner_invite_failed"},error.status||500);}
  }
  const ownerReviewMatch=path.match(/^\/api\/v2\/directory\/owner-review\/([a-f0-9]+)(?:\/(approve|decline))?$/i);
  if(ownerReviewMatch&&request.method==="GET"){
    const tokenHash=await sha256Hex(ownerReviewMatch[1]);
    const row=await env.DB.prepare("SELECT id,website_url,website_name,category_slug,tagline,short_description,long_description,tags_json,features_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,owner_approval_expires_at FROM directory_submissions WHERE owner_approval_token_hash=? AND owner_approval_status='awaiting_owner' AND status='pending' AND datetime(owner_approval_expires_at)>datetime('now') LIMIT 1").bind(tokenHash).first();
    if(!row)return json({error:"preview_link_invalid_or_expired",message:"This private preview link is invalid, expired or has already been used."},404);
    return json({listing:row});
  }
  if(ownerReviewMatch&&request.method==="POST"&&ownerReviewMatch[2]){
    const tokenHash=await sha256Hex(ownerReviewMatch[1]);
    const row=await env.DB.prepare("SELECT * FROM directory_submissions WHERE owner_approval_token_hash=? AND owner_approval_status='awaiting_owner' AND status='pending' AND datetime(owner_approval_expires_at)>datetime('now') LIMIT 1").bind(tokenHash).first();
    if(!row)return json({error:"preview_link_invalid_or_expired",message:"This private preview link is invalid, expired or has already been used."},404);
    if(ownerReviewMatch[2]==="decline"){
      const body=await request.json().catch(()=>({}));
      const note=String(body.note||"").trim().slice(0,500);
      await env.DB.prepare("UPDATE directory_submissions SET status='rejected',owner_approval_status='declined',owner_declined_at=CURRENT_TIMESTAMP,owner_review_note=?,owner_approval_token_hash=NULL,owner_approval_expires_at=NULL,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(note,row.id).run();
      await sendDirectoryEmail(env,{to:row.contact_email,idempotencyKey:"discover-owner-declined-"+row.id,subject:"We recorded your Nexauren Discover decision",text:"Hello,\\n\\nWe recorded your decision not to publish "+row.website_name+" on Nexauren Discover. No public listing was created.\\n\\nIf you clicked this by mistake or need help, reply to this email.\\n\\nNexauren Discover Editorial Team",html:"<p>Hello,</p><p>We recorded your decision not to publish <strong>"+escapeHtml(row.website_name)+"</strong> on Nexauren Discover. No public listing was created.</p><p>If you clicked this by mistake or need help, reply to this email.</p><p>Best regards,<br>Nexauren Discover Editorial Team</p>"});
      return json({ok:true,message:"Your decision has been recorded. No public listing was created."});
    }
    const id=crypto.randomUUID(),slug=makeSlug(row.website_name,id);
    const metadata=(()=>{try{return JSON.parse(row.metadata_json||"{}")}catch{return {}}})();
    const language=String(row.detected_language||metadata.language_code||"en").slice(0,12);
    let existingListing=await env.DB.prepare("SELECT id,status FROM directory_sites WHERE source_submission_id=? LIMIT 1").bind(row.id).first();
    if(!existingListing)existingListing=await env.DB.prepare("SELECT id,status FROM directory_sites WHERE url_key=? AND status='hidden' LIMIT 1").bind(row.url_key).first();
    const publishStatement=existingListing
      ?env.DB.prepare("UPDATE directory_sites SET slug=?,website_url=?,url_key=?,website_name=?,category_slug=?,description=?,tagline=?,short_description=?,long_description=?,tags_json=?,pricing_model=?,platforms_json=?,favicon_url=?,image_url=?,gallery_json=?,github_url=?,documentation_url=?,social_url=?,language_code=?,features_json=?,status='published',source_submission_id=?,published_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(slug,row.website_url,row.url_key,row.website_name,row.category_slug,row.short_description||row.description,row.tagline||"",row.short_description||row.description,row.long_description||"",row.tags_json||"[]",row.pricing_model||"unknown",row.platforms_json||"[]",row.favicon_url,row.image_url,row.gallery_json||"[]",row.github_url||null,row.documentation_url||null,row.social_url||null,language,row.features_json||"[]",row.id,existingListing.id)
      :env.DB.prepare("INSERT INTO directory_sites (id,slug,website_url,url_key,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,features_json,status,source_submission_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'published',?)")
        .bind(id,slug,row.website_url,row.url_key,row.website_name,row.category_slug,row.short_description||row.description,row.tagline||"",row.short_description||row.description,row.long_description||"",row.tags_json||"[]",row.pricing_model||"unknown",row.platforms_json||"[]",row.favicon_url,row.image_url,row.gallery_json||"[]",row.github_url||null,row.documentation_url||null,row.social_url||null,language,row.features_json||"[]",row.id);
    await env.DB.batch([
      publishStatement,
      env.DB.prepare("UPDATE directory_submissions SET status='published',owner_approval_status='approved',owner_approved_at=CURRENT_TIMESTAMP,owner_approval_token_hash=NULL,owner_approval_expires_at=NULL,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending' AND owner_approval_status='awaiting_owner'").bind(row.id)
    ]);
    const publicUrl=siteOrigin(env,new URL(request.url))+"/website/"+encodeURIComponent(slug);
    const emailStatus=await sendDirectoryEmail(env,{to:row.contact_email,idempotencyKey:"discover-owner-published-"+row.id,subject:"Your project is now live on Nexauren Discover",text:"Hello,\\n\\nThank you for reviewing and approving your Nexauren Discover listing. "+row.website_name+" is now public:\\n"+publicUrl+"\\n\\nYou can share this page with your audience, add it to your website and include it in your launch announcements. The listing links directly to your official website.\\n\\nIf you notice an issue later, reply to this email and our editorial team will help.\\n\\nThank you for helping people discover independent projects.\\nNexauren Discover Editorial Team",html:"<p>Hello,</p><p>Thank you for reviewing and approving your Nexauren Discover listing. <strong>"+escapeHtml(row.website_name)+"</strong> is now public.</p><p><a href='"+escapeHtml(publicUrl)+"'>"+escapeHtml(publicUrl)+"</a></p><p>Share this page with your audience, add it to your website and include it in your launch announcements. The listing links directly to your official website.</p><p>If you notice an issue later, reply to this email and our editorial team will help.</p><p>Thank you for helping people discover independent projects.<br>Nexauren Discover Editorial Team</p>"});
    await env.DB.prepare("UPDATE directory_submissions SET email_status=?,email_sent_at=CASE WHEN ?='accepted' THEN CURRENT_TIMESTAMP ELSE email_sent_at END WHERE id=?").bind(emailStatus,emailStatus,row.id).run();
    return json({ok:true,public_url:publicUrl,email_status:emailStatus,message:"Thank you. Your listing is now published. Resend accepted the confirmation email for delivery; final inbox delivery is not yet confirmed."});
  }
  const rejectMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)\/reject$/i);
  if(rejectMatch&&request.method==="POST"){
    try{
      await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const note=String(body.note||"").trim().slice(0,500);
      const row=await env.DB.prepare("SELECT id,contact_email,website_name FROM directory_submissions WHERE id=? AND status='pending' LIMIT 1").bind(rejectMatch[1]).first();
      if(!row)return json({error:"pending_submission_not_found"},404);
      await env.DB.prepare("UPDATE directory_submissions SET status='rejected',owner_approval_status='not_sent',review_note=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(note,row.id).run();
      const emailStatus=await sendDirectoryEmail(env,{
        to:row.contact_email,idempotencyKey:"discover-editorial-rejection-"+row.id,
        subject:"An update about your Nexauren Discover submission",
        text:"Hello,\\n\\nThank you for considering Nexauren Discover for "+row.website_name+". After editorial review, we are unable to feature this listing at this time."+(note?"\\n\\nReview note: "+note:"")+"\\n\\nCommon reasons include a website that is not in English, missing product information or imagery, duplicate listings, or a page that is not accessible. You are welcome to contact us if you believe we have missed something.\\n\\nBest regards,\\nNexauren Discover Editorial Team",
        html:"<p>Hello,</p><p>Thank you for considering Nexauren Discover for <strong>"+escapeHtml(row.website_name)+"</strong>. After editorial review, we are unable to feature this listing at this time.</p>"+(note?"<p><strong>Review note:</strong> "+escapeHtml(note)+"</p>":"")+"<p>Common reasons include a website that is not in English, missing product information or imagery, duplicate listings, or a page that is not accessible. You are welcome to contact us if you believe we have missed something.</p><p>Best regards,<br>Nexauren Discover Editorial Team</p>"
      });
      await env.DB.prepare("UPDATE directory_submissions SET email_status=?,email_sent_at=CASE WHEN ?='accepted' THEN CURRENT_TIMESTAMP ELSE email_sent_at END WHERE id=?").bind(emailStatus,emailStatus,row.id).run();
      return json({ok:true,email_status:emailStatus});
    }catch(error){return json({error:error.message||"reject_failed"},error.status||500);}
  }
  return json({error:"not_found"},404);
}

async function renderPublicPage(request,env,url) {
  if(!env.DB || !env.ASSETS) return new Response("Directory is not configured.",{status:503});
  const path=url.pathname;
  const categories=await getCategories(env.DB);
  let content="",image=null,title="Nexauren Discover — Discover useful websites and independent products",description="Find useful websites, online tools, apps and independent products. Discover projects worth your attention.",jsonLd={
    "@context":"https://schema.org",
    "@type":"WebSite",
    "name":"Nexauren Discover",
    "url":siteOrigin(env,url)+"/",
    "description":description,
    "publisher":{"@type":"Organization","name":"Nexauren","url":"https://www.nexaurenstory.com/"}
  };
  let canonical=siteOrigin(env,url)+path;
  let robots="index,follow",ogTitle="",ogDescription="";
  if(path==="/") {
    const [feed,categoryCounts,newsRows]=await Promise.all([
      getSites(env.DB,{limit:9}),
      env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all(),
      env.DB.prepare("SELECT title,slug,excerpt,published_at,is_sponsored FROM directory_articles WHERE status='published' ORDER BY published_at DESC LIMIT 3").all()
    ]);
    const counts=new Map((categoryCounts.results||[]).map(row=>[row.category_slug,Number(row.total)]));
    if(feed.total<DIRECTORY_LAUNCH_MINIMUM){
      title="Nexauren Discover — Independent products worth finding";
      description="A curated directory for useful websites, tools and independent products. Discover something useful or introduce your project.";
      content='<section class="hero hero-waitlist"><div class="hero-copy"><p class="eyebrow">THE INDEPENDENT WEB, DISCOVERED</p><h1>Useful projects deserve <span>to be found.</span></h1><p class="hero-text">We are building a carefully reviewed collection of useful websites, online tools, apps and independent products. Every listing is checked before it goes public.</p><div class="hero-actions"><a class="button button-primary" href="/submit">Submit your project <span aria-hidden="true">↗</span></a><a class="button button-quiet" href="/about">About the directory</a></div><div class="hero-note"><span class="status-dot"></span>Free to discover · Editorial review · Owner-approved listings</div></div><div class="hero-visual" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-center"><span>N</span><small>DISCOVER</small></div><div class="orbit-node node-one">TOOLS</div><div class="orbit-node node-two">IDEAS</div><div class="orbit-node node-three">PRODUCTS</div></div></section><section class="submit-banner"><div><p class="eyebrow">BUILDING SOMETHING USEFUL?</p><h2>Help people discover your product.</h2><p>Submit your website. Our team prepares the listing and sends you a private preview to approve before publication.</p></div><a class="button button-primary" href="/submit">Introduce your product <span aria-hidden="true">↗</span></a></section>';
    }else{
      content='<section class="hero"><div class="hero-copy"><p class="eyebrow">THE INDEPENDENT WEB, DISCOVERED</p><h1>Find something <span>useful.</span><br>Meet something new.</h1><p class="hero-text">A curated directory of useful websites, online tools and independent products worth knowing.</p><form id="directory-search" class="hero-search" role="search"><label class="sr-only" for="directory-search-input">Search websites and products</label><input id="directory-search-input" type="search" placeholder="Search websites, tools and products…" maxlength="100"><button type="submit">Search <span aria-hidden="true">⌕</span></button></form><div class="hero-actions"><a class="button button-primary" href="/categories">Explore the directory <span aria-hidden="true">↗</span></a><a class="button button-quiet" href="/submit">Submit a product</a></div><div class="hero-note"><span class="status-dot"></span>Useful finds · Independent makers · Owner-approved pages</div></div><div class="hero-visual" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-center"><span>N</span><small>DISCOVER</small></div><div class="orbit-node node-one">TOOLS</div><div class="orbit-node node-two">IDEAS</div><div class="orbit-node node-three">PRODUCTS</div></div></section><section id="search-results" class="section-block" hidden><div class="section-heading"><div><p class="eyebrow">SEARCH</p><h2 id="search-results-heading">Results</h2></div></div><div id="site-results"></div></section><section class="section-block"><div class="section-heading"><div><p class="eyebrow">EXPLORE BY INTEREST</p><h2>Browse categories</h2></div><a class="text-link" href="/categories">All categories ↗</a></div><div class="category-grid">'+categories.map(category=>categoryCard(category,counts.get(category.slug)||0)).join("")+'</div></section><section class="section-block"><div class="section-heading"><div><p class="eyebrow">RECENTLY ADDED</p><h2>New discoveries</h2></div><a class="text-link" href="/categories">Explore all ↗</a></div>'+siteGrid(feed.items)+'</section><section class="submit-banner"><div><p class="eyebrow">INDEPENDENT MAKER?</p><h2>Put your product on the map.</h2><p>Introduce your website. We prepare the listing and send you a private preview for approval.</p></div><a class="button button-primary" href="/submit">Submit your product <span aria-hidden="true">↗</span></a></section>'+(newsRows.results?.length?'<section class="section-block"><div class="section-heading"><div><p class="eyebrow">EDITORIAL</p><h2>Guides and discoveries</h2></div><a class="text-link" href="/news">Read Nexauren News ↗</a></div><div class="news-grid">'+newsRows.results.map(article=>'<article class="news-card">'+(Number(article.is_sponsored)===1?'<span class="news-sponsored-label">Sponsored</span>':"")+'<p class="eyebrow">NEXAUREN NEWS</p><h2><a href="/news/'+encodeURIComponent(article.slug)+'">'+escapeHtml(article.title)+'</a></h2><p>'+escapeHtml(article.excerpt)+'</p><div class="news-card-meta"><time datetime="'+escapeHtml(article.published_at||"")+'">'+escapeHtml(String(article.published_at||"").slice(0,10))+'</time></div></article>').join("")+'</div></section>':"");
    }
  } else if(path==="/explore") {
    const [feed,counts]=await Promise.all([
      getSites(env.DB,{limit:24}),
      env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all()
    ]);
    const map=new Map((counts.results||[]).map(row=>[row.category_slug,Number(row.total)]));
    title="Explore useful websites, apps and tools | Nexauren Discover";
    description="Explore the Nexauren Discover directory by category and browse useful independent products.";
    content=pageIntro("EXPLORE THE DIRECTORY","Find something useful","Browse carefully reviewed websites, independent software, apps and digital products.")+
      '<div class="section-heading"><h2>Browse by category</h2><a class="text-link" href="/categories">All categories ↗</a></div><div class="category-grid">'+categories.map(category=>categoryCard(category,map.get(category.slug)||0)).join("")+'</div><section class="section-block"><div class="section-heading"><h2>Discover products</h2><a class="text-link" href="/new">Recently added ↗</a></div>'+siteGrid(feed.items,"No published listings yet","New products will appear here after editorial review.")+'</section>';
    robots=feed.total?"index,follow":"noindex,follow";
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path==="/search") {
    const query=String(url.searchParams.get("q")||"").trim().slice(0,100);
    const feed=query?await getSites(env.DB,{query,limit:48}):{items:[],total:0};
    title=query?"Search results for "+query+" | Nexauren Discover":"Search Nexauren Discover";
    description="Search independent websites, online tools, apps and digital products in Nexauren Discover.";
    robots=query&&feed.total?"index,follow":"noindex,follow";
    content=pageIntro("SEARCH THE DIRECTORY","Find the right product","Search by product name, feature, category or the problem you want to solve.")+
      '<form class="directory-search-page" action="/search" method="get" role="search"><label class="sr-only" for="directory-search-page-input">Search published products</label><input id="directory-search-page-input" name="q" type="search" maxlength="100" value="'+escapeHtml(query)+'" placeholder="Try a specific tool or problem"><button class="button button-primary" type="submit">Search</button></form>'+
      (query?'<div class="section-heading"><span class="result-count">'+feed.total+' results for “'+escapeHtml(query)+'”</span></div>'+siteGrid(feed.items,"No matching products found","Try different words or browse the categories."):'<div class="content-panel"><h2>Search useful products</h2><p>Use specific needs such as “compress images”, “manage invoices” or “convert audio”.</p><a class="button button-quiet" href="/categories">Browse categories</a></div>');
  } else if(path==="/new") {
    const feed=await getSites(env.DB,{limit:48,sort:"newest"});
    title="New discoveries | Nexauren Discover";
    description="Recently published websites, apps and independent products on Nexauren Discover.";
    robots=feed.total?"index,follow":"noindex,follow";
    content=pageIntro("RECENTLY PUBLISHED","New discoveries","The latest products reviewed and published on Nexauren Discover.")+siteGrid(feed.items,"No new listings yet","New discoveries will appear here as products pass editorial review.");
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path==="/featured") {
    const feed=await getSites(env.DB,{limit:48,featuredOnly:true});
    title="Featured products | Nexauren Discover";
    description="Products currently receiving paid promotional placement on Nexauren Discover.";
    robots=feed.total?"index,follow":"noindex,follow";
    content=pageIntro("PROMOTED DISCOVERIES","Featured products","Paid placements are clearly identified. Promotion does not certify quality or guarantee traffic.")+siteGrid(feed.items,"No active featured campaigns","Promoted products appear here while their paid campaigns are active.");
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path==="/gold") {
    const feed=await getSites(env.DB,{limit:48,promotionMin:1000});
    title="Gold and Diamond promotions | Nexauren Discover";
    description="Listings with an active Gold or Diamond promotional budget on Nexauren Discover.";
    robots=feed.total?"index,follow":"noindex,follow";
    content=pageIntro("GOLD & DIAMOND","Gold and Diamond listings","Paid promotion levels identify campaign budgets only. They do not represent product certification or guaranteed quality.")+siteGrid(feed.items,"No active Gold or Diamond campaigns","Gold and Diamond listings appear here while eligible campaigns are active.");
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path==="/trending") {
    const result=await env.DB.prepare(
      "SELECT s.id,s.slug,s.website_url,s.website_name,s.category_slug,s.description,s.tagline,s.short_description,s.tags_json,s.pricing_model,s.platforms_json,s.favicon_url,s.image_url,s.published_at,SUM(a.event_count) AS trend_score,(SELECT p.badge FROM directory_promotions p WHERE p.site_id=s.id AND p.status='active' AND datetime(p.ends_at)>datetime('now') ORDER BY p.amount_cents DESC,p.ends_at DESC LIMIT 1) AS promotion_badge FROM directory_sites s JOIN directory_site_analytics_daily a ON a.site_id=s.id AND a.metric_date>=date('now','-6 days') WHERE s.status='published' GROUP BY s.id HAVING SUM(a.event_count)>0 ORDER BY trend_score DESC,s.published_at DESC LIMIT 48"
    ).all();
    const items=result.results||[];
    title="Trending products | Nexauren Discover";
    description="Products receiving real recent views, impressions and outbound clicks in Nexauren Discover.";
    robots=items.length?"index,follow":"noindex,follow";
    content=pageIntro("REAL RECENT ACTIVITY","Trending discoveries","Ranked using recent first-party listing views, card impressions and official website clicks. No estimates or paid traffic promises.")+siteGrid(items,"Trend data is still building","This section appears when published listings have enough real engagement data.");
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path==="/categories") {
    title="Explore categories | Nexauren Discover";description="Explore independent websites, useful software, apps, business services and creative products by category.";
    const counts=await env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all();
    const map=new Map((counts.results||[]).map(row=>[row.category_slug,Number(row.total)]));
    const totalPublished=[...map.values()].reduce((sum,value)=>sum+value,0);
    if(totalPublished<DIRECTORY_LAUNCH_MINIMUM)robots="noindex,follow";
    content=pageIntro("EXPLORE","Browse categories","Find useful independent products and websites by topic.")+'<div class="category-grid category-grid-large">'+categories.map(item=>categoryCard(item,map.get(item.slug)||0)).join("")+'</div>';
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path.startsWith("/category/")) {
    const slug=decodeURIComponent(path.slice("/category/".length)),category=CATEGORY_MAP.get(slug);
    if(!category)return await htmlResponse(env,url,{title:"Category not found | Nexauren Discover",description:"This category could not be found.",canonical:canonical,content:pageIntro("NOT FOUND","Category not found","The category you are looking for does not exist.")+'<a class="button button-primary" href="/categories">Browse categories</a>',robots:"noindex,follow"});
    const feed=await getSites(env.DB,{category:slug,limit:48});
    title=category.name+" | Nexauren Discover";description=category.description+" Discover independent products in "+category.name+".";
    robots=feed.total?"index,follow":"noindex,follow";
    content=pageIntro("CATEGORY",escapeHtml(category.name),category.description)+'<div class="section-heading"><span class="result-count">'+feed.total+' '+(feed.total===1?"listing":"listings")+'</span><a class="text-link" href="/categories">All categories ↗</a></div>'+siteGrid(feed.items,"No listings in this category yet","Know a useful English-language product? Introduce it to Nexauren Discover.");
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path.startsWith("/website/")) {
    const slug=decodeURIComponent(path.slice("/website/".length));
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,features_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at,updated_at,(SELECT p.badge FROM directory_promotions p WHERE p.site_id=directory_sites.id AND p.status='active' AND datetime(p.ends_at)>datetime('now') ORDER BY p.amount_cents DESC,p.ends_at DESC LIMIT 1) AS promotion_badge FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(slug).first();
    if(!site)return await htmlResponse(env,url,{title:"Product not found | Nexauren Discover",description:"This listing could not be found.",content:pageIntro("NOT FOUND","Product not found","This listing may have been removed or its address may have changed.")+'<a class="button button-primary" href="/">Return to Discover</a>',robots:"noindex,follow"});
    await recordDirectorySiteEvent(env,request,site.id,"listing_view");
    const ownerSettings=await env.DB.prepare("SELECT ga4_measurement_id,seo_title,seo_description,og_title,og_description FROM directory_site_settings WHERE site_id=? LIMIT 1").bind(site.id).first().catch(()=>null);
    const ga4Id=/^G-[A-Z0-9]{6,20}$/.test(String(ownerSettings?.ga4_measurement_id||""))?String(ownerSettings.ga4_measurement_id):"";
    title=String(ownerSettings?.seo_title||"").trim()||site.website_name+" | Nexauren Discover";
    description=String(ownerSettings?.seo_description||"").trim()||site.short_description||site.description;
    ogTitle=String(ownerSettings?.og_title||"").trim()||title;
    ogDescription=String(ownerSettings?.og_description||"").trim()||description;
    const categoryName=CATEGORY_MAP.get(site.category_slug)?.name||"Independent product";
    const host=shortHost(site.website_url);
    const tags=jsonArray(site.tags_json).slice(0,5),features=jsonArray(site.features_json).slice(0,6);
    const platforms=jsonArray(site.platforms_json).slice(0,6),gallery=jsonArray(site.gallery_json).slice(0,5);
    const heroImage=site.image_url||gallery[0]||"";
    const galleryHtml=gallery.length?'<div class="detail-gallery">'+gallery.map(url=>'<img src="'+escapeHtml(url)+'" alt="'+escapeHtml(site.website_name)+' screenshot" loading="lazy" referrerpolicy="no-referrer">').join("")+'</div>':"";
    const links=[["github_url","GitHub"],["documentation_url","Documentation"],["social_url","Social media"]].filter(([key])=>site[key]).map(([key,label])=>'<a class="detail-secondary-link" href="'+escapeHtml(site[key])+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>').join("");
    const detailBadge=promotionBadgeMarkup(site.promotion_badge);
    const detailTier=["blue","gold","diamond"].includes(String(site.promotion_badge||""))?" website-detail--"+site.promotion_badge:"";
    const relatedArticleRows=await env.DB.prepare("SELECT title,slug,excerpt,published_at,is_sponsored FROM directory_articles WHERE site_id=? AND status='published' ORDER BY published_at DESC LIMIT 4").bind(site.id).all();
    const relatedArticlesHtml=(relatedArticleRows.results||[]).length?'<section class="detail-long-description"><h2>Related articles</h2><div class="related-articles">'+relatedArticleRows.results.map(article=>'<article><h3><a href="/news/'+encodeURIComponent(article.slug)+'">'+escapeHtml(article.title)+'</a></h3>'+(Number(article.is_sponsored)===1?'<span class="news-sponsored-label">Sponsored</span>':"")+'<p>'+escapeHtml(article.excerpt)+'</p></article>').join("")+'</div><a class="text-link" href="/news">More guides and discoveries ↗</a></section>':"";
    const ga4Consent=ga4Id?'<section id="ga4-consent" class="ga4-consent" data-ga4-id="'+escapeHtml(ga4Id)+'" hidden><div><strong>Optional analytics</strong><p>This product owner uses Google Analytics to understand how this listing is discovered. Google Analytics loads only if you accept.</p></div><div class="ga4-consent-actions"><button type="button" class="button button-primary" id="ga4-accept">Accept</button><button type="button" class="button button-quiet" id="ga4-decline">Decline</button></div></section>':"";
    content='<article class="website-detail'+detailTier+'" data-site-id="'+escapeHtml(site.id)+'"><a class="back-link" href="/">← Back to Discover</a>'+
      '<div class="detail-cover-frame"><img class="detail-cover" src="'+escapeHtml(heroImage)+'" alt="'+escapeHtml(site.website_name)+' product preview" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="detail-cover detail-cover-empty" hidden><span class="detail-cover-logo">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer">':'')+'</span><small>Product preview unavailable</small></div></div>'+
      detailBadge+'<div class="detail-heading"><div class="site-icon site-icon-large">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':"")+'<span>'+escapeHtml(site.website_name.slice(0,1).toUpperCase())+'</span></div><div><span class="category-pill">'+escapeHtml(categoryName)+'</span><p class="site-host">'+escapeHtml(host)+'</p></div></div>'+
      '<h1>'+escapeHtml(site.website_name)+'</h1>'+(site.tagline?'<p class="detail-tagline">'+escapeHtml(site.tagline)+'</p>':"")+
      '<p class="detail-description">'+escapeHtml(site.short_description||site.description)+'</p>'+
      (tags.length?'<div class="detail-tags">'+tags.map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+
      '<div class="detail-facts"><span>'+pricingLabel(site.pricing_model)+'</span>'+(platforms.length?platforms.map(value=>'<span>'+escapeHtml(value)+'</span>').join(""):"")+'</div>'+
      '<div class="detail-actions"><a class="button button-primary" data-analytics-outbound data-site-id="'+escapeHtml(site.id)+'" href="'+escapeHtml(site.website_url)+'" target="_blank" rel="noopener noreferrer">Visit official website <span aria-hidden="true">↗</span></a>'+links+'</div>'+
      (features.length?'<section class="detail-long-description"><h2>Key features</h2><ul>'+features.map(feature=>'<li>'+escapeHtml(feature)+'</li>').join("")+'</ul></section>':"")+
      (site.long_description?'<section class="detail-long-description"><h2>About this product</h2><p>'+escapeHtml(site.long_description)+'</p></section>':"")+galleryHtml+relatedArticlesHtml+
      '<p class="detail-footnote">Prepared by Nexauren Discover and approved by the project owner.</p></article>'+ga4Consent;
    jsonLd={"@context":"https://schema.org","@type":"WebSite","name":site.website_name,"url":site.website_url,"description":site.long_description||site.short_description||site.description,"image":site.image_url,"isPartOf":{"@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)}};
    image=site.image_url||site.favicon_url;
  } else if(path==="/news") {
    const result=await env.DB.prepare(
      "SELECT a.id,a.title,a.slug,a.excerpt,a.published_at,a.is_sponsored,s.website_name,s.slug AS listing_slug FROM directory_articles a LEFT JOIN directory_sites s ON s.id=a.site_id WHERE a.status='published' ORDER BY a.published_at DESC LIMIT 60"
    ).all();
    const articles=result.results||[];
    title="Nexauren News | Product guides and discoveries";
    description="Original guides, product introductions and comparisons to help you discover useful independent websites and tools.";
    robots=articles.length?"index,follow":"noindex,follow";
    content=pageIntro("NEXAUREN NEWS","Ideas, guides and discoveries","Original editorial content to help you understand useful products, compare options and find solutions.")+
      (articles.length?'<div class="news-grid">'+articles.map(article=>'<article class="news-card">'+(Number(article.is_sponsored)===1?'<span class="news-sponsored-label">Sponsored</span>':"")+'<p class="eyebrow">EDITORIAL</p><h2><a href="/news/'+encodeURIComponent(article.slug)+'">'+escapeHtml(article.title)+'</a></h2><p>'+escapeHtml(article.excerpt)+'</p><div class="news-card-meta">'+(article.website_name?'<a href="/website/'+encodeURIComponent(article.listing_slug)+'">'+escapeHtml(article.website_name)+'</a>':"")+'<time datetime="'+escapeHtml(article.published_at||"")+'">'+escapeHtml(String(article.published_at||"").slice(0,10))+'</time></div></article>').join("")+'</div>':'<div class="content-panel"><h2>Editorial stories are in preparation.</h2><p>New articles appear here after they pass editorial review. Browse the directory while the first guides are being prepared.</p><a class="button button-primary" href="/categories">Explore the directory</a></div>');
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path.startsWith("/news/")) {
    const slug=decodeURIComponent(path.slice("/news/".length));
    const article=await env.DB.prepare(
      "SELECT a.id,a.site_id,a.promotion_id,a.title,a.slug,a.excerpt,a.body_markdown,a.is_sponsored,a.seo_title,a.seo_description,a.social_image_url,a.published_at,s.website_name,s.slug AS listing_slug,s.website_url FROM directory_articles a LEFT JOIN directory_sites s ON s.id=a.site_id WHERE a.slug=? AND a.status='published' LIMIT 1"
    ).bind(slug).first();
    if(!article)return await htmlResponse(env,url,{title:"Article not found | Nexauren Discover",description:"This editorial article could not be found.",content:pageIntro("NOT FOUND","Article not found","The article may have been removed or its address may have changed.")+'<a class="button button-primary" href="/news">Browse Nexauren News</a>',robots:"noindex,follow"});
    title=String(article.seo_title||"").trim()||article.title+" | Nexauren News";
    description=String(article.seo_description||"").trim()||article.excerpt;
    image=article.social_image_url||null;
    content='<article class="editorial-article"><a class="back-link" href="/news">← Nexauren News</a>'+(Number(article.is_sponsored)===1?'<span class="promo-badge promo-badge--blue">Sponsored</span>':"")+'<p class="eyebrow">NEXAUREN NEWS</p><h1>'+escapeHtml(article.title)+'</h1><p class="editorial-excerpt">'+escapeHtml(article.excerpt)+'</p><div class="editorial-meta"><time datetime="'+escapeHtml(article.published_at||"")+'">'+escapeHtml(String(article.published_at||"").slice(0,10))+'</time>'+(article.website_name?'<span>About <a href="/website/'+encodeURIComponent(article.listing_slug)+'">'+escapeHtml(article.website_name)+'</a></span>':"")+'</div><div class="editorial-body">'+renderEditorialBody(article.body_markdown)+'</div>'+(article.website_name?'<aside class="editorial-related"><strong>Explore the product</strong><p>'+escapeHtml(article.website_name)+'</p><a class="button button-primary" href="/website/'+encodeURIComponent(article.listing_slug)+'">View Discover listing ↗</a><a class="text-link" href="'+escapeHtml(article.website_url)+'" target="_blank" rel="noopener noreferrer">Visit official website ↗</a></aside>':"")+'</article>';
    jsonLd={"@context":"https://schema.org","@type":"NewsArticle","headline":article.title,"description":article.excerpt,"datePublished":article.published_at,"image":article.social_image_url||undefined,"mainEntityOfPage":canonical,"publisher":{"@type":"Organization","name":"Nexauren"}};
  } else if(path==="/submit") {
    title="Submit your product | Nexauren Discover";
    description="Introduce your English-language website, tool or independent product to Nexauren Discover. Our team prepares the listing and sends you a private preview for approval.";
    content=pageIntro("INTRODUCE YOUR PRODUCT","Submit your website","Tell us where to find your product. We will review the website, prepare the listing and email you a private preview before anything is published.")+
      '<div class="form-layout"><form id="submission-form" class="submission-form" novalidate>'+
      '<div class="form-section-title"><span>01</span><div><strong>Product details</strong><small>All listing information must be written in English.</small></div></div>'+
      '<div class="form-row"><label for="website_url">Product website URL</label><input id="website_url" name="website_url" type="url" placeholder="https://yourproduct.com" autocomplete="url" required maxlength="2048"></div>'+
      '<div class="form-row"><label for="website_name">Product name</label><input id="website_name" name="website_name" type="text" placeholder="The name shown on your website" autocomplete="organization" required minlength="2" maxlength="80"></div>'+
      '<div class="form-row"><label for="category">Category</label><select id="category" name="category" required><option value="">Choose a category</option>'+categories.map(item=>'<option value="'+escapeHtml(item.slug)+'">'+escapeHtml(item.name)+'</option>').join("")+'</select></div>'+
      '<div class="form-row"><label for="tagline">Tagline <span class="optional-note">OPTIONAL</span></label><input id="tagline" name="tagline" type="text" maxlength="100" placeholder="Explain what your product does in one clear sentence"><small>Up to 100 characters. Be specific and avoid slogans.</small></div>'+
      '<div class="form-row"><label for="short_description">Short description</label><textarea id="short_description" name="short_description" placeholder="What does it do, who is it for, and what problem does it solve?" required minlength="40" maxlength="600" rows="4"></textarea><small>40–600 characters. This appears on directory cards.</small></div>'+
      '<details class="form-advanced"><summary>Add more details <span>Help visitors understand your product</span></summary>'+
      '<div class="form-row"><label for="long_description">Full description <span class="optional-note">OPTIONAL</span></label><textarea id="long_description" name="long_description" rows="6" maxlength="4000" placeholder="Describe the main features, benefits and intended audience."></textarea><small>Up to 4,000 characters.</small></div>'+
      '<div class="form-row"><label for="tags">Tags <span class="optional-note">UP TO 5</span></label><input id="tags" name="tags" type="text" maxlength="160" placeholder="productivity, design, analytics"><small>Separate tags with commas.</small></div>'+
      '<div class="form-row"><label for="pricing_model">Pricing model</label><select id="pricing_model" name="pricing_model"><option value="unknown">Not specified</option><option value="free">Free</option><option value="freemium">Freemium</option><option value="paid">Paid</option><option value="open-source">Open source</option></select></div>'+
      '<div class="form-row"><label for="platforms">Platforms <span class="optional-note">OPTIONAL</span></label><input id="platforms" name="platforms" type="text" maxlength="180" placeholder="Web, Android, iOS, Windows"><small>Separate platforms with commas.</small></div>'+
      '<div class="form-row"><label for="github_url">GitHub or repository <span class="optional-note">OPTIONAL</span></label><input id="github_url" name="github_url" type="url" placeholder="https://github.com/..."></div>'+
      '<div class="form-row"><label for="documentation_url">Documentation <span class="optional-note">OPTIONAL</span></label><input id="documentation_url" name="documentation_url" type="url" placeholder="https://..."></div>'+
      '<div class="form-row"><label for="social_url">Main social profile <span class="optional-note">OPTIONAL</span></label><input id="social_url" name="social_url" type="url" placeholder="https://..."></div>'+
      '</details><div class="form-section-title"><span>02</span><div><strong>Owner contact</strong><small>Your email is private and never shown on the public listing.</small></div></div>'+
      '<div class="form-row"><label for="contact_email">Contact email</label><input id="contact_email" name="contact_email" type="email" placeholder="you@example.com" autocomplete="email" required maxlength="254"><small>We use this address for the review invitation and listing updates.</small></div>'+
      '<div class="honeypot" aria-hidden="true"><label for="company_website">Leave this field empty</label><input id="company_website" name="company_website" type="text" tabindex="-1" autocomplete="off"></div>'+
      '<label class="checkbox-row"><input id="confirmation" name="confirmation" type="checkbox" required><span>I confirm that I am authorized to represent this product and that all submitted information is in English.</span></label>'+
      '<p class="form-message" id="form-message" role="status" aria-live="polite"></p><button class="button button-primary button-submit" type="submit">Submit for editorial review <span aria-hidden="true">↗</span></button>'+
      '<p class="form-smallprint">Free to submit. Nothing is published until you approve your private preview.</p></form>'+
      '<aside class="form-aside"><div class="aside-mark">N</div><h2>We prepare the listing for you.</h2><p>We read your website and collect the details needed for a clear product page.</p><ul><li>Product name and category</li><li>Favicon or product logo</li><li>Open Graph product image</li><li>Tagline and description</li><li>Tags and feature highlights</li><li>English-language review</li></ul><div class="auto-detect-note">You receive a private preview by email. You approve the listing before it becomes public.</div></aside></div>';
  } else if(path==="/pricing") {
    title="Promotion pricing | Nexauren Discover";
    description="Transparent promotion budgets, one dollar per day, Blue Gold and Diamond badges, and editorial article allowances.";
    content=pageIntro("PROMOTION PRICING","One budget. Clear benefits.","Choose any budget from US$1 to US$60. The server calculates campaign duration, badge, placement and editorial article allowance before payment.")+
      '<div class="content-panel"><h2>How the budget works</h2><p>Each US$1 provides one day of promotional duration. Campaigns are limited to 60 days per order. A budget below US$5 receives category rotation only; from US$5, eligible campaigns may also receive homepage rotation.</p><h2>Promotional badges</h2><ul><li>Blue — US$5 and above</li><li>Gold — US$10 and above</li><li>Diamond — US$20 and above</li></ul><p>Badges identify paid promotion level, not product certification, safety verification or guaranteed quality.</p><h2>Editorial articles</h2><ul><li>US$1–4: no included article</li><li>US$5–9: up to 1 article</li><li>US$10–19: up to 2 articles</li><li>US$20–29: up to 3 articles</li><li>US$30–39: up to 4 articles</li><li>US$40–60: up to 5 articles</li></ul><p>Articles are original, editorially reviewed and subject to capacity. A paid allowance does not guarantee instant production or publication.</p><h2>Transparent delivery</h2><p>Paid placements are labelled Sponsored. Rotation does not guarantee impressions, clicks, visits, sales, permanent ranking or search-engine indexing. Payment never guarantees editorial approval.</p><a class="button button-primary" href="/owners">Open Owner Studio</a></div>';
  } else if(path==="/promote") {
    title="Promote a listing | Nexauren Discover";
    description="Promote a claimed Nexauren Discover listing with a custom budget and clearly stated benefits.";
    robots="noindex,follow";
    content=pageIntro("PROMOTE A PRODUCT","Give your listing more visibility","Claiming is free. Promotion is optional and uses one custom budget slider. You can review all benefits before choosing to pay.")+
      '<div class="content-panel"><h2>Start in the Owner Studio</h2><p>Sign in with your verified account, claim a listing by proving control of its website and select the campaign budget. Existing listings remain public when you do not claim them.</p><p>Campaigns activate only after PayPal confirms the exact payment. Paid placement is labelled Sponsored and does not guarantee traffic or sales.</p><a class="button button-primary" href="/owners">Go to Owner Studio</a><a class="text-link" href="/pricing">See promotion pricing ↗</a></div>';
  } else if(path==="/guidelines") {
    title="Community guidelines | Nexauren Discover";
    description="Editorial, ownership, sponsored content and promotional rules for Nexauren Discover.";
    content=pageIntro("COMMUNITY GUIDELINES","A useful directory depends on trust","These rules explain how listings, ownership claims, owner edits and sponsored campaigns are reviewed.")+
      '<div class="content-panel"><h2>Publishing standards</h2><p>Listings must describe a real, accessible product accurately. We reject malware, phishing, scams, illegal content, duplicate entries, deceptive claims and copied descriptions. Editorial approval is independent of payment.</p><h2>Ownership and claims</h2><p>Claiming is optional. The person claiming a listing must control the official website and verify it using a one-time HTML meta tag. Once linked to an account, the claim persists for normal sign-ins. Domain changes, ownership transfers and security disputes may require fresh verification.</p><h2>Owner-submitted edits</h2><p>Owners can suggest changes to their listing. Material changes remain pending until a Discover administrator reviews and approves them. The editor cannot change the official website URL or transfer ownership.</p><h2>Sponsored content</h2><p>All paid placements and sponsored articles are identified. Blue, Gold and Diamond badges represent promotional budget only. They do not certify product quality, security or endorsement.</p><h2>Promotion limits</h2><p>Promotion may provide rotating category and eligible homepage placement. No campaign guarantees a fixed rank, impressions, visits, clicks, sales or Google indexing. Editorial article allowances are subject to original content standards, review and editorial capacity.</p><h2>Reporting and corrections</h2><p>Contact Nexauren Discover to report inaccurate listings, impersonation, unsafe websites or ownership disputes. We may pause or remove content while a report is reviewed.</p><a class="button button-primary" href="/contact">Contact Discover support</a></div>';
  } else if(path==="/contact") {
    title="Contact Nexauren Discover";
    description="Contact Nexauren Discover about listings, ownership claims, editorial corrections and promotions.";
    content=pageIntro("CONTACT","Talk to Nexauren Discover","Use the support address below for listing corrections, ownership disputes, privacy requests and campaign questions.")+
      '<div class="content-panel"><h2>Support and editorial enquiries</h2><p><a href="mailto:nexaurenstore@gmail.com">nexaurenstore@gmail.com</a></p><p>When reporting a listing, include its Discover page URL and describe the problem. Do not send passwords, verification tokens or payment card details by email.</p><a class="button button-primary" href="mailto:nexaurenstore@gmail.com?subject=Nexauren%20Discover%20support">Email support</a></div>';
  } else if(path==="/about") {
    title="About Nexauren Discover";description="Nexauren Discover is an independent directory for useful websites, tools and products, with every listing presented in English.";
    content=pageIntro("ABOUT THE DIRECTORY","A better way to discover the independent web","Nexauren Discover helps people find useful websites, software, tools and independent products. Every listing is checked and approved by its owner before publication.")+
      '<div class="content-panel"><h2>What belongs here?</h2><p>Useful online tools, SaaS products, apps, developer tools, business software, educational resources and independent creative products.</p><h2>How listings work</h2><p>Our team finds or receives a product website, prepares a clear listing and sends the owner a private preview. The product is published only after the owner confirms that they are authorized to represent it and approves the preview.</p><h2>Language and quality</h2><p>The source website may be in any language, but every Nexauren Discover listing must be written in English. We look for working products, accurate descriptions, genuine logos and real product imagery.</p><h2>Our promise</h2><p>Submissions are free. We do not publish a listing without owner approval, and we never ask for account passwords or payment details to approve a listing.</p><a class="button button-primary" href="/submit">Submit a product</a></div>';
  } else if(path==="/privacy") {
    title="Privacy | Nexauren Discover";description="How Nexauren Discover handles listing details, owner accounts and optional analytics.";
    content=pageIntro("POLICIES","Privacy","We collect the information needed to publish accurate listings, protect owner accounts and measure the performance of Discover.")+
      '<div class="content-panel"><h2>Public listing information</h2><p>We store and display the product website URL, name, category, descriptions, tags, logos, images and other approved listing information.</p><h2>Private contact and owner accounts</h2><p>Founder contact emails and account details are not shown on public listing pages. An owner may optionally claim an existing published listing. Domain verification uses a temporary random token; after successful verification, the listing is linked to the signed-in account. The verification token expires and only its hash is stored.</p><h2>First-party statistics</h2><p>Discover records listing views, card impressions and clicks on official website links. To estimate unique activity, it stores a daily pseudonymous hash derived from the listing, date, network address and browser user-agent. The raw network address is not stored in the analytics tables. These hashes are pseudonymous measurements and should not be understood as fully anonymous data.</p><h2>Optional Google Analytics</h2><p>A verified owner may enter a Google Analytics 4 Measurement ID for their listing. The Google Analytics tag is not loaded until a visitor accepts the optional analytics notice on that listing page. Declining does not disable the basic server-side statistics provided by Discover.</p><h2>Payments and promotions</h2><p>Promotion orders are created by the server and processed by PayPal. Discover stores the order reference, amount, currency, status and campaign details needed to confirm payment and deliver the selected promotion. PayPal processes payment details under its own privacy terms; Discover does not store card numbers.</p><h2>Retention and requests</h2><p>Owner verification requests expire after 48 hours if not completed. Private editorial preview links expire after seven days. Owners may request corrections, analytics integration removal or listing removal by contacting Nexauren Discover.</p></div>';
  } else if(path==="/terms") {
    title="Submission guidelines | Nexauren Discover";description="Editorial, ownership and promotion guidelines for Nexauren Discover.";
    content=pageIntro("COMMUNITY GUIDELINES","Submission and promotion guidelines","These rules keep Nexauren Discover useful, accurate and fair to visitors and product owners.")+
      '<div class="content-panel"><h2>Listing quality</h2><p>Listing titles, taglines and descriptions must accurately explain a real product or service. Listings may be declined for misleading claims, duplicates, inaccessible websites, spam, phishing, malware, illegal content or missing product information. Editorial review is independent of payment.</p><h2>Ownership claims</h2><p>Claiming an existing listing is optional. Only a person authorized to represent the product should request ownership. The owner must sign in with a verified email, add the unique Nexauren verification meta tag to the website homepage and pass the server-side check. A successful claim is linked to that account; repeated verification is not required for normal sign-ins. Disputes or ownership changes may require a new review.</p><h2>Promotion badges</h2><p>Blue, Gold and Diamond badges identify paid promotional levels based on the campaign budget. They do not certify product quality, security, editorial endorsement or technical verification. Paid promotion does not buy editorial approval.</p><h2>Promoted placement</h2><p>Paid campaigns may receive rotating placements in category and, at eligible budgets, homepage sections. Promoted content must be visibly labelled. Rotation does not guarantee a fixed ranking, a number of impressions, clicks, sales, search-engine indexing or business results.</p><h2>Pricing and campaign delivery</h2><p>The promotion budget is selected in the Owner Studio. The server calculates the price and campaign benefits. A campaign starts only after PayPal confirms the exact amount and currency. If a payment cannot be verified, the campaign is not activated and the order is held for review.</p><h2>Changes and removal</h2><p>Nexauren Discover may correct, pause or remove listings and promotions that breach these guidelines. Material edits to a listing may be reviewed before they are shown publicly.</p></div>';
  } else if(path.startsWith("/review/")) {
    title="Private listing review | Nexauren Discover";description="Review and approve your prepared Nexauren Discover listing.";robots="noindex,nofollow";canonical=siteOrigin(env,url)+"/review";
    const token=decodeURIComponent(path.slice("/review/".length));
    const tokenHash=await sha256Hex(token);
    const row=await env.DB.prepare("SELECT id,website_url,website_name,category_slug,tagline,short_description,long_description,tags_json,features_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url FROM directory_submissions WHERE owner_approval_token_hash=? AND owner_approval_status='awaiting_owner' AND status='pending' AND datetime(owner_approval_expires_at)>datetime('now') LIMIT 1").bind(tokenHash).first();
    if(!row){
      content=pageIntro("PRIVATE REVIEW","This preview link is unavailable","The link may have expired or already been used. Reply to the email from Nexauren Discover and our team will help.")+'<div class="content-panel"><p>No public listing was created by this link.</p></div>';
    }else{
      const tags=jsonArray(row.tags_json).slice(0,5),features=jsonArray(row.features_json).slice(0,5);
      const platforms=jsonArray(row.platforms_json).slice(0,5);
      content=pageIntro("PRIVATE OWNER REVIEW","Review your product listing","The Nexauren Discover team prepared this page for you. Check the details and approve it only if you are authorized to represent this product.")+
        '<article class="owner-review-card"><img class="detail-cover" src="'+escapeHtml(row.image_url)+'" alt="'+escapeHtml(row.website_name)+' product screenshot" referrerpolicy="no-referrer"><div class="detail-heading"><div class="site-icon site-icon-large"><img src="'+escapeHtml(row.favicon_url)+'" alt="" referrerpolicy="no-referrer"></div><div><span class="category-pill">'+escapeHtml(CATEGORY_MAP.get(row.category_slug)?.name||"Independent product")+'</span><p class="site-host">'+escapeHtml(shortHost(row.website_url))+'</p></div></div><h2>'+escapeHtml(row.website_name)+'</h2><p class="detail-tagline">'+escapeHtml(row.tagline||"")+'</p><p class="detail-description">'+escapeHtml(row.short_description||"")+'</p>'+
        (tags.length?'<div class="detail-tags">'+tags.map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+
        (features.length?'<section class="detail-long-description"><h3>Key features</h3><ul>'+features.map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul></section>':"")+
        (row.long_description?'<section class="detail-long-description"><h3>About this product</h3><p>'+escapeHtml(row.long_description)+'</p></section>':"")+
        '<p class="owner-review-disclaimer">By approving, you confirm that you own or are authorized to represent this product and that the information above is accurate. The listing is free. Approval publishes the page on Nexauren Discover.</p><div class="owner-review-actions"><button class="button button-primary" id="owner-approve" type="button">Approve &amp; publish</button><button class="button button-quiet" id="owner-decline" type="button">Decline listing</button></div><p class="form-message" id="owner-review-message" role="status" aria-live="polite"></p><p class="detail-footnote">Private link · Expires after seven days · Single use</p></article>';
    }
  } else if(path==="/owners") {
    title="Owner Studio | Nexauren Discover";description="Claim your published listing, manage your product information, review real performance data and set up optional promotion campaigns.";robots="noindex,nofollow";
    content=pageIntro("OWNER STUDIO","Your product. Your control.","Claim a published listing to access its private workspace. Visitors can explore Discover without creating an account; product owners sign in only when they need to manage a listing.")+
      '<section class="owner-portal"><div class="owner-auth" id="owner-auth"><div class="owner-auth-mark">N</div><div><p class="eyebrow">PRIVATE OWNER ACCESS</p><h2>Manage your product on Discover</h2><p id="owner-message" role="status" aria-live="polite">Sign in with the verified Google account you want to use for your listing.</p><p id="owner-account" class="owner-account"></p></div><div class="owner-auth-actions"><button class="button button-primary" id="owner-google-signin" type="button" disabled>Continue with Google ↗</button><button class="button button-quiet" id="owner-signout" type="button" hidden>Sign out</button></div></div>'+
      '<div class="owner-dashboard" id="owner-dashboard" hidden><div class="owner-dashboard-heading"><div><p class="eyebrow">YOUR WORKSPACE</p><h2>Owner dashboard</h2><p>Claiming is optional for visitors and permanent after successful verification.</p></div><span class="owner-live-status"><i></i>Private workspace</span></div>'+
      '<section class="owner-panel owner-claim-panel"><div class="owner-panel-heading"><span class="owner-step">01</span><div><h3>Claim a published listing</h3><p>Enter the website address already listed on Discover. We will issue a verification tag for your homepage.</p></div></div><form id="owner-claim-form" class="owner-claim-form"><label>Website URL<input id="owner-website-url" name="website_url" type="url" placeholder="https://yourproduct.com" required></label><label>Verified account email<input id="owner-claim-email" name="email" type="email" readonly required></label><button class="button button-primary" type="submit">Generate verification tag</button></form><div class="owner-claim-result" id="owner-claim-result" hidden><p class="owner-claim-success">Verification tag created · Expires in 48 hours</p><p>Add this tag inside the homepage <code>&lt;head&gt;</code>, publish your website, then verify the domain:</p><pre id="owner-verification-tag"></pre><div class="owner-claim-actions"><button class="button button-quiet" type="button" id="owner-copy-tag">Copy tag</button><button class="button button-primary" type="button" id="owner-verify-domain">Verify domain</button></div><p id="owner-claim-status" class="owner-inline-status" role="status"></p></div></section>'+
      '<section class="owner-panel"><div class="owner-panel-heading"><span class="owner-step">02</span><div><h3>Your claimed listings</h3><p>Only listings verified by your account appear here.</p></div></div><div id="owner-listings" class="owner-listings"><div class="owner-empty">Sign in to load your listings.</div></div></section>'+
      '<section class="owner-panel owner-listing-editor-panel"><div class="owner-panel-heading"><span class="owner-step">03</span><div><h3>Listing Editor</h3><p>Suggest improvements to the public listing. Changes appear only after editorial approval. Your website address and domain ownership cannot be changed here.</p></div></div><label class="owner-select-label">Listing to edit<select id="owner-edit-site"><option value="">Select a claimed listing</option></select></label><form id="owner-listing-edit-form" class="owner-listing-edit-form"><div class="owner-edit-grid"><label>Product name<input id="owner-edit-name" name="website_name" type="text" maxlength="80" required></label><label>Category<select id="owner-edit-category" name="category_slug" required>'+categories.map(item=>'<option value="'+escapeHtml(item.slug)+'">'+escapeHtml(item.name)+'</option>').join("")+'</select></label><label>Tagline<input id="owner-edit-tagline" name="tagline" type="text" maxlength="100"></label><label>Pricing model<select id="owner-edit-pricing" name="pricing_model"><option value="unknown">Not specified</option><option value="free">Free</option><option value="freemium">Freemium</option><option value="paid">Paid</option><option value="open-source">Open source</option></select></label><label class="owner-edit-wide">Short description<textarea id="owner-edit-short" name="short_description" minlength="40" maxlength="600" rows="3" required></textarea><small>40–600 characters. This appears on directory cards.</small></label><label class="owner-edit-wide">Full description<textarea id="owner-edit-long" name="long_description" maxlength="4000" rows="5"></textarea></label><label>Tags<input id="owner-edit-tags" name="tags" type="text" maxlength="180" placeholder="productivity, design, analytics"></label><label>Platforms<input id="owner-edit-platforms" name="platforms" type="text" maxlength="180" placeholder="Web, Android, iOS"></label><label class="owner-edit-wide">Key features<textarea id="owner-edit-features" name="features" rows="3" placeholder="One feature per line"></textarea></label><label>GitHub<input id="owner-edit-github" name="github_url" type="url" placeholder="https://github.com/..."></label><label>Documentation<input id="owner-edit-docs" name="documentation_url" type="url" placeholder="https://docs.example.com"></label><label class="owner-edit-wide">Social profile<input id="owner-edit-social" name="social_url" type="url" placeholder="https://..."></label></div><div class="owner-edit-actions"><button class="button button-primary" type="submit">Submit changes for review</button><span id="owner-edit-status" class="owner-inline-status" role="status" aria-live="polite">Choose a claimed listing to edit.</span></div></form><div class="owner-edit-history-wrap"><strong>Submission history</strong><div id="owner-edit-history" class="owner-edit-history"><div class="owner-empty">Select a listing to see previous edit requests.</div></div></div></section>'+
      '<section class="owner-panel owner-analytics-panel"><div class="owner-panel-heading"><span class="owner-step">03</span><div><h3>Performance analytics</h3><p>Server-recorded listing views, card impressions and official website clicks over the last 30 days.</p></div></div><label class="owner-select-label">Selected listing<select id="owner-site-select"><option value="">Select a claimed listing</option></select></label><div id="owner-analytics" class="owner-analytics-grid"><div class="owner-empty">Claim a listing to view its statistics.</div></div><div class="owner-chart-wrap" id="owner-chart-wrap" hidden><div class="owner-chart-heading"><strong>Daily activity</strong><span>Last 30 days</span></div><div id="owner-analytics-chart" class="owner-analytics-chart"></div></div></section>'+
      '<section class="owner-panel owner-settings-panel"><div class="owner-panel-heading"><span class="owner-step">04</span><div><h3>Google Analytics 4</h3><p>Optional. Add your Measurement ID; the GA4 tag loads on the listing page only after a visitor accepts optional analytics. Discover server statistics work without GA4.</p></div></div><form id="owner-ga4-form" class="owner-ga4-form"><label>GA4 Measurement ID<input id="owner-ga4-id" name="ga4_measurement_id" type="text" placeholder="G-XXXXXXXXXX" maxlength="24"></label><button class="button button-quiet" type="submit">Save integration</button></form><p id="owner-ga4-status" class="owner-inline-status" role="status"></p></section>'+
      '<section class="owner-panel owner-seo-panel"><div class="owner-panel-heading"><span class="owner-step">05</span><div><h3>SEO Manager</h3><p>Control the search and social metadata for this Nexauren Discover listing. These settings do not edit the external website.</p></div></div><label class="owner-select-label">Listing to edit<select id="owner-seo-site"><option value="">Select a claimed listing</option></select></label><form id="owner-seo-form" class="owner-seo-form"><div class="owner-seo-grid"><label>SEO title <small>Up to 70 characters</small><input id="owner-seo-title" name="seo_title" type="text" maxlength="70" placeholder="Product name — what it helps people do"></label><label>Meta description <small>Up to 160 characters</small><textarea id="owner-seo-description" name="seo_description" maxlength="160" rows="3" placeholder="A clear summary of this product listing."></textarea></label><label>Open Graph title <small>Up to 70 characters</small><input id="owner-og-title" name="og_title" type="text" maxlength="70" placeholder="Title used when this page is shared"></label><label>Open Graph description <small>Up to 200 characters</small><textarea id="owner-og-description" name="og_description" maxlength="200" rows="3" placeholder="Description used in social previews."></textarea></label></div><div class="owner-seo-actions"><button class="button button-primary" type="submit">Save SEO settings</button><span id="owner-seo-status" class="owner-inline-status" role="status" aria-live="polite">Choose a listing to manage its metadata.</span></div></form></section>'+
      '<section class="owner-panel owner-promote-panel"><div class="owner-panel-heading"><span class="owner-step">06</span><div><h3>Promote your product</h3><p>Set one budget. Discover calculates the duration, badge, placement and editorial allowance automatically.</p></div></div><div class="owner-promotion-config"><label class="owner-select-label">Listing to promote<select id="owner-promotion-site"><option value="">Select a claimed listing</option></select></label><div class="budget-console"><div class="budget-readout"><span class="budget-readout-label">Selected budget</span><strong id="owner-budget-value">$5</strong><span class="budget-readout-note">USD · CUSTOM CAMPAIGN</span></div><div class="budget-instrument"><div class="budget-instrument-head"><label for="owner-budget">Campaign budget</label><span>1 USD = 1 day · max 60 days</span></div><input id="owner-budget" type="range" min="1" max="60" step="1" value="5" aria-label="Choose a promotion budget between one and sixty US dollars"><div class="budget-scale"><span>$1</span><span>$15</span><span>$30</span><span>$45</span><span>$60</span></div><div class="budget-milestones"><div class="budget-milestone is-blue"><strong>$5 · BLUE</strong>Homepage rotation unlocks</div><div class="budget-milestone is-gold"><strong>$10 · GOLD</strong>Gold promotional badge</div><div class="budget-milestone is-diamond"><strong>$20 · DIAMOND</strong>Diamond badge · 3 articles</div><div class="budget-milestone is-articles"><strong>$40 · EDITORIAL</strong>Up to 5 articles</div></div></div></div><div class="owner-promotion-preview" id="owner-promotion-preview"><div><span class="owner-promotion-label">Campaign duration</span><strong id="owner-promotion-days">5 days</strong></div><div><span class="owner-promotion-label">Promotion badge</span><strong id="owner-promotion-badge">Blue</strong></div><div><span class="owner-promotion-label">Placement</span><strong id="owner-promotion-placement">Homepage + category</strong></div><div><span class="owner-promotion-label">Editorial allowance</span><strong id="owner-promotion-articles">Up to 1 article</strong></div></div><p class="owner-promotion-disclaimer">All paid placements are labelled Sponsored. Editorial articles are original, reviewed and subject to editorial capacity. Rotation does not guarantee a fixed rank, impressions, visits, clicks, sales or indexing. Payment never guarantees editorial approval.</p><button class="button button-primary owner-paypal-button" id="owner-paypal-start" type="button" disabled>Continue to secure PayPal checkout ↗</button><p id="owner-paypal-status" class="owner-inline-status" role="status">PayPal credentials are not connected yet.</p><div class="owner-promotion-history-wrap"><strong>Promotion history &amp; article delivery</strong><div id="owner-promotion-history" class="owner-promotion-history"><div class="owner-empty">Choose a listing to view its campaigns.</div></div></div></div></section></div></section>'
  } else if(path==="/admin") {
    title="Admin dashboard | Nexauren Discover";description="Private editorial workspace for the Nexauren Discover directory.";robots="noindex,nofollow";
    content=pageIntro("EDITORIAL WORKSPACE","Admin dashboard","Find products, inspect prepared listings and send private approval links to their owners.")+
      '<section class="admin-panel admin-panel-premium"><div class="admin-auth" id="admin-auth"><div class="admin-auth-mark">N</div><p id="admin-message" role="status" aria-live="polite">Sign in with the authorized Google account to manage Nexauren Discover.</p><p id="admin-account" class="admin-account"></p><button class="button button-primary" id="admin-google-signin" type="button" disabled>Continue with Google <span aria-hidden="true">↗</span></button><button class="button button-quiet" id="admin-signout" type="button" hidden>Sign out</button></div>'+
      '<section class="admin-dashboard" id="admin-dashboard" hidden><div class="admin-dashboard-head"><div><p class="eyebrow">DIRECTORY OPERATIONS</p><h2>Editorial review</h2><p>Preview only. Listing information cannot be edited in this workspace.</p></div><button class="button button-quiet" id="admin-refresh" type="button">Refresh ↻</button></div>'+
      '<form id="admin-candidate-form" class="admin-candidate-form"><div><strong>Prepare a product listing</strong><p>Enter a public product URL and a public contact email. The source website may be in any language; Discover prepares the listing in English.</p></div><label>Product website URL<input name="website_url" type="url" placeholder="https://product.com" required></label><label>Founder or product contact email<input name="owner_email" type="email" placeholder="founder@product.com" required></label><button class="button button-primary" type="submit">Prepare draft <span aria-hidden="true">↗</span></button><p id="admin-candidate-message" class="form-message" role="status" aria-live="polite"></p></form>'+
      '<div class="admin-stats" id="admin-stats"></div><div class="admin-tabs" role="tablist" aria-label="Listing status"><button type="button" class="is-active" data-status="pending">Needs review</button><button type="button" data-status="awaiting_owner">Awaiting owner</button><button type="button" data-status="published">Published</button><button type="button" data-status="rejected">Declined</button></div>'+
      '<div class="admin-list-toolbar"><div><h3 id="admin-list-title">Listings to review</h3><p id="admin-list-description">Inspect the full preview before sending it to the owner.</p></div><span id="admin-list-count" class="result-count"></span></div><div id="admin-listings" class="admin-listings"></div></section><section class="admin-edit-review-panel"><div class="admin-dashboard-head"><div><p class="eyebrow">OWNER CHANGES</p><h2>Listing edit requests</h2><p>Review changes submitted by verified listing owners before they appear publicly.</p></div><button class="button button-quiet" id="admin-edits-refresh" type="button">Refresh ↻</button></div><div id="admin-listing-edits" class="admin-listing-edits"><div class="admin-empty">Loading pending owner changes…</div></div><p id="admin-edits-message" class="form-message" role="status" aria-live="polite"></p></section><section class="admin-editorial-panel"><div class="admin-dashboard-head"><div><p class="eyebrow">NEXAUREN NEWS</p><h2>Editorial articles</h2><p>Create original guides, product introductions and comparisons. Articles are not public until approved and published.</p></div><button class="button button-quiet" id="admin-editorial-refresh" type="button">Refresh ↻</button></div><form id="admin-editorial-form" class="admin-editorial-form"><input id="admin-editorial-id" name="article_id" type="hidden"><label>Related product listing <select id="admin-editorial-site" name="site_id"><option value="">No related listing</option></select></label><label>Promotional article slot <select id="admin-editorial-slot" name="promotion_slot_id"><option value="">No promotional slot — editorial article</option></select><small>Choose a paid article allowance to link this article to its campaign and product.</small></label><label>Article title<input id="admin-editorial-title" name="title" type="text" maxlength="120" required placeholder="A specific, useful headline"></label><label>Article excerpt<textarea id="admin-editorial-excerpt" name="excerpt" rows="2" maxlength="320" minlength="30" required placeholder="A clear summary for the News page."></textarea></label><label>Article content<textarea id="admin-editorial-body" name="body_markdown" rows="10" minlength="300" maxlength="30000" required placeholder="Write an original article with useful details, examples and limitations. Use ## for section headings and - for bullet points."></textarea><small>At least 150 original words before publication; 300–30,000 characters.</small></label><div class="admin-editorial-grid"><label>SEO title<input id="admin-editorial-seo-title" name="seo_title" type="text" maxlength="70"></label><label>Meta description<input id="admin-editorial-seo-description" name="seo_description" type="text" maxlength="160"></label></div><div class="admin-editorial-actions"><button class="button button-primary" type="submit" value="draft">Save draft</button><button class="button button-quiet" type="submit" value="pending_review">Submit for editorial review</button><button class="button button-quiet" id="admin-editorial-reset" type="button">New article</button></div><p id="admin-editorial-message" class="form-message" role="status" aria-live="polite"></p></form><div class="admin-editorial-toolbar"><label>Article status <select id="admin-editorial-status"><option value="draft">Drafts</option><option value="pending_review">Pending review</option><option value="published">Published</option><option value="rejected">Rejected</option><option value="archived">Archived</option></select></label><div id="admin-editorial-list" class="admin-editorial-list"><div class="admin-empty">Loading editorial articles…</div></div></div></section></section>';
  } else {
    return new Response("Not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex"}});
  }
  return htmlResponse(env,url,{title,description,ogTitle,ogDescription,content,canonical,robots,jsonLd,image});
}

export async function handleDirectoryRequest(request,env) {
  const url=new URL(request.url);
  const legacyListingRedirects = new Map([
    ["free-image-compressor","free-image-compressor"],
    ["free-image-compressor-compress-images-online-18706bca","free-image-compressor"],
    ["image-tools-for-android-edit-resize-and-convert--774cb173","image-tools-android"],
    ["image-tools-for-android-edit-resize-and-convert-images-774cb173","image-tools-android"]
  ]);
  const listingRouteMatch=url.pathname.match(/^\/listing\/([^/]+)\/?$/);
  if(listingRouteMatch) {
    let slug="";
    try{slug=decodeURIComponent(listingRouteMatch[1]);}catch{}
    if(slug)return new Response(null,{status:301,headers:{
      location:siteOrigin(env,url)+"/website/"+encodeURIComponent(slug),
      "cache-control":"public, max-age=86400"
    }});
  }
  const legacyListingMatch=url.pathname.match(/^\/discovery\/([^/]+)\/?$/);
  if(legacyListingMatch) {
    let oldSlug="";
    try { oldSlug=decodeURIComponent(legacyListingMatch[1]); } catch {}
    const newSlug=legacyListingRedirects.get(oldSlug);
    if(newSlug) return new Response(null,{status:301,headers:{
      location:siteOrigin(env,url)+"/website/"+encodeURIComponent(newSlug),
      "cache-control":"public, max-age=86400"
    }});
  }
  if(url.pathname.startsWith("/api/v1/discover/")) {
    return json({error:"legacy_api_retired",message:"This Discover build is now a website directory."},410);
  }
  if(url.pathname.startsWith("/api/v2/directory/")) {
    try { return await apiRequest(request,env,url); }
    catch(error) { return json({error:error.message||"request_failed"},error.status||500); }
  }
  if(url.pathname==="/robots.txt") {
    const body="User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nDisallow: /review/\nSitemap: "+siteOrigin(env,url)+"/sitemap.xml\n";
    return new Response(body,{headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public, max-age=300"}});
  }
  if(url.pathname==="/sitemap.xml") {
    if(!env.DB) return new Response("Sitemap database unavailable",{status:503});
    const [rows,categoryRows,countRow,articleRows]=await Promise.all([
      env.DB.prepare("SELECT slug,COALESCE(updated_at,published_at) AS lastmod FROM directory_sites WHERE status='published' ORDER BY updated_at DESC LIMIT 45000").all(),
      env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all(),
      env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE status='published'").first(),
      env.DB.prepare("SELECT slug,published_at FROM directory_articles WHERE status='published' ORDER BY published_at DESC LIMIT 45000").all()
    ]);
    const origin=siteOrigin(env,url);
    const totalPublished=Number(countRow?.total||0);
    const pages=["/","/about","/submit","/privacy","/terms","/pricing","/guidelines","/contact"];
    if(totalPublished>=DIRECTORY_LAUNCH_MINIMUM)pages.push("/categories");
    if((articleRows.results||[]).length)pages.push("/news");
    const urls=pages.map(path=>"<url><loc>"+origin+path+"</loc></url>");
    const populatedCategories=new Set((categoryRows.results||[]).filter(row=>Number(row.total)>0).map(row=>row.category_slug));
    for(const category of CATEGORIES) if(populatedCategories.has(category[0])) urls.push("<url><loc>"+origin+"/category/"+encodeURIComponent(category[0])+"</loc></url>");
    for(const site of rows.results||[]) urls.push("<url><loc>"+origin+"/website/"+encodeURIComponent(site.slug)+"</loc>"+(site.lastmod?"<lastmod>"+escapeHtml(String(site.lastmod).slice(0,10))+"</lastmod>":"")+"</url>");
    for(const article of articleRows.results||[]) urls.push("<url><loc>"+origin+"/news/"+encodeURIComponent(article.slug)+"</loc>"+(article.published_at?"<lastmod>"+escapeHtml(String(article.published_at).slice(0,10))+"</lastmod>":"")+"</url>");
    return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+urls.join("")+"</urlset>",{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public, max-age=300, s-maxage=900"}});
  }
  if(url.pathname.includes(".") && !url.pathname.endsWith("/")) {
    return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Assets unavailable",{status:503});
  }
  if(request.method==="GET"||request.method==="HEAD") {
    const response=await renderPublicPage(request,env,url);
    if(request.method==="HEAD") return new Response(null,{status:response.status,headers:response.headers});
    return response;
  }
  return new Response("Method not allowed",{status:405,headers:{allow:"GET, HEAD"}});
}
