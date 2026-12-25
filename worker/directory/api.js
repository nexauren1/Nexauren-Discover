import { requireDiscoverUser } from "../discover/auth.js";
import { validateDirectorySubmission } from "./validation.js";

function siteOrigin(env,url) { try { return new URL(env.DIRECTORY_CANONICAL_ORIGIN || url.origin).origin; } catch { return url.origin; } }
const CATEGORIES = [
  ["tools-software","Tools & Software","Useful online tools and software for everyday work."],
  ["ai-technology","AI & Technology","Artificial intelligence, developer tools and new technology."],
  ["websites-platforms","Websites & Platforms","Useful websites, platforms and online destinations."],
  ["apps-games","Apps & Games","Mobile apps, desktop apps and independent games."],
  ["business-services","Business & Services","Services and products that help businesses and people."],
  ["education-resources","Education & Resources","Learning platforms, guides and useful educational resources."],
  ["design-creativity","Design & Creativity","Creative tools, design resources and independent work."],
  ["other","Other","Interesting independent projects that do not fit another category."]
];
const CATEGORY_MAP = new Map(CATEGORIES.map(([slug,name,description]) => [slug,{slug,name,description}]));
const DIRECTORY_LAUNCH_MINIMUM = 8;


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
function metaValue(html,key,attribute="property") {
  const escaped=key; // Fixed metadata keys only; no user-controlled regex input.
  const patterns=[
    new RegExp("<meta\\b(?=[^>]*\\b"+attribute+"\\s*=\\s*['\\\"]"+escaped+"['\\\"])[^>]*\\bcontent\\s*=\\s*['\\\"]([^'\\\"]*)['\\\"][^>]*>","i"),
    new RegExp("<meta\\b(?=[^>]*\\bcontent\\s*=\\s*['\\\"]([^'\\\"]*)['\\\"])[^>]*\\b"+attribute+"\\s*=\\s*['\\\"]"+escaped+"['\\\"][^>]*>","i")
  ];
  for(const pattern of patterns){const match=html.match(pattern);if(match)return match[1]||"";}
  return "";
}
function resolveExternalUrl(value,base) {
  try {
    const url=new URL(String(value||""),base);
    return url.protocol==="https:"&&!url.username&&!url.password?url.toString():null;
  } catch { return null; }
}
async function readLimitedText(response,maxBytes=900000) {
  if(!response.body)return "";
  const reader=response.body.getReader(),chunks=[];
  let total=0;
  try {
    while(total<maxBytes){
      const {done,value}=await reader.read();
      if(done)break;
      const part=value.subarray(0,Math.max(0,maxBytes-total));
      chunks.push(part);total+=part.byteLength;
      if(part.byteLength<value.byteLength||total>=maxBytes){await reader.cancel();break;}
    }
  } finally { try{reader.releaseLock();}catch{} }
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return new TextDecoder("utf-8").decode(bytes);
}
async function fetchWebsiteMetadata(websiteUrl) {
  let target=new URL(websiteUrl);
  for(let redirects=0;redirects<=3;redirects++){
    if(!isPublicWebsiteUrl(target.toString()))return {};
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),7000);
    let response;
    try {
      response=await fetch(target.toString(),{
        method:"GET",redirect:"manual",signal:controller.signal,
        headers:{"accept":"text/html,application/xhtml+xml;q=0.9","user-agent":"NexaurenDiscoverBot/1.0 (+https://discover.nexaurenstory.com/about)"}
      });
    } catch { return {}; }
    finally { clearTimeout(timer); }
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get("location");
      if(!location||redirects===3)return {};
      const next=resolveExternalUrl(location,target);
      if(!next)return {};
      target=new URL(next);
      continue;
    }
    if(!response.ok||!(response.headers.get("content-type")||"").toLowerCase().includes("text/html"))return {};
    const html=await readLimitedText(response);
    const title=(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"").replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim().slice(0,160);
    const description=(metaValue(html,"description","name")||metaValue(html,"og:description")).replace(/\s+/g," ").trim().slice(0,320);
    const image=resolveExternalUrl(metaValue(html,"og:image"),target);
    const iconTag=html.match(/<link\b(?=[^>]*\brel\s*=\s*['"][^'"]*(?:icon|shortcut icon)[^'"]*['"])[^>]*\bhref\s*=\s*['"]([^'"]+)['"][^>]*>/i);
    const favicon=resolveExternalUrl(iconTag?.[1]||"/favicon.ico",target);
    const language=(html.match(/<html\b[^>]*\blang\s*=\s*['"]([^'"]+)['"]/i)?.[1]||"en").slice(0,12);
    return {title,description,image_url:image,favicon_url:favicon,language_code:language,source_url:target.toString()};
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

function iconUrl(websiteUrl) {
  try {
    const url = new URL(websiteUrl);
    return url.origin + "/favicon.ico";
  } catch { return ""; }
}
function card(site) {
  const name=escapeHtml(site.website_name);
  const description=escapeHtml(site.description);
  const category=escapeHtml(CATEGORY_MAP.get(site.category_slug)?.name || "Independent project");
  const host=escapeHtml(shortHost(site.website_url));
  const slug=encodeURIComponent(site.slug);
  const icon=site.favicon_url ? '<img src="'+escapeHtml(site.favicon_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">' : "";
  const cover=site.image_url ? '<img class="site-card-cover" src="'+escapeHtml(site.image_url)+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.hidden=true">' : "";
  return '<article class="site-card">'+cover+'<div class="site-card-top"><div class="site-icon">'+icon+'<span>'+escapeHtml((site.website_name||"N").slice(0,1).toUpperCase())+'</span></div><span class="category-pill">'+category+'</span></div><h3><a href="/website/'+slug+'">'+name+'</a></h3><p class="site-host">'+host+'</p><p class="site-description">'+description+'</p><div class="site-card-bottom"><a class="text-link" href="/website/'+slug+'">Explore project <span aria-hidden="true">↗</span></a></div></article>';
}
function categoryCard(category,count=0) {
  return '<a class="category-card" href="/category/'+encodeURIComponent(category.slug)+'"><span class="category-symbol">'+escapeHtml(category.name.slice(0,1))+'</span><span class="category-name">'+escapeHtml(category.name)+'</span><span class="category-count">'+Number(count)+' projects</span><span class="category-arrow" aria-hidden="true">↗</span></a>';
}
async function getCategories(db) {
  try {
    const result=await db.prepare("SELECT slug,name,description FROM directory_categories WHERE is_active=1 ORDER BY sort_order,name").all();
    if(Array.isArray(result.results)&&result.results.length) return result.results;
  } catch {}
  return CATEGORIES.map(([slug,name,description])=>({slug,name,description}));
}
async function getSites(db,{query="",category="",limit=12,offset=0}={}) {
  const where=["status='published'"];
  const values=[];
  if(category){where.push("category_slug=?");values.push(category);}
  if(query){
    where.push("(website_name LIKE ? OR description LIKE ? OR website_url LIKE ?)");
    const term="%"+query.replace(/[\\%_]/g,"")+"%";
    values.push(term,term,term);
  }
  const clause=where.join(" AND ");
  const totalRow=await db.prepare("SELECT COUNT(*) AS total FROM directory_sites WHERE "+clause).bind(...values).first();
  const result=await db.prepare("SELECT id,slug,website_url,website_name,category_slug,description,favicon_url,image_url,language_code,published_at FROM directory_sites WHERE "+clause+" ORDER BY published_at DESC LIMIT ? OFFSET ?")
    .bind(...values,limit,offset).all();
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
  if(request.method!=="POST") return json({error:"method_not_allowed"},405,{allow:"POST"});
  if(!originAllowed(request)) return json({error:"origin_not_allowed"},403);
  const length=Number(request.headers.get("content-length")||0);
  if(length>10000) return json({error:"payload_too_large"},413);
  let input;
  try { input=await request.json(); } catch { return json({error:"invalid_json"},400); }
  const checked=validateDirectorySubmission(input);
  if(!checked.ok) return json({error:"validation_error",field:checked.field||null,message:checked.error},422);
  const value=checked.value;
  try {
    const duplicate=await env.DB.prepare("SELECT id,status FROM directory_submissions WHERE url_key=? LIMIT 1").bind(value.url_key).first();
    const published=await env.DB.prepare("SELECT id FROM directory_sites WHERE url_key=? LIMIT 1").bind(value.url_key).first();
    if(duplicate||published) return json({error:"already_submitted",message:"This website has already been submitted."},409);
    const recent=await env.DB.prepare("SELECT COUNT(*) AS total FROM directory_submissions WHERE lower(contact_email)=? AND submitted_at>=datetime('now','-24 hours')")
      .bind(value.contact_email).first();
    if(Number(recent?.total||0)>=3) return json({error:"submission_limit",message:"You have reached the submission limit. Please try again later."},429);
    const metadata=await fetchWebsiteMetadata(value.website_url);
    const id=crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO directory_submissions (id,website_url,url_key,website_name,category_slug,description,contact_email,status,consent_at,metadata_json,metadata_fetched_at) VALUES (?,?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,?,CURRENT_TIMESTAMP)"
    ).bind(id,value.website_url,value.url_key,value.website_name,value.category_slug,value.description,value.contact_email,JSON.stringify(metadata)).run();
    return json({ok:true,status:"pending",metadata,message:"Submission received — your website is now under review. We will email you after the review. Your page will only become public if it is approved."},201);
  } catch(error) {
    if(String(error?.message||"").toLowerCase().includes("unique")) {
      return json({error:"already_submitted",message:"This website has already been submitted."},409);
    }
    return json({error:"submission_failed",message:"We could not submit your website right now. Please try again."},500);
  }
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
  if(detailMatch&&request.method==="GET") {
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,favicon_url,image_url,language_code,published_at,updated_at FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(detailMatch[1]).first();
    return site?json({site},200, {"cache-control":"public, max-age=60, s-maxage=300"}):json({error:"not_found"},404);
  }
  if(path==="/api/v2/directory/submissions") return submitWebsite(request,env);
  if(path==="/api/v2/directory/admin/submissions" && request.method==="GET") {
    try {
      await adminUser(request,env);
      const status=["pending","published","rejected"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"pending";
      const result=await env.DB.prepare("SELECT id,website_url,website_name,category_slug,description,contact_email,status,submitted_at,metadata_json FROM directory_submissions WHERE status=? ORDER BY submitted_at ASC LIMIT 100").bind(status).all();
      return json({submissions:result.results||[]});
    } catch(error) { return json({error:error.message||"admin_access_required"},error.status||401); }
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
      const favicon=metadata.favicon_url||iconUrl(row.website_url);
      const image=metadata.image_url||null;
      const language=String(metadata.language_code||"en").slice(0,12);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO directory_sites (id,slug,website_url,url_key,website_name,category_slug,description,favicon_url,image_url,language_code,status,source_submission_id) VALUES (?,?,?,?,?,?,?,?,?,?,'published',?)")
          .bind(id,slug,row.website_url,row.url_key,row.website_name,row.category_slug,row.description,favicon,image,language,row.id),
        env.DB.prepare("UPDATE directory_submissions SET status='published',reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'")
          .bind(row.id)
      ]);
      const publicUrl=siteOrigin(env,new URL(request.url))+"/website/"+encodeURIComponent(slug);
      const emailStatus=await sendDirectoryEmail(env,{
        to:row.contact_email,
        idempotencyKey:"discover-approval-"+row.id,
        subject:"Your website is now published on Nexauren Discover",
        text:"Hello,\n\nYour website has been approved and is now published on Nexauren Discover:\n"+publicUrl+"\n\nYou can share this page on your social networks. Suggested post:\n\n'We are happy to share that "+row.website_name+" is now featured on Nexauren Discover. Explore our project: "+publicUrl+"'\n\nThank you for submitting your project.\nNexauren Discover",
        html:"<p>Hello,</p><p>Your website has been approved and is now published on Nexauren Discover:</p><p><a href=\""+escapeHtml(publicUrl)+"\">"+escapeHtml(publicUrl)+"</a></p><h3>Share your listing</h3><p>Share the link on LinkedIn, Facebook, X, Pinterest or your preferred community. You can use this message:</p><blockquote>We are happy to share that "+escapeHtml(row.website_name)+" is now featured on Nexauren Discover. Explore our project: <a href=\""+escapeHtml(publicUrl)+"\">"+escapeHtml(publicUrl)+"</a></blockquote><p>Thank you for submitting your project.<br>Nexauren Discover</p>"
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
        subject:"An update about your Nexauren Discover submission",
        text:"Hello,\n\nThank you for submitting "+row.website_name+" to Nexauren Discover. After review, we are unable to include this website in the directory at this time."+ (note?"\n\nReview note: "+note:"")+"\n\nThank you for your interest.\nNexauren Discover",
        html:"<p>Hello,</p><p>Thank you for submitting <strong>"+escapeHtml(row.website_name)+"</strong> to Nexauren Discover. After review, we are unable to include this website in the directory at this time.</p>"+(note?"<p>Review note: "+escapeHtml(note)+"</p>":"")+"<p>Thank you for your interest.<br>Nexauren Discover</p>"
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
  let content="",image=null,title="Nexauren Discover — Discover useful websites and independent projects",description="Explore useful websites, online tools, independent apps, services and projects. Submit your website for free.",jsonLd={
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
    const [feed,categoryCounts]=await Promise.all([
      getSites(env.DB,{limit:6}),
      env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all()
    ]);
    const counts=new Map((categoryCounts.results||[]).map(row=>[row.category_slug,Number(row.total)]));
    if(feed.total<DIRECTORY_LAUNCH_MINIMUM){
      title="Nexauren Discover — Discover useful websites and independent projects";
      description="A new curated directory for useful websites and independent projects. Submit your website for free and receive an email after editorial review.";
      content='<section class="hero hero-waitlist"><div class="hero-copy"><p class="eyebrow">THE INDEPENDENT WEB, DISCOVERED</p><h1>Good projects deserve <span>to be discovered.</span></h1><p class="hero-text">We are carefully preparing our first collection of useful websites, tools, apps and independent projects. The public directory will open as approved projects are ready.</p><div class="hero-actions"><a class="button button-primary" href="/submit">Submit your website for free <span aria-hidden="true">↗</span></a><a class="button button-quiet" href="/about">Learn about Discover</a></div><div class="hero-note"><span class="status-dot"></span>Free submissions · Human review · No account required</div></div><div class="hero-visual" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-center"><span>N</span><small>DISCOVER</small></div><div class="orbit-node node-one">TOOLS</div><div class="orbit-node node-two">IDEAS</div><div class="orbit-node node-three">PROJECTS</div></div></section><section class="submit-banner"><div><p class="eyebrow">ARE YOU BUILDING SOMETHING?</p><h2>Be part of the first collection.</h2><p>Send us your website. We will review it and email you with the decision. Approved projects receive their own public page.</p></div><a class="button button-primary" href="/submit">Submit a project <span aria-hidden="true">↗</span></a></section>';
      robots="index,follow";
    }else{
      content='<section class="hero"><div class="hero-copy"><p class="eyebrow">THE INDEPENDENT WEB, DISCOVERED</p><h1>Find something <span>useful.</span><br>Meet something new.</h1><p class="hero-text">A curated place to discover useful websites, independent tools and projects worth knowing.</p><form id="directory-search" class="hero-search" role="search"><label class="sr-only" for="directory-search-input">Search websites and projects</label><input id="directory-search-input" type="search" placeholder="Search useful websites and projects…" maxlength="100"><button type="submit">Search <span aria-hidden="true">⌕</span></button></form><div class="hero-actions"><a class="button button-primary" href="/categories">Explore the directory <span aria-hidden="true">↗</span></a><a class="button button-quiet" href="/submit">Submit a website</a></div><div class="hero-note"><span class="status-dot"></span>Free to discover. Free to submit.</div></div><div class="hero-visual" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="orbit-center"><span>N</span><small>DISCOVER</small></div><div class="orbit-node node-one">TOOLS</div><div class="orbit-node node-two">IDEAS</div><div class="orbit-node node-three">PROJECTS</div></div></section><section id="search-results" class="section-block" hidden><div class="section-heading"><div><p class="eyebrow">SEARCH</p><h2 id="search-results-heading">Results</h2></div></div><div id="site-results"></div></section><section class="section-block"><div class="section-heading"><div><p class="eyebrow">EXPLORE BY INTEREST</p><h2>Browse categories</h2></div><a class="text-link" href="/categories">All categories ↗</a></div><div class="category-grid">'+categories.map(category=>categoryCard(category,counts.get(category.slug)||0)).join("")+'</div></section><section class="section-block"><div class="section-heading"><div><p class="eyebrow">FRESH FINDS</p><h2>Recently discovered</h2></div><a class="text-link" href="/categories">Explore all ↗</a></div>'+siteGrid(feed.items)+'</section><section class="submit-banner"><div><p class="eyebrow">BUILT INDEPENDENTLY?</p><h2>Put your project on the map.</h2><p>Share what you have built. Submissions are free and reviewed before publication.</p></div><a class="button button-primary" href="/submit">Submit your website <span aria-hidden="true">↗</span></a></section>';
    }
  } else if(path==="/categories") {
    title="Explore categories | Nexauren Discover";
    description="Browse independent websites, useful online tools, apps, services and projects by category.";
    const counts=await env.DB.prepare("SELECT category_slug,COUNT(*) AS total FROM directory_sites WHERE status='published' GROUP BY category_slug").all();
    const map=new Map((counts.results||[]).map(row=>[row.category_slug,Number(row.total)]));
    const totalPublished=[...map.values()].reduce((sum,value)=>sum+value,0);
    if(totalPublished<DIRECTORY_LAUNCH_MINIMUM)robots="noindex,follow";
    content=pageIntro("EXPLORE","Explore categories","Find independent websites and useful projects by topic.")+'<div class="category-grid category-grid-large">'+categories.map(item=>categoryCard(item,map.get(item.slug)||0)).join("")+'</div>';
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path.startsWith("/category/")) {
    const slug=decodeURIComponent(path.slice("/category/".length));
    const category=CATEGORY_MAP.get(slug);
    if(!category) return await htmlResponse(env,url,{title:"Category not found | Nexauren Discover",description:"This category could not be found.",canonical:canonical,content:pageIntro("NOT FOUND","Category not found","The category you are looking for does not exist.")+'<a class="button button-primary" href="/categories">Browse categories</a>',robots:"noindex,follow"});
    const feed=await getSites(env.DB,{category:slug,limit:48});
    title=category.name+" websites and projects | Nexauren Discover";
    description=category.description+" Discover independent projects in "+category.name+".";
    robots=feed.total?"index,follow":"noindex,follow";
    content=pageIntro("CATEGORY",escapeHtml(category.name),category.description)+'<div class="section-heading"><span class="result-count">'+feed.total+' '+(feed.total===1?"project":"projects")+'</span><a class="text-link" href="/categories">All categories ↗</a></div>'+siteGrid(feed.items,"No projects in this category yet","Have something useful to share? Submit the first website in this category.");
    jsonLd={"@context":"https://schema.org","@type":"CollectionPage","name":title,"description":description,"url":canonical};
  } else if(path.startsWith("/website/")) {
    const slug=decodeURIComponent(path.slice("/website/".length));
    const site=await env.DB.prepare("SELECT id,slug,website_url,website_name,category_slug,description,favicon_url,image_url,language_code,published_at,updated_at FROM directory_sites WHERE slug=? AND status='published' LIMIT 1").bind(slug).first();
    if(!site) return await htmlResponse(env,url,{title:"Website not found | Nexauren Discover",description:"This directory entry could not be found.",content:pageIntro("NOT FOUND","Website not found","This project may have been removed or its address has changed.")+'<a class="button button-primary" href="/">Return to Discover</a>',robots:"noindex,follow"});
    title=site.website_name+" | Nexauren Discover";
    description=site.description;
    const categoryName=CATEGORY_MAP.get(site.category_slug)?.name||"Independent project";
    const host=shortHost(site.website_url);
    content='<article class="website-detail"><a class="back-link" href="/">← Back to Discover</a><div class="detail-heading"><div class="site-icon site-icon-large">'+(site.favicon_url?'<img src="'+escapeHtml(site.favicon_url)+'" alt="" referrerpolicy="no-referrer" onerror="this.hidden=true">':"")+'<span>'+escapeHtml(site.website_name.slice(0,1).toUpperCase())+'</span></div><div><span class="category-pill">'+escapeHtml(categoryName)+'</span><p class="site-host">'+escapeHtml(host)+'</p></div></div><h1>'+escapeHtml(site.website_name)+'</h1><p class="detail-description">'+escapeHtml(site.description)+'</p><a class="button button-primary" href="'+escapeHtml(site.website_url)+'" target="_blank" rel="noopener noreferrer">Visit official website <span aria-hidden="true">↗</span></a><p class="detail-footnote">Listed on Nexauren Discover. Visit the official website to learn more.</p></article>';
    jsonLd={"@context":"https://schema.org","@type":"WebSite","name":site.website_name,"url":site.website_url,"description":site.description,"isPartOf":{"@type":"WebSite","name":"Nexauren Discover","url":siteOrigin(env,url)}};
    if(site.image_url) {jsonLd.image=site.image_url;image=site.image_url;}
    else if(site.favicon_url) {jsonLd.image=site.favicon_url;image=site.favicon_url;}
  } else if(path==="/submit") {
    title="Submit your website for free | Nexauren Discover";
    description="Share your website or independent project with the Nexauren Discover community. Free submission, no account and no image uploads.";
    content=pageIntro("SHARE WHAT YOU BUILT","Submit your website","Introduce your website to people looking for useful tools, services and independent projects.")+'<div class="form-layout"><form id="submission-form" class="submission-form" novalidate><div class="form-row"><label for="website_url">Website URL</label><input id="website_url" name="website_url" type="url" placeholder="https://example.com" autocomplete="url" required maxlength="2048"></div><div class="form-row"><label for="website_name">Website name</label><input id="website_name" name="website_name" type="text" placeholder="Your website name" autocomplete="organization" required minlength="2" maxlength="80"></div><div class="form-row"><label for="category">Category</label><select id="category" name="category" required><option value="">Choose a category</option>'+categories.map(item=>'<option value="'+escapeHtml(item.slug)+'">'+escapeHtml(item.name)+'</option>').join("")+'</select></div><div class="form-row"><label for="description">Description</label><textarea id="description" name="description" placeholder="What does your website offer and what can visitors do there?" required minlength="40" maxlength="600" rows="5"></textarea><small>40–600 characters. Be clear about what visitors can actually do.</small></div><div class="form-row"><label for="contact_email">Contact email <span class="private-note">PRIVATE</span></label><input id="contact_email" name="contact_email" type="email" placeholder="you@example.com" autocomplete="email" required maxlength="254"><small>This is only used if we need to contact you about the submission. It will never appear publicly.</small></div><div class="honeypot" aria-hidden="true"><label for="company_website">Leave this field empty</label><input id="company_website" name="company_website" type="text" tabindex="-1" autocomplete="off"></div><label class="checkbox-row"><input id="confirmation" name="confirmation" type="checkbox" required><span>I confirm that the information is accurate and that I am allowed to submit this website.</span></label><p class="form-message" id="form-message" role="status" aria-live="polite"></p><button class="button button-primary button-submit" type="submit">Submit website for free <span aria-hidden="true">↗</span></button><p class="form-smallprint">Submissions are reviewed before publication. No account, payment or image upload is required.</p></form><aside class="form-aside"><div class="aside-mark">N</div><h2>Good websites deserve to be found.</h2><p>Nexauren Discover is a simple directory for useful websites and independent projects.</p><ul><li>Free submission</li><li>Five simple fields</li><li>Human review before publication</li><li>No image uploads</li></ul></aside></div>';
  } else if(path==="/about") {
    title="About Nexauren Discover";
    description="Learn about Nexauren Discover, an independent directory for useful websites and projects.";
    content=pageIntro("ABOUT THE DIRECTORY","A calmer way to discover the web","Nexauren Discover helps people find useful websites and helps independent projects become easier to discover.")+'<div class="content-panel"><h2>What belongs here?</h2><p>Useful websites, software, online tools, apps, services, learning resources and independent creative projects.</p><h2>How submissions work</h2><p>Anyone can submit a website for free. Each submission is reviewed before it appears in the public directory. We may decline incomplete, misleading, unsafe or irrelevant entries.</p><h2>Our approach</h2><p>We focus on clear descriptions and useful information. We do not sell rankings, promise search-engine placement or require creators to upload images.</p><a class="button button-primary" href="/submit">Submit a website</a></div>';
  } else if(path==="/privacy") {
    title="Privacy | Nexauren Discover";
    description="Read how Nexauren Discover handles website submissions and contact information.";
    content=pageIntro("POLICIES","Privacy","We collect only the information needed to review and manage website submissions.")+'<div class="content-panel"><h2>Submission information</h2><p>We store the website URL, name, category and description for directory review. The contact email is private and is used only for submission-related communication and abuse prevention.</p><h2>Public information</h2><p>Only approved website details are published. Contact email addresses are never displayed on public listing pages.</p><h2>Images and files</h2><p>We do not ask creators to upload images or screenshots. Where a listing uses an icon or image, it may load from an external website address; Nexauren Discover does not store uploaded image files.</p><h2>Retention and requests</h2><p>Contact us through the Nexauren website to request correction or removal of a submission.</p></div>';
  } else if(path==="/terms") {
    title="Submission guidelines and terms | Nexauren Discover";
    description="Guidelines for submitting useful, accurate and safe websites to Nexauren Discover.";
    content=pageIntro("GUIDELINES","Submission guidelines","A few clear rules help keep the directory useful for everyone.")+'<div class="content-panel"><h2>Submit websites you are allowed to represent</h2><p>Only submit a website you own, operate, represent or have permission to submit.</p><h2>Be accurate</h2><p>Descriptions must explain what the website offers. Do not impersonate another service, make unsupported claims or submit misleading links.</p><h2>Safety and quality</h2><p>We may reject spam, malware, phishing, deceptive services, illegal content, copied descriptions or websites that are unavailable during review.</p><h2>Editorial review</h2><p>Submitting does not guarantee publication. Published entries may be corrected or removed when necessary.</p></div>';
  } else if(path==="/admin") {
    title="Directory review | Nexauren Discover";
    description="Private moderation area for authorized Nexauren Discover administrators.";
    robots="noindex,nofollow";
    content=pageIntro("ADMINISTRATION","Submission review","Continue with the authorized Google account to review website submissions.")+'<div class="admin-panel"><div class="admin-auth"><p id="admin-message" role="status" aria-live="polite">Sign in with the Google account authorized to administer Nexauren Discover.</p><p id="admin-account" class="admin-account"></p><button class="button button-primary" id="admin-google-signin" type="button" disabled>Continue with Google <span aria-hidden="true">↗</span></button><button class="button button-quiet" id="admin-signout" type="button" hidden>Sign out</button></div><div id="admin-queue" hidden></div></div>';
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
