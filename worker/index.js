import { handleDiscoverApi } from "./discover/api.js";
import { handleDirectoryRequest } from "./directory/api.js";
import { handleDiscoverMcpRequest } from "./directory/mcp.js";
import { handleMcpOAuthRequest } from "./directory/mcp-oauth.js";
import { runDirectoryAdminNotifications, queueDirectoryDailyDigest, notifyDirectoryAdmin } from "./directory/notifications.js";
import { recordDirectoryPageView } from "./directory/analytics.js";


const SITE_ORIGIN = "https://discover.nexaurenstory.com";
const SITEMAP_PAGE_SIZE = 45000;
const DISCOVERY_SITEMAP_PAGE_SIZE = 4500;

function xmlEscape(value) {
  return String(value ?? "").replace(/[<>&"']/g, char => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;"
  })[char]);
}

function xmlResponse(xml) {
  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600"
    }
  });
}

function sitemapAlternates(row) {
  const details=parseDetails(row.details_json);
  const source=sourceLocaleFor(row);
  return languageAlternates(row.slug,source,details.translations)
    .map(item=>({locale:item.locale,url:SITE_ORIGIN+item.url}));
}
function discoveryUrlEntries(row) {
  const alternates=sitemapAlternates(row);
  return alternates.map(item=>urlEntry(item.url,row.lastmod,row.image_url,alternates)).join("");
}
function urlEntry(loc, lastmod = null, imageUrl = null, alternates = []) {
  const languages=Array.isArray(alternates)&&alternates.length
    ? alternates.map(item=>'<xhtml:link rel="alternate" hreflang="'+xmlEscape(item.locale)+'" href="'+xmlEscape(item.url)+'"/>').join("")+
      '<xhtml:link rel="alternate" hreflang="x-default" href="'+xmlEscape(alternates[0].url)+'"/>'
    : "";
  return "<url><loc>" + xmlEscape(loc) + "</loc>" +
    (lastmod ? "<lastmod>" + xmlEscape(String(lastmod).slice(0, 10)) + "</lastmod>" : "") +
    (imageUrl ? "<image:image><image:loc>" + xmlEscape(imageUrl) + "</image:loc></image:image>" : "") +
    languages + "</url>";
}

async function sitemap(request, env, pathname) {
  if (pathname === "/robots.txt") {
    return new Response(
      "User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: " + SITE_ORIGIN + "/sitemap.xml\n",
      { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=300" } }
    );
  }
  if (!pathname.startsWith("/sitemap")) return null;
  if (!env.DB) return new Response("Sitemap database unavailable", { status: 503 });

  try {
    const publicFilter="d.status='published' AND d.visibility='public' AND cp.visibility='public'";
    if (pathname === "/sitemap-static.xml") {
      const staticPaths=["/","/categories","/info","/privacy","/terms","/community-guidelines","/copyright"];
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        staticPaths.map(path=>urlEntry(SITE_ORIGIN+path)).join("") +
        '</urlset>');
    }

    const creatorPageMatch=pathname.match(/^\/sitemap-creators(?:-(\d+))?\.xml$/);
    if (creatorPageMatch) {
      const page=Number(creatorPageMatch[1]||1);
      const countRow=await env.DB.prepare("SELECT COUNT(*) AS total FROM creator_profiles cp WHERE cp.visibility='public' AND EXISTS(SELECT 1 FROM discoveries d WHERE d.creator_id=cp.id AND d.status='published' AND d.visibility='public')").first();
      const pages=Math.max(1,Math.ceil(Number(countRow?.total||0)/SITEMAP_PAGE_SIZE));
      if(!Number.isSafeInteger(page)||page<1||page>pages)return new Response("Creator sitemap page not found",{status:404});
      const rows=await env.DB.prepare("SELECT cp.handle,cp.updated_at FROM creator_profiles cp WHERE cp.visibility='public' AND EXISTS(SELECT 1 FROM discoveries d WHERE d.creator_id=cp.id AND d.status='published' AND d.visibility='public') ORDER BY cp.handle LIMIT ? OFFSET ?")
        .bind(SITEMAP_PAGE_SIZE,(page-1)*SITEMAP_PAGE_SIZE).all();
      const entries=(rows.results||[]).map(row=>
        urlEntry(SITE_ORIGIN+"/creator/"+encodeURIComponent(row.handle),row.updated_at)
      ).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + '</urlset>');
    }

    if (pathname === "/sitemap-categories.xml") {
      const rows=await env.DB.prepare("SELECT c.slug,c.updated_at FROM discover_categories c " +
        "WHERE c.is_active=1 AND EXISTS(" +
          "SELECT 1 FROM discovery_categories dc " +
          "JOIN discoveries d ON d.id=dc.discovery_id " +
          "JOIN creator_profiles cp ON cp.id=d.creator_id " +
          "WHERE dc.category_id=c.id AND d.status='published' " +
          "AND d.visibility='public' AND cp.visibility='public'" +
        ") ORDER BY c.sort_order,c.name_en").all();
      const entries=(rows.results||[]).map(row=>
        urlEntry(SITE_ORIGIN+"/category/"+encodeURIComponent(row.slug),row.updated_at)
      ).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + entries + '</urlset>');
    }

    const uncategorizedMatch=pathname.match(/^\/sitemap-uncategorized-(\d+)\.xml$/);
    if(uncategorizedMatch) {
      const page=Number(uncategorizedMatch[1]);
      const countRow=await env.DB.prepare(`SELECT COUNT(*) AS total FROM discoveries d
        JOIN creator_profiles cp ON cp.id=d.creator_id
        WHERE ${publicFilter} AND NOT EXISTS(SELECT 1 FROM discovery_categories dc WHERE dc.discovery_id=d.id)`).first();
      const pages=Math.max(1,Math.ceil(Number(countRow?.total||0)/DISCOVERY_SITEMAP_PAGE_SIZE));
      if(!Number.isSafeInteger(page)||page<1||page>pages)return new Response("Uncategorized sitemap page not found",{status:404});
      const rows=await env.DB.prepare(`SELECT d.slug,d.language_code,d.details_json,COALESCE(d.updated_at,d.published_at) AS lastmod,
        COALESCE(json_extract(d.details_json,'$.social_image_url'),
          (SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id
            AND m.moderation_status='approved' AND m.media_role IN ('cover','logo')
            ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1)) AS image_url
        FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
        WHERE ${publicFilter} AND NOT EXISTS(SELECT 1 FROM discovery_categories dc WHERE dc.discovery_id=d.id)
        ORDER BY d.published_at DESC LIMIT ? OFFSET ?`)
        .bind(DISCOVERY_SITEMAP_PAGE_SIZE,(page-1)*DISCOVERY_SITEMAP_PAGE_SIZE).all();
      const entries=(rows.results||[]).map(discoveryUrlEntries).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">' + entries + '</urlset>');
    }

    const globalPageMatch=pathname.match(/^\/sitemap-discoveries-(\d+)\.xml$/);
    if (globalPageMatch) {
      const page=Number(globalPageMatch[1]);
      const countRow=await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE "+publicFilter
      ).first();
      const pages=Math.max(1,Math.ceil(Number(countRow?.total||0)/DISCOVERY_SITEMAP_PAGE_SIZE));
      if(!Number.isSafeInteger(page)||page<1||page>pages)return new Response("Sitemap page not found",{status:404});
      const rows=await env.DB.prepare(
        `SELECT d.slug,d.language_code,d.details_json,COALESCE(d.updated_at,d.published_at) AS lastmod,
        COALESCE(json_extract(d.details_json,'$.social_image_url'),
          (SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id
            AND m.moderation_status='approved' AND m.media_role IN ('cover','logo')
            ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1)) AS image_url
        FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
        WHERE ${publicFilter} ORDER BY d.published_at DESC LIMIT ? OFFSET ?`
      ).bind(DISCOVERY_SITEMAP_PAGE_SIZE,(page-1)*DISCOVERY_SITEMAP_PAGE_SIZE).all();
      const entries=(rows.results||[]).map(discoveryUrlEntries).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">' + entries + '</urlset>');
    }

    const categoryPageMatch=pathname.match(/^\/sitemap-category-([a-z0-9-]+)-(\d+)\.xml$/i);
    if(categoryPageMatch) {
      const slug=categoryPageMatch[1].toLowerCase();
      const page=Number(categoryPageMatch[2]);
      const category=await env.DB.prepare("SELECT id FROM discover_categories WHERE slug=? AND is_active=1 LIMIT 1").bind(slug).first();
      if(!category)return new Response("Category sitemap not found",{status:404});
      const countRow=await env.DB.prepare(`SELECT COUNT(DISTINCT d.id) AS total
        FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
        JOIN discovery_categories dc ON dc.discovery_id=d.id
        WHERE ${publicFilter} AND dc.category_id=?`).bind(category.id).first();
      const pages=Math.max(1,Math.ceil(Number(countRow?.total||0)/DISCOVERY_SITEMAP_PAGE_SIZE));
      if(!Number.isSafeInteger(page)||page<1||page>pages)return new Response("Category sitemap page not found",{status:404});
      const rows=await env.DB.prepare(`SELECT DISTINCT d.slug,d.language_code,d.details_json,COALESCE(d.updated_at,d.published_at) AS lastmod,
        COALESCE(json_extract(d.details_json,'$.social_image_url'),
          (SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id
            AND m.moderation_status='approved' AND m.media_role IN ('cover','logo')
            ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1)) AS image_url
        FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
        JOIN discovery_categories dc ON dc.discovery_id=d.id
        WHERE ${publicFilter} AND dc.category_id=?
        ORDER BY d.published_at DESC LIMIT ? OFFSET ?`)
        .bind(category.id,DISCOVERY_SITEMAP_PAGE_SIZE,(page-1)*DISCOVERY_SITEMAP_PAGE_SIZE).all();
      const entries=(rows.results||[]).map(discoveryUrlEntries).join("");
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">' + entries + '</urlset>');
    }

    if (pathname === "/sitemap.xml") {
      const [creatorCount,discoveryCount,categoryRows]=await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS total FROM creator_profiles cp WHERE cp.visibility='public' AND EXISTS(SELECT 1 FROM discoveries d WHERE d.creator_id=cp.id AND d.status='published' AND d.visibility='public')").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE "+publicFilter).first(),
        env.DB.prepare(`SELECT c.id,c.slug,COUNT(DISTINCT d.id) AS total
          FROM discover_categories c
          LEFT JOIN discovery_categories dc ON dc.category_id=c.id
          LEFT JOIN discoveries d ON d.id=dc.discovery_id AND d.status='published' AND d.visibility='public'
          LEFT JOIN creator_profiles cp ON cp.id=d.creator_id AND cp.visibility='public'
          WHERE c.is_active=1 GROUP BY c.id,c.slug HAVING COUNT(DISTINCT CASE WHEN cp.id IS NOT NULL THEN d.id END)>0 ORDER BY c.sort_order,c.name_en`).all()
      ]);
      const creatorPages=Math.ceil(Number(creatorCount?.total||0)/SITEMAP_PAGE_SIZE);
      const discoveryPages=Math.ceil(Number(discoveryCount?.total||0)/DISCOVERY_SITEMAP_PAGE_SIZE);
      const children=[
        "<sitemap><loc>"+SITE_ORIGIN+"/sitemap-static.xml</loc></sitemap>",
        "<sitemap><loc>"+SITE_ORIGIN+"/sitemap-categories.xml</loc></sitemap>"
      ];
      for(let page=1;page<=creatorPages;page++){
        children.push("<sitemap><loc>"+SITE_ORIGIN+"/sitemap-creators-"+page+".xml</loc></sitemap>");
      }
      for(let page=1;page<=discoveryPages;page++){
        children.push("<sitemap><loc>"+SITE_ORIGIN+"/sitemap-discoveries-"+page+".xml</loc></sitemap>");
      }
      return xmlResponse('<?xml version="1.0" encoding="UTF-8"?>' +
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        children.join("") + '</sitemapindex>');
    }
    return new Response("Sitemap not found", { status: 404 });
  } catch (error) {
    return new Response("Sitemap generation failed", { status: 503, headers: { "cache-control": "no-store" } });
  }
}
function htmlEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[char]);
}
function setMeta(html, attribute, name, content) {
  const safe=htmlEscape(content);
  const regex=new RegExp('<meta\\s+[^>]*'+attribute+'="'+name+'"[^>]*>', 'i');
  const tag='<meta '+attribute+'="'+name+'" content="'+safe+'">';
  if(regex.test(html))return html.replace(regex,tag);
  return html.replace("</head>",tag+"\n</head>");
}
function setCanonical(html,url) {
  const tag='<link rel="canonical" href="'+htmlEscape(url)+'">';
  const regex=/<link\s+rel=["']canonical["'][^>]*>/i;
  return regex.test(html)?html.replace(regex,tag):html.replace("</head>",tag+"\n</head>");
}
function safeHttps(value) {
  try {
    const url=new URL(String(value||""));
    return url.protocol==="https:"&&!url.username&&!url.password?url.toString():null;
  } catch { return null; }
}
function injectPrerender(html,markup) {
  return html.replace(/<div id="app">[\s\S]*?(?=<script type="module")/i,'<div id="app">'+markup+'</div>\n  ');
}
function seoNotFound(title="Page not found") {
  const safe=htmlEscape(title);
  return new Response("<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='robots' content='noindex,follow'><meta name='googlebot' content='noindex,follow'><title>"+safe+"</title></head><body><main><h1>"+safe+"</h1><p>This public page could not be found.</p><a href='/'>Return to Nexauren Discover</a></main></body></html>",{
    status:404,headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}
  });
}
function parseDetails(value) {
  try {const parsed=JSON.parse(value||"{}");return parsed&&typeof parsed==="object"&&!Array.isArray(parsed)?parsed:{};} catch {return {};}
}
function slugify(value) {
  const slug=String(value||"discovery")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g,"")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g,"-")
    .replace(/^-+|-+$/g,"")
    .slice(0,64);
  return slug||"discovery";
}
function structuredDiscovery(item,details,canonical,image,description,title,tags,contentLocale="en",imageAltOverride="") {
  const creator=item.creator_name?{
    "@type":"Person",
    name:item.creator_name,
    url:SITE_ORIGIN+"/creator/"+encodeURIComponent(item.creator_handle||"")
  }:undefined;
  const base={
    "@context":"https://schema.org",
    "@type":"WebPage",
    name:title,
    description,
    url:canonical,
    inLanguage:contentLocale,
    ...(image?{primaryImageOfPage:{"@type":"ImageObject",url:image}}:{}),
    mainEntity:{
      "@type":"CreativeWork",
      name:title,
      description,
      url:safeHttps(item.primary_url)||canonical,
      inLanguage:contentLocale,
      ...(image?{image}:{}),
      ...(creator?{creator}:{}),
      ...(tags.length?{keywords:tags.join(", ")}:{})
    }
  };
  const imageAlt=String(imageAltOverride||(!details.translations?details.social_image_alt_en:"")||title).trim().slice(0,160);
  if(base.primaryImageOfPage)base.primaryImageOfPage.caption=imageAlt;
  const kind=item.item_type;
  const entity=base.mainEntity;
  if(kind==="software"){
    entity["@type"]="SoftwareApplication";
    if(details.application_category)entity.applicationCategory=String(details.application_category).slice(0,80);
    if(Array.isArray(details.platforms)&&details.platforms.length)entity.operatingSystem=details.platforms.map(String).slice(0,10).join(", ");
    if(item.price_amount_minor!=null&&item.price_currency){
      entity.offers={"@type":"Offer",price:(Number(item.price_amount_minor)/100).toFixed(2),priceCurrency:String(item.price_currency)};
    }
  }else if(kind==="book_writing"){
    entity["@type"]="Book";
    if(details.author)entity.author={"@type":"Person",name:String(details.author).slice(0,120)};
    if(details.isbn)entity.isbn=String(details.isbn).slice(0,32);
    if(details.publisher)entity.publisher={"@type":"Organization",name:String(details.publisher).slice(0,120)};
  }else if(kind==="video_film"){
    entity["@type"]="VideoObject";
    if(details.video_url&&safeHttps(details.video_url))entity.contentUrl=safeHttps(details.video_url);
    if(details.duration_seconds)entity.duration="PT"+Math.max(1,Math.min(86400,Number(details.duration_seconds)||0))+"S";
    if(image)entity.thumbnailUrl=[image];
    if(item.published_at)entity.uploadDate=item.published_at;
  }else if(kind==="music_audio"){
    entity["@type"]="MusicRecording";
    if(details.artist_name)entity.byArtist={"@type":"MusicGroup",name:String(details.artist_name).slice(0,120)};
    if(Array.isArray(details.genre))entity.genre=details.genre;
  }else if(kind==="physical_product"||kind==="digital_product"){
    entity["@type"]="Product";
    if(details.brand)entity.brand={"@type":"Brand",name:String(details.brand).slice(0,120)};
  }
  return base;
}
const DISCOVERY_LOCALES = ["pt","en","es","zh-Hans","hi","ar","fr","bn","id","ur"];
function sourceLocaleFor(item){
  const value=String(item?.language_code||"en");
  return DISCOVERY_LOCALES.find(locale=>locale.toLowerCase()===value.toLowerCase())||"en";
}
function completeTranslation(version){
  return Boolean(version&&typeof version==="object"&&
    String(version.title||"").trim().length>=3&&
    String(version.tagline||"").trim().length>=5&&
    String(version.short_description||"").trim().length>=20&&
    String(version.description_markdown||"").trim().length>=80);
}
function discoveryLanguagePath(slug,locale,sourceLocale){
  const path="/discovery/"+encodeURIComponent(slug);
  return locale===sourceLocale?path:"/"+encodeURIComponent(locale)+path;
}
function languageAlternates(slug,sourceLocale,translations){
  const entries=[{locale:sourceLocale,url:discoveryLanguagePath(slug,sourceLocale,sourceLocale)}];
  for(const locale of DISCOVERY_LOCALES){
    if(locale===sourceLocale)continue;
    if(completeTranslation(translations?.[locale])){
      entries.push({locale,url:discoveryLanguagePath(slug,locale,sourceLocale)});
    }
  }
  return entries;
}
function addHreflang(html,alternates){
  const defaultUrl=alternates.find(item=>item.locale===alternates[0]?.locale)?.url||alternates[0]?.url||"";
  const tags=alternates.map(item=>'<link rel="alternate" hreflang="'+htmlEscape(item.locale)+'" href="'+htmlEscape(SITE_ORIGIN+item.url)+'">').join("\n");
  const xdefault=defaultUrl?'<link rel="alternate" hreflang="x-default" href="'+htmlEscape(SITE_ORIGIN+defaultUrl)+'">':"";
  return html.replace("</head>",tags+"\n"+xdefault+"\n</head>");
}
async function discoverySeoPage(request,env,pathname) {
  const route=pathname.match(/^\/(?:([a-z]{2}(?:-[a-z]+)?)\/)?discovery\/([^/]+)\/?$/i);
  if(!route)return null;
  const requestedLocaleRaw=route[1]||null;
  const requestedSlug=route[2].replace(/\/+$/,"");
  const requestedLocale=requestedLocaleRaw
    ? DISCOVERY_LOCALES.find(locale=>locale.toLowerCase()===requestedLocaleRaw.toLowerCase())||null
    : null;
  if(requestedLocaleRaw&&!requestedLocale)return seoNotFound("Discovery language not supported");
  if(!requestedSlug||! /^[a-z0-9-]+$/i.test(requestedSlug))return null;
  if(request.method!=="GET"&&request.method!=="HEAD"||!env.DB||!env.ASSETS)return null;
  try{
    const select = `SELECT d.id,d.slug,d.item_type,d.title,d.tagline,d.short_description,d.description_markdown,
        d.primary_url,d.language_code,d.details_json,d.seo_title,d.seo_description,d.price_amount_minor,d.price_currency,
        d.published_at,COALESCE(NULLIF(json_extract(d.details_json,'$.created_by_name'),''),cp.public_name) AS creator_name,cp.handle AS creator_handle,
        (SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id
          AND m.moderation_status='approved' AND m.media_role IN ('cover','logo')
          ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1) AS cover_url
      FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id`;
    const visibility=`d.status='published' AND d.visibility='public' AND cp.visibility='public'`;
    let item=await env.DB.prepare(select+` WHERE d.slug=? AND ${visibility} LIMIT 1`)
      .bind(requestedSlug).first();
    if(!item){
      item=await env.DB.prepare(select+` WHERE EXISTS(
        SELECT 1 FROM json_each(CASE WHEN json_valid(d.details_json)
          THEN COALESCE(json_extract(d.details_json,'$.slug_aliases'),'[]') ELSE '[]' END) alias
        WHERE alias.value=?
      ) AND ${visibility} LIMIT 1`).bind(requestedSlug).first();
    }
    if(!item){
      const legacyId=requestedSlug.match(/-([a-f0-9]{8})$/i)?.[1];
      if(legacyId){
        item=await env.DB.prepare(select+` WHERE substr(d.id,1,8)=? AND ${visibility} LIMIT 1`)
          .bind(legacyId).first();
      }
    }
    if(!item)return seoNotFound("Discovery not found");

    const details=parseDetails(item.details_json);
    const sourceLocale=sourceLocaleFor(item);
    const translations=details.translations&&typeof details.translations==="object"&&!Array.isArray(details.translations)
      ? details.translations : {};
    const titleForSlug=details.seo_title_en ||
      (/^(untitled discovery|draft|new discovery)$/i.test(String(item.title||"").trim())
        ? (item.short_description||item.tagline||"digital-discovery")
        : item.title);
    const canonicalSlug=String(details.public_slug||"").trim()
      ? slugify(details.public_slug).slice(0,48)
      : slugify(titleForSlug).slice(0,48)+"-"+String(item.id).slice(0,8);
    if(item.slug!==canonicalSlug){
      try{
        const aliases=Array.isArray(details.slug_aliases)?details.slug_aliases:[];
        details.slug_aliases=[...new Set([...aliases,item.slug])].slice(-20);
        await env.DB.prepare("UPDATE discoveries SET slug=?,details_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND slug=?")
          .bind(canonicalSlug,JSON.stringify(details),item.id,item.slug).run();
        item.slug=canonicalSlug;
        item.details_json=JSON.stringify(details);
      }catch(error){
        console.warn("Could not normalize legacy discovery slug",error?.message||"unknown_error");
      }
    }
    const canonicalPath=discoveryLanguagePath(item.slug,requestedLocale||sourceLocale,sourceLocale);
    const canonical=SITE_ORIGIN+canonicalPath;
    if(requestedLocale&&requestedLocale===sourceLocale){
      return new Response(null,{status:301,headers:{"location":SITE_ORIGIN+"/discovery/"+encodeURIComponent(item.slug),"cache-control":"public, max-age=3600"}});
    }
    if(requestedLocale&&!completeTranslation(translations[requestedLocale])){
      return seoNotFound("This discovery language version is not available");
    }
    if(requestedSlug!==item.slug){
      return new Response(null,{status:301,headers:{
        "location":canonical,
        "cache-control":"public, max-age=3600"
      }});
    }

    const version=requestedLocale?translations[requestedLocale]:item;
    const titleContent=String(version.title||item.title||"Digital discovery");
    const taglineContent=String(version.tagline||item.tagline||"");
    const shortContent=String(version.short_description||item.short_description||"");
    const fullContent=String(version.description_markdown||item.description_markdown||shortContent);
    const title=String(version.seo_title||
      (!requestedLocale&&sourceLocale==="en"&&details.seo_title_en?details.seo_title_en:titleContent+" | Nexauren Discover")).slice(0,160);
    const description=String(version.seo_description||
      (!requestedLocale&&sourceLocale==="en"&&details.seo_description_en?details.seo_description_en:
        (shortContent||("Explore "+titleContent+" on Nexauren Discover.")))).slice(0,300);
    const image=safeHttps(details.cover_image_url)||safeHttps(item.cover_url);
    const imageAlt=String(version.social_image_alt||(!requestedLocale?details.social_image_alt_en:"")||title).trim().slice(0,160);
    const keywords=(Array.isArray(version.seo_keywords)?version.seo_keywords:
      (!requestedLocale&&Array.isArray(details.seo_keywords_en)?details.seo_keywords_en:[]))
      .map(value=>String(value||"").trim()).filter(Boolean).slice(0,10);

    const page=await env.ASSETS.fetch(new Request(new URL("/",request.url),{method:"GET"}));
    if(!page.ok)return null;
    let html=await page.text();
  const titleOpen=html.indexOf("<title>");
  const titleClose=titleOpen>=0?html.indexOf("</title>",titleOpen):-1;
  if(titleOpen>=0&&titleClose>=0)html=html.slice(0,titleOpen)+"<title>"+htmlEscape(title)+"</title>"+html.slice(titleClose+8);
    html=setMeta(html,"name","description",description);
    html=setMeta(html,"name","robots","index,follow");
    html=setMeta(html,"property","og:type","website");
    html=setMeta(html,"property","og:locale",requestedLocale||sourceLocale);
    html=setMeta(html,"property","og:title",title);
    html=setMeta(html,"property","og:description",description);
    html=setMeta(html,"property","og:url",canonical);
    if(image){html=setMeta(html,"property","og:image",image);html=setMeta(html,"property","og:image:alt",imageAlt);}
    html=setMeta(html,"name","twitter:card","summary_large_image");
    html=setMeta(html,"name","twitter:title",title);
    html=setMeta(html,"name","twitter:description",description);
    if(image){html=setMeta(html,"name","twitter:image",image);html=setMeta(html,"name","twitter:image:alt",imageAlt);}
    html=setCanonical(html,canonical);
    if(["ar","ur"].includes(requestedLocale||sourceLocale))html=html.replace(/dir=["']ltr["']/i,'dir="rtl"');
    const alternates=languageAlternates(item.slug,sourceLocale,translations);
    html=addHreflang(html,alternates);
    const localizedItem={...item,title:titleContent,tagline:taglineContent,short_description:shortContent,description_markdown:fullContent};
    const jsonLd=JSON.stringify(structuredDiscovery(localizedItem,details,canonical,image,description,title,keywords,requestedLocale||sourceLocale,imageAlt))
      .replace(/</g,String.fromCharCode(92)+"u003c");
    html=html.replace("</head>",'<script type="application/ld+json">'+jsonLd+'</script>\n</head>');
    const imageMarkup=image?'<img src="'+htmlEscape(image)+'" alt="'+htmlEscape(imageAlt)+'" loading="eager" width="1200">':"";
    const creatorMarkup=item.creator_name?'<p>Created by <a href="/creator/'+encodeURIComponent(item.creator_handle||"")+'">'+htmlEscape(item.creator_name)+'</a></p>':"";
    const official=safeHttps(item.primary_url);
    const languageLabel=requestedLocale||sourceLocale;
    const seoMarkup='<main class="seo-prerender"><article><p>NEXAUREN DISCOVER · DIGITAL PROJECT · '+htmlEscape(languageLabel)+'</p><h1>'+htmlEscape(titleContent)+'</h1><p>'+htmlEscape(taglineContent)+'</p>'+imageMarkup+'<p>'+htmlEscape(fullContent).slice(0,12000)+'</p>'+creatorMarkup+(official?'<p><a href="'+htmlEscape(official)+'" rel="nofollow">Visit the official project</a></p>':"")+'</article></main>';
    html=injectPrerender(html,seoMarkup);
    const headers=new Headers(page.headers);
    headers.set("content-type","text/html; charset=utf-8");
    headers.set("cache-control","public, max-age=60, s-maxage=300, stale-while-revalidate=600");
    return new Response(request.method==="HEAD"?null:html,{status:200,headers});
  }catch(error){
    console.warn("Discovery SEO rendering unavailable",error?.message||"unknown_error");
    return null;
  }
}

async function seoLandingResponse(request,env,{title,description,canonical,image=null,imageAlt="",ogType="website",jsonLd,markup,robots="index,follow"}) {
  const page=await env.ASSETS.fetch(new Request(new URL("/",request.url)));
  if(!page.ok)return null;
  let html=await page.text();
  const titleOpen=html.indexOf("<title>");
  const titleClose=titleOpen>=0?html.indexOf("</title>",titleOpen):-1;
  if(titleOpen>=0&&titleClose>=0)html=html.slice(0,titleOpen)+"<title>"+htmlEscape(title)+"</title>"+html.slice(titleClose+8);
  html=setMeta(html,"name","description",description);
  html=setMeta(html,"name","robots",robots);
  html=setMeta(html,"name","googlebot",robots);
  html=setMeta(html,"property","og:type",ogType);
  html=setMeta(html,"property","og:site_name","Nexauren Discover");
  html=setMeta(html,"property","og:title",title);
  html=setMeta(html,"property","og:description",description);
  html=setMeta(html,"property","og:url",canonical);
  const socialImage=safeHttps(image)||SITE_ORIGIN+"/social-preview.svg";
  const socialAlt=String(imageAlt||title||"Nexauren Discover — Discover. Create. Share.").trim().slice(0,160);
  html=setMeta(html,"property","og:image",socialImage);
  html=setMeta(html,"property","og:image:alt",socialAlt);
  html=setMeta(html,"name","twitter:card","summary_large_image");
  html=setMeta(html,"name","twitter:title",title);
  html=setMeta(html,"name","twitter:description",description);
  html=setMeta(html,"name","twitter:image",socialImage);
  html=setMeta(html,"name","twitter:image:alt",socialAlt);
  html=setCanonical(html,canonical);
  if(jsonLd) {
    const safeJson=JSON.stringify(jsonLd).replace(/</g,String.fromCharCode(92)+"u003c");
    html=html.replace("</head>",'<script type="application/ld+json">'+safeJson+'</script>\\n</head>');
  }
  html=injectPrerender(html,markup);
  const headers=new Headers(page.headers);
  headers.set("content-type","text/html; charset=utf-8");
  headers.set("cache-control","public, max-age=60, s-maxage=300, stale-while-revalidate=600");
  return new Response(request.method==="HEAD"?null:html,{status:200,headers});
}


async function staticSeoPage(request,env,pathname) {
  if(!["GET","HEAD"].includes(request.method)||!env.DB||!env.ASSETS)return null;
  if(pathname==="/") {
    const [discoveryResult,categoryResult]=await Promise.all([
      env.DB.prepare("SELECT d.slug,d.title,d.tagline,d.short_description,cp.handle AS creator_handle,cp.public_name AS creator_name,(SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id AND m.moderation_status='approved' AND m.media_role IN ('cover','logo') ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1) AS cover_url FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE d.status='published' AND d.visibility='public' AND cp.visibility='public' ORDER BY d.is_featured DESC,COALESCE(d.featured_rank,9999),d.published_at DESC LIMIT 18").all(),
      env.DB.prepare("SELECT c.slug,c.name_en,c.description_en FROM discover_categories c WHERE c.is_active=1 AND EXISTS(SELECT 1 FROM discovery_categories dc JOIN discoveries d ON d.id=dc.discovery_id AND d.status='published' AND d.visibility='public' JOIN creator_profiles cp ON cp.id=d.creator_id AND cp.visibility='public' WHERE dc.category_id=c.id) ORDER BY c.sort_order,c.name_en LIMIT 10").all()
    ]);
    const discoveries=Array.isArray(discoveryResult.results)?discoveryResult.results:[];
    const categories=Array.isArray(categoryResult.results)?categoryResult.results:[];
    const title="Discover Apps, Websites, Games & Tools | Nexauren Discover";
    const description="Explore useful apps, websites, online tools, indie games and creative projects. Find fresh ideas, meet independent creators and share your own discoveries.";
    const categoryLinks=categories.map(row=>'<li><a href="/category/'+encodeURIComponent(row.slug)+'">'+htmlEscape(row.name_en)+'</a><p>'+htmlEscape(row.description_en||"")+'</p></li>').join("");
    const discoveryLinks=discoveries.map(row=>'<li><article><h2><a href="/discovery/'+encodeURIComponent(row.slug)+'">'+htmlEscape(row.title)+'</a></h2><p>'+htmlEscape(row.tagline||row.short_description||"")+'</p>'+(row.creator_handle?'<p>Created by <a href="/creator/'+encodeURIComponent(row.creator_handle)+'">'+htmlEscape(row.creator_name||"Independent creator")+'</a></p>':"")+'</article></li>').join("");
    const markup='<main class="seo-prerender"><article><p>NEXAUREN DISCOVER · DISCOVER. CREATE. SHARE.</p><h1>Discover useful apps, websites, games and creative projects</h1><p>'+htmlEscape(description)+'</p><section><h2>Explore categories</h2><ul>'+categoryLinks+'</ul></section><section><h2>Recently published discoveries</h2><ul>'+discoveryLinks+'</ul></section></article></main>';
    const jsonLd={"@context":"https://schema.org","@type":"WebSite","name":"Nexauren Discover","url":SITE_ORIGIN+"/","description":description,"publisher":{"@type":"Organization","name":"Nexauren","url":"https://www.nexaurenstory.com/"}};
    return await seoLandingResponse(request,env,{title,description,canonical:SITE_ORIGIN+"/",jsonLd,markup});
  }
  const pages={
    "/info":{
      title:"About Nexauren Discover | A Place for Ideas and Makers",
      description:"Nexauren Discover helps people explore applications, tools, websites, games, educational resources and creative projects, and meet the people behind them.",
      heading:"Good ideas deserve to be discovered.",
      body:"Explore useful creations, learn from makers, share thoughtful feedback and help promising projects grow."
    },
    "/privacy":{
      title:"Privacy Policy | Nexauren Discover",
      description:"Read how Nexauren Discover handles account information, creator profiles, public discoveries, analytics and privacy choices.",
      heading:"Privacy Policy",
      body:"Learn what information is used to operate Nexauren Discover, support creator tools, protect the community and improve the service."
    },
    "/terms":{
      title:"Terms of Service | Nexauren Discover",
      description:"Review the rules and responsibilities for using Nexauren Discover, publishing discoveries and participating in the community.",
      heading:"Terms of Service",
      body:"Understand the conditions for exploring, creating, publishing and interacting with content on Nexauren Discover."
    },
    "/community-guidelines":{
      title:"Community Guidelines | Nexauren Discover",
      description:"Learn the standards for useful, respectful and trustworthy discoveries, maker participation, reviews and community discussions.",
      heading:"Community Guidelines",
      body:"Help keep Nexauren Discover constructive: publish honest information, respect other makers and provide useful feedback."
    },
    "/copyright":{
      title:"Copyright and Rights Requests | Nexauren Discover",
      description:"Find how to report copyright, trademark, privacy and other rights concerns about content published on Nexauren Discover.",
      heading:"Copyright and Rights Requests",
      body:"Creators should only publish work they have the right to share. Rights holders can submit requests for review."
    }
  };
  if(pathname==="/creator"||pathname==="/admin") {
    const page=await env.ASSETS.fetch(new Request(new URL("/",request.url)));
    if(!page.ok)return null;
    let html=await page.text();
    html=setMeta(html,"name","robots","noindex,nofollow");
    html=setMeta(html,"name","googlebot","noindex,nofollow");
    html=setCanonical(html,SITE_ORIGIN+pathname);
    const headers=new Headers(page.headers);headers.set("content-type","text/html; charset=utf-8");
    return new Response(request.method==="HEAD"?null:html,{status:200,headers});
  }
  if(pathname==="/categories") {
    const result=await env.DB.prepare("SELECT slug,name_en,description_en FROM discover_categories WHERE is_active=1 ORDER BY sort_order,name_en").all();
    const rows=Array.isArray(result.results)?result.results:[];
    const title="Explore App, Website and Project Categories | Nexauren Discover";
    const description="Browse curated categories on Nexauren Discover, from software and online tools to games, education, design, music and independent services.";
    const canonical=SITE_ORIGIN+"/categories";
    const markup='<main class="seo-prerender"><article><p>NEXAUREN DISCOVER · EXPLORE</p><h1>Explore categories</h1><p>'+htmlEscape(description)+'</p><ul>'+rows.map(row=>'<li><a href="/category/'+encodeURIComponent(row.slug)+'">'+htmlEscape(row.name_en)+'</a><p>'+htmlEscape(row.description_en||"")+'</p></li>').join("")+'</ul></article></main>';
    return await seoLandingResponse(request,env,{title,description,canonical,jsonLd:{"@context":"https://schema.org","@type":"CollectionPage",name:title,description,url:canonical},markup});
  }
  const page=pages[pathname];
  if(!page)return null;
  const canonical=SITE_ORIGIN+pathname;
  const markup='<main class="seo-prerender"><article><p>NEXAUREN DISCOVER · HELP AND INFORMATION</p><h1>'+htmlEscape(page.heading)+'</h1><p>'+htmlEscape(page.body)+'</p></article></main>';
  return await seoLandingResponse(request,env,{
    title:page.title,description:page.description,canonical,
    jsonLd:{"@context":"https://schema.org","@type":"WebPage",name:page.title,description:page.description,url:canonical},
    markup
  });
}

async function creatorSeoPage(request,env,pathname) {
  if(!pathname.startsWith("/creator/")||!["GET","HEAD"].includes(request.method)||!env.DB||!env.ASSETS)return null;
  const handle=pathname.slice("/creator/".length).replace(/\/+$/,"").toLowerCase();
  if(!handle||handle.includes("/")||!/^[a-z0-9-]{3,30}$/.test(handle))return null;
  try {
    const creator=await env.DB.prepare("SELECT id,handle,public_name,headline,biography,avatar_url,verification_status,created_at FROM creator_profiles WHERE handle=? AND visibility='public' LIMIT 1").bind(handle).first();
    if(!creator)return seoNotFound("Creator not found");
    const items=await env.DB.prepare("SELECT d.slug,d.title,d.tagline,(SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id AND m.media_role IN ('cover','logo') AND m.moderation_status='approved' ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1) AS cover_url FROM discoveries d WHERE d.creator_id=? AND d.status='published' AND d.visibility='public' ORDER BY d.published_at DESC LIMIT 16").bind(creator.id).all();
    const projects=Array.isArray(items.results)?items.results:[];
    const canonical=SITE_ORIGIN+"/creator/"+encodeURIComponent(creator.handle);
    const title=(creator.public_name+" | Creator Profile | Nexauren Discover").slice(0,160);
    const description=String(creator.headline||creator.biography||("Explore projects created by "+creator.public_name+" on Nexauren Discover. Meet the maker and discover their work.")).replace(/\s+/g," ").slice(0,300);
    const avatar=safeHttps(creator.avatar_url);
    const jsonLd={
      "@context":"https://schema.org",
      "@type":"ProfilePage",
      name:title,
      description,
      url:canonical,
      mainEntity:{
        "@type":"Person",
        name:creator.public_name,
        url:canonical,
        description,
        ...(avatar?{image:avatar}:{})
      }
    };
    const projectList=projects.map(item=>'<li><a href="/discovery/'+encodeURIComponent(item.slug)+'">'+htmlEscape(item.title)+'</a><p>'+htmlEscape(item.tagline||"")+'</p></li>').join("");
    const markup='<main class="seo-prerender"><article>'+(avatar?'<img src="'+htmlEscape(avatar)+'" alt="'+htmlEscape(creator.public_name)+'" width="120">':"")+'<p>NEXAUREN DISCOVER · CREATOR</p><h1>'+htmlEscape(creator.public_name)+'</h1><p>'+htmlEscape(description)+'</p><h2>Published projects</h2><ul>'+projectList+'</ul></article></main>';
    return await seoLandingResponse(request,env,{title,description,canonical,image:avatar,imageAlt:creator.public_name,ogType:"profile",jsonLd,markup,robots:projects.length?"index,follow":"noindex,follow"});
  } catch(error) {
    console.warn("Creator SEO rendering unavailable",error?.message||"unknown_error");
    return null;
  }
}

async function categorySeoPage(request,env,pathname) {
  if(!pathname.startsWith("/category/")||!["GET","HEAD"].includes(request.method)||!env.DB||!env.ASSETS)return null;
  const slug=pathname.slice("/category/".length).replace(/\/+$/,"").toLowerCase();
  if(!slug||slug.includes("/")||!/^[a-z0-9-]+$/.test(slug))return null;
  try {
    const category=await env.DB.prepare("SELECT id,slug,name_en,description_en FROM discover_categories WHERE slug=? AND is_active=1 LIMIT 1").bind(slug).first();
    if(!category)return seoNotFound("Category not found");
    const items=await env.DB.prepare("SELECT d.slug,d.title,d.tagline,(SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id AND m.media_role IN ('cover','logo') AND m.moderation_status='approved' ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1) AS cover_url FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id JOIN discovery_categories dc ON dc.discovery_id=d.id WHERE dc.category_id=? AND d.status='published' AND d.visibility='public' AND cp.visibility='public' ORDER BY d.published_at DESC LIMIT 30").bind(category.id).all();
    const projects=Array.isArray(items.results)?items.results:[];
    const canonical=SITE_ORIGIN+"/category/"+encodeURIComponent(category.slug);
    const title=(category.name_en+" | Discover Projects | Nexauren Discover").slice(0,160);
    const description=String(category.description_en||("Explore "+category.name_en+" on Nexauren Discover. Find useful projects and meet their creators.")).slice(0,300);
    const jsonLd={
      "@context":"https://schema.org",
      "@type":"CollectionPage",
      name:title,
      description,
      url:canonical,
      mainEntity:{
        "@type":"ItemList",
        itemListElement:projects.map((item,index)=>({
          "@type":"ListItem",
          position:index+1,
          name:item.title,
          url:SITE_ORIGIN+"/discovery/"+encodeURIComponent(item.slug)
        }))
      }
    };
    const projectList=projects.map(item=>'<li><a href="/discovery/'+encodeURIComponent(item.slug)+'">'+htmlEscape(item.title)+'</a><p>'+htmlEscape(item.tagline||"")+'</p></li>').join("");
    const markup='<main class="seo-prerender"><article><p>NEXAUREN DISCOVER · CATEGORY</p><h1>'+htmlEscape(category.name_en)+'</h1><p>'+htmlEscape(description)+'</p><h2>Explore '+htmlEscape(category.name_en)+'</h2><ul>'+projectList+'</ul></article></main>';
    return await seoLandingResponse(request,env,{title,description,canonical,jsonLd,markup,robots:projects.length?"index,follow":"noindex,follow"});
  } catch(error) {
    console.warn("Category SEO rendering unavailable",error?.message||"unknown_error");
    return null;
  }
}

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
};

function secure(response, requestUrl = null) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  if (requestUrl) {
    const hostname = new URL(String(requestUrl)).hostname.toLowerCase();
    if (hostname === "test.nexaurenstory.com" ||
        hostname === "nexauren-discover.nexaurenstore.workers.dev") {
      headers.set("x-robots-tag", "noindex, nofollow, noarchive");
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

function firebaseWebConfig(env) {
  return {
    apiKey: String(env.FIREBASE_API_KEY || ""),
    authDomain: String(env.FIREBASE_AUTH_DOMAIN || ""),
    projectId: String(env.FIREBASE_PROJECT_ID || ""),
    storageBucket: String(env.FIREBASE_STORAGE_BUCKET || ""),
    messagingSenderId: String(env.FIREBASE_MESSAGING_SENDER_ID || ""),
    appId: String(env.FIREBASE_WEB_APP_ID || ""),
    messagingVapidKey: String(env.FIREBASE_WEB_PUSH_CERTIFICATE_KEY || "")
  };
}

function firebaseConfigModule(env) {
  const config = firebaseWebConfig(env);
  return new Response(
    "// Runtime Firebase Web configuration; values are public client identifiers.\n" +
      "export const firebaseConfig = Object.freeze(" + JSON.stringify(config) + ");\n",
    {
      status: 200,
      headers: {
        "content-type": "application/javascript; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff"
      }
    }
  );
}

async function firebaseMessagingServiceWorker(request, env) {
  if (!env.ASSETS) {
    return new Response("Firebase messaging service worker asset is unavailable.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
    });
  }

  const assetUrl = new URL("/firebase-messaging-sw.js", request.url);
  const asset = await env.ASSETS.fetch(new Request(assetUrl, {
    method: "GET",
    headers: { accept: "application/javascript" }
  }));
  if (!asset.ok) {
    return new Response("Firebase messaging service worker template could not be loaded.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
    });
  }

  const template = await asset.text();
  const marker = "__FIREBASE_CONFIG__";
  if (!template.includes(marker)) {
    return new Response("Firebase messaging service worker template is missing its runtime marker.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }
    });
  }

  return new Response(template.replace(marker, JSON.stringify(firebaseWebConfig(env))), {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store",
      "service-worker-allowed": "/",
      "x-content-type-options": "nosniff"
    }
  });
}

function json(data, status = 200, extraHeaders = {}) {
  return secure(new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders
    }
  }));
}

async function health(env) {
  if (!env.DB) {
    return json({
      ok: false,
      service: "nexauren-discover",
      database: "binding_missing"
    }, 503);
  }

  try {
    const result = await env.DB.prepare("SELECT 1 AS ok").first();
    return json({
      ok: result?.ok === 1,
      service: "nexauren-discover",
      runtime: "cloudflare-worker",
      database: "connected"
    }, result?.ok === 1 ? 200 : 503);
  } catch {
    return json({
      ok: false,
      service: "nexauren-discover",
      database: "unavailable"
    }, 503);
  }
}


function suspendedDiscoverPage(request, url) {
  const acceptLanguage = request.headers.get("accept-language") || "";
  const portuguese = /^\/pt(?:\/|$)/i.test(url.pathname) || /^pt(?:-|,|;|$)/i.test(acceptLanguage);
  const copy = portuguese ? {
    title: "Nexauren Discover está temporariamente suspenso",
    heading: "O Discover está temporariamente suspenso.",
    message: "Estamos a reorganizar os recursos e a infraestrutura antes de voltar a disponibilizar esta plataforma.",
    note: "Os perfis, publicações e conteúdos existentes não foram eliminados. A suspensão não apaga os dados guardados.",
    next: "Enquanto isso, podes continuar a utilizar as ferramentas online da Nexauren.",
    tools: "Explorar ferramentas",
    story: "Visitar Nexauren Story",
    status: "SUSPENSÃO TEMPORÁRIA",
    footer: "Obrigado pela compreensão."
  } : {
    title: "Nexauren Discover is temporarily suspended",
    heading: "Discover is temporarily suspended.",
    message: "We are reorganising the resources and infrastructure before making this platform available again.",
    note: "Existing profiles, listings and content have not been deleted. This suspension does not erase stored data.",
    next: "In the meantime, you can continue using Nexauren's online tools.",
    tools: "Explore online tools",
    story: "Visit Nexauren Story",
    status: "TEMPORARY SUSPENSION",
    footer: "Thank you for your understanding."
  };
  const networkTitle = portuguese ? "ECOSSISTEMA NEXAUREN" : "NEXAUREN NETWORK";
  const networkLabels = portuguese
    ? ["Hub Nexauren","Ferramentas","Business Studio","Nexauren Artist","Marketplace","Blog PT","Blog EN"]
    : ["Nexauren Hub","Online Tools","Business Studio","Nexauren Artist","Marketplace","Portuguese Blog","English Blog"];
  const networkUrls = [
    "https://nexaurenstory.com/",
    "https://tools.nexaurenstory.com/",
    "https://business.nexaurenstory.com/",
    "https://artist.nexaurenstory.com/",
    "https://marketplace.nexaurenstory.com/",
    "https://pt.nexaurenstory.com/",
    "https://en.nexaurenstory.com/"
  ];
  const networkMenu = '<nav class="network" aria-label="' + networkTitle + '"><span>' + networkTitle + '</span>' +
    networkUrls.map((href,index) => '<a href="' + href + '" target="_blank" rel="noopener noreferrer">' + networkLabels[index] + ' ↗</a>').join("") +
    '</nav>';
  const html = '<!doctype html><html lang="' + (portuguese ? "pt" : "en") + '"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="theme-color" content="#080D1B"><meta name="robots" content="noindex,nofollow,noarchive">' +
    '<meta name="googlebot" content="noindex,nofollow,noarchive">' +
    '<meta name="description" content="' + copy.message + '">' +
    '<title>' + copy.title + ' | Nexauren</title>' +
    '<style>' +
    '*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:28px;background:radial-gradient(ellipse at 12% 0%,rgba(78,125,255,.19),transparent 42%),radial-gradient(ellipse at 100% 90%,rgba(45,205,213,.10),transparent 40%),#080d1b;color:#edf3ff;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.wrap{width:min(100%,720px);padding:clamp(28px,6vw,58px);border:1px solid rgba(166,190,255,.16);border-radius:28px;background:linear-gradient(145deg,rgba(20,31,54,.97),rgba(11,18,33,.98));box-shadow:0 32px 100px rgba(0,0,0,.38)}' +
    '.brand{display:flex;align-items:center;gap:12px;margin-bottom:40px}.mark{width:44px;height:44px;display:grid;place-items:center;border-radius:14px;background:linear-gradient(135deg,#6a91ff,#51d8dc);color:#071225;font-size:25px;font-weight:900}.brand strong{display:block;font-size:13px;letter-spacing:.16em}.brand small{display:block;margin-top:4px;color:#9ab6f4;font-size:10px;letter-spacing:.24em}' +
    '.eyebrow{display:inline-flex;padding:8px 12px;border:1px solid rgba(100,153,255,.27);border-radius:999px;background:rgba(94,143,255,.09);color:#a9c4ff;font-size:10px;font-weight:800;letter-spacing:.14em}h1{max-width:580px;margin:22px 0 15px;font-size:clamp(34px,6vw,54px);line-height:1.04;letter-spacing:-.045em}p{color:#aebbd3;font-size:15px;line-height:1.8}.note{margin:25px 0;padding:17px 19px;border:1px solid rgba(109,216,190,.2);border-radius:16px;background:rgba(74,193,160,.07);color:#c9e9df;font-size:13px;line-height:1.7}.next{margin-top:28px;color:#d9e4f8;font-size:13px}.actions{display:flex;flex-wrap:wrap;gap:11px;margin-top:16px}.actions a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 17px;border-radius:12px;text-decoration:none;font-size:13px;font-weight:800}.primary{background:linear-gradient(110deg,#6f99ff,#59d3dc);color:#071225}.secondary{border:1px solid rgba(166,190,255,.2);background:rgba(143,169,220,.08);color:#e7efff}.bottom{display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap;align-items:center;margin-top:38px;padding-top:19px;border-top:1px solid rgba(166,190,255,.12);color:#8494b1;font-size:11px}.languages{display:flex;gap:14px}.languages a{color:#a9c4ff;text-decoration:none;font-weight:700}@media(max-width:520px){body{padding:14px}.wrap{border-radius:22px}.brand{margin-bottom:30px}.actions a{width:100%}}' +
    '.network{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0 0 30px;padding-bottom:20px;border-bottom:1px solid rgba(166,190,255,.12)}.network span{width:100%;color:#8fa9d9;font-size:9px;font-weight:850;letter-spacing:.16em}.network a{display:inline-flex;align-items:center;padding:8px 10px;border:1px solid rgba(166,190,255,.15);border-radius:9px;background:rgba(143,169,220,.06);color:#dce7fb;text-decoration:none;font-size:10px;font-weight:750}.network a:hover{border-color:rgba(89,211,220,.5);color:#fff;background:rgba(89,211,220,.1)}@media(max-width:520px){.network{gap:6px;margin-bottom:22px}.network a{font-size:9px;padding:7px 8px}}' +
    '</style></head><body><main class="wrap" aria-labelledby="page-title">' +
    networkMenu +
    '<div class="brand"><span class="mark" aria-hidden="true">N</span><span><strong>NEXAUREN</strong><small>DISCOVER</small></span></div>' +
    '<span class="eyebrow">' + copy.status + '</span><h1 id="page-title">' + copy.heading + '</h1>' +
    '<p>' + copy.message + '</p><div class="note">' + copy.note + '</div>' +
    '<p class="next">' + copy.next + '</p><div class="actions">' +
    '<a class="primary" href="https://tools.nexaurenstory.com/tools/">' + copy.tools + ' ↗</a>' +
    '<a class="secondary" href="https://nexaurenstory.com/">' + copy.story + ' ↗</a>' +
    '</div><div class="bottom"><span>© 2026 Nexauren. ' + copy.footer + '</span>' +
    '<nav class="languages" aria-label="Language"><a href="/">English</a><a href="/pt/">Português</a></nav>' +
    '</div></main></body></html>';
  return new Response(request.method === "HEAD" ? null : html, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store, no-cache, must-revalidate",
      "x-robots-tag": "noindex, nofollow, noarchive",
      "vary": "Accept-Language"
    }
  });
}

function suspendedDiscoverResponse(request, url) {
  if (url.pathname === "/robots.txt") {
    const body = "User-agent: *\nAllow: /\nDisallow: /api/\n";
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex"
      }
    });
  }
  if (url.pathname.startsWith("/sitemap")) {
    return new Response(request.method === "HEAD" ? null : "Sitemap temporarily unavailable while Discover is suspended.", {
      status: 503,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex, nofollow, noarchive"
      }
    });
  }
  if (url.pathname === "/api/v1/health" || url.pathname === "/api/v1/health/") {
    const body = JSON.stringify({ ok: true, service: "nexauren-discover", state: "suspended" });
    return new Response(request.method === "HEAD" ? null : body, {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      }
    });
  }
  if (url.pathname.startsWith("/api/")) {
    const body = JSON.stringify({
      error: "service_temporarily_suspended",
      service: "nexauren-discover"
    });
    return new Response(request.method === "HEAD" ? null : body, {
      status: 503,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store"
      }
    });
  }
  return suspendedDiscoverPage(request, url);
}

export default {
  async scheduled(controller, env) {
    // The daily cron handles the activity digest. The
    // five-minute cron retries queued admin notifications until Resend accepts them.
    if (String(env.DIRECTORY_V1 || "").toLowerCase() === "true") {
      if (String(controller?.cron || "") === "3 7 * * *") {
        // Keep only 90 days of anonymous aggregate page/search events.
        try {
          await env.DB?.prepare("DELETE FROM directory_analytics_events WHERE created_at<datetime('now','-90 days')").run();
        } catch (error) {
          console.warn("Discover analytics retention cleanup failed",error?.message||"unknown_error");
        }
        try {
          await env.DB?.batch([
            env.DB.prepare("DELETE FROM mcp_oauth_pending WHERE expires_at<datetime('now','-1 day')"),
            env.DB.prepare("DELETE FROM mcp_oauth_codes WHERE expires_at<datetime('now','-1 day')"),
            env.DB.prepare("DELETE FROM mcp_oauth_tokens WHERE expires_at<datetime('now','-7 days') OR (revoked_at IS NOT NULL AND revoked_at<datetime('now','-90 days'))"),
            env.DB.prepare("DELETE FROM mcp_oauth_refresh_tokens WHERE absolute_expires_at<datetime('now','-90 days') OR (revoked_at IS NOT NULL AND revoked_at<datetime('now','-90 days'))"),
            env.DB.prepare("DELETE FROM mcp_oauth_token_families WHERE absolute_expires_at<datetime('now','-90 days') OR (revoked_at IS NOT NULL AND revoked_at<datetime('now','-90 days'))")
          ]);
        } catch (error) {
          console.warn("Discover MCP OAuth retention cleanup failed",error?.message||"unknown_error");
        }
        try {
          const digest=await queueDirectoryDailyDigest(env);
          console.log("Discover daily activity digest",digest);
        } catch (error) {
          const message=String(error?.message||"unknown_error").slice(0,240);
          console.warn("Discover daily activity digest failed",message);
          await notifyDirectoryAdmin(env,{
            eventType:"system_error",
            payload:{area:"Daily activity digest",error:message},
            idempotencyKey:"discover-admin-system-error-daily-digest-"+new Date().toISOString().slice(0,10)
          });
        }
      }
      try {
        const delivery=await runDirectoryAdminNotifications(env,{limit:15});
        console.log("Discover admin notification queue completed",delivery);
      } catch (error) {
        console.warn("Discover admin notification queue failed",error?.message||"unknown_error");
      }
      return;
    }
    // Do not run legacy cleanup jobs while the production platform is suspended.
    if (String(env.DISCOVER_SUSPENDED || "").toLowerCase() === "true") return;
    if (!env.DB) return;
    try {
      await env.DB.prepare("DELETE FROM discover_search_interests WHERE expires_at <= datetime('now')").run();
      await env.DB.prepare("DELETE FROM discovery_analytics_uniques WHERE metric_date < date('now','-90 days')").run();
    } catch (error) {
      console.warn("Discover retention cleanup failed", error?.message || "unknown_error");
    }
    const imageKitPrivateKey=String(env.IMAGEKIT_PRIVATE_KEY||"").trim();
    if (!imageKitPrivateKey) return;
    try {
      const pending=await env.DB.prepare("SELECT file_id,asset_url FROM discover_imagekit_cleanup_queue ORDER BY created_at LIMIT 5").all();
      const rows=Array.isArray(pending?.results)?pending.results:[];
      const authorization="Basic "+btoa(imageKitPrivateKey+":");
      for(const item of rows) {
        try {
          const removed=await fetch("https://api.imagekit.io/v1/files/"+encodeURIComponent(item.file_id),{
            method:"DELETE",headers:{authorization,accept:"application/json"}
          });
          if(!removed.ok&&removed.status!==404)throw new Error("ImageKit file delete returned "+removed.status);
          if(item.asset_url) {
            const purge=await fetch("https://api.imagekit.io/v1/files/purge",{
              method:"POST",
              headers:{authorization,"content-type":"application/json",accept:"application/json"},
              body:JSON.stringify({url:item.asset_url})
            });
            if(!purge.ok)throw new Error("ImageKit cache purge returned "+purge.status);
          }
          await env.DB.prepare("DELETE FROM discover_imagekit_cleanup_queue WHERE file_id=?").bind(item.file_id).run();
        } catch(error) {
          await env.DB.prepare("UPDATE discover_imagekit_cleanup_queue SET attempt_count=attempt_count+1,last_error=?,updated_at=CURRENT_TIMESTAMP WHERE file_id=?")
            .bind(String(error?.message||"cleanup_failed").slice(0,240),item.file_id).run();
        }
      }
    } catch(error) {
      console.warn("ImageKit cleanup queue could not be processed",error?.message||"unknown_error");
    }
  },
  async fetch(request, env, executionContext) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/.well-known/oauth-") || url.pathname.startsWith("/mcp/oauth/") || url.pathname === "/mcp/metadata.json") {
      return secure(await handleMcpOAuthRequest(request, env), url);
    }

    if (url.pathname === "/mcp") {
      return secure(await handleDiscoverMcpRequest(request, env), url);
    }

    // Firebase runtime routes must be handled before the public-directory
    // catch-all so the MCP consent page can load its Firebase configuration.
    if (url.pathname === "/js/firebase-config.js") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return secure(new Response(null, { status: 405, headers: { allow: "GET, HEAD" } }), url);
      }
      const configResponse = firebaseConfigModule(env);
      return request.method === "HEAD"
        ? secure(new Response(null, { status: configResponse.status, headers: configResponse.headers }), url)
        : secure(configResponse, url);
    }

    if (url.pathname === "/firebase-messaging-sw.js") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return secure(new Response(null, { status: 405, headers: { allow: "GET, HEAD" } }), url);
      }
      const serviceWorkerResponse = await firebaseMessagingServiceWorker(request, env);
      return request.method === "HEAD"
        ? secure(new Response(null, { status: serviceWorkerResponse.status, headers: serviceWorkerResponse.headers }), url)
        : secure(serviceWorkerResponse, url);
    }


    // Serve the new public directory when its release flag is enabled.
    if (String(env.DIRECTORY_V1 || "").toLowerCase() === "true") {
      const directoryResponse=await handleDirectoryRequest(request,env,executionContext);
      const tracking=recordDirectoryPageView(env,request,directoryResponse);
      if(executionContext&&typeof executionContext.waitUntil==="function")executionContext.waitUntil(tracking);
      else await tracking;
      return secure(directoryResponse,url);
    }

    // Production-only maintenance switch. The production Wrangler config sets
    // DISCOVER_SUSPENDED=true; staging deliberately leaves it unset.
    if (String(env.DISCOVER_SUSPENDED || "").toLowerCase() === "true") {
      return secure(suspendedDiscoverResponse(request, url), url);
    }

    const sitemapResponse = await sitemap(request, env, url.pathname);
    if (sitemapResponse) return secure(sitemapResponse, url);
    const staticSeo = await staticSeoPage(request,env,url.pathname);
    if (staticSeo) return secure(staticSeo, url);
    const creatorSeo = await creatorSeoPage(request,env,url.pathname);
    if (creatorSeo) return secure(creatorSeo, url);
    const categorySeo = await categorySeoPage(request,env,url.pathname);
    if (categorySeo) return secure(categorySeo, url);
    const seoPage = await discoverySeoPage(request,env,url.pathname);
    if (seoPage) return secure(seoPage, url);
    const isDiscoverApi =
      url.pathname === "/api/v1/discover" ||
      url.pathname.startsWith("/api/v1/discover/");

    if (url.pathname === "/api/v1/health" ||
        url.pathname === "/api/v1/health/") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ error: "method_not_allowed" }, 405, { allow: "GET, HEAD" });
      }
      const response = await health(env);
      return request.method === "HEAD"
        ? secure(new Response(null, { status: response.status, headers: response.headers }), url)
        : secure(response, url);
    }

    if (isDiscoverApi) {
      return secure(await handleDiscoverApi(request, env), url);
    }

    if (url.pathname.startsWith("/api/")) {
      return secure(json({ error: "api_route_not_found" }, 404), url);
    }

    if (!env.ASSETS) {
      return json({ error: "static_assets_unavailable" }, 503);
    }

    // Flutter Web is configured as a single-page application in wrangler.jsonc.
    // The ASSETS binding therefore serves index.html for non-file routes.
    return secure(await env.ASSETS.fetch(request), url);
  }
};
