import { requireDiscoverUser } from "../discover/auth.js";
import { validateDirectorySubmission } from "./validation.js";

function siteOrigin(env,url) { try { return new URL(env.DIRECTORY_CANONICAL_ORIGIN || url.origin).origin; } catch { return url.origin; } }
const CATEGORIES = [
  ["tools-software","Ferramentas e software","Ferramentas online e programas úteis para tarefas do dia a dia."],
  ["ai-technology","IA e tecnologia","Inteligência artificial, tecnologia e ferramentas para criadores e programadores."],
  ["websites-platforms","Sites e plataformas","Sites, plataformas digitais e serviços online úteis."],
  ["apps-games","Aplicações e jogos","Aplicações móveis, programas para computador e jogos independentes."],
  ["business-services","Negócios e serviços","Serviços, produtos e recursos que ajudam pessoas e empresas."],
  ["education-resources","Educação e aprendizagem","Cursos, recursos educativos e plataformas de aprendizagem."],
  ["design-creativity","Design e criatividade","Ferramentas de design, recursos visuais e projetos criativos."],
  ["other","Outros projetos","Projetos independentes interessantes que não se enquadram noutras categorias."]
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
async function fetchWebsiteMetadata(websiteUrl) {
  let target=new URL(websiteUrl);
  for(let redirects=0;redirects<=3;redirects++){
    if(!isPublicWebsiteUrl(target.toString()))return {};
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),7000);let response;
    try{response=await fetch(target.toString(),{method:"GET",redirect:"manual",signal:controller.signal,headers:{accept:"text/html,application/xhtml+xml;q=0.9","user-agent":"NexaurenDiscoverBot/1.1 (+https://discover.nexaurenstory.com/about)"}});}
    catch{return {};}finally{clearTimeout(timer);}
    if([301,302,303,307,308].includes(response.status)){const location=response.headers.get("location");if(!location||redirects===3)return {};const next=resolveExternalUrl(location,target);if(!next)return {};target=new URL(next);continue;}
    if(!response.ok||!(response.headers.get("content-type")||"").toLowerCase().includes("text/html"))return {};
    const html=await readLimitedText(response),rawTitle=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"").replace(/<[^>]+>/g," ");
    const title=decodeHtml(rawTitle).replace(/\s+/g," ").trim().slice(0,160)||metaValue(html,"og:title");
    const description=(metaValue(html,"description","name")||metaValue(html,"og:description")||metaValue(html,"twitter:description","name")).replace(/\s+/g," ").trim().slice(0,600);
    const image=resolveExternalUrl(metaValue(html,"og:image")||metaValue(html,"twitter:image","name"),target)||firstContentImage(html,target);
    const favicon=resolveExternalUrl(linkValue(html,["icon","shortcut icon","apple-touch-icon","mask-icon"]),target)||iconUrl(target.toString());
    const language=(html.match(/<html\b[^>]*\blang\s*=\s*['"]([^'"]+)['"]/i)?.[1]||"pt").slice(0,12);
    const tags=metaValue(html,"keywords","name").split(",").map(v=>v.trim()).filter(Boolean).slice(0,5),canonical=resolveExternalUrl(linkValue(html,["canonical"]),target);
    return {title,description,short_description:description.slice(0,240),image_url:image,favicon_url:favicon,gallery_urls:image?[image]:[],tags,language_code:language,canonical_url:canonical,source_url:target.toString()};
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
function card(site) {
  const name=escapeHtml(site.website_name),tagline=escapeHtml(site.tagline||""),description=escapeHtml(site.short_description||site.description||"");
  const category=escapeHtml(CATEGORY_MAP.get(site.category_slug)?.name||"Projeto independente");
  const host=escapeHtml(shortHost(site.website_url)),slug=encodeURIComponent(site.slug);
  const icon=site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">':"";
  const gallery=jsonArray(site.gallery_json),coverUrl=site.image_url||gallery[0]||"";
  const fallback='<div class="site-card-cover-empty" hidden><div class="cover-monogram">'+escapeHtml((site.website_name||"N").slice(0,1).toUpperCase())+'</div><span>Pré-visualização indisponível</span></div>';
  const cover=coverUrl?'<div class="site-card-cover-frame"><img class="site-card-cover" src="'+escapeHtml(coverUrl)+'" alt="Imagem de '+name+'" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false">'+fallback+'</div>':'<div class="site-card-cover site-card-cover-empty"><div class="cover-monogram">'+escapeHtml((site.website_name||"N").slice(0,1).toUpperCase())+'</div><span>Projeto independente</span></div>';
  const tags=jsonArray(site.tags_json).slice(0,3).map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("");
  return '<article class="site-card">'+cover+'<div class="site-card-content"><div class="site-card-top"><div class="site-icon">'+icon+'<span>'+escapeHtml((site.website_name||"N").slice(0,1).toUpperCase())+'</span></div><span class="category-pill">'+category+'</span></div><h3><a href="/website/'+slug+'">'+name+'</a></h3>'+(tagline?'<p class="site-tagline">'+tagline+'</p>':"")+'<p class="site-host">'+host+'</p><p class="site-description">'+description+'</p><div class="site-card-tags">'+tags+'</div><div class="site-card-bottom"><span class="pricing-pill">'+pricingLabel(site.pricing_model)+'</span><a class="text-link" href="/website/'+slug+'">Ver projeto <span aria-hidden="true">↗</span></a></div></div></article>';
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
async function getSites(db,{query="",category="",limit=12,offset=0}={}) {
  const where=["status='published'"],values=[];
  if(category){where.push("category_slug=?");values.push(category);}
  if(query){where.push("(website_name LIKE ? OR tagline LIKE ? OR short_description LIKE ? OR long_description LIKE ? OR description LIKE ? OR tags_json LIKE ? OR website_url LIKE ?)");const term="%"+query.replace(/[\\%_]/g,"")+"%";values.push(term,term,term,term,term,term,term);}
  const clause=where.join(" AND ");
  const totalRow=await db.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE "+clause).bind(...values).first();
  const result=await db.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at FROM directory_sites WHERE "+clause+" ORDER BY published_at DESC LIMIT ? OFFSET ?").bind(...values,limit,offset).all();
  return {items:Array.isArray(result.results)?result.results:[],total:Number(totalRow?.total||0)};
}
async function shell(env,origin) {
  if(!env.ASSETS) return null;
  const response=await env.ASSETS.fetch(new Request(origin+"/index.html",{headers:{accept:"text/html"}}));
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
  if(image) html=set(html,/<meta\s+property=["']og:image["'][^>]*>/i,property("og:image",image));
  if(jsonLd) html=html.replace("</head>",'<script type="application/ld+json">'+JSON.stringify(jsonLd).replace(/</g,"\\u003c")+'</script>\n</head>');
  return html;
}
async function htmlResponse(env,url,{title,description,content,canonical,robots,jsonLd,image}={}) {
  const origin=siteOrigin(env,url);
  const source=await shell(env,origin);
  if(!source) return new Response("Directory site assets are unavailable.",{status:503});
  const html=updateMeta(source,{
    title:title||"Nexauren Discover",
    description:description||"Discover useful websites and independent projects.",
    canonical:canonical||origin+url.pathname,
    robots:robots==="noindex,nofollow"?robots:(env.DIRECTORY_ROBOTS||robots||"index,follow"),
    jsonLd,image
  }).replace("<!--APP_CONTENT-->",content||"");
  return new Response(html,{
    status:200,
    headers:{
      "content-type":"text/html; charset=utf-8",
      "cache-control":url.pathname==="/admin"?"no-store":"public, max-age=60, s-maxage=300, stale-while-revalidate=900",
      "x-content-type-options":"nosniff",
      "referrer-policy":"strict-origin-when-cross-origin",
      ...(env.DIRECTORY_ROBOTS?{"x-robots-tag":env.DIRECTORY_ROBOTS}:{})
    }
  });
}
function pageIntro(eyebrow,title,description) {
  return '<section class="page-intro"><p class="eyebrow">'+escapeHtml(eyebrow)+'</p><h1>'+title+'</h1><p>'+escapeHtml(description)+'</p></section>';
}
function siteGrid(items,emptyTitle="The directory is just getting started",emptyText="Be one of the first independent projects to be discovered.") {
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

async function submitWebsite(request,env) {
  if(request.method!=="POST")return json({error:"method_not_allowed"},405,{allow:"POST"});
  if(!originAllowed(request))return json({error:"origin_not_allowed"},403);
  const length=Number(request.headers.get("content-length")||0);if(length>16000)return json({error:"payload_too_large"},413);
  let input;try{input=await request.json();}catch{return json({error:"invalid_json"},400);}
  const checked=validateDirectorySubmission(input);if(!checked.ok)return json({error:"validation_error",field:checked.field||null,message:checked.error},422);
  const value=checked.value;
  try{
    const duplicate=await env.DB.prepare("SELECT id,status FROM directory_submissions WHERE url_key=? LIMIT 1").bind(value.url_key).first();
    const published=await env.DB.prepare("SELECT id FROM directory_sites WHERE url_key=? LIMIT 1").bind(value.url_key).first();
    if(duplicate||published)return json({error:"already_submitted",message:"Este site já foi enviado."},409);
    const recent=await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_submissions WHERE lower(contact_email)=? AND submitted_at>=datetime('now','-24 hours')").bind(value.contact_email).first();
    if(Number(recent?.total||0)>=3)return json({error:"submission_limit",message:"Atingiste o limite de envios. Tenta novamente mais tarde."},429);
    const metadata=await fetchWebsiteMetadata(value.website_url),id=crypto.randomUUID();
    const shortDescription=value.short_description||metadata.short_description||metadata.description||value.description;
    const submittedTags=jsonArray(value.tags_json),tags=JSON.stringify(submittedTags.length?submittedTags:(metadata.tags||[]).slice(0,5));
    await env.DB.prepare("INSERT INTO directory_submissions (id,website_url,url_key,website_name,category_slug,description,contact_email,status,consent_at,metadata_json,metadata_fetched_at,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url) VALUES (?,?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,?,CURRENT_TIMESTAMP,?,?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id,value.website_url,value.url_key,value.website_name,value.category_slug,shortDescription,value.contact_email,JSON.stringify(metadata),value.tagline,shortDescription,value.long_description,tags,value.pricing_model,value.platforms_json,metadata.favicon_url||iconUrl(value.website_url),metadata.image_url||null,JSON.stringify(metadata.gallery_urls||[]),value.github_url,value.documentation_url,value.social_url).run();
    return json({ok:true,status:"pending",metadata,message:"Recebemos o teu projeto. Vamos analisar os dados e as imagens automáticas antes de o publicar."},201);
  }catch(error){if(String(error?.message||"").toLowerCase().includes("unique"))return json({error:"already_submitted",message:"Este site já foi enviado."},409);return json({error:"submission_failed",message:"Não foi possível enviar o site neste momento. Tenta novamente."},500);}
}
async function apiRequest(request,env,url) {
  if(!env.DB) return json({error:"database_unavailable"},503);
  const path=url.pathname;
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
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at,updated_at FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(detailMatch[1]).first();
    return site?json({site},200,{"cache-control":"public, max-age=60, s-maxage=300"}):json({error:"not_found"},404);
  }
  if(path==="/api/v2/directory/submissions") return submitWebsite(request,env);
  if(path==="/api/v2/directory/admin/submissions" && request.method==="GET") {
    try {
      await adminUser(request,env);
      const status=["pending","published","rejected"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"pending";
      const result=await env.DB.prepare("SELECT id,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,contact_email,status,submitted_at,metadata_json,metadata_fetched_at,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,review_note,email_status FROM directory_submissions WHERE status=? ORDER BY submitted_at DESC LIMIT 100").bind(status).all();
      return json({submissions:result.results||[]});
    } catch(error) { return json({error:error.message||"admin_access_required"},error.status||401); }
  }
  const editMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)$/i);
  if(editMatch&&request.method==="PATCH"){
    try{
      await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const text=(value,max)=>typeof value==="string"?value.trim().slice(0,max):"";
      const name=text(body.website_name,80);
      const tagline=text(body.tagline,100);
      const shortDescription=text(body.short_description||body.description,600);
      const longDescription=text(body.long_description,4000);
      const list=value=>Array.isArray(value)?value:(typeof value==="string"?value.split(","):[]);
      const tags=[...new Set(list(body.tags).map(value=>String(value||"").trim().slice(0,28)).filter(Boolean))].slice(0,5);
      const platforms=[...new Set(list(body.platforms).map(value=>String(value||"").trim().slice(0,32)).filter(Boolean))].slice(0,6);
      const pricing=["unknown","free","freemium","paid","open-source"].includes(body.pricing_model)?body.pricing_model:"unknown";
      const category=String(body.category_slug||"");
      if(name.length<2||shortDescription.length<20||!CATEGORY_MAP.has(category))return json({error:"invalid_listing_data",message:"Confirma o nome, a categoria e a descrição curta."},422);
      const safeUrl=value=>value?resolveExternalUrl(value,request.url):null;
      const favicon=safeUrl(body.favicon_url),image=safeUrl(body.image_url);
      const gallery=list(body.gallery_urls).slice(0,5).map(safeUrl).filter(Boolean);
      const github=safeUrl(body.github_url),docs=safeUrl(body.documentation_url),social=safeUrl(body.social_url);
      const exists=await env.DB.prepare("SELECT id FROM directory_submissions WHERE id=? AND status='pending' LIMIT 1").bind(editMatch[1]).first();
      if(!exists)return json({error:"pending_submission_not_found"},404);
      await env.DB.prepare("UPDATE directory_submissions SET website_name=?,category_slug=?,description=?,tagline=?,short_description=?,long_description=?,tags_json=?,pricing_model=?,platforms_json=?,favicon_url=?,image_url=?,gallery_json=?,github_url=?,documentation_url=?,social_url=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
        .bind(name,category,shortDescription,tagline,shortDescription,longDescription,JSON.stringify(tags),pricing,JSON.stringify(platforms),favicon,image,JSON.stringify(gallery),github,docs,social,editMatch[1]).run();
      return json({ok:true,message:"Ficha atualizada."});
    }catch(error){return json({error:error.message||"listing_update_failed"},error.status||500);}
  }
  const publishMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)\/publish$/i);
  if(publishMatch&&request.method==="POST") {
    try {
      await adminUser(request,env);
      const row=await env.DB.prepare("SELECT * FROM directory_submissions WHERE id=? AND status='pending' LIMIT 1").bind(publishMatch[1]).first();
      if(!row) return json({error:"pending_submission_not_found"},404);
      const id=crypto.randomUUID();
      const slug=makeSlug(row.website_name,id);
      const metadata=(()=>{try{return JSON.parse(row.metadata_json||"{}")}catch{return {}}})();
      const favicon=row.favicon_url||metadata.favicon_url||iconUrl(row.website_url);
      const image=row.image_url||metadata.image_url||null;
      const language=String(metadata.language_code||"pt").slice(0,12);
      const gallery=row.gallery_json&&row.gallery_json!=="[]"?row.gallery_json:JSON.stringify(metadata.gallery_urls||[]);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO directory_sites (id,slug,website_url,url_key,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,status,source_submission_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'published',?)")
          .bind(id,slug,row.website_url,row.url_key,row.website_name,row.category_slug,row.short_description||row.description,row.tagline||"",row.short_description||row.description,row.long_description||"",row.tags_json||(metadata.tags?.length?JSON.stringify(metadata.tags):"[]"),row.pricing_model||"unknown",row.platforms_json||"[]",favicon,image,gallery,row.github_url||null,row.documentation_url||null,row.social_url||null,language,row.id),
        env.DB.prepare("UPDATE directory_submissions SET status='published',reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
          .bind(row.id)
      ]);
      const publicUrl=siteOrigin(env,new URL(request.url))+"/website/"+encodeURIComponent(slug);
      const emailStatus=await sendDirectoryEmail(env,{
        to:row.contact_email,
        idempotencyKey:"discover-approval-"+row.id,
        subject:"O teu projeto foi publicado no Nexauren Discover",
        text:"Olá,\n\nO teu projeto foi aprovado e já está publicado no Nexauren Discover:\n"+publicUrl+"\n\nPodes partilhar esta página nas tuas redes sociais.\n\nObrigado por confiares no Nexauren Discover.\nEquipa Nexauren Discover",
        html:"<p>Olá,</p><p>O teu projeto foi aprovado e já está publicado no Nexauren Discover:</p><p><a href=\""+escapeHtml(publicUrl)+"\">"+escapeHtml(publicUrl)+"</a></p><p>Podes partilhar esta página nas tuas redes sociais.</p><p>Obrigado por confiares no Nexauren Discover.<br>Equipa Nexauren Discover</p>"
      });
      await env.DB.prepare("UPDATE directory_submissions SET email_status=?,email_sent_at=CASE WHEN ?='accepted' THEN CURRENT_TIMESTAMP ELSE email_sent_at END,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(emailStatus,emailStatus,row.id).run();
      return json({ok:true,slug,public_url:publicUrl,email_status:emailStatus});
    } catch(error) { return json({error:error.message||"publish_failed"},error.status||500); }
  }
  const rejectMatch=path.match(/^\/api\/v2\/directory\/admin\/submissions\/([0-9a-f-]+)\/reject$/i);
  if(rejectMatch&&request.method==="POST") {
    try {
      await adminUser(request,env);
      const body=await request.json().catch(()=>({}));
      const note=String(body.note||"").slice(0,500);
      const row=await env.DB.prepare("SELECT id,contact_email,website_name FROM directory_submissions WHERE id=? AND status='pending' LIMIT 1").bind(rejectMatch[1]).first();
      if(!row)return json({error:"pending_submission_not_found"},404);
      await env.DB.prepare("UPDATE directory_submissions SET status='rejected',review_note=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
        .bind(note,rejectMatch[1]).run();
      const emailStatus=await sendDirectoryEmail(env,{
        to:row.contact_email,
        idempotencyKey:"discover-rejection-"+row.id,
        subject:"Atualização sobre o teu envio para o Nexauren Discover",
        text:"Olá,\\n\\nObrigado por enviares "+row.website_name+" ao Nexauren Discover. Após análise, não vamos incluir este site no diretório nesta fase."+(note?"\\n\\nNota da revisão: "+note:"")+"\\n\\nObrigado pelo interesse.\\nNexauren Discover",
        html:"<p>Olá,</p><p>Obrigado por enviares <strong>"+escapeHtml(row.website_name)+"</strong> ao Nexauren Discover. Após análise, não vamos incluir este site no diretório nesta fase.</p>"+(note?"<p>Nota da revisão: "+escapeHtml(note)+"</p>":"")+"<p>Obrigado pelo interesse.<br>Nexauren Discover</p>"
      });
      await env.DB.prepare("UPDATE directory_submissions SET email_status=?,email_sent_at=CASE WHEN ?='accepted' THEN CURRENT_TIMESTAMP ELSE email_sent_at END WHERE id=?")
        .bind(emailStatus,emailStatus,row.id).run();
      return json({ok:true,email_status:emailStatus});
    } catch(error) { return json({error:error.message||"reject_failed"},error.status||500); }
  }
  return json({error:"not_found"},404);
}

async function renderPublicPage(request,env,url) {
  if(!env.DB || !env.ASSETS) return new Response("Directory is not configured.",{status:503});
  const path=url.pathname;
  const categories=await getCategories(env.DB);
  let content="",image=null,title="Nexauren Discover — Descobre sites e projetos úteis",description="Descobre sites úteis, ferramentas online, aplicações e projetos independentes. Envia o teu projeto gratuitamente.",jsonLd={
    "@context":"https://schema.org",
    "@type":"WebSite",
    "name":"Nexauren Discover",
    "url":siteOrigin(env,url)+"/",
    "description":description,
    "publisher":{"@type":"Organization","name":"Nexauren","url":"https://www.nexaurenstory.com/"}
  };
  let canonical=siteOrigin(env,url)+path;
  let robots="index,follow";
  if(path==="/") {
    const [feed,categoryCounts]=await Promise.all([getSites(env.DB,{limit:9}),env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all()]);
    const counts=new Map((categoryCounts.results||[]).map(row=>[row.category_slug,Number(row.total)]));
    if(feed.total<DIRECTORY_LAUNCH_MINIMUM){
      title="Nexauren Discover — Descobre projetos independentes";
      description="Um diretório curado para descobrir sites úteis, ferramentas e projetos independentes. Envia o teu projeto gratuitamente.";
      content='<section class="hero hero-waitlist"><div class="hero-copy"><p class="eyebrow">A WEB INDEPENDENTE, MAIS FÁCIL DE DESCOBRIR</p><h1>Projetos úteis merecem <span>ser encontrados.</span></h1><p class="hero-text">Estamos a construir uma coleção de sites, ferramentas, aplicações e projetos independentes. Cada ficha recebe uma revisão antes de ser publicada.</p><div class="hero-actions"><a class="button button-primary" href="/submit">Enviar o teu projeto <span aria-hidden="true">↗</span></a><a class="button button-quiet" href="/about">Conhecer o Discover</a></div><div class="hero-note"><span class="status-dot"></span>Descoberta gratuita · Revisão humana · Envio gratuito</div></div><div class="hero-visual" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-center"><span>N</span><small>DISCOVER</small></div><div class="orbit-node node-one">FERRAMENTAS</div><div class="orbit-node node-two">IDEIAS</div><div class="orbit-node node-three">PROJETOS</div></div></section><section class="submit-banner"><div><p class="eyebrow">ESTÁS A CRIAR ALGO?</p><h2>Faz parte desta coleção.</h2><p>Envia o teu site. Vamos rever a apresentação e informar-te por email.</p></div><a class="button button-primary" href="/submit">Enviar projeto <span aria-hidden="true">↗</span></a></section>';
      robots="index,follow";
    }else{
      content='<section class="hero"><div class="hero-copy"><p class="eyebrow">A WEB INDEPENDENTE, MAIS FÁCIL DE DESCOBRIR</p><h1>Encontra algo <span>útil.</span><br>Descobre algo novo.</h1><p class="hero-text">Um diretório curado de sites, ferramentas e projetos independentes que merecem a tua atenção.</p><form id="directory-search" class="hero-search" role="search"><label class="sr-only" for="directory-search-input">Pesquisar sites e projetos</label><input id="directory-search-input" type="search" placeholder="Pesquisar sites, ferramentas e projetos…" maxlength="100"><button type="submit">Pesquisar <span aria-hidden="true">⌕</span></button></form><div class="hero-actions"><a class="button button-primary" href="/categories">Explorar diretório <span aria-hidden="true">↗</span></a><a class="button button-quiet" href="/submit">Enviar um projeto</a></div><div class="hero-note"><span class="status-dot"></span>Descobrir é gratuito. Enviar também.</div></div><div class="hero-visual" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-center"><span>N</span><small>DISCOVER</small></div><div class="orbit-node node-one">FERRAMENTAS</div><div class="orbit-node node-two">IDEIAS</div><div class="orbit-node node-three">PROJETOS</div></div></section><section id="search-results" class="section-block" hidden><div class="section-heading"><div><p class="eyebrow">PESQUISA</p><h2 id="search-results-heading">Resultados</h2></div></div><div id="site-results"></div></section><section class="section-block"><div class="section-heading"><div><p class="eyebrow">EXPLORAR POR INTERESSE</p><h2>Explora as categorias</h2></div><a class="text-link" href="/categories">Ver todas ↗</a></div><div class="category-grid">'+categories.map(category=>categoryCard(category,counts.get(category.slug)||0)).join("")+'</div></section><section class="section-block"><div class="section-heading"><div><p class="eyebrow">DESCOBERTAS RECENTES</p><h2>Projetos adicionados recentemente</h2></div><a class="text-link" href="/categories">Explorar tudo ↗</a></div>'+siteGrid(feed.items)+'</section><section class="submit-banner"><div><p class="eyebrow">CRIADO DE FORMA INDEPENDENTE?</p><h2>Apresenta o teu projeto ao mundo.</h2><p>Partilha o que construíste. As submissões são gratuitas e revistas antes da publicação.</p></div><a class="button button-primary" href="/submit">Enviar projeto <span aria-hidden="true">↗</span></a></section>';
    }
  } else if(path==="/categories") {
    title="Explorar categorias | Nexauren Discover";description="Explora sites independentes, ferramentas online, aplicações, serviços e projetos por categoria.";
    const counts=await env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all();
    const map=new Map((counts.results||[]).map(row=>[row.category_slug,Number(row.total)]));
    const totalPublished=[...map.values()].reduce((sum,value)=>sum+value,0);
    if(totalPublished<DIRECTORY_LAUNCH_MINIMUM)robots="noindex,follow";
    content=pageIntro("EXPLORAR","Explorar categorias","Encontra sites independentes e projetos úteis por tema.")+'<div class="category-grid category-grid-large">'+categories.map(item=>categoryCard(item,map.get(item.slug)||0)).join("")+'</div>';
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path.startsWith("/category/")) {
    const slug=decodeURIComponent(path.slice("/category/".length)),category=CATEGORY_MAP.get(slug);
    if(!category)return await htmlResponse(env,url,{title:"Categoria não encontrada | Nexauren Discover",description:"Esta categoria não foi encontrada.",canonical:canonical,content:pageIntro("NÃO ENCONTRADO","Categoria não encontrada","A categoria que procuras não existe.")+'<a class="button button-primary" href="/categories">Explorar categorias</a>',robots:"noindex,follow"});
    const feed=await getSites(env.DB,{category:slug,limit:48});
    title=category.name+" | Nexauren Discover";description=category.description+" Descobre projetos independentes em "+category.name+".";
    robots=feed.total?"index,follow":"noindex,follow";
    content=pageIntro("CATEGORIA",escapeHtml(category.name),category.description)+'<div class="section-heading"><span class="result-count">'+feed.total+' '+(feed.total===1?"projeto":"projetos")+'</span><a class="text-link" href="/categories">Todas as categorias ↗</a></div>'+siteGrid(feed.items,"Ainda não há projetos nesta categoria","Tens algo útil para partilhar? Envia o primeiro site desta categoria.");
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
    } else if(path.startsWith("/website/")) {
    const slug=decodeURIComponent(path.slice("/website/".length));
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,tagline,short_description,long_description,tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,language_code,published_at,updated_at FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(slug).first();
    if(!site)return await htmlResponse(env,url,{title:"Projeto não encontrado | Nexauren Discover",description:"Esta página não foi encontrada no diretório.",content:pageIntro("NÃO ENCONTRADO","Projeto não encontrado","Este projeto pode ter sido removido ou o endereço alterado.")+'<a class="button button-primary" href="/">Voltar ao Discover</a>',robots:"noindex,follow"});
    title=site.website_name+" | Nexauren Discover";
    description=site.short_description||site.description;
    const categoryName=CATEGORY_MAP.get(site.category_slug)?.name||"Projeto independente";
    const host=shortHost(site.website_url);
    const tags=jsonArray(site.tags_json).slice(0,5);
    const platforms=jsonArray(site.platforms_json).slice(0,6);
    const gallery=jsonArray(site.gallery_json).slice(0,5);
    const heroImage=site.image_url||gallery[0]||"";
    const galleryHtml=gallery.length?'<div class="detail-gallery">'+gallery.map(url=>'<img src="'+escapeHtml(url)+'" alt="Imagem de '+escapeHtml(site.website_name)+'" loading="lazy" referrerpolicy="no-referrer">').join("")+'</div>':"";
    const links=[["github_url","GitHub"],["documentation_url","Documentação"],["social_url","Redes sociais"]].filter(([key])=>site[key]).map(([key,label])=>'<a class="detail-secondary-link" href="'+escapeHtml(site[key])+'" target="_blank" rel="noopener noreferrer">'+label+' ↗</a>').join("");
    content='<article class="website-detail"><a class="back-link" href="/">← Voltar ao diretório</a>'+
      (heroImage?'<div class="detail-cover-frame"><img class="detail-cover" src="'+escapeHtml(heroImage)+'" alt="Imagem de '+escapeHtml(site.website_name)+'" referrerpolicy="no-referrer" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><div class="detail-cover detail-cover-empty" hidden><span>'+escapeHtml(site.website_name.slice(0,1).toUpperCase())+'</span></div></div>':'<div class="detail-cover detail-cover-empty"><span>'+escapeHtml(site.website_name.slice(0,1).toUpperCase())+'</span></div>')+
      '<div class="detail-heading"><div class="site-icon site-icon-large">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':"")+'<span>'+escapeHtml(site.website_name.slice(0,1).toUpperCase())+'</span></div><div><span class="category-pill">'+escapeHtml(categoryName)+'</span><p class="site-host">'+escapeHtml(host)+'</p></div></div>'+
      '<h1>'+escapeHtml(site.website_name)+'</h1>'+(site.tagline?'<p class="detail-tagline">'+escapeHtml(site.tagline)+'</p>':"")+
      '<p class="detail-description">'+escapeHtml(site.short_description||site.description)+'</p>'+
      (tags.length?'<div class="detail-tags">'+tags.map(tag=>'<span class="tag-chip">'+escapeHtml(tag)+'</span>').join("")+'</div>':"")+
      '<div class="detail-facts"><span>'+pricingLabel(site.pricing_model)+'</span>'+(platforms.length?platforms.map(value=>'<span>'+escapeHtml(value)+'</span>').join(""):"")+'</div>'+
      '<div class="detail-actions"><a class="button button-primary" href="'+escapeHtml(site.website_url)+'" target="_blank" rel="noopener noreferrer">Visitar site oficial <span aria-hidden="true">↗</span></a>'+links+'</div>'+
      (site.long_description?'<section class="detail-long-description"><h2>Sobre este projeto</h2><p>'+escapeHtml(site.long_description)+'</p></section>':"")+galleryHtml+
      '<p class="detail-footnote">Ficha revista pela equipa Nexauren Discover. Acede ao site oficial para conhecer o projeto.</p></article>';
    jsonLd={"@context":"https://schema.org","@type":"WebSite","name":site.website_name,"url":site.website_url,"description":site.long_description||site.short_description||site.description,"isPartOf":{"@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)}};
    if(site.image_url||site.favicon_url){jsonLd.image=site.image_url||site.favicon_url;image=site.image_url||site.favicon_url;}
  } else if(path==="/submit") {
    title="Enviar um projeto gratuitamente | Nexauren Discover";
    description="Apresenta o teu site, aplicação ou ferramenta ao Nexauren Discover. O sistema tenta obter automaticamente o logótipo, a imagem e os metadados.";
    content=pageIntro("PARTILHA O TEU TRABALHO","Envia o teu projeto","Apresenta o teu site a pessoas que procuram ferramentas úteis, aplicações e projetos independentes.")+
      '<div class="form-layout"><form id="submission-form" class="submission-form" novalidate>'+
      '<div class="form-section-title"><span>01</span><div><strong>Informações principais</strong><small>Os dados que identificam o teu projeto.</small></div></div>'+
      '<div class="form-row"><label for="website_url">Endereço do site</label><input id="website_url" name="website_url" type="url" placeholder="https://exemplo.com" autocomplete="url" required maxlength="2048"></div>'+
      '<div class="form-row"><label for="website_name">Nome do projeto</label><input id="website_name" name="website_name" type="text" placeholder="Nome que aparece no site" autocomplete="organization" required minlength="2" maxlength="80"></div>'+
      '<div class="form-row"><label for="category">Categoria</label><select id="category" name="category" required><option value="">Seleciona uma categoria</option>'+categories.map(item=>'<option value="'+escapeHtml(item.slug)+'">'+escapeHtml(item.name)+'</option>').join("")+'</select></div>'+
      '<div class="form-row"><label for="tagline">Frase de apresentação <span class="optional-note">OPCIONAL</span></label><input id="tagline" name="tagline" type="text" maxlength="100" placeholder="Uma frase clara sobre o que o projeto faz"><small>Até 100 caracteres. Diz o que o projeto faz, sem slogans vagos.</small></div>'+
      '<div class="form-row"><label for="short_description">Descrição curta</label><textarea id="short_description" name="short_description" placeholder="O que oferece, para quem foi criado e que problema resolve?" required minlength="40" maxlength="600" rows="4"></textarea><small>40 a 600 caracteres. Esta descrição aparece nos cartões do diretório.</small></div>'+
      '<details class="form-advanced"><summary>Adicionar mais detalhes <span>Melhora a tua ficha</span></summary>'+
      '<div class="form-row"><label for="long_description">Descrição completa <span class="optional-note">OPCIONAL</span></label><textarea id="long_description" name="long_description" rows="6" maxlength="4000" placeholder="Explica as principais funcionalidades, vantagens e para quem é indicado."></textarea><small>Até 4.000 caracteres. Será usada na página completa do projeto.</small></div>'+
      '<div class="form-row"><label for="tags">Etiquetas <span class="optional-note">ATÉ 5</span></label><input id="tags" name="tags" type="text" maxlength="160" placeholder="produtividade, IA, design"><small>Separa as etiquetas por vírgulas. Usa termos específicos.</small></div>'+
      '<div class="form-row"><label for="pricing_model">Modelo de preço</label><select id="pricing_model" name="pricing_model"><option value="unknown">Não informado</option><option value="free">Gratuito</option><option value="freemium">Freemium</option><option value="paid">Pago</option><option value="open-source">Código aberto</option></select></div>'+
      '<div class="form-row"><label for="platforms">Onde funciona? <span class="optional-note">OPCIONAL</span></label><input id="platforms" name="platforms" type="text" maxlength="180" placeholder="Web, Android, iOS, Windows"><small>Separa as plataformas por vírgulas.</small></div>'+
      '<div class="form-row"><label for="github_url">GitHub ou repositório <span class="optional-note">OPCIONAL</span></label><input id="github_url" name="github_url" type="url" placeholder="https://github.com/..."></div>'+
      '<div class="form-row"><label for="documentation_url">Documentação <span class="optional-note">OPCIONAL</span></label><input id="documentation_url" name="documentation_url" type="url" placeholder="https://..."></div>'+
      '<div class="form-row"><label for="social_url">Rede social principal <span class="optional-note">OPCIONAL</span></label><input id="social_url" name="social_url" type="url" placeholder="https://..."></div>'+
      '</details><div class="form-section-title"><span>02</span><div><strong>Contacto e confirmação</strong><small>O email não será mostrado publicamente.</small></div></div>'+
      '<div class="form-row"><label for="contact_email">Email de contacto <span class="private-note">PRIVADO</span></label><input id="contact_email" name="contact_email" type="email" placeholder="teuemail@exemplo.com" autocomplete="email" required maxlength="254"><small>Usamos este email apenas para assuntos relacionados com a submissão.</small></div>'+
      '<div class="honeypot" aria-hidden="true"><label for="company_website">Deixa este campo vazio</label><input id="company_website" name="company_website" type="text" tabindex="-1" autocomplete="off"></div>'+
      '<label class="checkbox-row"><input id="confirmation" name="confirmation" type="checkbox" required><span>Confirmo que os dados são corretos e que tenho autorização para enviar este projeto.</span></label>'+
      '<p class="form-message" id="form-message" role="status" aria-live="polite"></p><button class="button button-primary button-submit" type="submit">Enviar para análise <span aria-hidden="true">↗</span></button>'+
      '<p class="form-smallprint">A submissão é gratuita. A equipa revê os dados antes da publicação.</p></form>'+
      '<aside class="form-aside"><div class="aside-mark">N</div><h2>Uma boa apresentação ajuda as pessoas a descobrir o teu projeto.</h2><p>Ao receber o endereço, o Discover tenta ler automaticamente os metadados do site.</p><ul><li>Favicon e logótipo</li><li>Imagem Open Graph</li><li>Título e descrição</li><li>Idioma e palavras-chave</li><li>Revisão humana antes de publicar</li></ul><div class="auto-detect-note">Não precisas de carregar imagens manualmente. Podes corrigir os dados durante a revisão.</div></aside></div>';
  } else if(path==="/about") {
    title="Sobre o Nexauren Discover";description="Conhece o Nexauren Discover, um diretório independente de sites úteis, ferramentas e projetos.";
    content=pageIntro("SOBRE O DIRETÓRIO","Descobrir a web com mais intenção","O Nexauren Discover aproxima pessoas de sites, ferramentas e projetos independentes que merecem ser encontrados.")+'<div class="content-panel"><h2>O que encontras aqui?</h2><p>Ferramentas online, aplicações, software, serviços, recursos educativos e projetos criativos independentes.</p><h2>Como funciona?</h2><p>Qualquer pessoa pode enviar um projeto gratuitamente. A equipa analisa a informação, verifica a apresentação e decide se a ficha deve ser publicada.</p><h2>O que valorizamos</h2><p>Descrições claras, imagens representativas, informação útil e sites seguros. Não vendemos posições no ranking nem prometemos resultados de SEO.</p><a class="button button-primary" href="/submit">Enviar um projeto</a></div>';
  } else if(path==="/privacy") {
    title="Privacidade | Nexauren Discover";description="Como o Nexauren Discover trata os dados de submissão e os contactos dos criadores.";
    content=pageIntro("POLÍTICAS","Privacidade","Recolhemos apenas os dados necessários para analisar, publicar e gerir as fichas do diretório.")+'<div class="content-panel"><h2>Dados enviados</h2><p>Guardamos o endereço, nome, categoria, descrições, etiquetas e metadados necessários para analisar o projeto. O email de contacto é privado e nunca aparece na página pública.</p><h2>Informação pública</h2><p>Quando um projeto é aprovado, publicamos os dados editoriais e as imagens associadas à ficha. O email de contacto permanece reservado.</p><h2>Imagens e metadados</h2><p>O Discover pode ler o favicon, a imagem Open Graph e outros metadados disponíveis no site enviado. As imagens podem continuar alojadas no domínio de origem.</p><h2>Pedidos de correção ou remoção</h2><p>O responsável pelo projeto pode contactar a equipa Nexauren para solicitar correções ou remoção da ficha.</p></div>';
  } else if(path==="/terms") {
    title="Regras de submissão | Nexauren Discover";description="Regras para enviar sites úteis, seguros e corretamente apresentados ao Nexauren Discover.";
    content=pageIntro("REGRAS DA COMUNIDADE","Regras de submissão","Estas regras mantêm o diretório útil, seguro e justo para visitantes e criadores.")+'<div class="content-panel"><h2>Autorização</h2><p>Envia apenas projetos que possuis, representas ou tens autorização para apresentar.</p><h2>Informação correta</h2><p>O nome, a descrição, as etiquetas e os links devem representar o projeto real. Não uses títulos enganosos ou palavras-chave irrelevantes.</p><h2>Qualidade e segurança</h2><p>Podemos recusar spam, phishing, malware, serviços enganosos, conteúdo ilegal, cópias e sites indisponíveis durante a revisão.</p><h2>Revisão editorial</h2><p>Enviar um projeto não garante publicação. A equipa pode corrigir a apresentação ou remover fichas que deixem de cumprir estas regras.</p></div>';
  } else if(path==="/admin") {
    title="Painel administrativo | Nexauren Discover";description="Área privada para gerir submissões, fichas e publicação do Nexauren Discover.";robots="noindex,nofollow";
    content=pageIntro("ÁREA RESERVADA","Painel administrativo","Gere os projetos enviados, melhora as fichas e acompanha o que já foi publicado.")+
      '<section class="admin-panel admin-panel-premium"><div class="admin-auth" id="admin-auth"><div class="admin-auth-mark">N</div><p id="admin-message" role="status" aria-live="polite">Entra com a conta Google autorizada para administrar o Nexauren Discover.</p><p id="admin-account" class="admin-account"></p><button class="button button-primary" id="admin-google-signin" type="button" disabled>Entrar com Google <span aria-hidden="true">↗</span></button><button class="button button-quiet" id="admin-signout" type="button" hidden>Sair da conta</button></div>'+
      '<section class="admin-dashboard" id="admin-dashboard" hidden><div class="admin-dashboard-head"><div><p class="eyebrow">GESTÃO EDITORIAL</p><h2>Central de revisão</h2><p>Revê cada projeto, completa os detalhes e publica fichas consistentes.</p></div><button class="button button-quiet" id="admin-refresh" type="button">Atualizar lista ↻</button></div>'+
      '<div class="admin-stats" id="admin-stats"></div><div class="admin-tabs" role="tablist" aria-label="Estado das submissões"><button type="button" class="is-active" data-status="pending">Por rever</button><button type="button" data-status="published">Publicados</button><button type="button" data-status="rejected">Recusados</button></div>'+
      '<div class="admin-list-toolbar"><div><h3 id="admin-list-title">Projetos por rever</h3><p id="admin-list-description">Confirma os dados e melhora a ficha antes de publicar.</p></div><span id="admin-list-count" class="result-count"></span></div><div id="admin-listings" class="admin-listings"></div></section></section>';
  } else {
    return new Response("Not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8","x-robots-tag":"noindex"}});
  }
  return htmlResponse(env,url,{title,description,content,canonical,robots,jsonLd,image});
}

export async function handleDirectoryRequest(request,env) {
  const url=new URL(request.url);
  if(url.pathname.startsWith("/api/v1/discover/")) {
    return json({error:"legacy_api_retired",message:"This Discover build is now a website directory."},410);
  }
  if(url.pathname.startsWith("/api/v2/directory/")) {
    try { return await apiRequest(request,env,url); }
    catch(error) { return json({error:error.message||"request_failed"},error.status||500); }
  }
  if(url.pathname==="/robots.txt") {
    const body="User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\nSitemap: "+siteOrigin(env,url)+"/sitemap.xml\n";
    return new Response(body,{headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public, max-age=300"}});
  }
  if(url.pathname==="/sitemap.xml") {
    if(!env.DB) return new Response("Sitemap database unavailable",{status:503});
    const [rows,categoryRows,countRow]=await Promise.all([
      env.DB.prepare("SELECT slug,COALESCE(updated_at,published_at) AS lastmod FROM directory_sites WHERE status='published' ORDER BY updated_at DESC LIMIT 45000").all(),
      env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all(),
      env.DB.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE status='published'").first()
    ]);
    const origin=siteOrigin(env,url);
    const totalPublished=Number(countRow?.total||0);
    const pages=["/","/about","/submit","/privacy","/terms"];
    if(totalPublished>=DIRECTORY_LAUNCH_MINIMUM)pages.push("/categories");
    const urls=pages.map(path=>"<url><loc>"+origin+path+"</loc></url>");
    const populatedCategories=new Set((categoryRows.results||[]).filter(row=>Number(row.total)>0).map(row=>row.category_slug));
    for(const category of CATEGORIES) if(populatedCategories.has(category[0])) urls.push("<url><loc>"+origin+"/category/"+encodeURIComponent(category[0])+"</loc></url>");
    for(const site of rows.results||[]) urls.push("<url><loc>"+origin+"/website/"+encodeURIComponent(site.slug)+"</loc>"+(site.lastmod?"<lastmod>"+escapeHtml(String(site.lastmod).slice(0,10))+"</lastmod>":"")+"</url>");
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
