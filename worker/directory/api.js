import { requireDiscoverUser } from "../discover/auth.js";
import { normalizeWebsiteUrl, validateDirectorySubmission, detectTextLanguage } from "./validation.js";
import { prepareEnglishListingMetadata } from "./translation.js";
import { captureAndStoreWebsiteScreenshot } from "./screenshot.js";
import { sendDirectoryEmail, notifyDirectoryAdmin } from "./notifications.js";
import { recordDirectorySearch } from "./analytics.js";

function siteOrigin(env,url) { try { return new URL(env.DIRECTORY_CANONICAL_ORIGIN || url.origin).origin; } catch { return url.origin; } }
const CATEGORIES = [
  ["tools-software","Tools & Software","Useful online tools and software for everyday work."],
  ["ai-technology","AI & Technology","Artificial intelligence, developer tools and emerging technology."],
  ["websites-platforms","Websites & Platforms","Useful websites, online platforms and digital destinations."],
  ["apps-games","Apps & Games","Mobile apps, desktop apps and independent games."],
  ["business-services","Business & Services","Products, services and resources that help people and businesses."],
  ["education-resources","Education & Learning","Learning platforms, guides and educational resources."],
  ["design-creativity","Design & Creativity","Design tools, creative resources and independent work."],
  ["ideas-inspiration","Ideas & Inspiration","Fresh ideas, practical discoveries and creative ways to work."],
  ["marketplace","Marketplace","Platforms to discover, buy, sell and distribute digital products, creative assets and online services."],
  ["other","Other Projects","Interesting independent projects that do not fit another category."]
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
function descriptionHtml(value) {
  const text=String(value||"").replace(/\r/g,"").trim();
  if(!text)return "";
  let paragraphs=text.split(/\n{2,}/).map(part=>part.replace(/\s+/g," ").trim()).filter(Boolean);
  if(paragraphs.length===1 && paragraphs[0].length>420) {
    const sentences=paragraphs[0].match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g)||[paragraphs[0]];
    paragraphs=[];let group="";
    for(const sentence of sentences){const next=(group+" "+sentence.trim()).trim();if(group&&next.length>420){paragraphs.push(group);group=sentence.trim();}else group=next;}
    if(group)paragraphs.push(group);
  }
  return paragraphs.map(part=>"<p>"+escapeHtml(part)+"</p>").join("");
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
    const bodyText=decodeHtml(cleanContent.replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ")).replace(/\s+/g," ").trim().slice(0,4000);
    const sourceParagraphs=[...cleanContent.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
      .map(match=>decodeHtml(match[1].replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ")).replace(/\s+/g," ").trim())
      .filter(value=>value.length>=45&&value.length<=700)
      .filter((value,index,array)=>array.indexOf(value)===index).slice(0,7);
    const structuredLongDescription=(sourceParagraphs.length?sourceParagraphs.join("\n\n"):bodyText).slice(0,4000);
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
    const listFeatures=[...cleanContent.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
      .map(match=>decodeHtml(match[1].replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()))
      .filter(value=>value.length>8&&value.length<180)
      .filter((value,index,array)=>array.indexOf(value)===index).slice(0,5);
    const headingFeatures=[...cleanContent.matchAll(/<(?:h2|h3)\b[^>]*>([\s\S]*?)<\/(?:h2|h3)>/gi)]
      .map(match=>decodeHtml(match[1].replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim()))
      .filter(value=>value.length>8&&value.length<120).slice(0,5);
    const features=listFeatures.length?listFeatures:headingFeatures;
    const shortDescription=heroParagraph.length>=40?heroParagraph:(metaDescription||bodyText.slice(0,600));
    return {
      title:h1||title,
      page_title:title,
      tagline:heroParagraph.slice(0,100),
      description:metaDescription||shortDescription,
      short_description:shortDescription,
      long_description:structuredLongDescription,
      image_url:image,favicon_url:favicon,gallery_urls:image?[image]:[],tags,features,
      language_code:language,declared_language:declaredLanguage||null,canonical_url:canonical,source_url:target.toString()
    };
  }
  return {};
}
export async function runDirectoryOwnerReminders() {
  // Retired owner-approval workflow: never send approval reminders.
  return {sent:0,checked:0,skipped:true,reason:"owner_approval_flow_disabled"};
}

function iconUrl(websiteUrl) { try{return new URL("/favicon.ico",websiteUrl).toString();}catch{return "";} }
function jsonArray(value) { try{const parsed=JSON.parse(value||"[]");return Array.isArray(parsed)?parsed:[];}catch{return [];} }
function pricingLabel(value) { return ({free:"Free",freemium:"Freemium",paid:"Paid","open-source":"Open source",unknown:"Pricing not specified"})[value]||"Pricing not specified"; }
function card(site,horizontal=false) {
  const name=escapeHtml(site.website_name),tagline=escapeHtml(site.tagline||""),description=escapeHtml(site.short_description||site.description||"");
  const category=escapeHtml(CATEGORY_MAP.get(site.category_slug)?.name||"Independent product");
  const host=escapeHtml(shortHost(site.website_url)),slug=encodeURIComponent(site.slug);
  const icon=site.favicon_url
    ?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">'
    :"";
  const initial=escapeHtml((site.website_name||"N").slice(0,1).toUpperCase());
  const tags=jsonArray(site.tags_json).slice(0,2).map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("");
  const featured=Number(site.is_featured||0)===1
    ?'<span class="editorial-chip">EDITOR’S PICK</span>'
    :"";
  const title='<h3><a href="/website/'+slug+'">'+name+'</a></h3>';
  const taglineMarkup=tagline?'<p class="site-tagline">'+tagline+'</p>':"";
  const hostMarkup='<p class="site-host">'+host+'</p>';
  const descriptionMarkup='<p class="site-description">'+description+'</p>';
  const tagsMarkup='<div class="site-card-tags">'+tags+'</div>';
  const bottom='<div class="site-card-bottom"><span class="pricing-pill">'+pricingLabel(site.pricing_model)+'</span><a class="card-cta button button-primary" href="/website/'+slug+'" aria-label="Explore '+name+'">Explore product <span aria-hidden="true">↗</span></a></div>';
  if(horizontal) {
    const featuredArtwork=site.image_url
      ?'<div class="featured-artwork"><img src="'+escapeHtml(site.image_url)+'" alt="'+name+' preview" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true"></div>'
      :'<div class="featured-artwork featured-artwork-placeholder"><div class="site-icon site-icon-featured"><span>'+initial+'</span>'+icon+'</div></div>';
    return '<article class="site-card site-card-featured site-card-horizontal">'+
      '<div class="featured-card-visual">'+featuredArtwork+(featured?'<span class="featured-seal">'+featured+'</span>':'')+'</div>'+
      '<div class="featured-card-content"><div class="featured-card-top"><span class="category-pill">'+category+'</span></div>'+
      title+taglineMarkup+hostMarkup+descriptionMarkup+tagsMarkup+bottom+'</div>'+
      '</article>';
  }
  return '<article class="site-card'+(featured?' site-card-featured':'')+'">'+
    '<div class="site-card-head"><div class="site-icon"><span>'+initial+'</span>'+icon+'</div>'+
    '<div class="site-card-badges">'+featured+'<span class="category-pill">'+category+'</span></div></div>'+
    title+taglineMarkup+hostMarkup+descriptionMarkup+tagsMarkup+bottom+
    '</article>';
}
const CATEGORY_VISUALS={
  "tools-software":["⚙","Practical utilities for everyday tasks."],
  "ai-technology":["✧","AI products, models and developer platforms."],
  "websites-platforms":["◉","Useful online destinations and services."],
  "apps-games":["▣","Mobile apps, desktop software and games."],
  "business-services":["↗","Tools and services for independent businesses."],
  "education-resources":["▤","Courses, learning platforms and study resources."],
  "design-creativity":["◒","Creative software, design and visual resources."],
  "ideas-inspiration":["✦","New ideas, launches and useful discoveries."],
  "marketplace":["◈","Places to sell, buy and deliver digital products."],
  "other":["◇","Other useful independent projects."]
};
function categoryCard(category) {
  const visual=CATEGORY_VISUALS[category.slug]||CATEGORY_VISUALS.other;
  return '<a class="category-card" href="/category/'+encodeURIComponent(category.slug)+'"><span class="category-symbol" aria-hidden="true">'+visual[0]+'</span><span class="category-card-copy"><span class="category-name">'+escapeHtml(category.name)+'</span><span class="category-description">'+escapeHtml(category.description||visual[1])+'</span></span><span class="category-arrow" aria-hidden="true">↗</span></a>';
}

async function getCategories(db) {
  try {
    const result=await db.prepare("SELECT slug,name,description FROM directory_categories WHERE is_active=1 ORDER BY sort_order,name").all();
    if(Array.isArray(result.results)&&result.results.length) return result.results;
  } catch {}
  return CATEGORIES.map(([slug,name,description])=>({slug,name,description}));
}
async function getSites(db,{query="",category="",limit=12,offset=0}={}) {
  const where=["status='published'"],values=[];
  if(category){where.push("category_slug=?");values.push(category);}
  if(query){where.push("(website_name LIKE ? OR tagline LIKE ? OR short_description LIKE ? OR long_description LIKE ? OR description LIKE ? OR tags_json LIKE ? OR website_url LIKE ?)");const term="%"+query.replace(/[\\%_]/g,"")+"%";values.push(term,term,term,term,term,term,term);}
  const clause=where.join(" AND ");
  const totalRow=await db.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE "+clause).bind(...values).first();
  const result=await db.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,is_featured,featured_order,published_at FROM directory_sites WHERE "+clause+" ORDER BY is_featured DESC,featured_order ASC,published_at DESC LIMIT ? OFFSET ?").bind(...values,limit,offset).all();
  return {items:Array.isArray(result.results)?result.results:[],total:Number(totalRow?.total||0)};
}
async function getFeaturedSites(db,limit=4) {
  const result=await db.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,is_featured,featured_order,published_at FROM directory_sites WHERE status='published' AND is_featured=1 ORDER BY featured_order ASC,published_at DESC LIMIT ?")
    .bind(Math.max(1,Math.min(8,Number(limit)||4))).all();
  return {items:Array.isArray(result.results)?result.results:[]};
}

async function getRelatedProducts(db,site,relationType="similar",limit=6) {
  const selected=await db.prepare(
    "SELECT s.id,s.slug,s.website_url,s.website_name,s.category_slug,s.description,s.tagline,s.short_description,s.long_description,s.tags_json,s.pricing_model,s.platforms_json,s.favicon_url,s.image_url,s.gallery_json,s.github_url,s.documentation_url,s.social_url,s.language_code,s.is_featured,s.featured_order,s.published_at " +
    "FROM directory_product_relations r JOIN directory_sites s ON s.id=r.related_site_id " +
    "WHERE r.site_id=? AND r.relation_type=? AND r.is_active=1 AND s.status='published' " +
    "ORDER BY r.display_order ASC,s.website_name ASC LIMIT ?"
  ).bind(site.id,relationType,limit).all();
  const items=Array.isArray(selected.results)?selected.results:[];
  if(relationType!=="similar"||items.length>=limit)return items;
  const excluded=[site.id,...items.map(item=>item.id)];
  const placeholders=excluded.map(()=>"?").join(",");
  const fallback=await db.prepare(
    "SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,is_featured,featured_order,published_at " +
    "FROM directory_sites WHERE status='published' AND category_slug=? AND id NOT IN ("+placeholders+") " +
    "ORDER BY is_featured DESC,featured_order ASC,published_at DESC LIMIT ?"
  ).bind(site.category_slug,...excluded,Math.max(0,limit-items.length)).all();
  return [...items,...(Array.isArray(fallback.results)?fallback.results:[])];
}

async function shell(env,requestUrl) {
  if(!env.ASSETS) return null;
  const assetUrl=new URL("/index.html",requestUrl);
  const response=await env.ASSETS.fetch(new Request(assetUrl,{headers:{accept:"text/html"}}));
  if(!response.ok) return null;
  return response.text();
}
function updateMeta(html,{title,description,canonical,image,type="website",jsonLd,robots="index,follow"}) {
  const set=(source,pattern,replacement,close="</head>") => pattern.test(source)?source.replace(pattern,replacement):source.replace(close,replacement+"\n"+close);
  const tag=(name,value)=>'<meta name="'+name+'" content="'+escapeHtml(value)+'">';
  const property=(name,value)=>'<meta property="'+name+'" content="'+escapeHtml(value)+'">';
  html=html.replace(/<title>[\s\S]*?<\/title>/i,"<title>"+escapeHtml(title)+"</title>");
  html=set(html,/<meta\s+name=["']description["'][^>]*>/i,tag("description",description));
  html=set(html,/<meta\s+name=["']robots["'][^>]*>/i,tag("robots",robots));
  html=set(html,/<link\s+rel=["']canonical["'][^>]*>/i,'<link rel="canonical" href="'+escapeHtml(canonical)+'">');
  html=set(html,/<meta\s+property=["']og:title["'][^>]*>/i,property("og:title",title));
  html=set(html,/<meta\s+property=["']og:description["'][^>]*>/i,property("og:description",description));
  html=set(html,/<meta\s+property=["']og:url["'][^>]*>/i,property("og:url",canonical));
  html=set(html,/<meta\s+property=["']og:type["'][^>]*>/i,property("og:type",type));
  html=set(html,/<meta\s+name=["']twitter:title["'][^>]*>/i,tag("twitter:title",title));
  html=set(html,/<meta\s+name=["']twitter:description["'][^>]*>/i,tag("twitter:description",description));
  if(image) {
    html=set(html,/<meta\s+property=["']og:image["'][^>]*>/i,property("og:image",image));
    html=set(html,/<meta\s+property=["']og:image:secure_url["'][^>]*>/i,property("og:image:secure_url",image));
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
  if(jsonLd) {
    html=html.replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi,"");
    html=html.replace("</head>",'<script type="application/ld+json">'+JSON.stringify(jsonLd).replace(/</g,"\\u003c")+'</script>\n</head>');
  }
  return html;
}
async function htmlResponse(env,url,{title,description,content,canonical,robots,jsonLd,image}={}) {
  const origin=siteOrigin(env,url);
  const source=await shell(env,url);
  if(!source) return new Response("Directory site assets are unavailable.",{status:503});
  const robotsValue=robots==="noindex,nofollow"?robots:(env.DIRECTORY_ROBOTS||robots||"index,follow");
  const html=updateMeta(source,{
    title:title||"Nexauren Discover",
    description:description||"Discover useful websites and independent projects.",
    canonical:canonical||origin+url.pathname,
    robots:robotsValue,
    jsonLd,image
  }).replace("<!--APP_CONTENT-->",content||"");
  const privatePage=url.pathname==="/admin"||url.pathname.startsWith("/review/")||url.pathname.startsWith("/manage/");
  return new Response(html,{
    status:200,
    headers:{
      "content-type":"text/html; charset=utf-8",
      "cache-control":privatePage?"no-store":"public, max-age=60, s-maxage=300, stale-while-revalidate=900",
      "x-content-type-options":"nosniff",
      "referrer-policy":privatePage?"no-referrer":"strict-origin-when-cross-origin",
      "x-robots-tag":robotsValue
    }
  });
}
function pageIntro(eyebrow,title,description) {
  return '<section class="page-intro"><p class="eyebrow">'+escapeHtml(eyebrow)+'</p><h1>'+title+'</h1><p>'+escapeHtml(description)+'</p></section>';
}
function siteGrid(items,emptyTitle="The directory is just getting started",emptyText="Discover useful independent products and websites.",gridClass="site-grid") {
  const horizontal=gridClass==="featured-grid";
  return items.length
    ? '<div class="'+gridClass+'">'+items.map(item=>card(item,horizontal)).join("")+'</div>'
    : '<div class="empty-state"><div class="empty-icon">✳</div><h2>'+escapeHtml(emptyTitle)+'</h2><p>'+escapeHtml(emptyText)+'</p><a class="button button-primary" href="/submit">Submit a website</a></div>';
}
function validMcpServiceRequest(request,env) {
  const expected=String(env.DISCOVER_MCP_API_KEY||"");
  const supplied=String(request.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
  if(!expected||!supplied)return false;
  let difference=expected.length^supplied.length;
  const length=Math.max(expected.length,supplied.length);
  for(let index=0;index<length;index+=1)difference|=(expected.charCodeAt(index)||0)^(supplied.charCodeAt(index)||0);
  return difference===0;
}
async function adminUser(request,env) {
  if(validMcpServiceRequest(request,env)) {
    return {id:"discover-mcp-service",email:env.DIRECTORY_ADMIN_EMAIL||"mcp@discover.nexaurenstory.com",role:"administrator",auth_method:"mcp_api_key"};
  }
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
  const length=Number(request.headers.get("content-length")||0);if(length>8000)return json({error:"payload_too_large"},413);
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
    const rawMetadata=await fetchWebsiteMetadata(value.website_url);
    if(!rawMetadata||!rawMetadata.source_url)return json({error:"website_unavailable",message:"We could not read this website. Check the URL and try again."},422);
    const metadata=await prepareEnglishListingMetadata(env.AI,rawMetadata);
    if(!metadata.image_url){
      const screenshotUrl=await captureAndStoreWebsiteScreenshot(env.BROWSER,env,value.website_url,nameFromUrl(value.website_url));
      if(screenshotUrl){metadata.image_url=screenshotUrl;metadata.gallery_urls=[screenshotUrl,...(metadata.gallery_urls||[])].slice(0,5);}
    }
    const websiteName=listingNameFromTitle(metadata.title,value.website_url);
    const shortDescription=String(metadata.short_description||metadata.description||"").trim().slice(0,600);
    const longDescription=String(metadata.long_description||shortDescription).trim().slice(0,4000);
    if(shortDescription.length<40||detectTextLanguage(shortDescription)!=="en")return json({error:"english_listing_required",message:"We could not prepare a reliable English description from this website. No submission was saved."},422);
    const category=guessCategory(metadata);
    const tags=JSON.stringify((metadata.tags||[]).slice(0,5));
    const features=JSON.stringify((metadata.features||[]).slice(0,5));
    const id=crypto.randomUUID();
    await env.DB.prepare("INSERT INTO directory_submissions (id,website_url,url_key,website_name,category_slug,description,contact_email,status,consent_at,metadata_json,metadata_fetched_at,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,source_type,owner_approval_status,detected_language,features_json,marketing_opt_in,marketing_opt_in_at) VALUES (?,?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,?,CURRENT_TIMESTAMP,?,?,?,?,?,?,?,?,?,?,?,?,'submitter','not_sent','en',?,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END)")
      .bind(id,value.website_url,value.url_key,websiteName,category,shortDescription,value.contact_email,JSON.stringify(metadata),
        String(metadata.tagline||shortDescription.slice(0,100)).slice(0,100),shortDescription,longDescription,tags,"unknown",JSON.stringify(metadata.platforms||["Web"]),
        metadata.favicon_url||iconUrl(value.website_url),metadata.image_url||null,JSON.stringify(metadata.gallery_urls||[]),
        metadata.github_url||null,metadata.documentation_url||null,metadata.social_url||null,features,value.marketing_opt_in?1:0,value.marketing_opt_in?1:0).run();
    await env.DB.prepare("UPDATE directory_submissions SET receipt_email_status='not_sent',email_status='not_sent' WHERE id=?").bind(id).run();
    await notifyDirectoryAdmin(env,{
      eventType:"new_submission",submissionId:id,
      payload:{website_name:websiteName,website_url:value.website_url,owner_email:value.contact_email,submitted_at:new Date().toISOString()},
      idempotencyKey:"discover-admin-new-submission-"+id
    });
    return json({ok:true,status:"pending",email_status:"not_sent",message:"Your website has been received. Our editorial team will review it. You will receive one email only after it is published."},201);
  }catch(error){
    if(String(error?.message||"").toLowerCase().includes("unique"))return json({error:"already_submitted",message:"This website has already been submitted."},409);
    const code=String(error?.message||"");
    if(code==="english_translation_unavailable")return json({error:code,message:"English translation is temporarily unavailable. Please try again later."},503);
    if(code==="source_language_unknown")return json({error:code,message:"We could not safely identify the language of this website."},422);
    if(code==="english_translation_failed")return json({error:code,message:"We could not prepare a reliable English draft. No submission was saved."},422);
    return json({error:"submission_failed",message:"We could not submit your website right now. Please try again."},500);
  }
}

async function apiRequest(request,env,url,executionContext) {
  if(!env.DB) return json({error:"database_unavailable"},503);
  const path=url.pathname;
  if(path==="/api/v2/directory/health") {
    return json({ok:true,service:"nexauren-directory",mode:"public-catalog-editorial",notifications:{admin_email_configured:Boolean(env.DIRECTORY_ADMIN_EMAIL),resend_configured:Boolean(env.RESEND_API_KEY)}});
  }
  if(path==="/api/v2/directory/client-config") {
    return json({
      apiKey:env.FIREBASE_API_KEY||"",
      authDomain:env.FIREBASE_AUTH_DOMAIN||"",
      projectId:env.FIREBASE_PROJECT_ID||"",
      appId:env.FIREBASE_WEB_APP_ID||"",
      analyticsAppId:"1:905571797091:web:f5a46cde59ff2bf663d056",
      measurementId:"G-4N8P7EJW4D"
    });
  }
  if(path==="/api/v2/directory/categories" && request.method==="GET") {
    const categories=await getCategories(env.DB);
    return json({categories},200,{"cache-control":"public, max-age=30, s-maxage=120"});
  }
  if(path==="/api/v2/directory/sites" && request.method==="GET") {
    const limit=Math.max(1,Math.min(48,Number.parseInt(url.searchParams.get("limit")||"12",10)||12));
    const offset=Math.max(0,Math.min(100000,Number.parseInt(url.searchParams.get("offset")||"0",10)||0));
    const query=String(url.searchParams.get("q")||url.searchParams.get("query")||"").trim().slice(0,120);
    const category=String(url.searchParams.get("category")||"").trim();
    if(category && !CATEGORIES.some(item=>item[0]===category))return json({error:"invalid_category"},400);
    const result=await getSites(env.DB,{query,category,limit,offset});
    if(query) {
      const record=recordDirectorySearch(env,request,query,result.items.length,category);
      if(executionContext&&typeof executionContext.waitUntil==="function")executionContext.waitUntil(record);
      else await record;
    }
    return json({items:result.items,limit,offset,next_offset:offset+result.items.length<result.total?offset+result.items.length:null},200,{"cache-control":"public, max-age=30, s-maxage=120"});
  }
  if(path==="/api/v2/directory/admin/operations" && request.method==="GET") {
    try {
      await adminUser(request,env);
      const [products,pending,searches,zeroSearches,contacts]=await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE status='published'").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM directory_submissions WHERE status='pending'").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='search' AND created_at>=datetime('now','-30 days')").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM directory_analytics_events WHERE event_type='search' AND result_count=0 AND created_at>=datetime('now','-30 days')").first(),
        env.DB.prepare("SELECT COUNT(DISTINCT lower(trim(contact_email))) AS total FROM directory_submissions WHERE trim(contact_email)<>''").first()
      ]);
      const zero=await env.DB.prepare(
        "SELECT MIN(search_query) AS query_text,COUNT(*) AS searches,MAX(created_at) AS last_seen,MAX(category_slug) AS category_slug " +
        "FROM directory_analytics_events WHERE event_type='search' AND result_count=0 AND COALESCE(search_query,'')<>'' " +
        "AND created_at>=datetime('now','-30 days') GROUP BY lower(search_query) ORDER BY searches DESC,last_seen DESC LIMIT 100"
      ).all();
      return json({ok:true,stats:{published_products:Number(products?.total||0),pending_submissions:Number(pending?.total||0),searches_30d:Number(searches?.total||0),zero_result_searches_30d:Number(zeroSearches?.total||0),contacts:Number(contacts?.total||0)},zero_result_searches:zero.results||[]});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/contacts" && request.method==="GET") {
    try {
      await adminUser(request,env);
      const requestedLimit=Number(url.searchParams.get("limit")||100);
      const requestedOffset=Number(url.searchParams.get("offset")||0);
      const limit=Number.isFinite(requestedLimit)?Math.max(1,Math.min(100,Math.floor(requestedLimit))):100;
      const offset=Number.isFinite(requestedOffset)?Math.max(0,Math.min(10000000,Math.floor(requestedOffset))):0;
      const [result,count]=await Promise.all([
        env.DB.prepare(
          "SELECT lower(trim(contact_email)) AS email_key,MIN(trim(contact_email)) AS email,COUNT(*) AS submissions,"+
          "MAX(submitted_at) AS last_seen,MAX(COALESCE(marketing_opt_in,0)) AS marketing_opt_in,MAX(marketing_opt_in_at) AS marketing_opt_in_at "+
          "FROM directory_submissions WHERE trim(contact_email)<>'' GROUP BY lower(trim(contact_email)) ORDER BY last_seen DESC,email ASC LIMIT ? OFFSET ?"
        ).bind(limit,offset).all(),
        env.DB.prepare("SELECT COUNT(DISTINCT lower(trim(contact_email))) AS total FROM directory_submissions WHERE trim(contact_email)<>''").first()
      ]);
      const contacts=result.results||[];
      const total=Number(count?.total||0);
      const nextOffset=offset+contacts.length<total?offset+contacts.length:null;
      return json({ok:true,contacts,total,limit,offset,next_offset:nextOffset});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/relations" && request.method==="GET") {
    try {
      await adminUser(request,env);
      const siteId=String(url.searchParams.get("site_id")||"").slice(0,80);
      const result=siteId
        ?await env.DB.prepare("SELECT r.id,r.site_id,r.related_site_id,r.relation_type,r.display_order,r.is_active,r.created_at,a.website_name AS site_name,a.slug AS site_slug,b.website_name AS related_name,b.slug AS related_slug FROM directory_product_relations r JOIN directory_sites a ON a.id=r.site_id JOIN directory_sites b ON b.id=r.related_site_id WHERE r.site_id=? ORDER BY r.relation_type,r.display_order,r.created_at DESC LIMIT 200").bind(siteId).all()
        :await env.DB.prepare("SELECT r.id,r.site_id,r.related_site_id,r.relation_type,r.display_order,r.is_active,r.created_at,a.website_name AS site_name,a.slug AS site_slug,b.website_name AS related_name,b.slug AS related_slug FROM directory_product_relations r JOIN directory_sites a ON a.id=r.site_id JOIN directory_sites b ON b.id=r.related_site_id WHERE r.is_active=1 ORDER BY r.created_at DESC LIMIT 200").all();
      return json({ok:true,relations:result.results||[]});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/relations" && request.method==="POST") {
    try {
      const admin=await adminUser(request,env),body=await request.json().catch(()=>({}));
      const siteId=String(body.site_id||"").slice(0,80),relatedSiteId=String(body.related_site_id||"").slice(0,80);
      const type=String(body.relation_type||"alternative"),order=Math.max(0,Math.min(100,Number.parseInt(body.display_order||"0",10)||0));
      if(!siteId||!relatedSiteId||siteId===relatedSiteId||!["alternative","similar"].includes(type))return json({error:"invalid_relation"},422);
      const [site,related]=await Promise.all([
        env.DB.prepare("SELECT id FROM directory_sites WHERE id=? AND status='published' LIMIT 1").bind(siteId).first(),
        env.DB.prepare("SELECT id FROM directory_sites WHERE id=? AND status='published' LIMIT 1").bind(relatedSiteId).first()
      ]);
      if(!site||!related)return json({error:"published_products_required"},422);
      await env.DB.prepare("INSERT INTO directory_product_relations (id,site_id,related_site_id,relation_type,display_order,created_by) VALUES (?,?,?,?,?,?) ON CONFLICT(site_id,related_site_id,relation_type) DO UPDATE SET display_order=excluded.display_order,is_active=1,updated_at=CURRENT_TIMESTAMP").bind(crypto.randomUUID(),siteId,relatedSiteId,type,order,admin.id).run();
      return json({ok:true,message:"Product relationship saved."},201);
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  const relationDelete=path.match(/^\/api\/v2\/directory\/admin\/relations\/([a-f0-9-]+)$/i);
  if(relationDelete&&request.method==="DELETE") {
    try{await adminUser(request,env);await env.DB.prepare("DELETE FROM directory_product_relations WHERE id=?").bind(relationDelete[1]).run();return json({ok:true});}
    catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  if(path==="/api/v2/directory/admin/integrations" && request.method==="GET") {
    try {
      await adminUser(request,env);
      return json({ok:true,integrations:{
        paypal_live:{credentials_configured:Boolean(env.PAYPAL_CLIENT_ID&&env.PAYPAL_CLIENT_SECRET),webhook_configured:Boolean(env.PAYPAL_WEBHOOK_ID),promotions_enabled:false},
        gmail:{credentials_configured:Boolean(env.GMAIL_OAUTH_CLIENT_ID&&env.GMAIL_OAUTH_CLIENT_SECRET&&env.GMAIL_TOKEN_ENCRYPTION_KEY)}
      }});
    }catch(error){return json({error:error.message||"admin_access_required"},error.status||401);}
  }
  const detailMatch=path.match(/^\/api\/v2\/directory\/sites\/([a-z0-9-]+)$/i);
  if(detailMatch&&request.method==="GET"){
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at,updated_at FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(detailMatch[1]).first();
    return site?json({site},200,{"cache-control":"public, max-age=60, s-maxage=300"}):json({error:"not_found"},404);
  }
  const ownerManageMatch=path.match(/^\/api\/v2\/directory\/owner-manage\/([a-f0-9]+)$/i);
  if(ownerManageMatch&&request.method==="GET"){
    const tokenHash=await sha256Hex(ownerManageMatch[1]);
    const row=await env.DB.prepare("SELECT id,slug,website_url,website_name,tagline,short_description,long_description,tags_json,features_json,platforms_json,updated_at FROM directory_sites WHERE owner_edit_token_hash=? AND status='published' AND datetime(owner_edit_expires_at)>datetime('now') LIMIT 1").bind(tokenHash).first();
    return row?json({listing:row}):json({error:"edit_link_invalid_or_expired",message:"This private edit link is invalid or has expired."},404);
  }
  if(ownerManageMatch&&request.method==="POST"){
    if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
    const tokenHash=await sha256Hex(ownerManageMatch[1]);
    const row=await env.DB.prepare("SELECT id,slug FROM directory_sites WHERE owner_edit_token_hash=? AND status='published' AND datetime(owner_edit_expires_at)>datetime('now') LIMIT 1").bind(tokenHash).first();
    if(!row)return json({error:"edit_link_invalid_or_expired",message:"This private edit link is invalid or has expired."},404);
    const body=await request.json().catch(()=>({}));
    const websiteName=String(body.website_name||"").trim().replace(/\s+/g," ").slice(0,80);
    const tagline=String(body.tagline||"").trim().replace(/\s+/g," ").slice(0,100);
    const shortDescription=String(body.short_description||"").trim().slice(0,600);
    const longDescription=String(body.long_description||"").replace(/\r/g,"").trim().slice(0,4000);
    const cleanList=value=>[...new Set((Array.isArray(value)?value:String(value||"").split(",")).map(item=>String(item||"").trim().replace(/\s+/g," ")).filter(Boolean))].slice(0,6).map(item=>item.slice(0,120));
    const tags=cleanList(body.tags),features=cleanList(body.features),platforms=cleanList(body.platforms);
    if(websiteName.length<2||shortDescription.length<40)return json({error:"invalid_listing",message:"Enter a product name and a short description of at least 40 characters."},422);
    const combined=[websiteName,tagline,shortDescription,longDescription,tags.join(" "),features.join(" ")].join(" ");
    if(detectTextLanguage(combined)!=="en")return json({error:"english_listing_required",message:"Please keep all public listing information in English."},422);
    await env.DB.prepare("UPDATE directory_sites SET website_name=?,description=?,tagline=?,short_description=?,long_description=?,tags_json=?,features_json=?,platforms_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND owner_edit_token_hash=? AND status='published'")
      .bind(websiteName,shortDescription,tagline,shortDescription,longDescription,JSON.stringify(tags),JSON.stringify(features),JSON.stringify(platforms),row.id,tokenHash).run();
    return json({ok:true,message:"Your product page has been updated.",public_url:siteOrigin(env,url)+"/website/"+encodeURIComponent(row.slug)});
  }
  if(path==="/api/v2/directory/submissions") return submitWebsite(request,env);
  if(path==="/api/v2/directory/admin/submissions" && request.method==="GET") {
    try {
      await adminUser(request,env);
      const status=["pending","awaiting_owner","published","rejected"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"pending";
      let result;
      if(status==="awaiting_owner")result=await env.DB.prepare("SELECT * FROM directory_submissions WHERE status='pending' AND owner_approval_status='awaiting_owner' ORDER BY submitted_at DESC LIMIT 100").all();
      else if(status==="pending")result=await env.DB.prepare("SELECT * FROM directory_submissions WHERE status='pending' ORDER BY submitted_at DESC LIMIT 100").all();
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
  const editMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([a-z0-9-]+)$/i);
  if(editMatch&&request.method==="PATCH") {
    try {
      await adminUser(request,env);
      const row=await env.DB.prepare("SELECT * FROM directory_submissions WHERE id=? AND status='pending' LIMIT 1").bind(editMatch[1]).first();
      if(!row) {
        // Backward-compatible MCP path: allow the existing edit_listing_preview
        // tool to target a published listing ID as well as a pending submission ID.
        const target=new URL(request.url);
        target.pathname="/api/v2/directory/admin/sites/"+encodeURIComponent(editMatch[1]);
        return await apiRequest(new Request(target.toString(),request),env,target);
      }
      const body=await request.json().catch(()=>({}));
      const cleanList=value=>[...new Set((Array.isArray(value)?value:String(value||"").split(",")).map(item=>String(item||"").trim().replace(/\s+/g," ")).filter(Boolean))].slice(0,8).map(item=>item.slice(0,120));
      const websiteName=String(body.website_name??row.website_name).trim().replace(/\s+/g," ").slice(0,80);
      const tagline=String(body.tagline??row.tagline).trim().replace(/\s+/g," ").slice(0,100);
      const shortDescription=String(body.short_description??row.short_description??row.description).trim().slice(0,600);
      const longDescription=String(body.long_description??row.long_description??"").replace(/\r/g,"").trim().slice(0,4000);
      const category=String(body.category_slug??row.category_slug);
      const pricing=String(body.pricing_model??row.pricing_model??"unknown");
      if(websiteName.length<2||shortDescription.length<40)return json({error:"invalid_listing",message:"Enter a product name and a short description of at least 40 characters."},422);
      if(!CATEGORIES.some(item=>item[0]===category))return json({error:"invalid_category",message:"Choose an active catalogue category."},422);
      if(!["unknown","free","freemium","paid","open-source"].includes(pricing))return json({error:"invalid_pricing_model"},422);
      if(detectTextLanguage([websiteName,tagline,shortDescription,longDescription].join(" "))!=="en")return json({error:"english_listing_required",message:"Keep the public listing in English."},422);
      const tags=cleanList(body.tags??jsonArray(row.tags_json));
      const features=cleanList(body.features??jsonArray(row.features_json));
      const platforms=cleanList(body.platforms??jsonArray(row.platforms_json));
      const requestedImage=String(body.image_url??row.image_url??"").trim();
      const requestedFavicon=String(body.favicon_url??row.favicon_url??"").trim();
      const imageUrl=requestedImage?await verifyImageUrl(requestedImage,row.website_url):null;
      const faviconUrl=requestedFavicon?await verifyImageUrl(requestedFavicon,row.website_url):null;
      await env.DB.prepare("UPDATE directory_submissions SET website_name=?,category_slug=?,description=?,tagline=?,short_description=?,long_description=?,tags_json=?,features_json=?,platforms_json=?,pricing_model=?,image_url=?,favicon_url=?,gallery_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
        .bind(websiteName,category,shortDescription,tagline,shortDescription,longDescription,JSON.stringify(tags),JSON.stringify(features),JSON.stringify(platforms),pricing,imageUrl,faviconUrl,JSON.stringify(imageUrl?[imageUrl]:[]),row.id).run();
      return json({ok:true,message:"Editorial preview saved. Review it and publish when ready."});
    }catch(error){return json({error:error.message||"editorial_update_failed"},error.status||500);}
  }
  const publishedEditMatch=path.match(/^\/api\/v2\/directory\/admin\/sites\/([a-z0-9-]+)$/i);
  if(publishedEditMatch&&request.method==="PATCH") {
    try {
      await adminUser(request,env);
      const row=await env.DB.prepare("SELECT * FROM directory_sites WHERE id=? AND status='published' LIMIT 1").bind(publishedEditMatch[1]).first();
      if(!row)return json({error:"published_listing_not_found"},404);
      const body=await request.json().catch(()=>({}));
      const cleanList=(value,fallback,maxItems=8)=>[...new Set((value===undefined?fallback:(Array.isArray(value)?value:String(value||"").split(","))).map(item=>String(item||"").trim().replace(/\s+/g," ")).filter(Boolean))].slice(0,maxItems).map(item=>item.slice(0,120));
      const websiteName=String(body.website_name??row.website_name).trim().replace(/\s+/g," ").slice(0,80);
      const tagline=String(body.tagline??row.tagline??"").trim().replace(/\s+/g," ").slice(0,100);
      const shortDescription=String(body.short_description??row.short_description??row.description??"").trim().replace(/\s+/g," ").slice(0,600);
      const longDescription=String(body.long_description??row.long_description??"").replace(/\r/g,"").trim().slice(0,4000);
      const category=String(body.category_slug??row.category_slug);
      const pricing=String(body.pricing_model??row.pricing_model??"unknown");
      const isFeatured=body.is_featured===undefined?Number(row.is_featured||0):(typeof body.is_featured==="boolean"?(body.is_featured?1:0):null);
      const featuredOrder=body.featured_order===undefined?Number(row.featured_order||0):Math.max(0,Math.min(10,Number.parseInt(body.featured_order,10)||0));
      const wordCount=(longDescription.match(/\b[\w'-]+\b/g)||[]).length;
      if(websiteName.length<2||tagline.length<5||shortDescription.length<40)return json({error:"invalid_listing",message:"Add a clear product name, tagline and short description before saving."},422);
      if(wordCount<150||wordCount>300)return json({error:"editorial_length_required",message:"The original editorial description must contain between 150 and 300 words. Current count: "+wordCount+"."},422);
      if(!CATEGORIES.some(item=>item[0]===category))return json({error:"invalid_category",message:"Choose an active catalogue category."},422);
      if(!["unknown","free","freemium","paid","open-source"].includes(pricing))return json({error:"invalid_pricing_model"},422);
      if(detectTextLanguage([websiteName,tagline,shortDescription,longDescription].join(" "))!=="en")return json({error:"english_listing_required",message:"Keep public catalogue listings in English."},422);
      const tags=cleanList(body.tags,jsonArray(row.tags_json));
      const features=cleanList(body.features,jsonArray(row.features_json));
      const platforms=cleanList(body.platforms,jsonArray(row.platforms_json),6);
      const sourceSubmissionId=row.source_submission_id||null;
      const statements=[
        env.DB.prepare("UPDATE directory_sites SET website_name=?,description=?,tagline=?,short_description=?,long_description=?,category_slug=?,tags_json=?,features_json=?,platforms_json=?,pricing_model=?,is_featured=?,featured_order=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='published'")
          .bind(websiteName,shortDescription,tagline,shortDescription,longDescription,category,JSON.stringify(tags),JSON.stringify(features),JSON.stringify(platforms),pricing,isFeatured,isFeatured?featuredOrder:0,row.id)
      ];
      if(sourceSubmissionId)statements.push(env.DB.prepare("UPDATE directory_submissions SET website_name=?,description=?,tagline=?,short_description=?,long_description=?,category_slug=?,tags_json=?,features_json=?,platforms_json=?,pricing_model=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='published'")
        .bind(websiteName,shortDescription,tagline,shortDescription,longDescription,category,JSON.stringify(tags),JSON.stringify(features),JSON.stringify(platforms),pricing,sourceSubmissionId));
      await env.DB.batch(statements);
      return json({ok:true,listing_id:row.id,slug:row.slug,category_slug:category,word_count:wordCount,updated_at:new Date().toISOString(),public_url:siteOrigin(env,url)+"/website/"+encodeURIComponent(row.slug),message:"Published listing updated. The existing public URL was preserved."});
    }catch(error){return json({error:error.message||"published_listing_update_failed"},error.status||500);}
  }
  const publishMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)\/publish$/i);
  if(publishMatch&&request.method==="POST") {
    try {
      await adminUser(request,env);
      const row=await env.DB.prepare("SELECT * FROM directory_submissions WHERE id=? LIMIT 1").bind(publishMatch[1]).first();
      if(!row)return json({error:"submission_not_found"},404);
      if(row.status==="published") {
        const existing=await env.DB.prepare("SELECT slug FROM directory_sites WHERE source_submission_id=? AND status='published' LIMIT 1").bind(row.id).first();
        return json({ok:true,already_published:true,public_url:existing?siteOrigin(env,url)+"/website/"+encodeURIComponent(existing.slug):null,email_status:row.email_status||"not_sent"});
      }
      if(row.status!=="pending")return json({error:"submission_not_pending"},409);
      const category=CATEGORIES.some(item=>item[0]===row.category_slug)?row.category_slug:"tools-software";
      const websiteName=String(row.website_name||"").trim().slice(0,80);
      const shortDescription=String(row.short_description||row.description||"").trim().slice(0,600);
      const longDescription=String(row.long_description||shortDescription).trim().slice(0,4000);
      if(websiteName.length<2||shortDescription.length<40||detectTextLanguage([websiteName,row.tagline,shortDescription,longDescription].join(" "))!=="en")return json({error:"listing_quality_check_failed",message:"This listing needs an accurate name and a complete English description before publication."},422);
      const duplicate=await env.DB.prepare("SELECT id,slug FROM directory_sites WHERE url_key=? AND status='published' LIMIT 1").bind(row.url_key).first();
      if(duplicate)return json({error:"already_published",message:"A public listing already exists for this website."},409);
      const faviconUrl=await verifyImageUrl(row.favicon_url||iconUrl(row.website_url),row.website_url);
      let imageUrl=await verifyImageUrl(row.image_url,row.website_url);
      if(!imageUrl) {
        const screenshot=await captureAndStoreWebsiteScreenshot(env.BROWSER,env,row.website_url,websiteName);
        if(screenshot)imageUrl=screenshot;
      }
      const tags=jsonArray(row.tags_json).slice(0,8);
      const features=jsonArray(row.features_json).slice(0,8);
      const platforms=jsonArray(row.platforms_json).slice(0,6);
      const id=crypto.randomUUID(),slug=makeSlug(websiteName,row.id);
      const existingHidden=await env.DB.prepare("SELECT id FROM directory_sites WHERE source_submission_id=? OR (url_key=? AND status='hidden') LIMIT 1").bind(row.id,row.url_key).first();
      const statement=existingHidden
        ?env.DB.prepare("UPDATE directory_sites SET slug=?,website_url=?,url_key=?,website_name=?,category_slug=?,description=?,tagline=?,short_description=?,long_description=?,tags_json=?,pricing_model=?,platforms_json=?,favicon_url=?,image_url=?,gallery_json=?,github_url=?,documentation_url=?,social_url=?,language_code='en',features_json=?,owner_email=NULL,owner_edit_token_hash=NULL,owner_edit_expires_at=NULL,owner_edit_issued_at=NULL,status='published',source_submission_id=?,published_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?")
          .bind(slug,row.website_url,row.url_key,websiteName,category,shortDescription,row.tagline||"",shortDescription,longDescription,JSON.stringify(tags),row.pricing_model||"unknown",JSON.stringify(platforms),faviconUrl,imageUrl,JSON.stringify(imageUrl?[imageUrl]:[]),row.github_url||null,row.documentation_url||null,row.social_url||null,JSON.stringify(features),row.id,existingHidden.id)
        :env.DB.prepare("INSERT INTO directory_sites (id,slug,website_url,url_key,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,features_json,owner_email,owner_edit_token_hash,owner_edit_expires_at,owner_edit_issued_at,status,source_submission_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'en',?,NULL,NULL,NULL,NULL,'published',?)")
          .bind(id,slug,row.website_url,row.url_key,websiteName,category,shortDescription,row.tagline||"",shortDescription,longDescription,JSON.stringify(tags),row.pricing_model||"unknown",JSON.stringify(platforms),faviconUrl,imageUrl,JSON.stringify(imageUrl?[imageUrl]:[]),row.github_url||null,row.documentation_url||null,row.social_url||null,JSON.stringify(features),row.id);
      await env.DB.batch([
        statement,
        env.DB.prepare("UPDATE directory_submissions SET status='published',category_slug=?,owner_approval_status='approved',owner_approved_at=CURRENT_TIMESTAMP,owner_approval_token_hash=NULL,owner_reminder_token_hash=NULL,owner_approval_expires_at=NULL,owner_reminder_sent_at=NULL,reviewed_at=CURRENT_TIMESTAMP,reviewed_by='editorial',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(category,row.id)
      ]);
      const publicUrl=siteOrigin(env,url)+"/website/"+encodeURIComponent(slug);
      let emailStatus="not_sent";
      const ownerEmail=validOwnerEmail(row.contact_email);
      if(ownerEmail) {
        emailStatus=await sendDirectoryEmail(env,{
          to:ownerEmail,idempotencyKey:"discover-publication-confirmation-"+row.id,
          subject:"Your website is now published on Nexauren Discover",
          text:"Hello,\n\nYour website has been published on Nexauren Discover.\n\nView your public listing: "+publicUrl+"\n\nThank you,\nNexauren Discover",
          html:"<p>Hello,</p><p>Your website has been published on Nexauren Discover.</p><p><a href='"+escapeHtml(publicUrl)+"'>View your public listing</a></p><p>Thank you,<br>Nexauren Discover</p>"
        });
      }
      await env.DB.prepare("UPDATE directory_submissions SET email_status=?,email_sent_at=CASE WHEN ?='accepted' THEN CURRENT_TIMESTAMP ELSE email_sent_at END,receipt_email_status='not_sent' WHERE id=? AND status='published'")
        .bind(emailStatus,emailStatus,row.id).run();
      if(ownerEmail&&emailStatus!=="accepted") {
        await notifyDirectoryAdmin(env,{eventType:"email_delivery_failed",submissionId:row.id,payload:{website_name:websiteName,website_url:row.website_url,owner_email:ownerEmail,mail_type:"publication confirmation"},idempotencyKey:"discover-admin-email-failed-"+row.id+"-published"});
      }
      return json({ok:true,status:"published",public_url:publicUrl,email_status:emailStatus,message:"The listing is public. The owner receives one confirmation email with the public link."});
    }catch(error){return json({error:error.message||"publication_failed"},error.status||500);}
  }
  const inviteMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)\/invite$/i);
  if(inviteMatch&&request.method==="POST")return json({error:"owner_approval_disabled",message:"Nexauren Discover now publishes through editorial review. No owner approval email is sent."},410);
  const ownerReviewMatch=path.match(/^\/api\/v2\/directory\/owner-review\/([a-f0-9]+)(?:\/(approve|decline))?$/i);
  if(ownerReviewMatch)return json({error:"owner_review_disabled",message:"This legacy owner approval flow has been retired."},410);
  const rejectMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)\/reject$/i);
  if(rejectMatch&&request.method==="POST"){
    try{
      await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const note=String(body.note||"").trim().slice(0,500);
      const row=await env.DB.prepare("SELECT id,contact_email,website_name,website_url FROM directory_submissions WHERE id=? AND status='pending' LIMIT 1").bind(rejectMatch[1]).first();
      if(!row)return json({error:"pending_submission_not_found"},404);
      await env.DB.prepare("UPDATE directory_submissions SET status='rejected',owner_approval_status='not_sent',review_note=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").bind(note,row.id).run();
      await notifyDirectoryAdmin(env,{
        eventType:"editorial_rejected",submissionId:row.id,
        payload:{website_name:row.website_name,website_url:row.website_url,owner_email:row.contact_email,note},
        idempotencyKey:"discover-admin-editorial-rejected-"+row.id
      });
      return json({ok:true,email_status:"not_sent",message:"The listing was declined. No email was sent."});
    }catch(error){return json({error:error.message||"reject_failed"},error.status||500);}
  }
  return json({error:"not_found"},404);
}

async function renderPublicPage(request,env,url) {
  if(!env.DB || !env.ASSETS) return new Response("Discover is not configured.",{status:503});
  const path=url.pathname;
  let content="",image=null;
  let title="Nexauren Discover — Discover useful websites and digital products";
  let description="Explore useful online tools, apps, AI products and independent websites, reviewed by the Nexauren Discover editorial team.";
  let canonical=siteOrigin(env,url)+path;
  let robots="index,follow";
  let jsonLd={"@context":"https://schema.org","@type":"WebPage","name":title,"url":canonical,"description":description,"isPartOf":{"@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)+"/"}};
  const categories=await getCategories(env.DB);
  if(path==="/") {
    const featured=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,is_featured,featured_order,published_at FROM directory_sites WHERE status='published' AND is_featured=1 ORDER BY featured_order ASC,published_at DESC LIMIT 4").all();
    const newest=await getSites(env.DB,{limit:8});
    title="Discover Useful Online Tools, AI Apps & Websites | Nexauren";
    description="Find useful online tools, AI products, creative apps and websites for work, study and creative projects. Explore categories and visit official sites.";
    const categoryChips=categories.slice(0,7).map(item=>'<a class="home-category-chip" href="/category/'+encodeURIComponent(item.slug)+'">'+escapeHtml(item.name)+'</a>').join("");
    const directoryItems=(newest.items||[]).filter(item=>Number(item.is_featured||0)!==1);
    content='<main class="discover-home">'+
      '<section class="home-discovery-tools"><form id="directory-search" class="home-searchbar" role="search"><span class="search-mark" aria-hidden="true">⌕</span><label class="sr-only" for="directory-search-input">Search tools, projects and products</label><input id="directory-search-input" name="q" type="search" placeholder="Search tools, projects or products…" maxlength="120"><button class="button button-primary" type="submit">Search ↗</button></form><nav class="home-category-rail" aria-label="Browse categories"><a class="home-category-chip active" href="/categories">All products</a>'+categoryChips+'</nav></section>'+
      '<section class="section-block featured-section"><div class="section-heading home-section-heading"><div><p class="eyebrow">EDITOR’S SELECTION</p><h1>Featured Today</h1><p>Worth a closer look. Selected products with useful features and clear use cases.</p></div><span class="home-section-note">Editorial highlights · not paid rankings</span></div>'+siteGrid(featured.results||[],"New highlights are on the way","Our editors are preparing a small selection of useful products.","featured-grid")+'</section>'+
      '<section id="search-results" class="section-block search-results" hidden><div class="section-heading"><div><p class="eyebrow">CATALOGUE SEARCH</p><h2 id="search-results-heading">Search results</h2></div></div><div id="site-results"></div></section>'+
      '<section class="section-block latest-section directory-section"><div class="section-heading home-section-heading"><div><p class="eyebrow">THE DISCOVER DIRECTORY</p><h2>Explore Directory</h2><p>Fresh discoveries. Browse independent products, practical tools and useful websites.</p></div><a class="text-link" href="/categories">All categories ↗</a></div>'+siteGrid(directoryItems,"The catalogue is getting started","New discoveries will appear here as they pass editorial review.","site-grid directory-grid")+'</section>'+
      '<section class="section-block category-section"><div class="section-heading"><div><p class="eyebrow">FIND YOUR SPACE</p><h2>Explore by category</h2><p>Choose an area and discover products built around it.</p></div><a class="text-link" href="/categories">View all ↗</a></div><div class="category-grid">'+categories.map(item=>categoryCard(item)).join("")+'</div></section>'+
      '<section class="submit-banner"><div><p class="eyebrow">HAVE SOMETHING USEFUL?</p><h2>Put your product on the map.</h2><p>Suggest a website. Our editors prepare the listing and review it before publication.</p></div><a class="button button-primary" href="/submit">Suggest a product <span aria-hidden="true">↗</span></a></section><span class="sr-only">Find the right tool. Make your next move.</span></main>';
    jsonLd={"@context":"https://schema.org","@graph":[{"@type":"Organization","@id":siteOrigin(env,url)+"/#organization","name":"Nexauren","url":"https://www.nexaurenstory.com/","logo":{"@type":"ImageObject","url":siteOrigin(env,url)+"/brand-icon.png","width":256,"height":256}},{"@type":"WebSite","@id":siteOrigin(env,url)+"/#website","name":"Nexauren Discover","url":siteOrigin(env,url)+"/","description":description,"publisher":{"@id":siteOrigin(env,url)+"/#organization"}}]};
  } else if(path==="/categories") {
    title="Explore all categories | Nexauren Discover";
    description="Browse the Nexauren Discover catalogue by tools, AI, business, education, apps, creativity and more.";
    content=pageIntro("EXPLORE THE DIRECTORY","Find your category","Start with the kind of product or task you have in mind.")+'<div class="category-grid category-grid-directory">'+categories.map(item=>categoryCard(item)).join("")+'</div>';
  } else if(path.startsWith("/category/")) {
    const slug=decodeURIComponent(path.slice("/category/".length));
    const category=categories.find(item=>item.slug===slug);
    if(!category)return new Response("Category not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex,nofollow"}});
    const listings=await getSites(env.DB,{category:slug,limit:48});
    const editorial=slug==="marketplace"?{
      title:"Digital Product Marketplaces & Online Storefronts | Nexauren",
      description:"Compare platforms for selling downloads, courses, creative work and digital services. Review storefront features, selling options and fees.",
      heading:"Marketplaces for digital products and services",
      intro:"Find platforms that help creators and businesses present, sell and deliver digital products, services and creative work.",
      body:'<section class="category-editorial-copy"><h2>Choose a marketplace around the way you sell</h2><p>Some marketplaces focus on downloadable files and creator products; others support courses, memberships, services or physical goods. The right fit depends on the product, the customer journey and the seller tools you need. Compare storefront presentation, digital delivery, payment options, customer access, analytics and the ability to manage discounts or recurring purchases.</p><p>Check fees, payment availability in your country, tax handling, refund rules and seller requirements directly with each provider. A free starting plan does not always mean that every transaction is free, and features can differ between plans or regions. Review how customer information is handled and whether you can export the data you need before committing a full catalogue.</p><h2>What to compare before choosing</h2><p>Start by listing the formats you sell, such as templates, software, music, courses or subscriptions. Then check file limits, delivery controls, licensing options, checkout methods and support for your target market. Test a small product purchase before moving a large catalogue. The listings below are independent editorial summaries to help you discover possible platforms; they are not endorsements or guarantees. Confirm current pricing, terms and country support on each official website.</p></section>'
    }:null;
    title=editorial?.title||category.name+": Useful Websites, Tools & Apps | Nexauren";
    description=editorial?.description||category.description||("Browse "+category.name.toLowerCase()+" selected for practical use.");
    content=pageIntro("CATALOGUE CATEGORY",escapeHtml(editorial?.heading||category.name),editorial?.intro||description)+
      (editorial?.body||"")+
      siteGrid(listings.items,"No listings in this category yet","We are reviewing new projects for this category. Check back soon.")+
      '<p class="category-footnote">Category pages and listings are independently reviewed by the Nexauren Discover editorial team. Check each provider for current features, pricing and terms.</p>';
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical,"mainEntity":{"@type":"ItemList","itemListOrder":"https://schema.org/ItemListOrderAscending","numberOfItems":listings.items.length,"itemListElement":listings.items.map((item,index)=>({"@type":"ListItem","position":index+1,"item":{"@type":"WebSite","name":item.website_name,"url":siteOrigin(env,url)+"/website/"+encodeURIComponent(item.slug)}}))}};
  } else if(path.startsWith("/website/")) {
    const slug=decodeURIComponent(path.slice("/website/".length));
    const site=await env.DB.prepare("SELECT s.id,s.slug,s.website_url,s.website_name,s.description,s.tagline,s.short_description,s.long_description,s.tags_json,s.features_json,s.platforms_json,s.favicon_url,s.image_url,s.gallery_json,s.github_url,s.documentation_url,s.social_url,s.language_code,s.published_at,s.updated_at FROM directory_sites s LEFT JOIN directory_submissions source ON source.id=s.source_submission_id WHERE s.slug=? AND s.status='published' AND (s.source_submission_id IS NULL OR (source.status='published' AND source.owner_approval_status='approved')) LIMIT 1").bind(slug).first();
    if(!site)return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>Product page unavailable | Nexauren Discover</title></head><body><main><h1>Product page unavailable</h1><p>This page may have been removed or its address may have changed.</p><a href="/">Nexauren Discover</a></main></body></html>',{status:404,headers:{"content-type":"text/html; charset=utf-8","x-robots-tag":"noindex,nofollow","cache-control":"no-store","referrer-policy":"no-referrer"}});
    const seoName=String(site.website_name||"").replace(/\s+/g," ").trim();
    const seoBenefit=String(site.tagline||"").replace(/\s+/g," ").trim();
    const titleSource=seoBenefit&&seoBenefit.toLowerCase()!==seoName.toLowerCase()
      ? seoName+" – "+seoBenefit
      : seoName;
    title=titleSource.length>65
      ? (titleSource.slice(0,62).replace(/\s+\S*$/,"").trim()||seoName.slice(0,65))
      : titleSource;
    const descriptionSource=String(site.short_description||site.description||"").replace(/\s+/g," ").trim();
    description=descriptionSource
      ? (descriptionSource.length>160
          ? (descriptionSource.slice(0,157).replace(/\s+\S*$/,"").trim()+"…")
          : descriptionSource)
      : "Visit the official website to explore "+seoName+".";
    const host=shortHost(site.website_url);
    const updatedDate=String(site.updated_at||site.published_at||"").slice(0,10);
    const tags=jsonArray(site.tags_json).slice(0,6),features=jsonArray(site.features_json).slice(0,8);
    const platforms=jsonArray(site.platforms_json).slice(0,6),gallery=jsonArray(site.gallery_json).slice(0,5);
    const heroImage=site.image_url||gallery[0]||"";
    const galleryHtml=gallery.length?'<div class="detail-gallery">'+gallery.map(item=>'<img src="'+escapeHtml(item)+'" alt="'+escapeHtml(site.website_name)+' screenshot" loading="lazy" referrerpolicy="no-referrer">').join("")+'</div>':"";
    const alternatives=await getRelatedProducts(env.DB,site,"alternative",8);
    const similar=await getRelatedProducts(env.DB,site,"similar",8);
    const alternativesMarkup='<section class="related-products-section"><div class="section-heading"><div><p class="eyebrow">PRODUCT ALTERNATIVES</p><h2>Alternatives to '+escapeHtml(site.website_name)+'</h2><p>Direct alternatives selected by the Nexauren Discover editorial team.</p></div><a class="text-link" href="/alternatives-to/'+encodeURIComponent(site.slug)+'">View comparison ↗</a></div>'+siteGrid(alternatives,"No direct alternatives have been reviewed yet","Similar products are shown separately below.","site-grid related-products-grid")+'</section>';
    const similarMarkup='<section class="related-products-section"><div class="section-heading"><div><p class="eyebrow">RELATED DISCOVERIES</p><h2>Similar products</h2><p>Other products in the same catalogue category, shown as discovery suggestions.</p></div></div>'+siteGrid(similar,"No similar products yet","More related products will appear as the catalogue grows.","site-grid related-products-grid")+'</section>';
    const links=[["github_url","GitHub"],["documentation_url","Documentation"],["social_url","Social media"]].filter(([key])=>site[key]).map(([key,label])=>'<a class="detail-secondary-link" href="'+escapeHtml(site[key])+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>').join("");
    content='<article class="website-detail">'+
      '<div class="detail-cover-frame"><img class="detail-cover" src="'+escapeHtml(heroImage)+'" alt="'+escapeHtml(site.website_name)+' product preview" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="detail-cover detail-cover-empty" hidden><span class="detail-cover-logo">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer">':"")+'</span><small>Product image unavailable</small></div></div>'+
      '<div class="detail-heading"><div class="site-icon site-icon-large">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':"")+'<span>'+escapeHtml(site.website_name.slice(0,1).toUpperCase())+'</span></div><div><p class="site-host">'+escapeHtml(host)+'</p></div></div>'+
      '<h1>'+escapeHtml(site.website_name)+'</h1>'+(site.tagline?'<p class="detail-tagline">'+escapeHtml(site.tagline)+'</p>':"")+
      '<div class="detail-description detail-description-structured">'+descriptionHtml(site.short_description||site.description)+'</div>'+
      (tags.length?'<div class="detail-tags">'+tags.map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+
      (platforms.length?'<div class="detail-facts">'+platforms.map(value=>'<span>'+escapeHtml(value)+'</span>').join("")+'</div>':"")+
      '<div class="detail-actions"><a class="button button-primary" href="'+escapeHtml(site.website_url)+'" target="_blank" rel="noopener noreferrer">Visit official website <span aria-hidden="true">↗</span></a>'+links+'<a class="button button-secondary" href="/alternatives-to/'+encodeURIComponent(site.slug)+'">Compare alternatives ↗</a></div>'+
      (features.length?'<section class="detail-long-description"><h2>Key features</h2><ul>'+features.map(feature=>'<li>'+escapeHtml(feature)+'</li>').join("")+'</ul></section>':"")+
      (site.long_description?'<section class="detail-long-description"><h2>About this product</h2>'+descriptionHtml(site.long_description)+'</section>':"")+galleryHtml+alternativesMarkup+similarMarkup+
      '<p class="detail-footnote">'+(updatedDate?'<span>Last editorial update: '+escapeHtml(updatedDate)+'. </span>':"")+'This listing is an independent editorial summary. Check the official website for current features, pricing and terms.</p></article>';
    jsonLd={"@context":"https://schema.org","@type":"WebPage","name":site.website_name,"url":siteOrigin(env,url)+"/website/"+encodeURIComponent(slug),"description":site.long_description||site.short_description||site.description,"image":site.image_url,...(updatedDate?{dateModified:updatedDate}:{}),"isPartOf":{"@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)}};
    image=site.image_url||site.favicon_url;
  } else if(path.startsWith("/alternatives-to/")) {
    const slug=decodeURIComponent(path.slice("/alternatives-to/".length));
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,is_featured,featured_order,published_at FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(slug).first();
    if(!site)return new Response("Product not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex,nofollow"}});
    const alternatives=await getRelatedProducts(env.DB,site,"alternative",12);
    const similar=await getRelatedProducts(env.DB,site,"similar",12);
    title="Alternatives to "+site.website_name+" | Nexauren Discover";
    description="Explore editorially compared alternatives and similar products to "+site.website_name+".";
    content=pageIntro("PRODUCT ALTERNATIVES","Alternatives to "+escapeHtml(site.website_name),"Compare direct alternatives and related products. Relationships are editorial and not influenced by paid placement.")+
      '<div class="alternative-source-card"><strong>'+escapeHtml(site.website_name)+'</strong><p>'+escapeHtml(site.short_description||site.description||"")+'</p><a class="text-link" href="/website/'+encodeURIComponent(site.slug)+'">Open original product ↗</a></div>'+
      '<section class="section-block related-products-section"><div class="section-heading"><div><p class="eyebrow">EDITORIAL COMPARISON</p><h2>Direct alternatives</h2><p>Products linked by the Discover editorial team as alternatives to this product.</p></div></div>'+
      siteGrid(alternatives,"No direct alternatives have been reviewed yet","Our editors have not verified direct alternatives for this product.","site-grid related-products-grid")+'</section>'+
      '<section class="section-block related-products-section"><div class="section-heading"><div><p class="eyebrow">RELATED DISCOVERIES</p><h2>Similar products</h2><p>Other products in the same catalogue category. Similarity does not mean they are identical.</p></div></div>'+
      siteGrid(similar,"No similar products yet","More products will appear as the catalogue grows.","site-grid related-products-grid")+'</section>';
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical,"about":{"@type":"WebSite","name":site.website_name,"url":site.website_url}};
  } else if(path==="/submit") {
    title="Submit your website | Nexauren Discover";
    description="Suggest a website and a contact email. Our editorial team reviews the listing and sends one confirmation if it is published.";
    content=pageIntro("INTRODUCE YOUR PRODUCT","Suggest a website","Start with the website URL and a contact email. Our editors prepare the preview and decide what goes into the catalogue.")+
      '<div class="form-layout"><form id="submission-form" class="submission-form" novalidate>'+
      '<div class="form-section-title"><span>01</span><div><strong>Website details</strong><small>We collect the product information from your public website.</small></div></div>'+
      '<div class="form-row"><label for="website_url">Product website URL</label><input id="website_url" name="website_url" type="url" placeholder="https://yourproduct.com" autocomplete="url" required maxlength="2048"></div>'+
      '<div class="form-section-title"><span>02</span><div><strong>Owner contact</strong><small>Your email stays private and is never shown on the product page.</small></div></div>'+
      '<div class="form-row"><label for="contact_email">Contact email</label><input id="contact_email" name="contact_email" type="email" placeholder="you@example.com" autocomplete="email" required maxlength="254"><small>This address stays private. We send one email only if the listing is published.</small></div>'+
      '<div class="honeypot" aria-hidden="true"><label for="company_website">Leave this field empty</label><input id="company_website" name="company_website" type="text" tabindex="-1" autocomplete="off"></div>'+
      '<label class="checkbox-row"><input id="confirmation" name="confirmation" type="checkbox" required><span>I own this product or am authorised to suggest it, and I agree to the Nexauren Discover editorial guidelines.</span></label>'+
      '<label class="checkbox-row marketing-consent-row"><input id="marketing_opt_in" name="marketing_opt_in" type="checkbox"><span>Send me occasional Nexauren Discover product updates and new discoveries. This is optional and I can unsubscribe at any time.</span></label>'+
      '<p class="form-message" id="form-message" role="status" aria-live="polite"></p><button class="button button-primary button-submit" type="submit">Submit website <span aria-hidden="true">↗</span></button>'+
      '<p class="form-smallprint">Free to suggest. No account is required. The editorial team reviews the page; you receive a single confirmation email if it goes live.</p></form>'+
      '<aside class="form-aside"><img class="aside-mark" src="/brand-icon.png" alt="" width="42" height="42" loading="lazy"><h2>Editorial review, handled for you.</h2><p>Our team gathers public details, checks the destination and prepares a clear English listing.</p><ul><li>Product name and summary</li><li>Official logo and preview image</li><li>Relevant category and tags</li><li>Manual quality and safety review</li></ul><div class="auto-detect-note">The owner receives only one email: a confirmation after the public page is live.</div></aside></div>';
  } else if(path==="/about") {
    title="How Nexauren Discover works";
    description="A curated catalogue of useful websites, online tools, apps and digital ideas.";
    content=pageIntro("HOW IT WORKS","A growing catalogue, reviewed by people","Nexauren Discover helps people find practical websites, tools and digital products through clear editorial listings.")+
      '<div class="content-panel"><h2>1. Explore the catalogue</h2><p>Browse categories or search for products by name, purpose and feature.</p><h2>2. Open a product page</h2><p>Each listing includes a short description, category, available features and a link to the official website. Check the official website for the latest terms and pricing.</p><h2>3. Suggest a useful website</h2><p>Submit its URL and a contact email. Our team checks the destination, prepares the public preview and makes the editorial decision.</p><h2>4. Publication confirmation</h2><p>If we publish the listing, the contact receives one confirmation email with the public page link. We do not send approval requests or reminders.</p><h2>Editorial standards</h2><p>We prioritise useful, accessible and clearly described products. We may decline duplicates, inaccessible sites, spam, phishing, malware, unsafe downloads, misleading claims or services whose rights and legitimacy cannot be reasonably established.</p><h2>Language</h2><p>Public catalogue listings are written in English. The official website may use other languages.</p><a class="button button-primary" href="/categories">Explore the catalogue</a></div>';
  } else if(path==="/privacy") {
    title="Privacy | Nexauren Discover";
    description="How Nexauren Discover uses public website information and contact details for editorial review.";
    content=pageIntro("POLICIES","Privacy","We use only the information needed to prepare, review, publish and maintain a product page.")+
      '<div class="content-panel"><h2>Website information</h2><p>We retrieve public product information such as the product name, descriptions, logo, images, tags and feature details to prepare the draft. Our editors may rewrite descriptions and titles in original language rather than copying the source website.</p><h2>Owner contact</h2><p>The contact email provided with a suggestion is private and is never displayed on the public product page. It is used for editorial correspondence and relevant listing notifications.</p><h2>Publication</h2><p>Publication is an editorial decision. A submitted website is not automatically published. Product highlights are selected editorially and are not paid placements.</p><h2>Operational catalogue analytics</h2><p>To improve the directory, we collect limited server-side usage measurements for public pages and catalogue searches. These records may include the public page path, product page viewed, a search phrase after automatic removal of email addresses, links and phone-like numbers, whether the search returned matches, the referring website hostname, broad device type, country code and event time. We do not store IP addresses, cookies, login identities, session identifiers or visitor profiles in this analytics record. These measurements are used in aggregate to understand popular pages, product interest and searches that need better results. Raw event records are deleted after 90 days.</p><h2>Optional Google Analytics</h2><p>Google Analytics is optional. Firebase Analytics is loaded only after a visitor selects “Accept analytics”. Until then, no Google Analytics events are sent. The preference is stored locally and can be changed at any time using the Analytics preferences link in the footer. Rejecting Google Analytics does not disable the essential, cookie-free aggregate operational measurements described above. Google Analytics is not loaded on private administration, review or owner-management pages.</p><h2>Daily operational report</h2><p>The Discover team receives an automated daily summary of aggregate page views, popular product pages, categories, searches, searches with no matches, referral sources, editorial queue activity and email delivery errors. The report does not include visitor identities or IP addresses.</p><h2>Support</h2><p>Owners can reply to our emails to request assistance, correction or removal. Privacy questions can be sent to nexaurenstore@gmail.com.</p></div>';
  } else if(path==="/terms") {
    title="Submission guidelines | Nexauren Discover";
    description="Guidelines for suggesting websites to the Nexauren Discover editorial catalogue.";
    content=pageIntro("GUIDELINES","Submission guidelines","These guidelines help keep product pages useful, accurate and respectful of their owners.")+
      '<div class="content-panel"><h2>Authorisation</h2><p>Submit only websites and content that you have the right to suggest. Do not impersonate a founder or claim affiliation where none exists.</p><h2>Owner approval</h2><p>Every submission is reviewed by the editorial team. Nexauren Discover may edit titles, descriptions, categories and tags to improve clarity and consistency.</p><h2>Accuracy</h2><p>Product names, descriptions, features, logos and images should accurately represent the real product. We may correct formatting and grammar while preserving the meaning of the source.</p><h2>Language</h2><p>The source website may be in any language. Nexauren Discover product pages are published in English.</p><h2>Quality and safety</h2><p>We may decline duplicates, inaccessible websites, spam, phishing, malware, unsafe downloads, copyright abuse, illegal content or products whose legitimacy cannot be reasonably verified.</p><h2>Free service</h2><p>Submissions and product pages are free. We never ask for passwords or payment details to review a listing.</p></div>';
  } else if(path.startsWith("/review/")) {
    title="Review your private draft | Nexauren Discover";
    description="Check your prepared product page and approve it before publication.";
    robots="noindex,nofollow";canonical=siteOrigin(env,url)+"/review";
    const token=decodeURIComponent(path.slice("/review/".length)),tokenHash=await sha256Hex(token);
    const row=await env.DB.prepare("SELECT id,website_url,website_name,tagline,short_description,long_description,tags_json,features_json,platforms_json,favicon_url,image_url,owner_approval_expires_at FROM directory_submissions WHERE (owner_approval_token_hash=? OR owner_reminder_token_hash=?) AND owner_approval_status='awaiting_owner' AND status='pending' AND datetime(owner_approval_expires_at)>datetime('now') LIMIT 1").bind(tokenHash,tokenHash).first();
    if(!row) {
      content=pageIntro("PRIVATE REVIEW","This draft link is unavailable","The private link may have expired or already been used. Reply to the email from Nexauren Discover if you need help.")+'<div class="content-panel"><p>No public product page was created by this link.</p></div>';
    } else {
      const tags=jsonArray(row.tags_json).slice(0,6),features=jsonArray(row.features_json).slice(0,8),platforms=jsonArray(row.platforms_json).slice(0,6);
      content=pageIntro("PRIVATE OWNER REVIEW","Review your product draft","Check the information below. Nothing is public until you approve this page.")+
        '<article class="owner-review-card">'+(row.image_url?'<img class="detail-cover" src="'+escapeHtml(row.image_url)+'" alt="'+escapeHtml(row.website_name)+' product preview" referrerpolicy="no-referrer">':"")+
        '<div class="detail-heading">'+(row.favicon_url?'<div class="site-icon site-icon-large"><img src="'+escapeHtml(row.favicon_url)+'" alt="" referrerpolicy="no-referrer"></div>':"")+'<p class="site-host">'+escapeHtml(shortHost(row.website_url))+'</p></div>'+
        '<h2>'+escapeHtml(row.website_name)+'</h2>'+(row.tagline?'<p class="detail-tagline">'+escapeHtml(row.tagline)+'</p>':"")+
        '<div class="detail-description detail-description-structured">'+descriptionHtml(row.short_description||"")+'</div>'+
        (tags.length?'<div class="detail-tags">'+tags.map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+
        (features.length?'<section class="detail-long-description"><h3>Key features</h3><ul>'+features.map(item=>'<li>'+escapeHtml(item)+'</li>').join("")+'</ul></section>':"")+
        (row.long_description?'<section class="detail-long-description"><h3>About this product</h3>'+descriptionHtml(row.long_description)+'</section>':"")+
        (platforms.length?'<p class="detail-facts">'+platforms.map(item=>'<span>'+escapeHtml(item)+'</span>').join("")+'</p>':"")+
        '<p class="owner-review-disclaimer">By approving, you confirm that you own or are authorised to represent this product and that the information is accurate. The listing is free. Approval publishes this page. No account is required.</p>'+
        '<div class="owner-review-actions"><button class="button button-primary" id="owner-approve" type="button">Approve &amp; publish</button><button class="button button-quiet" id="owner-decline" type="button">Decline listing</button></div>'+
        '<p class="form-message" id="owner-review-message" role="status" aria-live="polite"></p><p class="detail-footnote">Private link · Expires in 7 days · One reminder may be sent during the final 48 hours</p></article>';
    }
  } else if(path.startsWith("/manage/")) {
    title="Edit your product page | Nexauren Discover";
    description="Private owner editor for your published Nexauren Discover page.";
    robots="noindex,nofollow";canonical=siteOrigin(env,url)+"/manage";
    const token=decodeURIComponent(path.slice("/manage/".length)),tokenHash=await sha256Hex(token);
    const row=await env.DB.prepare("SELECT website_url,website_name,tagline,short_description,long_description,tags_json,features_json,platforms_json FROM directory_sites WHERE owner_edit_token_hash=? AND status='published' AND datetime(owner_edit_expires_at)>datetime('now') LIMIT 1").bind(tokenHash).first();
    if(!row) {
      content=pageIntro("PRIVATE EDIT","This edit link is unavailable","The private link may have expired. Reply to your Nexauren Discover publication email if you need a new one.")+'<div class="content-panel"><p>Your public page remains unchanged.</p></div>';
    } else {
      const tags=jsonArray(row.tags_json).join(", "),features=jsonArray(row.features_json).join(", "),platforms=jsonArray(row.platforms_json).join(", ");
      content=pageIntro("PRIVATE OWNER EDIT","Update your product page","Make changes to your published information. This link is private and does not require an account.")+
        '<div class="form-layout"><form id="owner-edit-form" class="submission-form owner-edit-form">'+
        '<div class="form-row"><label for="edit_website_name">Product name</label><input id="edit_website_name" name="website_name" value="'+escapeHtml(row.website_name)+'" required maxlength="80"></div>'+
        '<div class="form-row"><label for="edit_tagline">Tagline</label><input id="edit_tagline" name="tagline" value="'+escapeHtml(row.tagline||"")+'" maxlength="100"></div>'+
        '<div class="form-row"><label for="edit_short_description">Short description</label><textarea id="edit_short_description" name="short_description" rows="4" required minlength="40" maxlength="600">'+escapeHtml(row.short_description||"")+'</textarea></div>'+
        '<div class="form-row"><label for="edit_long_description">Full description</label><textarea id="edit_long_description" name="long_description" rows="9" maxlength="4000">'+escapeHtml(row.long_description||"")+'</textarea><small>Use a blank line between paragraphs.</small></div>'+
        '<div class="form-row"><label for="edit_tags">Tags</label><input id="edit_tags" name="tags" value="'+escapeHtml(tags)+'" maxlength="220"><small>Separate tags with commas.</small></div>'+
        '<div class="form-row"><label for="edit_features">Key features</label><textarea id="edit_features" name="features" rows="4">'+escapeHtml(features)+'</textarea><small>Separate features with commas.</small></div>'+
        '<div class="form-row"><label for="edit_platforms">Platforms</label><input id="edit_platforms" name="platforms" value="'+escapeHtml(platforms)+'" maxlength="180"></div>'+
        '<p class="form-message" id="owner-edit-message" role="status" aria-live="polite"></p><button class="button button-primary" type="submit">Save changes</button><p class="form-smallprint">Private edit link · Expires in 180 days · Keep this link secure.</p></form>'+
        '<aside class="form-aside"><div class="aside-mark">N</div><h2>Your public page stays available.</h2><p>Changes are applied to the public page after you save them. This private editor is separate from the public share link.</p><a class="button button-quiet" href="'+escapeHtml(row.website_url)+'" target="_blank" rel="noopener noreferrer">Visit official website ↗</a></aside></div>';
    }
  } else if(path==="/admin") {
    title="Editorial workspace | Nexauren Discover";description="Private editorial workspace for researching, editing and publishing reviewed catalogue listings.";robots="noindex,nofollow";
    content=pageIntro("EDITORIAL WORKSPACE","Admin dashboard","Research websites, inspect generated previews, edit listing details and publish approved discoveries to the public catalogue.")+
      '<section class="admin-panel admin-panel-premium"><div class="admin-auth" id="admin-auth"><div class="admin-auth-mark">N</div><p id="admin-message" role="status" aria-live="polite">Sign in with the authorized Google account to manage Nexauren Discover.</p><p id="admin-account" class="admin-account"></p><button class="button button-primary" id="admin-google-signin" type="button" disabled>Continue with Google <span aria-hidden="true">↗</span></button><button class="button button-quiet" id="admin-signout" type="button" hidden>Sign out</button></div>'+
      '<section class="admin-dashboard" id="admin-dashboard" hidden><div class="admin-dashboard-head"><div><p class="eyebrow">DIRECTORY OPERATIONS</p><h2>Editorial review</h2><p>Review the preview, edit the fields and publish the best discoveries. Contacts are emailed only after publication.</p></div><button class="button button-quiet" id="admin-refresh" type="button">Refresh ↻</button></div>'+
      '<form id="admin-candidate-form" class="admin-candidate-form"><div><strong>Prepare a product listing</strong><p>Enter a website URL and a contact email. We fetch public metadata and prepare an editable English preview for the editorial team.</p></div><label>Product website URL<input name="website_url" type="url" placeholder="https://product.com" required></label><label>Contact email<input name="owner_email" type="email" placeholder="contact@example.com" required></label><button class="button button-primary" type="submit">Generate preview <span aria-hidden="true">↗</span></button><p id="admin-candidate-message" class="form-message" role="status" aria-live="polite"></p></form>'+
      '<div class="admin-stats" id="admin-stats"></div><div class="admin-tabs" role="tablist" aria-label="Listing status"><button type="button" class="is-active" data-status="pending">Needs review</button><button type="button" data-status="published">Published</button><button type="button" data-status="rejected">Declined</button></div>'+
      '<div class="admin-management-nav" role="tablist" aria-label="Admin tools"><button type="button" class="is-active" data-admin-panel="listings">Listings</button><button type="button" data-admin-panel="searches">No-result searches</button><button type="button" data-admin-panel="contacts">Email contacts</button><button type="button" data-admin-panel="relations">Alternatives &amp; similar</button><button type="button" data-admin-panel="emails">Email centre</button><button type="button" data-admin-panel="promotions">Promotions</button></div>'+
      '<div class="admin-management-panel" data-admin-area="listings"><div class="admin-list-toolbar"><div><h3 id="admin-list-title">Listings to review</h3><p id="admin-list-description">Inspect the full preview before sending it to the owner.</p></div><span id="admin-list-count" class="result-count"></span></div><div id="admin-listings" class="admin-listings"></div></div>'+
      '<section class="admin-management-panel" data-admin-area="searches" hidden><div class="admin-list-toolbar"><div><h3>Searches with no matches</h3><p>Use real visitor demand to discover products the catalogue is missing.</p></div><button class="button button-quiet" data-refresh-panel="searches" type="button">Refresh ↻</button></div><div class="admin-ops-stats" id="admin-ops-stats"></div><div class="admin-zero-results" id="admin-zero-results"><p>Sign in to load search demand.</p></div></section>'+
      '<section class="admin-management-panel" data-admin-area="contacts" hidden><div class="admin-list-toolbar"><div><h3>Contact registry</h3><p>Every unique submission email, including contacts from older submissions.</p></div><button class="button button-quiet" data-refresh-panel="contacts" type="button">Refresh ↻</button></div><div class="admin-contact-note">Editorial contacts are private. Historical contacts are not automatically subscribed to marketing. Promotional emails require explicit consent.</div><div class="admin-contact-list-meta"><span id="admin-contact-count" role="status">Sign in to load contacts.</span><button class="button button-quiet" id="admin-contacts-more" type="button" hidden>Load more contacts</button></div><div class="admin-contact-table-wrap"><table class="admin-contact-table"><thead><tr><th>Email</th><th>Submissions</th><th>Last contact</th><th>Marketing</th></tr></thead><tbody id="admin-contacts"><tr><td colspan="4">Sign in to load contacts.</td></tr></tbody></table></div></section>'+
      '<section class="admin-management-panel" data-admin-area="relations" hidden><div class="admin-list-toolbar"><div><h3>Product alternatives and similar products</h3><p>Curate product-to-product relationships. These appear publicly on product pages and comparison pages.</p></div><button class="button button-quiet" data-refresh-panel="relations" type="button">Refresh ↻</button></div><form class="admin-relation-form" id="admin-relation-form"><label>Original product<select name="site_id" id="relation-site" required><option value="">Choose product</option></select></label><label>Related product<select name="related_site_id" id="relation-related-site" required><option value="">Choose product</option></select></label><label>Relationship<select name="relation_type"><option value="alternative">Direct alternative</option><option value="similar">Similar product</option></select></label><label>Display order<input name="display_order" type="number" min="0" max="100" value="0"></label><button class="button button-primary" type="submit">Save relationship ↗</button><p class="form-message" id="admin-relation-message" role="status" aria-live="polite"></p></form><div class="admin-relation-list" id="admin-relation-list"><p>Sign in to load product relationships.</p></div></section>'+
      '<section class="admin-management-panel" data-admin-area="emails" hidden><div class="admin-list-toolbar"><div><h3>Gmail email centre</h3><p>Prepare targeted emails. Promotional bulk delivery is restricted to contacts with explicit marketing consent.</p></div></div><div class="admin-integration-grid" id="admin-email-integration"></div><form class="admin-email-form" id="admin-email-form"><label>Subject<input name="subject" required maxlength="120" placeholder="A new collection from Nexauren Discover"></label><label>Message<textarea name="body_text" required maxlength="5000" rows="6" placeholder="Write your message."></textarea></label><label>Recipients<select name="audience"><option value="all_opted_in">All marketing opt-ins</option><option value="selected_opted_in">Specific opted-in emails</option></select></label><label>Individual email addresses<textarea name="selected_emails" rows="2" placeholder="One email per line"></textarea></label><button class="button button-primary" type="submit" disabled>Send with Gmail</button><p id="admin-email-message" class="form-message" role="status" aria-live="polite">Gmail OAuth is not connected yet. Sending remains disabled until the secure connection is ready.</p></form></section>'+
      '<section class="admin-management-panel" data-admin-area="promotions" hidden><div class="admin-list-toolbar"><div><h3>Premium promotion controls</h3><p>Blue, Gold and Diamond placements activate only after PayPal confirms a captured payment and product ownership is verified.</p></div></div><div class="admin-integration-grid" id="admin-promo-integration"></div><div class="admin-promo-badge-preview"><span class="premium-seal seal-quick">QUICK HIGHLIGHT</span><span class="premium-seal seal-blue">BLUE SPOTLIGHT</span><span class="premium-seal seal-gold">GOLD SPOTLIGHT</span><span class="premium-seal seal-diamond">DIAMOND SPOTLIGHT</span></div></section></section></section>';
  } else {
    return new Response("Not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex,nofollow","cache-control":"no-store"}});
  }
  return htmlResponse(env,url,{title,description,content,canonical,robots,jsonLd,image});
}
export async function handleDirectoryRequest(request,env,executionContext) {
  const url=new URL(request.url);
  // Keep every public brand endpoint on the supplied compass artwork.
  const brandAliasPaths=["/favicon.svg","/apple-touch-icon.png","/social-preview.jpg","/social-preview.svg"];
  if(brandAliasPaths.includes(url.pathname)) {
    return Response.redirect(new URL("/brand-icon.png",url),308);
  }
  if(url.pathname==="/brand-icon.png") {
    if(request.method!=="GET"&&request.method!=="HEAD") {
      return new Response("Method not allowed",{status:405,headers:{allow:"GET, HEAD"}});
    }
    if(!env.ASSETS) return new Response("Brand image unavailable",{status:503,headers:{"cache-control":"no-store"}});
    const assetUrl=new URL("/brand-icon.png",url);
    const asset=await env.ASSETS.fetch(new Request(assetUrl,{method:"GET"}));
    const actual=String(asset.headers.get("content-type")||"").toLowerCase();
    if(!asset.ok||!actual.startsWith("image/png")) {
      return new Response("Brand image not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
    }
    const headers=new Headers(asset.headers);
    headers.set("content-type","image/png");
    headers.set("cache-control","public, max-age=31536000, immutable");
    headers.set("x-content-type-options","nosniff");
    return new Response(request.method==="HEAD"?null:asset.body,{status:asset.status,headers});
  }
  if(url.pathname.startsWith("/discovery/")) {
    return new Response("This legacy product page is no longer available.",{status:410,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex,nofollow","cache-control":"no-store"}});
  }
  if(url.pathname.startsWith("/api/v1/discover/")) {
    return json({error:"legacy_api_retired",message:"This Discover build is now a website directory."},410);
  }
  if(url.pathname.startsWith("/api/v2/directory/")) {
    try { return await apiRequest(request,env,url,executionContext); }
    catch(error) { return json({error:error.message||"request_failed"},error.status||500); }
  }
  if(url.pathname==="/robots.txt") {
    const body="User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /mcp\nDisallow: /admin\nDisallow: /review/\nDisallow: /manage/\nSitemap: "+siteOrigin(env,url)+"/sitemap.xml\n";
    return new Response(body,{headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public, max-age=300"}});
  }
  const SITEMAP_PAGE_SIZE = 45000;
  const sitemapHeaders={"content-type":"application/xml; charset=utf-8","cache-control":"no-store, max-age=0, must-revalidate","x-content-type-options":"nosniff"};
  const sitemapResponse=(xml,status=200)=>new Response(request.method==="HEAD"?null:xml,{status,headers:sitemapHeaders});
  const publicListingFilter="s.status='published' AND (s.source_submission_id IS NULL OR (source.status='published' AND source.owner_approval_status='approved'))";
  if(url.pathname==="/sitemap.xml") {
    try {
      const origin=siteOrigin(env,url);
      const countRow=await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites s LEFT JOIN directory_submissions source ON source.id=s.source_submission_id WHERE "+publicListingFilter).first();
      const productPages=Math.ceil(Number(countRow?.total||0)/SITEMAP_PAGE_SIZE);
      const children=["/sitemap-static.xml",...Array.from({length:productPages},(_,index)=>"/sitemap-products-"+(index+1)+".xml")];
      const entries=children.map(path=>"<sitemap><loc>"+escapeHtml(origin+path)+"</loc></sitemap>").join("");
      return sitemapResponse('<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+entries+"</sitemapindex>");
    } catch(error) {
      console.warn("Discover sitemap index failed",error?.message||"unknown_error");
      return new Response("Sitemap unavailable",{status:503,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
    }
  }
  if(url.pathname==="/sitemap-static.xml") {
    const origin=siteOrigin(env,url);
    const paths=["/","/categories","/submit","/about","/privacy","/terms"];
    const categories=await getCategories(env.DB);
    const publicPaths=[...paths,...categories.map(item=>"/category/"+encodeURIComponent(item.slug))];
    const entries=publicPaths.map(path=>"<url><loc>"+escapeHtml(origin+path)+"</loc></url>").join("");
    return sitemapResponse('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+entries+"</urlset>");
  }
  const productSitemapMatch=url.pathname.match(/^\/sitemap-products-(\d+)\.xml$/);
  if(productSitemapMatch) {
    try {
      const origin=siteOrigin(env,url),page=Number(productSitemapMatch[1]);
      const countRow=await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites s LEFT JOIN directory_submissions source ON source.id=s.source_submission_id WHERE "+publicListingFilter).first();
      const total=Number(countRow?.total||0),pages=Math.ceil(total/SITEMAP_PAGE_SIZE);
      if(!Number.isSafeInteger(page)||page<1||page>pages)return new Response("Sitemap page not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex,nofollow"}});
      const rows=await env.DB.prepare("SELECT s.slug,s.image_url,COALESCE(s.updated_at,s.published_at) AS lastmod FROM directory_sites s LEFT JOIN directory_submissions source ON source.id=s.source_submission_id WHERE "+publicListingFilter+" ORDER BY s.published_at DESC LIMIT ? OFFSET ?")
        .bind(SITEMAP_PAGE_SIZE,(page-1)*SITEMAP_PAGE_SIZE).all();
      const entries=(rows.results||[]).map(row=>"<url><loc>"+escapeHtml(origin+"/website/"+encodeURIComponent(row.slug))+"</loc>"+(row.lastmod?"<lastmod>"+escapeHtml(String(row.lastmod).slice(0,10))+"</lastmod>":"")+(row.image_url?'<image:image><image:loc>'+escapeHtml(row.image_url)+'</image:loc></image:image>':"")+"</url>").join("");
      return sitemapResponse('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+entries+"</urlset>");
    } catch(error) {
      console.warn("Discover product sitemap failed",error?.message||"unknown_error");
      return new Response("Product sitemap unavailable",{status:503,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
    }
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
