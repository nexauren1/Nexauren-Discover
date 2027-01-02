import { handleRebuildApi } from "../rebuild/api.js";
import { normalizeWebsiteUrl } from "../directory/validation.js";
import { DiscoverAuthError, requireDiscoverUser } from "./auth.js";
import { handleDiscoverUploadRoutes } from "./uploads.js";
import { PushError, getAdminPushOverview, sendAdminPush } from "./push.js";
import { DISCOVERY_LINK_TYPES, PRIMARY_ACTION_TYPES, normalizeDiscoveryLinkType } from "./link-types.js";

const ITEM_TYPES = new Set([
  "software","website","physical_product","digital_product","music_audio",
  "book_writing","video_film","business_service","education_project",
  "game","art_design","other"
]);
const PRICING_MODELS = new Set(["not_applicable","free","freemium","one_time","subscription","quote","varies"]);
const LINK_TYPES = new Set(DISCOVERY_LINK_TYPES);
const MEDIA_ROLES = new Set(["cover"]);
const DISCOVERY_LANGUAGE_CODES = new Set(["pt","en","es","zh-Hans","hi","ar","fr","bn","id","ur"]);
const HANDLE_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/;
const MAX_JSON_BYTES = 65536;

class ApiError extends Error {
  constructor(status, code, details = undefined) {
    super(code);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function response(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

function fail(status, code, details) {
  throw new ApiError(status, code, details);
}

function cleanText(value, maxLength, required = false) {
  if (typeof value !== "string") {
    if (required) fail(422, "validation_error", { field: "text", issue: "required" });
    return "";
  }
  const result = value.trim();
  if (required && !result) fail(422, "validation_error", { field: "text", issue: "required" });
  if (result.length > maxLength) fail(422, "validation_error", { field: "text", issue: "too_long", maxLength });
  return result;
}

function isHttpsUrl(value, { optional = false, maxLength = 2048 } = {}) {
  if (typeof value !== "string" || !value.trim()) return optional ? null : false;
  const text = value.trim();
  if (text.length > maxLength) return false;
  try {
    const url = new URL(text);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password ? url.toString() : false;
  } catch {
    return false;
  }
}

function discoveryPrimaryUrl(itemType,details={}){
  const fields={
    software:["store_links"],
    music_audio:["listening_links"],
    book_writing:["reading_url","sample_url"],
    video_film:["video_url"],
    business_service:["contact_url"],
    education_project:["resource_url"],
    game:["play_url"],
    art_design:["portfolio_url"]
  }[itemType]||[];
  for(const key of fields){
    const value=details?.[key];
    for(const entry of Array.isArray(value)?value:[value]){
      const candidate=typeof entry==="string"?entry:String(entry?.url||"");
      if(isHttpsUrl(candidate))return candidate.trim();
    }
  }
  return "";
}

function slugify(value) {
  const slug = String(value || "discovery")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return slug || "discovery";
}

function normalizePublicSlug(value) {
  const raw=String(value||"").trim();
  if(!raw)return "";
  const slug=slugify(raw).slice(0,48).replace(/-+$/g,"");
  if(slug.length<3)fail(422,"custom_slug_too_short");
  return slug;
}

async function resolveDiscoverySlug(db,details,title,id) {
  const custom=normalizePublicSlug(details?.public_slug);
  const slug=custom || (slugify(details?.seo_title_en||title).slice(0,48)+"-"+String(id).slice(0,8));
  const conflict=await db.prepare("SELECT id FROM discoveries WHERE slug=? AND id<>? LIMIT 1").bind(slug,id).first();
  if(conflict)fail(409,"discovery_slug_taken");
  return slug;
}

function retainDiscoverySlugAlias(details,previousSlug,nextSlug) {
  if(!previousSlug||previousSlug===nextSlug)return details;
  const existing=Array.isArray(details.slug_aliases)?details.slug_aliases:[];
  details.slug_aliases=[...new Set([...existing,previousSlug])].slice(-20);
  return details;
}

function parseTag(value) {
  const name = cleanText(value, 32, true);
  const slug = slugify(name).slice(0, 32);
  if (!slug) fail(422, "invalid_tag");
  return { id: slug, slug, name };
}

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_JSON_BYTES) fail(413, "request_body_too_large");
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > MAX_JSON_BYTES) fail(413, "request_body_too_large");
  try {
    const value = JSON.parse(raw || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) fail(400, "invalid_json_object");
    return value;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    fail(400, "invalid_json");
  }
}

function parseJson(value, fallback) {
  try { return JSON.parse(value); } catch { return fallback; }
}

function resultRows(result) {
  return Array.isArray(result?.results) ? result.results : [];
}

async function requireDb(env) {
  if (!env.DB) fail(503, "database_unavailable");
  return env.DB;
}

async function sha256Hex(value) {
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
}

async function enforceRateLimit(db,request,scope,maxRequests,windowSeconds,actorId="") {
  const address=request.headers.get("CF-Connecting-IP")||"unknown";
  const keyHash=await sha256Hex(scope+"|"+address+"|"+actorId);
  const bucketStart=Math.floor(Date.now()/(windowSeconds*1000))*windowSeconds;
  const row=await db.prepare(`INSERT INTO discover_rate_limits(key_hash,bucket_start,hit_count)
    VALUES (?,?,1)
    ON CONFLICT(key_hash) DO UPDATE SET
      bucket_start=excluded.bucket_start,
      hit_count=CASE WHEN discover_rate_limits.bucket_start=excluded.bucket_start
        THEN discover_rate_limits.hit_count+1 ELSE 1 END,
      updated_at=CURRENT_TIMESTAMP
    RETURNING hit_count`).bind(keyHash,bucketStart).first();
  if(Number(row?.hit_count||0)>maxRequests)fail(429,"rate_limit_exceeded",{retryAfterSeconds:windowSeconds});
}

async function getDiscoverSetting(db,key,fallback={}) {
  const row=await db.prepare("SELECT value_json FROM discover_settings WHERE setting_key=? LIMIT 1").bind(key).first();
  return row?parseJson(row.value_json,fallback):fallback;
}

async function optionalDiscoverUser(request,env,db) {
  if(!request.headers.get("authorization"))return null;
  return requireDiscoverUser(request,env);
}


async function loadAssetJson(env, requestUrl, path) {
  if (!env.ASSETS) fail(503, "asset_configuration_missing");
  const assetUrl = new URL(path, requestUrl);
  const assetResponse = await env.ASSETS.fetch(new Request(assetUrl));
  if (!assetResponse.ok) fail(503, "discover_configuration_unavailable");
  return assetResponse.json();
}

function normalizeSearchValue(value) {
  return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
}
function editDistanceOne(a,b) {
  if(a===b)return true;
  if(Math.abs(a.length-b.length)>1)return false;
  let i=0,j=0,edits=0;
  while(i<a.length&&j<b.length) {
    if(a[i]===b[j]){i++;j++;continue;}
    if(++edits>1)return false;
    if(a.length>b.length)i++;
    else if(b.length>a.length)j++;
    else {i++;j++;}
  }
  return edits+(i<a.length||j<b.length?1:0)<=1;
}
function discoverySearchScore(query,fields) {
  const normalized=normalizeSearchValue(fields.join(" "));
  const words=normalized.split(" ").filter(Boolean);
  const tokens=normalizeSearchValue(query).split(" ").filter(Boolean);
  if(!tokens.length)return 1;
  let score=0;
  for(const token of tokens) {
    if(normalized.includes(token)){score+=4;continue;}
    if(token.length>=4&&words.some(word=>editDistanceOne(token,word))){score+=1;continue;}
    return 0;
  }
  return score;
}
function publicDiscoverySelect() {
  return `SELECT
    d.id,d.slug,d.item_type,d.title,d.tagline,d.short_description,d.description_markdown,d.details_json,
    d.language_code,d.pricing_model,d.price_amount_minor,d.price_currency,d.country_code,d.published_at,
    (SELECT c.name_pt FROM discovery_categories dc JOIN discover_categories c ON c.id=dc.category_id WHERE dc.discovery_id=d.id AND dc.is_primary=1 AND c.is_active=1 LIMIT 1) AS primary_category,
    (SELECT c.name_en FROM discovery_categories dc JOIN discover_categories c ON c.id=dc.category_id WHERE dc.discovery_id=d.id AND dc.is_primary=1 AND c.is_active=1 LIMIT 1) AS primary_category_en,
    cp.handle AS creator_handle,COALESCE(NULLIF(json_extract(d.details_json,'$.created_by_name'),''),cp.public_name) AS creator_name,cp.avatar_url AS creator_avatar,
    cp.google_analytics_id AS creator_google_analytics_id,
    (SELECT m.asset_url FROM discovery_media m
      WHERE m.owner_type='discovery' AND m.owner_id=d.id
        AND m.media_role IN ('cover','logo') AND m.moderation_status='approved'
      ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1) AS cover_url,
    (SELECT COUNT(*) FROM discovery_favorites fav WHERE fav.discovery_id=d.id) AS favorites_count,
    (SELECT COUNT(*) FROM discovery_likes liked WHERE liked.discovery_id=d.id) AS likes_count,
    (SELECT COUNT(*) FROM discovery_comments co WHERE co.discovery_id=d.id AND co.status='published') AS comments_count,
    COALESCE((SELECT GROUP_CONCAT(t.name_en || ' ' || t.name_pt,' ')
      FROM discovery_tags dt JOIN discover_tags t ON t.id=dt.tag_id WHERE dt.discovery_id=d.id),'') AS search_tags,
    COALESCE((SELECT GROUP_CONCAT(c.name_en || ' ' || c.name_pt,' ')
      FROM discovery_categories dc JOIN discover_categories c ON c.id=dc.category_id
      WHERE dc.discovery_id=d.id AND c.is_active=1),'') AS search_categories
    FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
    WHERE d.status='published' AND d.visibility='public' AND cp.visibility='public'`;
}

async function listPublicDiscoveries(db,url,user=null) {
  const query=(url.searchParams.get("q")||"").trim().slice(0,100);
  const category=(url.searchParams.get("category")||"").trim().slice(0,80);
  const creatorHandle=(url.searchParams.get("creator")||"").trim().toLowerCase().slice(0,32);
  const itemType=(url.searchParams.get("type")||"").trim();
  const language=(url.searchParams.get("language")||"").trim();
  const sort=url.searchParams.get("sort")||"newest";
  const page=Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
  const limit=Math.max(1,Math.min(40,Number(url.searchParams.get("limit")||20)));
  if(itemType&&!ITEM_TYPES.has(itemType))fail(400,"invalid_item_type");
  if(language&&!DISCOVERY_LANGUAGE_CODES.has(language)&&!["multi","other"].includes(language))fail(400,"invalid_language");
  if(!["newest","featured","popular"].includes(sort))fail(400,"invalid_sort");

  let sql=publicDiscoverySelect();
  const params=[];
  if(itemType){sql+=" AND d.item_type=?";params.push(itemType);}
  if(language){sql+=" AND d.language_code=?";params.push(language);}
  if(category){
    sql+=` AND EXISTS(SELECT 1 FROM discovery_categories dc JOIN discover_categories c ON c.id=dc.category_id
      WHERE dc.discovery_id=d.id AND c.slug=? AND c.is_active=1)`;
    params.push(category);
  }
  if(creatorHandle){sql+=" AND cp.handle=?";params.push(creatorHandle);}
  let orderBy="d.published_at DESC";
  if(sort==="featured")orderBy="d.is_featured DESC,COALESCE(d.featured_rank,9999),d.published_at DESC";
  if(sort==="popular")orderBy="(3*COALESCE(favorites_count,0)+2*COALESCE(likes_count,0)+4*COALESCE(comments_count,0)) DESC,d.published_at DESC";
  sql+=" ORDER BY "+orderBy+" LIMIT ? OFFSET ?";
  const scanLimit=query?1000:limit;
  params.push(scanLimit,query?0:(page-1)*limit);
  const rows=resultRows(await db.prepare(sql).bind(...params).all());
  let matched=rows;
  if(query)matched=rows.map(row=>({...row,_score:discoverySearchScore(query,[
    row.title,row.tagline,row.short_description,row.description_markdown,row.details_json,row.creator_name,row.search_tags,row.search_categories
  ])})).filter(row=>row._score>0).sort((a,b)=>b._score-a._score);
  const total=matched.length;
  const start=query?(page-1)*limit:0;
  const items=matched.slice(start,start+limit).map(({_score,details_json,...row})=>({
    ...row,popularity_score:3*Number(row.favorites_count||0)+2*Number(row.likes_count||0)+4*Number(row.comments_count||0)
  }));
  if(user&&items.length){
    const placeholders=items.map(()=>"?").join(",");
    const [favoriteResult,likeResult]=await Promise.all([
      db.prepare("SELECT discovery_id FROM discovery_favorites WHERE user_id=? AND discovery_id IN ("+placeholders+")")
        .bind(user.id,...items.map(item=>item.id)).all(),
      db.prepare("SELECT discovery_id FROM discovery_likes WHERE user_id=? AND discovery_id IN ("+placeholders+")")
        .bind(user.id,...items.map(item=>item.id)).all()
    ]);
    const favoriteIds=new Set(resultRows(favoriteResult).map(row=>row.discovery_id));
    const likedIds=new Set(resultRows(likeResult).map(row=>row.discovery_id));
    for(const item of items){
      item.is_favorited=favoriteIds.has(item.id);
      item.is_liked=likedIds.has(item.id);
    }
  }else{
    for(const item of items){item.is_favorited=false;item.is_liked=false;}
  }
  return {items,page,limit,total,hasMore:query?total>page*limit:rows.length===limit};
}


async function getPublicDiscovery(db, slug) {
  const item = await db.prepare(
    publicDiscoverySelect() + ` AND (d.slug = ? OR EXISTS(
      SELECT 1 FROM json_each(CASE WHEN json_valid(d.details_json)
        THEN COALESCE(json_extract(d.details_json,'$.slug_aliases'),'[]') ELSE '[]' END) alias
      WHERE alias.value=?
    )) LIMIT 1`
  ).bind(slug,slug).first();
  if (!item) return null;

  const [categoriesResult, tagsResult, linksResult, mediaResult] = await Promise.all([
    db.prepare(`SELECT c.id, c.slug, c.name_en, c.name_pt, dc.is_primary
      FROM discovery_categories dc JOIN discover_categories c ON c.id = dc.category_id
      WHERE dc.discovery_id = ? AND c.is_active = 1 ORDER BY dc.is_primary DESC, c.sort_order`).bind(item.id).all(),
    db.prepare(`SELECT t.slug, t.name_en, t.name_pt FROM discovery_tags dt
      JOIN discover_tags t ON t.id = dt.tag_id WHERE dt.discovery_id = ? ORDER BY t.name_en`).bind(item.id).all(),
    db.prepare("SELECT link_type, label, url, position FROM discovery_links WHERE discovery_id = ? ORDER BY position").bind(item.id).all(),
    db.prepare(`SELECT media_role, asset_url, alt_text, position FROM discovery_media
      WHERE owner_type = 'discovery' AND owner_id = ? AND moderation_status = 'approved'
        AND media_role IN ('cover','logo')
      ORDER BY position LIMIT 1`).bind(item.id).all()
  ]);

  const [details, ratingSummary, ratingRows, reviewRows] = await Promise.all([
    db.prepare("SELECT description_markdown, primary_url, details_json, seo_title, seo_description FROM discoveries WHERE id = ?").bind(item.id).first(),
    db.prepare("SELECT COUNT(*) AS total, ROUND(AVG(rating),1) AS average FROM discovery_reviews WHERE discovery_id=? AND status='published'").bind(item.id).first(),
    db.prepare("SELECT rating,COUNT(*) AS total FROM discovery_reviews WHERE discovery_id=? AND status='published' GROUP BY rating").bind(item.id).all(),
    db.prepare(`SELECT r.id,r.rating,r.review_text,r.created_at,
        COALESCE(cp.public_name,'Nex Creator') AS reviewer_name,
        cp.handle AS reviewer_handle
      FROM discovery_reviews r
      JOIN discover_users u ON u.id=r.user_id
      LEFT JOIN creator_profiles cp ON cp.user_id=u.id AND cp.visibility='public'
      WHERE r.discovery_id=? AND r.status='published' AND r.review_text<>''
      ORDER BY r.created_at DESC LIMIT 10`).bind(item.id).all()
  ]);
  const ratingDistribution = [5,4,3,2,1].map(rating => ({
    rating,
    count: resultRows(ratingRows).find(row=>Number(row.rating)===rating)?.total || 0
  }));
  const creatorDetails=parseJson(details?.details_json,{});
  // GA4 is creator-owned: never expose a discovery's historical per-item ID.
  delete creatorDetails.google_analytics_id;
  return {
    ...item,
    description_markdown: details?.description_markdown || "",
    primary_url: details?.primary_url || null,
    details: creatorDetails,
    seo: {
      title: creatorDetails.seo_title_en || `${item.title} | Nexauren Discover`,
      description: creatorDetails.seo_description_en || `Explore ${item.title} on Nexauren Discover. Learn about its features, creator and official links.`,
      image: item.cover_url || creatorDetails.cover_image_url || null,
      keywords: Array.isArray(creatorDetails.seo_keywords_en) ? creatorDetails.seo_keywords_en : []
    },
    categories: resultRows(categoriesResult),
    tags: resultRows(tagsResult),
    links: resultRows(linksResult),
    media: resultRows(mediaResult),
    ratings: {
      count: Number(ratingSummary?.total || 0),
      average: ratingSummary?.average == null ? null : Number(ratingSummary.average),
      distribution: ratingDistribution
    },
    reviews: resultRows(reviewRows)
  };
}

async function listPublicCreators(db,url,user=null) {
  const limit=Math.max(1,Math.min(20,Number(url.searchParams.get("limit")||10)));
  const page=Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
  const query=(url.searchParams.get("q")||"").trim().slice(0,100);
  let sql=`SELECT cp.id,cp.handle,cp.public_name,cp.account_kind,cp.headline,cp.biography,cp.avatar_url,
      cp.website_url,cp.country_code,cp.social_links_json,cp.expertise_json,cp.verification_status,
      (SELECT COUNT(*) FROM discoveries d WHERE d.creator_id=cp.id AND d.status='published' AND d.visibility='public') AS published_count,
      (SELECT COUNT(*) FROM creator_follows f WHERE f.creator_profile_id=cp.id) AS follower_count,
      ${user?"EXISTS(SELECT 1 FROM creator_follows f WHERE f.creator_profile_id=cp.id AND f.follower_user_id=?)":"0"} AS is_following
    FROM creator_profiles cp WHERE cp.visibility='public'`;
  const params=[];
  if(user)params.push(user.id);
  // Score normalized text in JavaScript so accents and small typing errors are not blocked by SQL LIKE.
  const scanLimit=query?1000:limit;
  sql+=` ORDER BY (3*COALESCE(follower_count,0)+COALESCE(published_count,0)) DESC,
    follower_count DESC,published_count DESC,cp.public_name COLLATE NOCASE LIMIT ? OFFSET ?`;
  params.push(scanLimit,query?0:(page-1)*limit);
  const rows=resultRows(await db.prepare(sql).bind(...params).all());
  let filtered=rows;
  if(query)filtered=rows.map(row=>({...row,_score:discoverySearchScore(query,[row.public_name,row.handle,row.headline,row.biography,parseJson(row.expertise_json,[]).join(" ")])}))
    .filter(row=>row._score>0).sort((a,b)=>b._score-a._score);
  const total=filtered.length;
  const start=query?(page-1)*limit:0;
  const creators=filtered.slice(start,start+limit).map(({_score,...row})=>({
    ...row,
    popularity_score:3*Number(row.follower_count||0)+Number(row.published_count||0),
    social_links:parseJson(row.social_links_json,{}),
    social_links_json:undefined
  }));
  return {creators,page,limit,total,hasMore:query?total>page*limit:rows.length===limit};
}

async function getPublicCreator(db,handle,user=null) {
  const creator=await db.prepare(`SELECT cp.id,cp.handle,cp.public_name,cp.account_kind,cp.headline,cp.biography,
      cp.avatar_url,cp.website_url,cp.country_code,cp.region,cp.social_links_json,cp.expertise_json,
      cp.profile_language,cp.verification_status,cp.google_analytics_id,cp.created_at,
      (SELECT COUNT(*) FROM creator_follows f WHERE f.creator_profile_id=cp.id) AS follower_count,
      (SELECT COUNT(*) FROM discoveries d WHERE d.creator_id=cp.id AND d.status='published' AND d.visibility='public') AS published_count,
      ${user?"EXISTS(SELECT 1 FROM creator_follows f WHERE f.creator_profile_id=cp.id AND f.follower_user_id=?)":"0"} AS is_following
    FROM creator_profiles cp WHERE cp.handle=? AND cp.visibility='public' LIMIT 1`)
    .bind(...(user?[user.id,handle]:[handle])).first();
  if(!creator)return null;
  const items=await listCreatorDiscoveries(db,creator.handle,12);
  return {...creator,social_links:parseJson(creator.social_links_json,{}),expertise:parseJson(creator.expertise_json,[]),discoveries:items};
}

function validateSocialLinks(value) {
  if (value === undefined) return "{}";
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(422, "invalid_social_links");
  const allowed = new Set(["website","instagram","facebook","youtube","tiktok","github","linkedin","x","soundcloud","behance","dribbble"]);
  const result = {};
  for (const [key, rawUrl] of Object.entries(value)) {
    if (!allowed.has(key)) continue;
    const url = isHttpsUrl(rawUrl, { optional: true });
    if (url === false) fail(422, "invalid_social_link", { key });
    if (url) result[key] = url;
  }
  return JSON.stringify(result);
}

function profileInput(body, existing = null) {
  const publicName = cleanText(body.public_name ?? existing?.public_name ?? "", 80, true);
  const accountKind = body.account_kind ?? existing?.account_kind ?? "person";
  if (!["person","team","business","studio","organization"].includes(accountKind)) fail(422, "invalid_account_kind");
  const headline = cleanText(body.headline ?? existing?.headline ?? "", 120);
  const biography = cleanText(body.biography ?? existing?.biography ?? "", 2400);
  const websiteUrl = body.website_url === undefined
    ? (existing?.website_url || null)
    : isHttpsUrl(body.website_url, { optional: true });
  if (websiteUrl === false) fail(422, "invalid_website_url");
  const avatarUrl = body.avatar_url === undefined
    ? (existing?.avatar_url || null)
    : isHttpsUrl(body.avatar_url, { optional: true });
  if (avatarUrl === false) fail(422, "invalid_avatar_url");
  const countryCode = body.country_code === undefined
    ? (existing?.country_code || null)
    : (body.country_code ? String(body.country_code).toUpperCase() : null);
  if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) fail(422, "invalid_country_code");
  const region = cleanText(body.region ?? existing?.region ?? "", 80);
  const profileLanguage = body.profile_language ?? existing?.profile_language ?? "en";
  if (!["en","pt"].includes(profileLanguage)) fail(422, "invalid_profile_language");
  const visibility = body.visibility ?? existing?.visibility ?? "public";
  if (!["public","private"].includes(visibility)) fail(422, "invalid_visibility");
  const expertise = body.expertise ?? parseJson(existing?.expertise_json, []);
  if (!Array.isArray(expertise) || expertise.length > 8 || expertise.some(item => typeof item !== "string" || item.length > 40)) {
    fail(422, "invalid_expertise");
  }
  return {
    publicName, accountKind, headline, biography, websiteUrl, avatarUrl,
    countryCode, region, profileLanguage, visibility,
    socialLinksJson: validateSocialLinks(body.social_links ?? (existing ? parseJson(existing.social_links_json, {}) : undefined)),
    expertiseJson: JSON.stringify(expertise.map(item => item.trim()).filter(Boolean))
  };
}

async function getCurrentProfile(db, userId) {
  return db.prepare("SELECT * FROM creator_profiles WHERE user_id = ? LIMIT 1").bind(userId).first();
}

async function createCreatorProfile(db, user, body) {
  const current = await getCurrentProfile(db, user.id);
  if (current) fail(409, "creator_profile_already_exists");
  const handle = String(body.handle || "").trim().toLowerCase();
  if (!HANDLE_PATTERN.test(handle)) fail(422, "invalid_handle", { rule: "3-30 characters; lowercase letters, numbers and hyphens" });
  const profile = profileInput(body);
  const id = user.id;
  try {
    await db.prepare(`INSERT INTO creator_profiles
      (id,user_id,handle,account_kind,public_name,headline,biography,avatar_url,website_url,country_code,region,
       social_links_json,expertise_json,profile_language,visibility)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id,user.id,handle,profile.accountKind,profile.publicName,profile.headline,profile.biography,
        profile.avatarUrl,profile.websiteUrl,profile.countryCode,profile.region,profile.socialLinksJson,
        profile.expertiseJson,profile.profileLanguage,profile.visibility).run();
  } catch {
    fail(409, "creator_handle_unavailable");
  }
  return getCurrentProfile(db, user.id);
}

async function updateCreatorProfile(db, user, body) {
  const existing = await getCurrentProfile(db, user.id);
  if (!existing) fail(404, "creator_profile_not_found");
  if (body.handle !== undefined) {
    const handle = String(body.handle || "").trim().toLowerCase();
    if (!HANDLE_PATTERN.test(handle)) fail(422, "invalid_handle");
    try {
      await db.prepare("UPDATE creator_profiles SET handle = ? WHERE user_id = ?").bind(handle,user.id).run();
    } catch {
      fail(409, "creator_handle_unavailable");
    }
  }
  const profile = profileInput(body, existing);
  await db.prepare(`UPDATE creator_profiles SET
    account_kind=?, public_name=?, headline=?, biography=?, avatar_url=?, website_url=?,
    country_code=?, region=?, social_links_json=?, expertise_json=?, profile_language=?,
    visibility=?, updated_at=CURRENT_TIMESTAMP
    WHERE user_id=?`)
    .bind(profile.accountKind,profile.publicName,profile.headline,profile.biography,profile.avatarUrl,
      profile.websiteUrl,profile.countryCode,profile.region,profile.socialLinksJson,profile.expertiseJson,
      profile.profileLanguage,profile.visibility,user.id).run();
  return getCurrentProfile(db, user.id);
}

async function ensureCreator(db, userId) {
  const profile = await getCurrentProfile(db, userId);
  if (!profile) fail(409, "creator_profile_required");
  return profile;
}

function normalizeCreatorDetails(input){
  if(!input||typeof input!=="object"||Array.isArray(input))fail(422,"invalid_details");
  const details={...input};
  if(details.primary_action_label!==undefined)details.primary_action_label=cleanText(details.primary_action_label,40);
  if(details.public_slug!==undefined)details.public_slug=normalizePublicSlug(details.public_slug);
  if(details.created_by_name!==undefined){
    const displayName=cleanText(details.created_by_name,80);
    if(displayName)details.created_by_name=displayName;
    else delete details.created_by_name;
  }
  // Previous slugs are maintained by the server, not supplied by the client.
  delete details.slug_aliases;
  if(details.primary_action_type!==undefined){
    const action=String(details.primary_action_type||"");
    if(!PRIMARY_ACTION_TYPES.has(action))fail(422,"invalid_primary_action_type");
    details.primary_action_type=action;
  }
  if(details.seo_title_en!==undefined)details.seo_title_en=cleanText(details.seo_title_en,90);
  if(details.seo_description_en!==undefined)details.seo_description_en=cleanText(details.seo_description_en,200);
  if(details.social_image_alt_en!==undefined)details.social_image_alt_en=cleanText(details.social_image_alt_en,160);
  if(details.social_image_url!==undefined){
    const image=isHttpsUrl(details.social_image_url,{optional:true,maxLength:2048});
    if(image===false)fail(422,"invalid_social_image_url");
    details.social_image_url=image;
  }
  if(details.seo_keywords_en!==undefined){
    const source=Array.isArray(details.seo_keywords_en)
      ? details.seo_keywords_en
      : String(details.seo_keywords_en||"").split(/[,\r\n]+/);
    if(source.length>10)fail(422,"too_many_seo_topics");
    details.seo_keywords_en=[...new Set(source.map(value=>cleanText(String(value||""),40)).filter(Boolean))].slice(0,10);
  }
  if(details.google_analytics_id!==undefined){
    const measurementId=String(details.google_analytics_id||"").trim().toUpperCase();
    if(measurementId&&!/^G-[A-Z0-9]{6,20}$/.test(measurementId))fail(422,"invalid_google_analytics_id");
    details.google_analytics_id=measurementId;
  }
  if(details.cover_image_url!==undefined){
    const cover=isHttpsUrl(details.cover_image_url,{optional:true,maxLength:2048});
    if(cover===false)fail(422,"invalid_cover_image_url");
    details.cover_image_url=cover;
  }
  if(details.translations!==undefined){
    const supportedLocales=DISCOVERY_LANGUAGE_CODES;
    if(!details.translations||typeof details.translations!=="object"||Array.isArray(details.translations)){
      fail(422,"invalid_discovery_translations");
    }
    const entries=Object.entries(details.translations);
    if(entries.length>9)fail(422,"too_many_discovery_translations");
    const normalized={};
    for(const [locale,entry] of entries){
      if(!supportedLocales.has(locale)||!entry||typeof entry!=="object"||Array.isArray(entry)){
        fail(422,"invalid_discovery_translation");
      }
      const version={};
      if(entry.title!==undefined)version.title=cleanText(entry.title,80);
      if(entry.tagline!==undefined)version.tagline=cleanText(entry.tagline,100);
      if(entry.short_description!==undefined)version.short_description=cleanText(entry.short_description,280);
      if(entry.description_markdown!==undefined)version.description_markdown=cleanText(entry.description_markdown,8000);
      if(entry.seo_title!==undefined)version.seo_title=cleanText(entry.seo_title,90);
      if(entry.seo_description!==undefined)version.seo_description=cleanText(entry.seo_description,200);
      if(entry.social_image_alt!==undefined)version.social_image_alt=cleanText(entry.social_image_alt,160);
      if(entry.seo_keywords!==undefined){
        const source=Array.isArray(entry.seo_keywords)?entry.seo_keywords:String(entry.seo_keywords||"").split(/[,\r\n]+/);
        if(source.length>10)fail(422,"too_many_translation_seo_topics");
        version.seo_keywords=[...new Set(source.map(value=>cleanText(String(value||""),40)).filter(Boolean))].slice(0,10);
      }
      normalized[locale]=version;
    }
    details.translations=normalized;
  }
  return details;
}

async function createDiscoveryDraft(db, user, body) {
  const creator = await ensureCreator(db, user.id);
  const itemType = body.item_type || "other";
  if (!ITEM_TYPES.has(itemType)) fail(422, "invalid_item_type");
  const title = cleanText(body.title || "Untitled discovery", 80, true);
  const tagline = cleanText(body.tagline || "Draft", 100, true);
  const shortDescription = cleanText(body.short_description || "Draft in progress", 280, true);
  const description = cleanText(body.description_markdown || "", 8000);
  const primaryUrl = isHttpsUrl(body.primary_url, { optional: true });
  if (primaryUrl === false) fail(422, "invalid_primary_url");
  const language = body.language_code || "en";
  if (!DISCOVERY_LANGUAGE_CODES.has(language) && !["multi","other"].includes(language)) fail(422, "invalid_language");
  const pricingModel = body.pricing_model || "not_applicable";
  if (!PRICING_MODELS.has(pricingModel)) fail(422, "invalid_pricing_model");
  const price = body.price_amount_minor === undefined || body.price_amount_minor === null || body.price_amount_minor === ""
    ? null : Number(body.price_amount_minor);
  if (price !== null && (!Number.isSafeInteger(price) || price < 0)) fail(422, "invalid_price");
  const currency = body.price_currency ? String(body.price_currency).toUpperCase() : null;
  if (currency && !/^[A-Z]{3}$/.test(currency)) fail(422, "invalid_currency");
  const details = normalizeCreatorDetails(body.details||{});
  const requestedId=String(body.draft_id||"").trim().toLowerCase();
  if(requestedId&&!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestedId)){
    fail(422,"invalid_draft_id");
  }
  const id=requestedId||crypto.randomUUID();
  const existing=await db.prepare("SELECT id,creator_id FROM discoveries WHERE id=? LIMIT 1").bind(id).first();
  if(existing){
    if(existing.creator_id!==creator.id)fail(409,"draft_id_conflict");
    // A timed-out POST can be repeated safely: update the same draft instead
    // of creating a duplicate discovery.
    return updateDiscoveryDraft(db,user,id,body);
  }
  const slug = await resolveDiscoverySlug(db,details,title,id);
  await db.prepare(`INSERT INTO discoveries
    (id,creator_id,slug,item_type,title,tagline,short_description,description_markdown,
     primary_url,language_code,pricing_model,price_amount_minor,price_currency,details_json,status,visibility)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft','private')`)
    .bind(id,creator.id,slug,itemType,title,tagline,shortDescription,description,
      primaryUrl,language,pricingModel,price,currency,JSON.stringify(details)).run();

  // Persist the creator's structured draft data in D1, not just the main row.
  if(Array.isArray(body.categories)&&body.categories.length) await replaceCategories(db,id,body.categories);
  else if(body.category_id) await replaceCategories(db,id,[{id:String(body.category_id),is_primary:true}]);
  if(Array.isArray(body.tags)) await replaceTags(db,id,body.tags);
  if(Array.isArray(body.media)) await replaceMedia(db,id,body.media,Boolean(body.replace_cover));
  if(Array.isArray(body.links)) await replaceLinks(db,id,body.links);

  return getOwnedDiscovery(db,user,id);
}

async function getOwnedDiscovery(db,user,id) {
  const creator=await ensureCreator(db,user.id);
  const item=await db.prepare("SELECT * FROM discoveries WHERE id=? AND creator_id=? LIMIT 1").bind(id,creator.id).first();
  if(!item)return null;
  const [categories,tags,media,links,history,editResult]=await Promise.all([
    db.prepare("SELECT category_id AS id,is_primary FROM discovery_categories WHERE discovery_id=? ORDER BY is_primary DESC").bind(id).all(),
    db.prepare("SELECT t.slug,t.name_en,t.name_pt FROM discovery_tags dt JOIN discover_tags t ON t.id=dt.tag_id WHERE dt.discovery_id=?").bind(id).all(),
    db.prepare("SELECT id,media_role AS role,source_type,asset_url AS url,storage_file_id AS file_id,mime_type,byte_size,alt_text,position,moderation_status FROM discovery_media WHERE owner_type='discovery' AND owner_id=? AND media_role IN ('cover','logo') ORDER BY position,created_at").bind(id).all(),
    db.prepare("SELECT link_type AS type,label,url,position FROM discovery_links WHERE discovery_id=? ORDER BY position").bind(id).all(),
    db.prepare("SELECT decision,from_status,to_status,creator_message,created_at FROM moderation_events WHERE discovery_id=? AND creator_message<>'' ORDER BY created_at DESC LIMIT 10").bind(id).all(),
    db.prepare("SELECT id,status,snapshot_json,creator_message,submitted_at,updated_at FROM discovery_edit_submissions WHERE discovery_id=? AND status IN ('draft','pending_review','changes_requested') ORDER BY created_at DESC LIMIT 1").bind(id).all()
  ]);
  const edit=resultRows(editResult)[0]||null;
  return {...item,details:parseJson(item.details_json,{}),categories:resultRows(categories),tags:resultRows(tags),media:resultRows(media),links:resultRows(links),moderation_history:resultRows(history),
    pending_edit:edit?{id:edit.id,status:edit.status,creator_message:edit.creator_message,submitted_at:edit.submitted_at,snapshot:parseJson(edit.snapshot_json,{})}:null};
}

async function updateDiscoveryDraft(db, user, id, body) {
  const creator = await ensureCreator(db, user.id);
  const current = await db.prepare("SELECT * FROM discoveries WHERE id = ? AND creator_id = ? LIMIT 1").bind(id,creator.id).first();
  if (!current) fail(404, "discovery_not_found");
  if (!["draft","changes_requested","published"].includes(current.status)) fail(409, "discovery_not_editable");

  const itemType = body.item_type ?? current.item_type;
  if (!ITEM_TYPES.has(itemType)) fail(422, "invalid_item_type");
  const title = body.title === undefined ? current.title : cleanText(body.title,80,true);
  const tagline = body.tagline === undefined ? current.tagline : cleanText(body.tagline,100,true);
  const shortDescription = body.short_description === undefined ? current.short_description : cleanText(body.short_description,280,true);
  const description = body.description_markdown === undefined ? current.description_markdown : cleanText(body.description_markdown,8000);
  const primaryUrl = body.primary_url === undefined ? current.primary_url : isHttpsUrl(body.primary_url,{optional:true});
  if (primaryUrl === false) fail(422, "invalid_primary_url");
  const language = body.language_code ?? current.language_code;
  if (!DISCOVERY_LANGUAGE_CODES.has(language) && !["multi","other"].includes(language)) fail(422, "invalid_language");
  const pricingModel = body.pricing_model ?? current.pricing_model;
  if (!PRICING_MODELS.has(pricingModel)) fail(422, "invalid_pricing_model");
  const price = body.price_amount_minor === undefined ? current.price_amount_minor :
    (body.price_amount_minor === null || body.price_amount_minor === "" ? null : Number(body.price_amount_minor));
  if (price !== null && (!Number.isSafeInteger(price) || price < 0)) fail(422, "invalid_price");
  const currency = body.price_currency === undefined ? current.price_currency :
    (body.price_currency ? String(body.price_currency).toUpperCase() : null);
  if (currency && !/^[A-Z]{3}$/.test(currency)) fail(422, "invalid_currency");
  const details = body.details === undefined
    ? parseJson(current.details_json,{})
    : normalizeCreatorDetails(body.details);
  const existingDetails=parseJson(current.details_json,{});
  details.slug_aliases=Array.isArray(existingDetails.slug_aliases)?existingDetails.slug_aliases:[];
  const countryCode = body.country_code === undefined ? current.country_code :
    (body.country_code ? String(body.country_code).toUpperCase() : null);
  if (countryCode && !/^[A-Z]{2}$/.test(countryCode)) fail(422, "invalid_country_code");

async function savePublishedDiscoveryEdit(db,user,current,id,body,values) {
  await resolveDiscoverySlug(db,values.details,values.title,id);
  const existing=await db.prepare("SELECT id,status FROM discovery_edit_submissions WHERE discovery_id=? AND status IN ('draft','pending_review','changes_requested') ORDER BY created_at DESC LIMIT 1").bind(id).first();
  if(existing?.status==="pending_review") fail(409,"published_edit_pending_review");
  const owned=await getOwnedDiscovery(db,user,id);
  if(!owned)fail(404,"discovery_not_found");

  const categories=Array.isArray(body.categories)?body.categories.map((entry,index)=>typeof entry==="string"?{id:entry,is_primary:index===0}:{id:String(entry.id||""),is_primary:Boolean(entry.is_primary)}):owned.categories;
  if(!categories.length||categories.length>4||categories.filter(row=>row.is_primary).length!==1)fail(422,"invalid_category_count");
  const categoryIds=[...new Set(categories.map(row=>row.id))];
  if(categoryIds.length!==categories.length)fail(422,"duplicate_category");
  const categoryRows=resultRows(await db.prepare("SELECT id FROM discover_categories WHERE is_active=1 AND id IN ("+categoryIds.map(()=>"?").join(",")+")").bind(...categoryIds).all());
  if(categoryRows.length!==categoryIds.length)fail(422,"unknown_category");

  const tagNames=Array.isArray(body.tags)?body.tags:owned.tags.map(tag=>tag.name_en||tag.slug);
  if(!tagNames.length||tagNames.length>5)fail(422,"invalid_tag_count");
  const tags=[...new Map(tagNames.map(parseTag).map(tag=>[tag.slug,{slug:tag.slug,name_en:tag.name,name_pt:tag.name}])).values()];

  const links=Array.isArray(body.links)?body.links.map((link,index)=>{
    const type=normalizeDiscoveryLinkType(link.type||"other");
    if(!type || !LINK_TYPES.has(type))fail(422,"invalid_link_type");
    const url=isHttpsUrl(link.url);
    if(!url)fail(422,"invalid_link_url");
    return {type,label:cleanText(link.label||type,80,true),url,position:index};
  }):owned.links;
  if(links.length>8)fail(422,"too_many_links");

  let media=owned.media.map(item=>({...item}));
  if(Array.isArray(body.media)) {
    const replaceCover=body.replace_cover===true;
    media=media.filter(item=>item.source_type==="imagekit"&&!(replaceCover&&["cover","logo"].includes(item.role)));
    const external=body.media.map((item,index)=>{
      const role=item.role||(index===0?"cover":"gallery");
      if(!MEDIA_ROLES.has(role))fail(422,"invalid_media_role");
      const url=isHttpsUrl(item.url);
      if(!url)fail(422,"invalid_media_url");
      return {role,source_type:"external_url",url,file_id:null,mime_type:null,byte_size:null,alt_text:cleanText(item.alt_text||"",240),position:media.length+index,moderation_status:"pending"};
    });
    media=[...media,...external];
  }
  if(media.length>1)fail(422,"one_cover_only");
  if(media.some(item=>item.role!=="cover"))fail(422,"invalid_media_role");
  const pendingCover=media.some(item=>item.source_type==="imagekit"&&item.moderation_status==="pending"&&item.role==="cover");
  if(pendingCover) media=media.filter(item=>!(item.source_type==="imagekit"&&item.moderation_status==="approved"&&["cover","logo"].includes(item.role)));
  if(!media.some(item=>item.role==="cover"))fail(422,"cover_image_required");

  const snapshot={
    fields:{item_type:values.itemType,title:values.title,tagline:values.tagline,short_description:values.shortDescription,
      description_markdown:values.description,primary_url:values.primaryUrl,language_code:values.language,
      pricing_model:values.pricingModel,price_amount_minor:values.price,price_currency:values.currency,
      country_code:values.countryCode,details:values.details},
    categories,tags,media,links
  };
  const editId=existing?.id||crypto.randomUUID();
  await db.prepare(`INSERT INTO discovery_edit_submissions
    (id,discovery_id,creator_user_id,snapshot_json,status,creator_message)
    VALUES (?,?,?,?, 'draft','')
    ON CONFLICT(id) DO UPDATE SET snapshot_json=excluded.snapshot_json,status='draft',
      creator_message='',submitted_at=NULL,reviewed_by=NULL,reviewed_at=NULL,updated_at=CURRENT_TIMESTAMP`)
    .bind(editId,id,user.id,JSON.stringify(snapshot)).run();
  return {id,slug:current.slug,item_type:values.itemType,title:values.title,tagline:values.tagline,short_description:values.shortDescription,status:"published",pending_edit_status:"draft"};
}

async function submitPublishedEdit(db,env,request,user,id,body) {
  const creator=await ensureCreator(db,user.id);
  await enforceRateLimit(db,request,"creator-submit-edit",10,3600,user.id);
  const settings=await getDiscoverSetting(db,"site.submissions",{accepting_submissions:true,max_discoveries_per_creator_per_day:10});
  if(settings.accepting_submissions===false)fail(403,"submissions_closed");
  const item=await db.prepare("SELECT id,status FROM discoveries WHERE id=? AND creator_id=? LIMIT 1").bind(id,creator.id).first();
  if(!item||item.status!=="published")fail(404,"published_discovery_not_found");
  const edit=await db.prepare("SELECT id,snapshot_json,status FROM discovery_edit_submissions WHERE discovery_id=? AND creator_user_id=? AND status IN ('draft','changes_requested') ORDER BY created_at DESC LIMIT 1").bind(id,user.id).first();
  if(!edit)fail(409,"edit_draft_not_found");
  const snapshot=parseJson(edit.snapshot_json,{});
  const fields=snapshot.fields||{};
  const errors=[];
  if(String(fields.title||"").trim().length<3 || /^(untitled discovery|draft|new discovery)$/i.test(String(fields.title||"").trim())) {
    errors.push({field:"title",issue:"meaningful_title_required"});
  }
  if(String(fields.tagline||"").trim().length<5)errors.push({field:"tagline",issue:"too_short"});
  if(String(fields.short_description||"").trim().length<20)errors.push({field:"short_description",issue:"too_short"});
  if(String(fields.description_markdown||"").trim().length<80)errors.push({field:"description_markdown",issue:"too_short"});
  if(!isHttpsUrl(fields.primary_url))errors.push({field:"primary_url",issue:"valid_https_url_required"});
  if(!Array.isArray(snapshot.categories)||snapshot.categories.length<1)errors.push({field:"categories",issue:"required"});
  if(!Array.isArray(snapshot.tags)||snapshot.tags.length<1)errors.push({field:"tags",issue:"required"});
  if(!Array.isArray(snapshot.media)||!snapshot.media.some(media=>["cover","logo"].includes(media.role)))errors.push({field:"cover",issue:"required"});
  if(body.rights_confirmed!==true)errors.push({field:"creator_rights_confirmation",issue:"required"});
  const dailyCount=await db.prepare("SELECT COUNT(*) AS total FROM discoveries WHERE creator_id=? AND submitted_at>=datetime('now','-1 day')").bind(creator.id).first();
  const dailyEdits=await db.prepare("SELECT COUNT(*) AS total FROM discovery_edit_submissions WHERE creator_user_id=? AND submitted_at>=datetime('now','-1 day')").bind(user.id).first();
  const dailyLimit=Math.max(1,Math.min(50,Number(settings.max_discoveries_per_creator_per_day)||10));
  if(Number(dailyCount?.total||0)+Number(dailyEdits?.total||0)>=dailyLimit)fail(429,"creator_daily_submission_limit",{maxPerDay:dailyLimit});
  const formSchemas=await loadAssetJson(env,new URL(request.url),"/data/discover/form-schemas.json");
  const typeSchema=formSchemas.types?.[fields.item_type];
  if(!typeSchema)errors.push({field:"item_type",issue:"missing_form_schema"});
  else for(const section of typeSchema.sections||[])for(const field of section.fields||[]){
    const issue=validateSchemaField(field,(fields.details||{})[field.key]);
    if(issue)errors.push({field:field.key,issue});
  }
  if(errors.length)fail(422,"submission_incomplete",{errors});
  await db.prepare("UPDATE discovery_edit_submissions SET status='pending_review',submitted_at=CURRENT_TIMESTAMP,creator_message='',rights_confirmed_at=CURRENT_TIMESTAMP,rights_declaration_version='2026-12-02-v1',updated_at=CURRENT_TIMESTAMP WHERE id=?")
    .bind(edit.id).run();
  const eventId=crypto.randomUUID();
  await db.prepare(`INSERT INTO moderation_events
    (id,discovery_id,actor_user_id,from_status,to_status,decision,creator_message)
    VALUES (?,?,?,'published','pending_review','submit_edit','')`)
    .bind(eventId,id,user.id).run();
  await createAdminInboxEntries(db,{
    eventKey:eventId,eventType:"edit_submission",relatedType:"discovery",relatedId:id,
    title:"Alteração enviada para revisão",
    body:String(fields.title||"Uma descoberta")+" foi atualizada pelo criador."
  });
  return {id,edit_id:edit.id,status:"pending_review",published_version_remains_live:true,admin_notified:true};
}

  if(current.status==="published"){
    await resolveDiscoverySlug(db,details,title,id);
    return savePublishedDiscoveryEdit(db,user,current,id,body,{itemType,title,tagline,shortDescription,description,primaryUrl,language,pricingModel,price,currency,countryCode,details});
  }

  const nextSlug=await resolveDiscoverySlug(db,details,title,id);
  retainDiscoverySlugAlias(details,current.slug,nextSlug);
  await db.prepare(`UPDATE discoveries SET
    slug=?, item_type=?, title=?, tagline=?, short_description=?, description_markdown=?,
    primary_url=?, language_code=?, pricing_model=?, price_amount_minor=?, price_currency=?,
    country_code=?, details_json=?, updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND creator_id=?`)
    .bind(nextSlug,itemType,title,tagline,shortDescription,description,primaryUrl,language,
      pricingModel,price,currency,countryCode,JSON.stringify(details),id,creator.id).run();

  if (Array.isArray(body.categories)) await replaceCategories(db,id,body.categories);
  if (Array.isArray(body.tags)) await replaceTags(db,id,body.tags);
  if (Array.isArray(body.media)) await replaceMedia(db,id,body.media,body.replace_cover===true);
  if (Array.isArray(body.links)) await replaceLinks(db,id,body.links);

  return db.prepare("SELECT id,slug,item_type,title,tagline,short_description,status,updated_at FROM discoveries WHERE id = ?").bind(id).first();
}

async function replaceCategories(db, discoveryId, input) {
  if (input.length < 1 || input.length > 4) fail(422, "invalid_category_count");
  const normalized = input.map((item,index) => typeof item === "string"
    ? { id:item, is_primary:index===0 }
    : { id:String(item.id || ""), is_primary:Boolean(item.is_primary) });
  const ids = [...new Set(normalized.map(item=>item.id))];
  if (ids.length !== normalized.length) fail(422, "duplicate_category");
  if (normalized.filter(item=>item.is_primary).length !== 1) fail(422, "exactly_one_primary_category_required");
  const placeholders = ids.map(()=>"?").join(",");
  const found = resultRows(await db.prepare(
    "SELECT id FROM discover_categories WHERE is_active = 1 AND id IN ("+placeholders+")"
  ).bind(...ids).all()).map(row=>row.id);
  if (found.length !== ids.length) fail(422, "unknown_category");
  const statements = [
    db.prepare("DELETE FROM discovery_categories WHERE discovery_id = ?").bind(discoveryId),
    ...normalized.map(item=>db.prepare("INSERT INTO discovery_categories(discovery_id,category_id,is_primary) VALUES (?,?,?)")
      .bind(discoveryId,item.id,item.is_primary?1:0))
  ];
  await db.batch(statements);
}

async function replaceTags(db, discoveryId, input) {
  if (input.length > 5) fail(422, "too_many_tags");
  const tags = [...new Map(input.map(parseTag).map(tag=>[tag.slug,tag])).values()];
  const statements = [
    db.prepare("DELETE FROM discovery_tags WHERE discovery_id = ?").bind(discoveryId),
    ...tags.map(tag=>db.prepare("INSERT OR IGNORE INTO discover_tags(id,slug,name_en,name_pt) VALUES (?,?,?,?)")
      .bind(tag.id,tag.slug,tag.name,tag.name)),
    ...tags.map(tag=>db.prepare("INSERT INTO discovery_tags(discovery_id,tag_id) VALUES (?,?)")
      .bind(discoveryId,tag.id))
  ];
  await db.batch(statements);
}

async function replaceMedia(db, discoveryId, input, replaceCover = false) {
  if (input.length > 1) fail(422, "one_cover_only");
  const media = input.map(item=>{
    const role = item.role || "cover";
    if (role !== "cover" || !MEDIA_ROLES.has(role)) fail(422, "invalid_media_role");
    const url = isHttpsUrl(item.url);
    if (!url) fail(422, "invalid_media_url");
    const altText = cleanText(item.alt_text || "", 240);
    return { id:crypto.randomUUID(), role, url, altText, position:0 };
  });
  if (replaceCover && !media.some(item=>item.role==="cover")) fail(422, "cover_image_required");
  const stored = await db.prepare(`SELECT COUNT(*) AS cover_total
    FROM discovery_media
    WHERE owner_type='discovery' AND owner_id=? AND source_type='imagekit'
      AND media_role IN ('cover','logo') AND (?=0 OR media_role NOT IN ('cover','logo'))`)
    .bind(discoveryId,replaceCover?1:0).first();
  if (media.length && media.length + Number(stored?.cover_total||0) > 1) fail(422, "one_cover_only");
  const deleteSql = replaceCover
    ? "DELETE FROM discovery_media WHERE owner_type='discovery' AND owner_id=? AND (source_type='external_url' OR media_role IN ('cover','logo'))"
    : "DELETE FROM discovery_media WHERE owner_type='discovery' AND owner_id=? AND source_type='external_url'";
  const statements = [
    db.prepare(deleteSql).bind(discoveryId),
    ...media.map(item=>db.prepare(`INSERT INTO discovery_media
      (id,owner_type,owner_id,media_role,source_type,asset_url,alt_text,position,moderation_status)
      VALUES (?,'discovery',? ,'cover','external_url',?,?,0,'pending')`)
      .bind(item.id,discoveryId,item.url,item.altText))
  ];
  await db.batch(statements);
}

async function replaceLinks(db, discoveryId, input) {
  if (input.length > 8) fail(422, "too_many_links");
  const links = input.map((item,index)=>{
    const type = normalizeDiscoveryLinkType(item.type || "other");
    if (!type || !LINK_TYPES.has(type)) fail(422, "invalid_link_type");
    const label = cleanText(item.label || type, 80, true);
    const url = isHttpsUrl(item.url);
    if (!url) fail(422, "invalid_link_url");
    return { id:crypto.randomUUID(), type, label, url, position:index };
  });
  const statements = [
    db.prepare("DELETE FROM discovery_links WHERE discovery_id=?").bind(discoveryId),
    ...links.map(item=>db.prepare("INSERT INTO discovery_links(id,discovery_id,link_type,label,url,position) VALUES (?,?,?,?,?,?)")
      .bind(item.id,discoveryId,item.type,item.label,item.url,item.position))
  ];
  await db.batch(statements);
}

function hasRequiredValue(value, type) {
  if (type === "checkbox") return value === true;
  if (["multi-select","link-list","text-list","url-list","key-value-list"].includes(type)) {
    return Array.isArray(value) && value.length > 0;
  }
  if (type === "number") return Number.isFinite(Number(value));
  return typeof value === "string" && value.trim().length > 0;
}

function validateSchemaField(field,value) {
  if (field.required && !hasRequiredValue(value,field.type)) return "required";
  if (value === undefined || value === null || value === "") return null;
  if (field.type === "select" && Array.isArray(field.options) && !field.options.includes(value)) return "invalid_option";
  if (field.type === "multi-select") {
    if (!Array.isArray(value)) return "expected_list";
    if (field.required && value.length < 1) return "required";
    if (value.length > 20) return "too_many_values";
    if (Array.isArray(field.options) && value.some(item => !field.options.includes(item))) return "invalid_option";
  }
  if (field.type === "url") {
    if (!isHttpsUrl(value)) return "invalid_https_url";
  }
  if (field.type === "url-list") {
    if (!Array.isArray(value) || value.length > 20) return "invalid_url_list";
    if (value.some(item => !isHttpsUrl(item))) return "invalid_https_url";
  }
  if (field.type === "number") {
    const number = Number(value);
    if (!Number.isFinite(number)) return "invalid_number";
    if (field.min !== undefined && number < field.min) return "below_minimum";
    if (field.max !== undefined && number > field.max) return "above_maximum";
  }
  if (["text-list","link-list","key-value-list"].includes(field.type)) {
    if (!Array.isArray(value)) return "expected_list";
    if (value.length > 20) return "too_many_values";
    if (field.type === "link-list" && Array.isArray(field.options) && value.some(item => !field.options.includes(item))) return "invalid_option";
  }
  if (typeof value === "string" && field.maxLength && value.length > field.maxLength) return "too_long";
  return null;
}

async function createAdminInboxEntries(db, {
  eventKey, eventType, relatedType, relatedId, title, body, targetUrl = "/admin/review-queue"
}) {
  await db.prepare(`INSERT OR IGNORE INTO admin_inbox_notifications
    (id,event_key,user_id,event_type,related_type,related_id,title,body,target_url,created_at)
    SELECT lower(hex(randomblob(16))),?,user_id,?,?,?,?,?,?,CURRENT_TIMESTAMP
    FROM admin_memberships WHERE is_active=1`)
    .bind(eventKey,eventType,relatedType,relatedId,title,body,targetUrl).run();
}

async function ensureSubmissionInboxEntries(db,id,title,eventType="new_discovery",decision="submit") {
  const event=await db.prepare(`SELECT id FROM moderation_events
    WHERE discovery_id=? AND decision=? AND to_status='pending_review'
    ORDER BY created_at DESC LIMIT 1`).bind(id,decision).first();
  if(!event?.id)return;
  await createAdminInboxEntries(db,{
    eventKey:event.id,eventType,relatedType:"discovery",relatedId:id,
    title,body:String(title==="Nova descoberta para revisão"?"Uma nova descoberta aguarda avaliação.":"Uma atualização aguarda avaliação.")
  });
}

async function submitDiscovery(db, env, request, user, id, body) {
  const creator = await ensureCreator(db,user.id);
  const item = await db.prepare("SELECT * FROM discoveries WHERE id=? AND creator_id=? LIMIT 1").bind(id,creator.id).first();
  if (!item) fail(404,"discovery_not_found");

  // A repeated click or a lost HTTP response after a successful submit must
  // return the existing review state, not create another rate-limit hit.
  if (item.status === "pending_review") {
    await ensureSubmissionInboxEntries(db,id,"Nova descoberta para revisão");
    return {id,slug:item.slug,status:"pending_review",already_submitted:true};
  }
  if (!["draft","changes_requested"].includes(item.status)) fail(409,"discovery_not_submittable");

  const submissionSettings=await getDiscoverSetting(db,"site.submissions",{accepting_submissions:true,max_discoveries_per_creator_per_day:10});
  if(submissionSettings.accepting_submissions===false)fail(403,"submissions_closed");
  const errors = [];
  const details=parseJson(item.details_json,{})||{};
  const translations=details.translations&&typeof details.translations==="object"&&!Array.isArray(details.translations)
    ? details.translations : {};
  for(const [locale,version] of Object.entries(translations)){
    const missing=[];
    if(String(version?.title||"").trim().length<3)missing.push("title");
    if(String(version?.tagline||"").trim().length<5)missing.push("tagline");
    if(String(version?.short_description||"").trim().length<20)missing.push("short_description");
    if(String(version?.description_markdown||"").trim().length<80)missing.push("description_markdown");
    if(missing.length)errors.push({field:"translation:"+locale,issue:"incomplete_translation",missing});
  }
  if (item.title.length < 3 || /^(untitled discovery|draft|new discovery)$/i.test(String(item.title||"").trim())) {
    errors.push({field:"title",issue:"meaningful_title_required"});
  }
  if (item.tagline.length < 5) errors.push({field:"tagline",issue:"too_short"});
  if (item.short_description.length < 20) errors.push({field:"short_description",issue:"too_short"});
  if (item.description_markdown.length < 80) errors.push({field:"description_markdown",issue:"too_short"});

  const destinationUrl=item.primary_url||discoveryPrimaryUrl(item.item_type,details);
  if (!isHttpsUrl(destinationUrl)) errors.push({field:"primary_url",issue:"valid_https_url_required"});

  const categoryCount = await db.prepare("SELECT COUNT(*) AS total FROM discovery_categories WHERE discovery_id=?").bind(id).first();
  const tagCount = await db.prepare("SELECT COUNT(*) AS total FROM discovery_tags WHERE discovery_id=?").bind(id).first();
  const coverCount = await db.prepare("SELECT COUNT(*) AS total FROM discovery_media WHERE owner_type='discovery' AND owner_id=? AND media_role IN ('cover','logo')").bind(id).first();
  if (!categoryCount?.total) errors.push({field:"categories",issue:"required"});
  if (!tagCount?.total) errors.push({field:"tags",issue:"required"});
  if (!coverCount?.total) errors.push({field:"cover",issue:"required"});
  if (body.rights_confirmed !== true) errors.push({field:"creator_rights_confirmation",issue:"required"});

  const formSchemas = await loadAssetJson(env,new URL(request.url),"/data/discover/form-schemas.json");
  const typeSchema = formSchemas.types?.[item.item_type];
  if (!typeSchema) errors.push({field:"item_type",issue:"missing_form_schema"});
  else {
    for (const section of typeSchema.sections || []) {
      for (const field of section.fields || []) {
        const issue=validateSchemaField(field,details[field.key]);
        if (issue) errors.push({field:field.key,issue});
      }
    }
  }
  if (errors.length) fail(422,"submission_incomplete",{errors});

  // Failed validation no longer consumes a rate-limit attempt.
  const dailyLimit=Math.max(1,Math.min(50,Number(submissionSettings.max_discoveries_per_creator_per_day)||10));
  const [dailyCount,dailyEdits]=await Promise.all([
    db.prepare("SELECT COUNT(*) AS total FROM discoveries WHERE creator_id=? AND submitted_at>=datetime('now','-1 day')").bind(creator.id).first(),
    db.prepare("SELECT COUNT(*) AS total FROM discovery_edit_submissions WHERE creator_user_id=? AND submitted_at>=datetime('now','-1 day')").bind(user.id).first()
  ]);
  if(Number(dailyCount?.total||0)+Number(dailyEdits?.total||0)>=dailyLimit) {
    fail(429,"creator_daily_submission_limit",{maxPerDay:dailyLimit});
  }
  await enforceRateLimit(db,request,"creator-submit",10,3600,user.id);

  const update=await db.prepare(`UPDATE discoveries SET status='pending_review', visibility='private',
    submitted_at=CURRENT_TIMESTAMP, rights_confirmed_at=CURRENT_TIMESTAMP,
    rights_declaration_version='2026-12-02-v1', updated_at=CURRENT_TIMESTAMP
    WHERE id=? AND creator_id=? AND status IN ('draft','changes_requested')`).bind(id,creator.id).run();
  if(Number(update?.meta?.changes??1)===0) {
    const latest=await db.prepare("SELECT status FROM discoveries WHERE id=? AND creator_id=? LIMIT 1").bind(id,creator.id).first();
    if(latest?.status==="pending_review")return {id,slug:item.slug,status:"pending_review",already_submitted:true};
    fail(409,"discovery_not_submittable");
  }

  const submissionEventId=crypto.randomUUID();
  await db.prepare(`INSERT INTO moderation_events
    (id,discovery_id,actor_user_id,from_status,to_status,decision,creator_message)
    VALUES (?,?,? ,?,'pending_review','submit','')`)
    .bind(submissionEventId,id,user.id,item.status).run();
  await createAdminInboxEntries(db,{
    eventKey:submissionEventId,eventType:"new_discovery",relatedType:"discovery",relatedId:id,
    title:"Nova descoberta para revisão",
    body:item.title+" foi enviada por "+(creator.public_name||"um criador")+"."
  });
  return { id, slug:item.slug, status:"pending_review", admin_notified:true };
}

async function adminMembership(db,userId) {
  return db.prepare(`SELECT role, permissions_json FROM admin_memberships
    WHERE user_id=? AND is_active=1 LIMIT 1`).bind(userId).first();
}

function canModerate(role, decision) {
  if (role === "owner" || role === "administrator") return true;
  if (role === "moderator") return ["request_changes","approve","publish","reject","archive","remove"].includes(decision);
  if (role === "editor") return ["approve","publish","archive"].includes(decision);
  return false;
}

async function requireAdmin(db,user) {
  const membership = await adminMembership(db,user.id);
  if (!membership) fail(403,"admin_access_required");
  return membership;
}

async function getAdminOverview(db) {
  const [pending, pendingEdits, published, creators, reports, rights] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS total FROM discoveries WHERE status='pending_review'").first(),
    db.prepare("SELECT COUNT(*) AS total FROM discovery_edit_submissions WHERE status='pending_review'").first(),
    db.prepare("SELECT COUNT(*) AS total FROM discoveries WHERE status='published'").first(),
    db.prepare("SELECT COUNT(*) AS total FROM creator_profiles").first(),
    db.prepare("SELECT COUNT(*) AS total FROM content_reports WHERE status IN ('open','in_review')").first(),
    db.prepare("SELECT COUNT(*) AS total FROM rights_requests WHERE status IN ('received','reviewing','more_information')").first()
  ]);
  return {
    pendingReview: Number(pending?.total || 0) + Number(pendingEdits?.total || 0),
    publishedDiscoveries: published?.total || 0,
    creators: creators?.total || 0,
    openReports: reports?.total || 0,
    openRightsRequests: rights?.total || 0
  };
}

async function getReviewQueue(db,url) {
  const page = Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
  const limit = Math.max(1,Math.min(50,Number(url.searchParams.get("limit")||20)));
  const result = await db.prepare(`SELECT * FROM (
    SELECT d.id,d.slug,d.item_type,d.title,d.tagline,d.short_description,d.submitted_at,d.created_at,
      cp.handle AS creator_handle,cp.public_name AS creator_name,'new' AS submission_type,
      NULL AS previous_title,NULL AS previous_tagline,NULL AS previous_short_description,
      (SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id
        AND m.media_role IN ('cover','logo') ORDER BY m.position LIMIT 1) AS cover_url
    FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
    WHERE d.status='pending_review'
    UNION ALL
    SELECT d.id,d.slug,
      json_extract(e.snapshot_json,'$.fields.item_type') AS item_type,
      json_extract(e.snapshot_json,'$.fields.title') AS title,
      json_extract(e.snapshot_json,'$.fields.tagline') AS tagline,
      json_extract(e.snapshot_json,'$.fields.short_description') AS short_description,
      e.submitted_at,d.created_at,cp.handle AS creator_handle,cp.public_name AS creator_name,'edit' AS submission_type,
      d.title AS previous_title,d.tagline AS previous_tagline,d.short_description AS previous_short_description,
      (SELECT json_extract(m.value,'$.url') FROM json_each(json_extract(e.snapshot_json,'$.media')) m
        WHERE json_extract(m.value,'$.role') IN ('cover','logo') ORDER BY json_extract(m.value,'$.position') LIMIT 1) AS cover_url
    FROM discovery_edit_submissions e JOIN discoveries d ON d.id=e.discovery_id
      JOIN creator_profiles cp ON cp.id=d.creator_id
    WHERE e.status='pending_review' AND d.status='published'
  ) queue ORDER BY submitted_at ASC LIMIT ? OFFSET ?`)
    .bind(limit,(page-1)*limit).all();
  return {items:resultRows(result),page,limit};
}

function directoryCategoryForDiscovery(primaryCategory,details,itemType,title="") {
  const raw=String(primaryCategory||"").toLowerCase().replace(/&/g,"and");
  const detailsText=[
    title,details?.application_category,details?.seo_title_en,
    ...(Array.isArray(details?.seo_keywords_en)?details.seo_keywords_en:[])
  ].join(" ").toLowerCase();
  const allowed=new Set([
    "tools-software","ai-technology","websites-platforms","apps-games",
    "business-services","education-resources","design-creativity","ideas-inspiration",
    "marketplace","other"
  ]);
  if(allowed.has(raw))return raw;
  if(details?.primary_action_type==="install"||itemType==="game")return "apps-games";
  if(/marketplace|e-commerce|commerce|storefront/.test(raw+" "+detailsText))return "marketplace";
  if(/business|finance|funding|accounting|invoice|payment/.test(raw+" "+detailsText))return "business-services";
  if(/education|learning|course|school|university|tutorial/.test(raw+" "+detailsText))return "education-resources";
  if(/design|creative|photo|image editing|art|drawing|3d model/.test(raw+" "+detailsText))return "design-creativity";
  if(/idea|inspiration|community|culture/.test(raw+" "+detailsText))return "ideas-inspiration";
  if(/website|platform|social|network|directory/.test(raw+" "+detailsText))return "websites-platforms";
  if(/artificial intelligence|\bai\b|machine learning|llm/.test(raw+" "+detailsText))return "ai-technology";
  return "tools-software";
}

async function syncPublishedDiscoveryToDirectory(db,id) {
  const item=await db.prepare(`SELECT d.id,d.slug,d.item_type,d.title,d.tagline,d.short_description,
      d.description_markdown,d.details_json,d.language_code,d.pricing_model,d.primary_url,d.published_at,
      (SELECT c.slug FROM discovery_categories dc JOIN discover_categories c ON c.id=dc.category_id
        WHERE dc.discovery_id=d.id AND dc.is_primary=1 AND c.is_active=1 LIMIT 1) AS primary_category,
      (SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id
        AND m.media_role IN ('cover','logo') AND m.moderation_status='approved'
        ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1) AS cover_url
    FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
    WHERE d.id=? AND d.status='published' AND d.visibility='public' AND cp.visibility='public' LIMIT 1`).bind(id).first();
  if(!item) {
    await db.prepare("UPDATE directory_sites SET status='hidden',updated_at=CURRENT_TIMESTAMP WHERE source_discovery_id=?")
      .bind(id).run();
    return {synced:false,reason:"not_public"};
  }
  const details=parseJson(item.details_json,{});
  const primaryUrl=item.primary_url||discoveryPrimaryUrl(item.item_type,details);
  const normalized=normalizeWebsiteUrl(primaryUrl);
  if(!normalized)return {synced:false,reason:"valid_https_primary_url_required"};
  const category=directoryCategoryForDiscovery(item.primary_category,details,item.item_type,item.title);
  const [tagResult,linkResult]=await Promise.all([
    db.prepare("SELECT t.name_en,t.name_pt FROM discovery_tags dt JOIN discover_tags t ON t.id=dt.tag_id WHERE dt.discovery_id=? ORDER BY t.name_en")
      .bind(id).all(),
    db.prepare("SELECT link_type,label,url,position FROM discovery_links WHERE discovery_id=? ORDER BY position")
      .bind(id).all()
  ]);
  const tags=resultRows(tagResult).map(tag=>tag.name_en||tag.name_pt).filter(Boolean).slice(0,12);
  const links=resultRows(linkResult);
  const findLink=(...types)=>links.find(link=>types.includes(String(link.link_type||"").toLowerCase()))?.url||null;
  const platforms=Array.isArray(details.platforms)?details.platforms.slice(0,8):[];
  const features=Array.isArray(details.features)?details.features.slice(0,8):[];
  const images=[item.cover_url||details.cover_image_url].filter(Boolean).slice(0,5);
  const existingSource=await db.prepare("SELECT id,slug FROM directory_sites WHERE source_discovery_id=? LIMIT 1").bind(id).first();
  const existingUrl=await db.prepare("SELECT id,slug FROM directory_sites WHERE url_key=? LIMIT 1").bind(normalized.key).first();
  // The legacy catalogue may already contain the same website. Reuse that public
  // entry rather than creating a second card or overwriting an independently edited listing.
  if(!existingSource&&existingUrl) {
    return {synced:true,duplicate_existing:true,site_id:existingUrl.id,slug:existingUrl.slug};
  }
  const target=existingSource||null;
  let slug=target?.slug||item.slug;
  const slugConflict=await db.prepare("SELECT id FROM directory_sites WHERE slug=? AND id<>? LIMIT 1")
    .bind(slug,target?.id||"").first();
  if(slugConflict)slug=(String(item.slug||"discovery").slice(0,48)+"-"+String(id).slice(0,8)).slice(0,64);
  const values={
    websiteUrl:normalized.url,urlKey:normalized.key,name:item.title,category,
    description:item.short_description||item.tagline||item.title,
    tagline:item.tagline||"",shortDescription:item.short_description||item.tagline||item.title,
    longDescription:item.description_markdown||item.short_description||"",
    image:images[0]||null,tags:JSON.stringify(tags),pricing:item.pricing_model||"unknown",
    platforms:JSON.stringify(platforms),gallery:JSON.stringify(images),features:JSON.stringify(features),
    github:findLink("repository","source_code","github"),docs:findLink("documentation","docs"),
    social:findLink("social","community"),language:item.language_code||"en",
    publishedAt:item.published_at||null
  };
  if(target) {
    await db.prepare(`UPDATE directory_sites SET slug=?,website_url=?,url_key=?,website_name=?,category_slug=?,
      description=?,tagline=?,short_description=?,long_description=?,tags_json=?,pricing_model=?,platforms_json=?,
      favicon_url=COALESCE(favicon_url,?),image_url=?,gallery_json=?,github_url=?,documentation_url=?,social_url=?,
      language_code=?,features_json=?,status='published',published_at=COALESCE(published_at,?),updated_at=CURRENT_TIMESTAMP,
      source_discovery_id=? WHERE id=?`)
      .bind(slug,values.websiteUrl,values.urlKey,values.name,values.category,values.description,values.tagline,
        values.shortDescription,values.longDescription,values.tags,values.pricing,values.platforms,null,values.image,
        values.gallery,values.github,values.docs,values.social,values.language,values.features,values.publishedAt,id,target.id).run();
    return {synced:true,site_id:target.id,slug,updated:true};
  }
  const siteId="discovery_"+id;
  await db.prepare(`INSERT INTO directory_sites
    (id,slug,website_url,url_key,website_name,category_slug,description,tagline,short_description,long_description,
     tags_json,pricing_model,platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url,
     language_code,features_json,status,source_discovery_id,published_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'published',?,?,CURRENT_TIMESTAMP)`)
    .bind(siteId,slug,values.websiteUrl,values.urlKey,values.name,values.category,values.description,values.tagline,
      values.shortDescription,values.longDescription,values.tags,values.pricing,values.platforms,null,values.image,
      values.gallery,values.github,values.docs,values.social,values.language,values.features,id,values.publishedAt).run();
  return {synced:true,site_id:siteId,slug,created:true};
}

async function hideDiscoveryFromDirectory(db,id) {
  await db.prepare("UPDATE directory_sites SET status='hidden',updated_at=CURRENT_TIMESTAMP WHERE source_discovery_id=?")
    .bind(id).run();
}

async function decideDiscoveryEdit(db,user,membership,id,body) {
  const decision=body.decision;
  const mapped={approve_edit:"approve",request_edit_changes:"request_changes",reject_edit:"reject"}[decision];
  if(!mapped)fail(400,"invalid_edit_decision");
  if(!canModerate(membership.role,mapped))fail(403,"permission_denied");
  const edit=await db.prepare("SELECT * FROM discovery_edit_submissions WHERE discovery_id=? AND status='pending_review' LIMIT 1").bind(id).first();
  const item=await db.prepare("SELECT * FROM discoveries WHERE id=? LIMIT 1").bind(id).first();
  if(!edit||!item||item.status!=="published")fail(409,"edit_submission_not_pending");
  const creatorMessage=cleanText(body.creator_message||"",1000);
  const internalNote=cleanText(body.internal_note||"",2000);
  if(["request_edit_changes","reject_edit"].includes(decision)&&!creatorMessage)fail(422,"creator_message_required");

  if(decision==="approve_edit") {
    const snapshot=parseJson(edit.snapshot_json,{});
    const fields=snapshot.fields||{};
    const [categoryResult,tagResult,mediaResult,linkResult,revisionRow]=await Promise.all([
      db.prepare("SELECT category_id AS id,is_primary FROM discovery_categories WHERE discovery_id=? ORDER BY is_primary DESC").bind(id).all(),
      db.prepare("SELECT t.slug,t.name_en,t.name_pt FROM discovery_tags dt JOIN discover_tags t ON t.id=dt.tag_id WHERE dt.discovery_id=?").bind(id).all(),
      db.prepare("SELECT id,media_role AS role,source_type,asset_url AS url,storage_file_id AS file_id,mime_type,byte_size,alt_text,position,moderation_status FROM discovery_media WHERE owner_type='discovery' AND owner_id=? ORDER BY position").bind(id).all(),
      db.prepare("SELECT link_type AS type,label,url,position FROM discovery_links WHERE discovery_id=? ORDER BY position").bind(id).all(),
      db.prepare("SELECT COALESCE(MAX(revision_number),0)+1 AS next_number FROM discovery_revisions WHERE discovery_id=?").bind(id).first()
    ]);
    const before={
      fields:{item_type:item.item_type,title:item.title,tagline:item.tagline,short_description:item.short_description,description_markdown:item.description_markdown,
        primary_url:item.primary_url,language_code:item.language_code,pricing_model:item.pricing_model,price_amount_minor:item.price_amount_minor,
        price_currency:item.price_currency,country_code:item.country_code,details:parseJson(item.details_json,{})},
      categories:resultRows(categoryResult),tags:resultRows(tagResult),media:resultRows(mediaResult),links:resultRows(linkResult)
    };
    const categories=snapshot.categories||[];
    const tags=(snapshot.tags||[]).map(tag=>parseTag(typeof tag==="string"?tag:(tag.name_en||tag.name_pt||tag.slug||"")));
    const media=snapshot.media||[];
    const nextDetails=fields.details&&typeof fields.details==="object"?fields.details:{};
    const nextSlug=await resolveDiscoverySlug(db,nextDetails,fields.title,id);
    retainDiscoverySlugAlias(nextDetails,item.slug,nextSlug);
    const links=snapshot.links||[];
    if(!categories.length||!tags.length||!media.some(entry=>["cover","logo"].includes(entry.role)))fail(422,"invalid_edit_snapshot");
    if(media.length>8||links.length>8)fail(422,"invalid_edit_snapshot");
    const statements=[
      db.prepare(`INSERT INTO discovery_revisions(id,discovery_id,revision_number,snapshot_json,created_by)
        VALUES (?,?,?,?,?)`).bind(crypto.randomUUID(),id,Number(revisionRow?.next_number||1),JSON.stringify(before),user.id),
      db.prepare(`UPDATE discoveries SET slug=?,item_type=?,title=?,tagline=?,short_description=?,description_markdown=?,
        primary_url=?,language_code=?,pricing_model=?,price_amount_minor=?,price_currency=?,country_code=?,details_json=?,updated_at=CURRENT_TIMESTAMP
        WHERE id=?`).bind(nextSlug,
          fields.item_type,fields.title,fields.tagline,fields.short_description,fields.description_markdown,
          fields.primary_url,fields.language_code,fields.pricing_model,fields.price_amount_minor,fields.price_currency,
          fields.country_code,JSON.stringify(nextDetails),id),
      db.prepare("DELETE FROM discovery_categories WHERE discovery_id=?").bind(id),
      ...categories.map(category=>db.prepare("INSERT INTO discovery_categories(discovery_id,category_id,is_primary) VALUES (?,?,?)")
        .bind(id,category.id,category.is_primary?1:0)),
      db.prepare("DELETE FROM discovery_tags WHERE discovery_id=?").bind(id),
      ...tags.map(tag=>db.prepare("INSERT OR IGNORE INTO discover_tags(id,slug,name_en,name_pt) VALUES (?,?,?,?)").bind(tag.id,tag.slug,tag.name,tag.name)),
      ...tags.map(tag=>db.prepare("INSERT INTO discovery_tags(discovery_id,tag_id) VALUES (?,?)").bind(id,tag.id)),
      db.prepare("DELETE FROM discovery_media WHERE owner_type='discovery' AND owner_id=?").bind(id),
      ...media.map((entry,index)=>db.prepare(`INSERT INTO discovery_media
        (id,owner_type,owner_id,media_role,source_type,asset_url,storage_file_id,mime_type,byte_size,alt_text,position,moderation_status)
        VALUES (?,'discovery',?,?,?,?,?,?,?,?,?,'approved')`)
        .bind(entry.id||crypto.randomUUID(),id,entry.role,entry.source_type||"external_url",entry.url,
          entry.file_id||null,entry.mime_type||null,entry.byte_size||null,entry.alt_text||"",Number.isInteger(entry.position)?entry.position:index)),
      db.prepare("DELETE FROM discovery_links WHERE discovery_id=?").bind(id),
      ...links.map((entry,index)=>db.prepare("INSERT INTO discovery_links(id,discovery_id,link_type,label,url,position) VALUES (?,?,?,?,?,?)")
        .bind(crypto.randomUUID(),id,entry.type||"other",cleanText(entry.label||"Link",80,true),isHttpsUrl(entry.url),index)),
      db.prepare("UPDATE discovery_edit_submissions SET status='approved',reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(user.id,edit.id),
      db.prepare(`INSERT INTO moderation_events(id,discovery_id,actor_user_id,from_status,to_status,decision,creator_message,internal_note)
        VALUES (?,?,?,'published','published','approve',?,?)`).bind(crypto.randomUUID(),id,user.id,"",internalNote),
      db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,target_type,target_id,outcome,metadata_json)
        VALUES (?,?,?,'discovery',NULL,'success',?)`).bind(crypto.randomUUID(),user.id,"discover.approve_edit",id,JSON.stringify({edit_id:edit.id}))
    ];
    await db.batch(statements);
    const catalogSync=await syncPublishedDiscoveryToDirectory(db,id);
    return {id,status:"approved",submission_type:"edit",catalog_synced:Boolean(catalogSync?.synced)};
  }

  const nextStatus=decision==="request_edit_changes"?"changes_requested":"rejected";
  await db.batch([
    db.prepare("UPDATE discovery_edit_submissions SET status=?,creator_message=?,reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(nextStatus,creatorMessage,user.id,edit.id),
    db.prepare(`INSERT INTO moderation_events(id,discovery_id,actor_user_id,from_status,to_status,decision,creator_message,internal_note)
      VALUES (?,?,?,'published','published',?,?,?)`).bind(crypto.randomUUID(),id,user.id,mapped,creatorMessage,internalNote),
    db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,target_type,target_id,outcome,metadata_json)
      VALUES (?,?,?,'discovery',?,'success',?)`).bind(crypto.randomUUID(),user.id,"discover."+decision,id,JSON.stringify({edit_id:edit.id}))
  ]);
  return {id,status:nextStatus,submission_type:"edit"};
}

async function decideDiscovery(db,user,membership,id,body) {
  if(body.submission_type==="edit")return decideDiscoveryEdit(db,user,membership,id,body);
  const decision = body.decision;
  if (!["request_changes","approve","publish","reject","archive","remove"].includes(decision)) fail(400,"invalid_moderation_decision");
  if (!canModerate(membership.role,decision)) fail(403,"permission_denied");
  const item = await db.prepare("SELECT id,status FROM discoveries WHERE id=? LIMIT 1").bind(id).first();
  if (!item) fail(404,"discovery_not_found");
  const creatorMessage = cleanText(body.creator_message || "",1000);
  const internalNote = cleanText(body.internal_note || "",2000);
  if (["request_changes","reject","remove"].includes(decision) && !creatorMessage) fail(422,"creator_message_required");

  const transitions = {
    request_changes: ["pending_review","approved"],
    approve: ["pending_review","approved"],
    publish: ["approved"],
    reject: ["pending_review","changes_requested"],
    archive: ["published","approved"],
    remove: ["pending_review","changes_requested","approved","published","archived"]
  };
  if (!transitions[decision].includes(item.status)) fail(409,"invalid_status_transition",{from:item.status,decision});
  const nextStatus = {
    request_changes:"changes_requested", approve:"published", publish:"published",
    reject:"rejected", archive:"archived", remove:"removed"
  }[decision];

  const statements = [
    db.prepare(`UPDATE discoveries SET status=?, reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP,
      published_at=CASE WHEN ?='published' THEN COALESCE(published_at,CURRENT_TIMESTAMP) ELSE published_at END,
      removed_at=CASE WHEN ?='removed' THEN CURRENT_TIMESTAMP ELSE removed_at END,
      removal_reason=CASE WHEN ?='removed' THEN ? ELSE removal_reason END,
      visibility=CASE WHEN ? IN ('published','archived') THEN 'public' ELSE 'private' END,
      is_featured=CASE WHEN ? IN ('removed','archived') THEN 0 ELSE is_featured END,
      updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(nextStatus,user.id,nextStatus,nextStatus,nextStatus,creatorMessage,nextStatus,nextStatus,id),
    db.prepare(`INSERT INTO moderation_events
      (id,discovery_id,actor_user_id,from_status,to_status,decision,creator_message,internal_note)
      VALUES (?,?,?,?,?,?,?,?)`)
      .bind(crypto.randomUUID(),id,user.id,item.status,nextStatus,decision,creatorMessage,internalNote),
    db.prepare(`INSERT INTO admin_audit_log
      (id,actor_user_id,action,target_type,target_id,outcome,metadata_json)
      VALUES (?,?,?,'discovery',?,'success',?)`)
      .bind(crypto.randomUUID(),user.id,"discover."+decision,id,JSON.stringify({from:item.status,to:nextStatus}))
  ];
  if (decision === "approve" || decision === "publish") {
    statements.push(db.prepare(`UPDATE discovery_media SET moderation_status='approved'
      WHERE owner_type='discovery' AND owner_id=? AND moderation_status='pending'`).bind(id));
  }
  await db.batch(statements);
  let catalogSync=null;
  if(nextStatus==="published")catalogSync=await syncPublishedDiscoveryToDirectory(db,id);
  else if(["archived","removed"].includes(nextStatus))await hideDiscoveryFromDirectory(db,id);
  return {id,status:nextStatus,catalog_synced:nextStatus==="published"?Boolean(catalogSync?.synced):true};
}

async function handleCommunityRoutes(request,env,url,db,path) {
  const followMatch=path.match(/^\/public\/creators\/([a-z0-9-]+)\/follow$/);
  if(followMatch&&(request.method==="POST"||request.method==="DELETE")) {
    const user=await requireDiscoverUser(request,env);
    await enforceRateLimit(db,request,"creator-follow",40,3600,user.id);
    const creator=await db.prepare("SELECT id,user_id,public_name FROM creator_profiles WHERE handle=? AND visibility='public' LIMIT 1").bind(followMatch[1]).first();
    if(!creator)fail(404,"creator_not_found");
    if(creator.user_id===user.id)fail(403,"cannot_follow_self");
    if(request.method==="POST") {
      await db.prepare("INSERT OR IGNORE INTO creator_follows(follower_user_id,creator_profile_id) VALUES (?,?)").bind(user.id,creator.id).run();
      await db.prepare(`INSERT INTO creator_notifications(id,user_id,notification_type,title,body,related_type,related_id)
        SELECT ?,?,'new_follower','Novo seguidor','Alguém começou a seguir o teu perfil.','creator',?
        WHERE NOT EXISTS(SELECT 1 FROM creator_notifications WHERE user_id=? AND notification_type='new_follower' AND related_id=? AND created_at>=datetime('now','-1 day'))`)
        .bind(crypto.randomUUID(),creator.user_id,creator.id,creator.user_id,creator.id).run();
    } else {
      await db.prepare("DELETE FROM creator_follows WHERE follower_user_id=? AND creator_profile_id=?").bind(user.id,creator.id).run();
    }
    const count=await db.prepare("SELECT COUNT(*) AS total FROM creator_follows WHERE creator_profile_id=?").bind(creator.id).first();
    return response({following:request.method==="POST",follower_count:Number(count?.total||0)});
  }

  const commentsMatch=path.match(/^\/public\/discoveries\/([a-z0-9-]+)\/comments$/);
  if(commentsMatch&&request.method==="GET") {
    const page=Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
    const limit=Math.max(1,Math.min(30,Number(url.searchParams.get("limit")||10)));
    const item=await db.prepare("SELECT id FROM discoveries WHERE slug=? AND status='published' AND visibility='public' LIMIT 1").bind(commentsMatch[1]).first();
    if(!item)fail(404,"discovery_not_found");
    const result=await db.prepare(`SELECT c.id,c.parent_id,c.comment_text,c.created_at,
        COALESCE(cp.public_name,du.display_name,'Nex Creator') AS author_name,
        cp.handle AS author_handle,cp.avatar_url AS author_avatar
      FROM discovery_comments c JOIN discover_users du ON du.id=c.user_id
      LEFT JOIN creator_profiles cp ON cp.user_id=du.id AND cp.visibility='public'
      WHERE c.discovery_id=? AND c.status='published'
      ORDER BY c.created_at ASC LIMIT ? OFFSET ?`).bind(item.id,limit,(page-1)*limit).all();
    const comments=resultRows(result);
    return response({comments,page,limit,hasMore:comments.length===limit});
  }
  if(commentsMatch&&request.method==="POST") {
    const user=await requireDiscoverUser(request,env);
    await enforceRateLimit(db,request,"discovery-comment",8,3600,user.id);
    const item=await db.prepare("SELECT d.id,d.title,cp.user_id AS creator_user_id FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE d.slug=? AND d.status='published' AND d.visibility='public' LIMIT 1").bind(commentsMatch[1]).first();
    if(!item)fail(404,"discovery_not_found");
    const body=await readJson(request);
    const commentText=cleanText(body.comment_text,1200,true);
    if(commentText.length<2)fail(422,"comment_too_short");
    let parentId=body.parent_id?String(body.parent_id):null;
    if(parentId){
      const parent=await db.prepare("SELECT id FROM discovery_comments WHERE id=? AND discovery_id=? AND status='published'").bind(parentId,item.id).first();
      if(!parent)fail(422,"invalid_comment_parent");
    }
    const id=crypto.randomUUID();
    await db.prepare("INSERT INTO discovery_comments(id,discovery_id,user_id,parent_id,comment_text,status) VALUES (?,?,?,?,?,'published')")
      .bind(id,item.id,user.id,parentId,commentText).run();
    if(item.creator_user_id!==user.id) {
      await db.prepare(`INSERT INTO creator_notifications(id,user_id,notification_type,title,body,related_type,related_id)
        VALUES (?,?,'new_comment','Novo comentário',?,'discovery',?)`)
        .bind(crypto.randomUUID(),item.creator_user_id,commentText.slice(0,120),item.id).run();
    }
    return response({comment:{id,status:"published"}},201);
  }

  return null;
}

async function listFollowedCreators(db,user,url) {
  const page=Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
  const limit=Math.max(1,Math.min(20,Number(url.searchParams.get("limit")||10)));
  const result=await db.prepare(`SELECT cp.handle,cp.public_name,cp.headline,cp.avatar_url,cp.country_code,
      cp.verification_status,(SELECT COUNT(*) FROM discoveries d WHERE d.creator_id=cp.id AND d.status='published' AND d.visibility='public') AS published_count,
      (SELECT COUNT(*) FROM creator_follows f2 WHERE f2.creator_profile_id=cp.id) AS follower_count
    FROM creator_follows f JOIN creator_profiles cp ON cp.id=f.creator_profile_id
    WHERE f.follower_user_id=? AND cp.visibility='public'
    ORDER BY f.created_at DESC LIMIT ? OFFSET ?`).bind(user.id,limit,(page-1)*limit).all();
  const creators=resultRows(result);
  return {creators,page,limit,hasMore:creators.length===limit};
}

async function handlePublicRoutes(request,env,url,db,path) {
  const creatorMetricMatch=path.match(/^\/public\/creators\/([a-z0-9-]+)\/track$/);
  if(request.method==="POST"&&creatorMetricMatch) {
    await enforceRateLimit(db,request,"creator-metric",120,3600);
    const body=await readJson(request);
    const event=String(body.event||"");
    if(!["view","share"].includes(event))fail(422,"invalid_creator_metric_event");
    const creator=await db.prepare("SELECT id,user_id FROM creator_profiles WHERE handle=? AND visibility='public' LIMIT 1")
      .bind(creatorMetricMatch[1]).first();
    if(!creator)fail(404,"creator_not_found");
    const viewer=await optionalDiscoverUser(request,env,db);
    if(viewer&&viewer.id===creator.user_id)return response({tracked:false,reason:"creator_self_view"},202);
    if(event==="view") {
      const visitor=String(body.visitor_id||"");
      if(!/^[a-zA-Z0-9-]{16,80}$/.test(visitor))fail(422,"invalid_visitor_id");
      const visitorHash=await sha256Hex(visitor);
      await db.prepare("INSERT OR IGNORE INTO creator_analytics_uniques(creator_id,metric_date,visitor_hash) VALUES (?,date('now'),?)")
        .bind(creator.id,visitorHash).run();
    }
    await db.prepare(`INSERT INTO creator_analytics_daily(creator_id,metric_date,event_type,event_count)
      VALUES (?,date('now'),?,1)
      ON CONFLICT(creator_id,metric_date,event_type) DO UPDATE SET event_count=event_count+1`)
      .bind(creator.id,event).run();
    return response({tracked:true},202);
  }
  const metricMatch=path.match(/^\/public\/discoveries\/([a-z0-9-]+)\/track$/);
  if(request.method==="POST"&&metricMatch) {
    await enforceRateLimit(db,request,"discovery-metric",240,3600);
    const body=await readJson(request);
    const event=String(body.event||"");
    if(!["view","outbound_click","share","install","download"].includes(event))fail(422,"invalid_metric_event");
    const slug=metricMatch[1];
    const item=await db.prepare("SELECT d.id,d.creator_id,cp.user_id AS creator_user_id FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE d.slug=? AND d.status='published' AND d.visibility='public' AND cp.visibility='public' LIMIT 1").bind(slug).first();
    if(!item)fail(404,"discovery_not_found");
    const viewer=await optionalDiscoverUser(request,env,db);
    if(viewer&&viewer.id===item.creator_user_id)return response({tracked:false,reason:"creator_self_view"},202);
    if(event==="view") {
      const visitor=String(body.visitor_id||"");
      if(!/^[a-zA-Z0-9-]{16,80}$/.test(visitor))fail(422,"invalid_visitor_id");
      const visitorHash=await sha256Hex(visitor);
      await db.prepare("INSERT OR IGNORE INTO discovery_analytics_uniques(discovery_id,metric_date,visitor_hash) VALUES (?,date('now'),?)")
        .bind(item.id,visitorHash).run();
    }
    await db.prepare(`INSERT INTO discovery_analytics_daily(discovery_id,metric_date,event_type,event_count)
      VALUES (?,date('now'),?,1)
      ON CONFLICT(discovery_id,metric_date,event_type) DO UPDATE SET event_count=event_count+1`)
      .bind(item.id,event).run();
    return response({tracked:true},202);
  }

  if (request.method === "POST" && path === "/public/rights-requests") {
    await enforceRateLimit(db,request,"rights-request",2,86400);
    const body=await readJson(request);
    const name=cleanText(body.claimant_name,120,true);
    const email=cleanText(body.claimant_email,254,true).toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(422,"invalid_claimant_email");
    const claimType=body.claim_type;
    if(!["copyright","trademark","privacy","other"].includes(claimType))fail(422,"invalid_claim_type");
    const targetUrl=isHttpsUrl(body.target_url);
    if(!targetUrl)fail(422,"invalid_target_url");
    const description=cleanText(body.description,4000,true);
    const evidence=Array.isArray(body.evidence_urls)?body.evidence_urls.slice(0,10):[];
    if(evidence.some(value=>!isHttpsUrl(value)))fail(422,"invalid_evidence_url");
    const requestId=crypto.randomUUID();
    await db.prepare(`INSERT INTO rights_requests
      (id,claimant_name,claimant_email,claim_type,target_url,description,evidence_urls_json)
      VALUES (?,?,?,?,?,?,?)`)
      .bind(requestId,name,email,claimType,targetUrl,description,JSON.stringify(evidence)).run();
    return response({request:{id:requestId,status:"received"}},201);
  }
  const publicReviewMatch=path.match(/^\/public\/discoveries\/([a-z0-9-]+)\/reviews$/);
  if(request.method==="POST"&&publicReviewMatch) {
    const user=await requireDiscoverUser(request,env);
    await enforceRateLimit(db,request,"discovery-review",5,86400,user.id);
    const item=await db.prepare("SELECT d.id,d.creator_id,cp.user_id AS creator_user_id FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE d.slug=? AND d.status='published' AND d.visibility='public' AND cp.visibility='public' LIMIT 1")
      .bind(publicReviewMatch[1]).first();
    if(!item)fail(404,"discovery_not_found");
    if(item.creator_user_id===user.id)fail(403,"cannot_review_own_discovery");
    const body=await readJson(request);
    const rating=Number(body.rating);
    if(!Number.isInteger(rating)||rating<1||rating>5)fail(422,"invalid_rating");
    const reviewText=cleanText(body.review_text||"",1600);
    if(reviewText&&reviewText.length<8)fail(422,"review_too_short");
    const reviewId=crypto.randomUUID();
    await db.prepare(`INSERT INTO discovery_reviews
      (id,discovery_id,user_id,rating,review_text,status)
      VALUES (?,?,?,?,?,'published')
      ON CONFLICT(discovery_id,user_id) DO UPDATE SET
        rating=excluded.rating,
        review_text=excluded.review_text,
        status='published',
        updated_at=CURRENT_TIMESTAMP`)
      .bind(reviewId,item.id,user.id,rating,reviewText).run();
    const saved=await db.prepare("SELECT id FROM discovery_reviews WHERE discovery_id=? AND user_id=? LIMIT 1")
      .bind(item.id,user.id).first();
    return response({review:{id:saved?.id||reviewId,status:"published"}},201);
  }

  const publicReportMatch=path.match(/^\/public\/discoveries\/([a-z0-9-]+)\/report$/);
  if(request.method==="POST"&&publicReportMatch) {
    await enforceRateLimit(db,request,"content-report",5,3600);
    const item=await db.prepare("SELECT id FROM discoveries WHERE slug=? AND status='published' AND visibility='public' LIMIT 1")
      .bind(publicReportMatch[1]).first();
    if(!item)fail(404,"discovery_not_found");
    const body=await readJson(request);
    const allowed=["spam","misleading","impersonation","harmful","copyright","broken_link","privacy","other"];
    if(!allowed.includes(body.reason))fail(422,"invalid_report_reason");
    const details=cleanText(body.details||"",1200);
    const reporter=await optionalDiscoverUser(request,env,db);
    const reportId=crypto.randomUUID();
    await db.prepare(`INSERT INTO content_reports
      (id,reporter_user_id,target_type,target_id,reason,details)
      VALUES (?,?,'discovery',?,?,?)`)
      .bind(reportId,reporter?.id||null,item.id,body.reason,details).run();
    return response({report:{id:reportId,status:"open"}},201);
  }

  if (request.method === "GET" && path === "/public/categories") {
    const result = await db.prepare(`SELECT id,slug,name_en,name_pt,description_en,description_pt,icon,sort_order
      FROM discover_categories WHERE is_active=1 ORDER BY sort_order,name_en`).all();
    return response({categories:resultRows(result)});
  }
  const communityResponse=await handleCommunityRoutes(request,env,url,db,path);
  if(communityResponse)return communityResponse;
  if(request.method==="GET"&&path==="/public/discoveries"){
    const user=await optionalDiscoverUser(request,env,db);
    return response(await listPublicDiscoveries(db,url,user));
  }
  const likeMatch=path.match(/^\/public\/discoveries\/([a-z0-9-]+)\/like$/);
  if(likeMatch&&(request.method==="POST"||request.method==="DELETE")){
    const user=await requireDiscoverUser(request,env);
    await enforceRateLimit(db,request,"discovery-like",80,3600,user.id);
    const discovery=await db.prepare("SELECT id FROM discoveries WHERE slug=? AND status='published' AND visibility='public' LIMIT 1").bind(likeMatch[1]).first();
    if(!discovery)return response({error:"discovery_not_found"},404);
    if(request.method==="POST"){
      await db.prepare("INSERT OR IGNORE INTO discovery_likes(user_id,discovery_id) VALUES (?,?)").bind(user.id,discovery.id).run();
    }else{
      await db.prepare("DELETE FROM discovery_likes WHERE user_id=? AND discovery_id=?").bind(user.id,discovery.id).run();
    }
    const [liked,count]=await Promise.all([
      db.prepare("SELECT 1 FROM discovery_likes WHERE user_id=? AND discovery_id=? LIMIT 1").bind(user.id,discovery.id).first(),
      db.prepare("SELECT COUNT(*) AS total FROM discovery_likes WHERE discovery_id=?").bind(discovery.id).first()
    ]);
    return response({liked:Boolean(liked),likes_count:Number(count?.total||0)});
  }

  const favoriteMatch=path.match(/^\/public\/discoveries\/([a-z0-9-]+)\/favorite$/);
  if(favoriteMatch&&(request.method==="POST"||request.method==="DELETE")){
    const user=await requireDiscoverUser(request,env);
    const discovery=await db.prepare("SELECT id FROM discoveries WHERE slug=? AND status='published' AND visibility='public' LIMIT 1").bind(favoriteMatch[1]).first();
    if(!discovery)return response({error:"discovery_not_found"},404);
    if(request.method==="POST"){
      const existing=await db.prepare("SELECT 1 FROM discovery_favorites WHERE user_id=? AND discovery_id=? LIMIT 1").bind(user.id,discovery.id).first();
      if(!existing){
        await db.prepare("INSERT OR IGNORE INTO discovery_favorites(user_id,discovery_id) VALUES (?,?)").bind(user.id,discovery.id).run();
      }
    }else{
      await db.prepare("DELETE FROM discovery_favorites WHERE user_id=? AND discovery_id=?").bind(user.id,discovery.id).run();
    }
    const favorite=Boolean(await db.prepare("SELECT 1 FROM discovery_favorites WHERE user_id=? AND discovery_id=? LIMIT 1").bind(user.id,discovery.id).first());
    const count=await db.prepare("SELECT COUNT(*) AS total FROM discovery_favorites WHERE discovery_id=?").bind(discovery.id).first();
    return response({favorited:favorite,favorites_count:Number(count?.total||0)});
  }

  const discoveryMatch=path.match(/^\/public\/discoveries\/([a-z0-9-]+)$/);
  if(request.method==="GET"&&discoveryMatch) {
    const row=await db.prepare("SELECT id FROM discoveries WHERE slug=? AND status='published' AND visibility='public' LIMIT 1").bind(discoveryMatch[1]).first();
    if(!row)return response({error:"discovery_not_found"},404);
    const [discovery,user]=await Promise.all([
      getPublicDiscovery(db,discoveryMatch[1]),
      optionalDiscoverUser(request,env,db)
    ]);
    if(discovery&&user){
      const [favorite,liked]=await Promise.all([
        db.prepare("SELECT 1 FROM discovery_favorites WHERE user_id=? AND discovery_id=? LIMIT 1").bind(user.id,row.id).first(),
        db.prepare("SELECT 1 FROM discovery_likes WHERE user_id=? AND discovery_id=? LIMIT 1").bind(user.id,row.id).first()
      ]);
      discovery.is_favorited=Boolean(favorite);
      discovery.is_liked=Boolean(liked);
    }else if(discovery){
      discovery.is_favorited=false;
      discovery.is_liked=false;
    }
    return discovery?response({discovery}):response({error:"discovery_not_found"},404);
  }
  if(request.method==="GET"&&path==="/public/creators") {
    const user=await optionalDiscoverUser(request,env,db);
    return response(await listPublicCreators(db,url,user));
  }
  const creatorMatch=path.match(/^\/public\/creators\/([a-z0-9-]+)$/);
  if(request.method==="GET"&&creatorMatch) {
    const user=await optionalDiscoverUser(request,env,db);
    const creator=await getPublicCreator(db,creatorMatch[1],user);
    return creator?response({creator}):response({error:"creator_not_found"},404);
  }
  if(request.method==="GET"&&path==="/public/following") {
    const user=await requireDiscoverUser(request,env);
    return response(await listFollowedCreators(db,user,url));
  }
  return null;
}

async function getCreatorAnalytics(db,creatorId,days) {
  const lookback="-"+days+" days";
  const [metrics,uniques,profileMetrics,profileUniques,top,community] = await Promise.all([
    db.prepare(`SELECT event_type,SUM(event_count) AS total
      FROM discovery_analytics_daily m JOIN discoveries d ON d.id=m.discovery_id
      WHERE d.creator_id=? AND m.metric_date>=date('now',?)
      GROUP BY event_type`).bind(creatorId,lookback).all(),
    db.prepare(`SELECT COUNT(DISTINCT u.visitor_hash) AS total FROM discovery_analytics_uniques u
      JOIN discoveries d ON d.id=u.discovery_id
      WHERE d.creator_id=? AND u.metric_date>=date('now',?)`).bind(creatorId,lookback).first(),
    db.prepare("SELECT event_type,SUM(event_count) AS total FROM creator_analytics_daily WHERE creator_id=? AND metric_date>=date('now',?) GROUP BY event_type")
      .bind(creatorId,lookback).all(),
    db.prepare("SELECT COUNT(DISTINCT visitor_hash) AS total FROM creator_analytics_uniques WHERE creator_id=? AND metric_date>=date('now',?)")
      .bind(creatorId,lookback).first(),
    db.prepare(`SELECT d.id,d.slug,d.title,
      COALESCE(SUM(CASE WHEN m.event_type='view' THEN m.event_count ELSE 0 END),0) AS views,
      COALESCE(SUM(CASE WHEN m.event_type='outbound_click' THEN m.event_count ELSE 0 END),0) AS outbound_clicks
      FROM discoveries d LEFT JOIN discovery_analytics_daily m ON m.discovery_id=d.id AND m.metric_date>=date('now',?)
      WHERE d.creator_id=? AND d.status='published'
      GROUP BY d.id ORDER BY views DESC,d.published_at DESC LIMIT 8`).bind(lookback,creatorId).all(),
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM discovery_favorites f JOIN discoveries d ON d.id=f.discovery_id WHERE d.creator_id=? AND f.created_at>=datetime('now',?)) AS favorites,
      (SELECT COUNT(*) FROM discovery_likes l JOIN discoveries d ON d.id=l.discovery_id WHERE d.creator_id=? AND l.created_at>=datetime('now',?)) AS likes,
      (SELECT COUNT(*) FROM discovery_reviews r JOIN discoveries d ON d.id=r.discovery_id WHERE d.creator_id=? AND r.status='published' AND r.created_at>=datetime('now',?)) AS reviews,
      (SELECT COUNT(*) FROM discovery_comments c JOIN discoveries d ON d.id=c.discovery_id WHERE d.creator_id=? AND c.status='published' AND c.created_at>=datetime('now',?)) AS comments,
      (SELECT COUNT(*) FROM creator_follows f WHERE f.creator_profile_id=? AND f.created_at>=datetime('now',?)) AS new_followers`)
      .bind(creatorId,lookback,creatorId,lookback,creatorId,lookback,creatorId,lookback,creatorId,lookback).first()
  ]);
  const totals=Object.fromEntries(resultRows(metrics).map(row=>[row.event_type,Number(row.total||0)]));
  const profileTotals=Object.fromEntries(resultRows(profileMetrics).map(row=>[row.event_type,Number(row.total||0)]));
  return {
    days,
    stats:{
      profile_views:profileTotals.view||0,
      profile_unique_visitors:Number(profileUniques?.total||0),
      views:totals.view||0,
      unique_visitors:Number(uniques?.total||0),
      outbound_clicks:totals.outbound_click||0,
      shares:totals.share||0,
      installs:totals.install||0,
      downloads:totals.download||0,
      favorites:Number(community?.favorites||0),
      likes:Number(community?.likes||0),
      reviews:Number(community?.reviews||0),
      comments:Number(community?.comments||0),
      new_followers:Number(community?.new_followers||0)
    },
    top_discoveries:resultRows(top)
  };
}

async function handleCreatorRoutes(request,env,url,db,path) {
  const user = await requireDiscoverUser(request,env);
  if (request.method === "GET" && path === "/me") {
    const profile = await getCurrentProfile(db,user.id);
    return response({account:{id:user.id,email:user.email,email_verified:Boolean(user.email_verified),display_name:user.display_name},creator_profile:profile});
  }
  if(request.method==="POST"&&path==="/me/push/register"){
    const body=await readJson(request);
    const installationId=String(body.installation_id||"").trim();
    if(!/^[A-Za-z0-9_-]{10,128}$/.test(installationId))fail(422,"invalid_push_installation_id");
    const userAgent=cleanText(String(body.user_agent||""),300);
    await db.prepare(`INSERT INTO discover_push_subscriptions(id,user_id,installation_id,user_agent,created_at,updated_at)
      VALUES (?,?,?,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
      ON CONFLICT(installation_id) DO UPDATE SET user_id=excluded.user_id,user_agent=excluded.user_agent,updated_at=CURRENT_TIMESTAMP`)
      .bind(crypto.randomUUID(),user.id,installationId,userAgent).run();
    return response({registered:true});
  }
  if(request.method==="DELETE"&&path==="/me/push/register"){
    const body=await readJson(request);
    const installationId=String(body.installation_id||"").trim();
    if(!installationId)fail(422,"invalid_push_installation_id");
    await db.prepare("DELETE FROM discover_push_subscriptions WHERE installation_id=? AND user_id=?").bind(installationId,user.id).run();
    return response({registered:false});
  }
  if(request.method==="GET"&&path==="/me/summary"){
    const [favorites,follows,comments,reviews,likes,creator]=await Promise.all([
      db.prepare("SELECT COUNT(*) AS total FROM discovery_favorites WHERE user_id=?").bind(user.id).first(),
      db.prepare("SELECT COUNT(*) AS total FROM creator_follows WHERE follower_user_id=?").bind(user.id).first(),
      db.prepare("SELECT COUNT(*) AS total FROM discovery_comments WHERE user_id=? AND status='published'").bind(user.id).first(),
      db.prepare("SELECT COUNT(*) AS total FROM discovery_reviews WHERE user_id=? AND status='published'").bind(user.id).first(),
      db.prepare("SELECT COUNT(*) AS total FROM discovery_likes WHERE user_id=?").bind(user.id).first(),
      db.prepare("SELECT id,handle,public_name FROM creator_profiles WHERE user_id=? LIMIT 1").bind(user.id).first()
    ]);
    return response({summary:{
      saved:Number(favorites?.total||0),following:Number(follows?.total||0),
      comments:Number(comments?.total||0),reviews:Number(reviews?.total||0),
      likes:Number(likes?.total||0),has_creator_profile:Boolean(creator),
      creator_handle:creator?.handle||null
    }});
  }
  if(request.method==="POST"&&path==="/me/recommendation-feedback"){
    const body=await readJson(request);
    const action=String(body.action||"");
    const row=await db.prepare("SELECT preferences_json FROM discover_users WHERE id=? LIMIT 1").bind(user.id).first();
    const preferences=parseJson(row?.preferences_json,{});
    if(action==="reset"){
      preferences.not_interested_slugs=[];
    }else if(action==="not_interested"){
      const slug=String(body.slug||"").trim().toLowerCase();
      if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))fail(422,"invalid_recommendation_slug");
      const published=await db.prepare("SELECT 1 FROM discoveries WHERE slug=? AND status='published' AND visibility='public' LIMIT 1").bind(slug).first();
      if(!published)fail(404,"discovery_not_found");
      const slugs=Array.isArray(preferences.not_interested_slugs)?preferences.not_interested_slugs:[];
      preferences.not_interested_slugs=[...new Set([...slugs.filter(value=>typeof value==="string"),slug])].slice(-100);
    }else fail(422,"invalid_recommendation_feedback");
    await db.prepare("UPDATE discover_users SET preferences_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(JSON.stringify(preferences),user.id).run();
    return response({preferences});
  }
  if(request.method==="GET"&&path==="/me/preferences") {
    const row=await db.prepare("SELECT preferences_json,preferences_completed_at FROM discover_users WHERE id=? LIMIT 1").bind(user.id).first();
    return response({preferences:parseJson(row?.preferences_json,{}),completed:Boolean(row?.preferences_completed_at)});
  }
  if(request.method==="PUT"&&path==="/me/preferences") {
    const body=await readJson(request);
    if(!Array.isArray(body.interests)||body.interests.length<1||body.interests.length>12)fail(422,"invalid_interest_selection");
    const interests=[...new Set(body.interests.map(value=>String(value||"").trim()).filter(Boolean))];
    const categoryIds=interests.filter(value=>!ITEM_TYPES.has(value));
    if(categoryIds.length) {
      const rows=await db.prepare("SELECT id FROM discover_categories WHERE is_active=1 AND id IN ("+categoryIds.map(()=>"?").join(",")+")").bind(...categoryIds).all();
      if(resultRows(rows).length!==categoryIds.length)fail(422,"invalid_interest_selection");
    }
    const valid=interests.every(value=>ITEM_TYPES.has(value)||categoryIds.includes(value));
    if(!valid)fail(422,"invalid_interest_selection");
    const previous=await db.prepare("SELECT preferences_json FROM discover_users WHERE id=? LIMIT 1").bind(user.id).first();
    const preferences={...parseJson(previous?.preferences_json,{}),interests};
    await db.prepare("UPDATE discover_users SET preferences_json=?,preferences_completed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .bind(JSON.stringify(preferences),user.id).run();
    return response({preferences,completed:true});
  }
  if (request.method === "GET" && path === "/me/favorites") {
    const result = await db.prepare(publicDiscoverySelect() + ` AND EXISTS (
      SELECT 1 FROM discovery_favorites fav
      WHERE fav.discovery_id=d.id AND fav.user_id=?
    ) ORDER BY d.published_at DESC LIMIT 100`).bind(user.id).all();
    return response({items:resultRows(result).map(item=>({...item,is_favorited:true}))});
  }
  if (request.method === "GET" && path === "/me/creator-profile") {
    const profile = await getCurrentProfile(db,user.id);
    return profile ? response({creator_profile:profile}) : response({error:"creator_profile_not_found"},404);
  }
  if (request.method === "POST" && path === "/me/creator-profile") {
    return response({creator_profile:await createCreatorProfile(db,user,await readJson(request))},201);
  }
  if (request.method === "PATCH" && path === "/me/creator-profile") {
    return response({creator_profile:await updateCreatorProfile(db,user,await readJson(request))});
  }
  if(request.method==="PATCH"&&path==="/me/creator-profile/analytics") {
    const creator=await ensureCreator(db,user.id);
    const body=await readJson(request);
    const measurementId=String(body.measurement_id||"").trim().toUpperCase();
    if(measurementId&&!/^G-[A-Z0-9]{6,20}$/.test(measurementId))fail(422,"invalid_google_analytics_id");
    await db.prepare("UPDATE creator_profiles SET google_analytics_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?")
      .bind(measurementId,creator.id,user.id).run();
    return response({updated:true,measurement_id:measurementId});
  }
  if(request.method==="GET"&&path==="/me/creator-analytics") {
    const creator=await ensureCreator(db,user.id);
    const days=Math.max(7,Math.min(90,Number(url.searchParams.get("days")||30)));
    return response({analytics:await getCreatorAnalytics(db,creator.id,days)});
  }
  if (request.method === "GET" && path === "/me/discoveries") {
    const creator = await ensureCreator(db,user.id);
    const result = await db.prepare(`SELECT d.id,d.slug,d.item_type,d.title,d.tagline,d.short_description,d.status,d.details_json,
      d.submitted_at,d.published_at,d.created_at,d.updated_at,
      (SELECT m.asset_url FROM discovery_media m WHERE m.owner_type='discovery' AND m.owner_id=d.id
        AND m.media_role IN ('cover','logo') AND m.moderation_status='approved'
        ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1) AS cover_url,
      (SELECT COUNT(*) FROM discovery_favorites f WHERE f.discovery_id=d.id) AS favorites_count,
      (SELECT e.status FROM discovery_edit_submissions e WHERE e.discovery_id=d.id
        AND e.status IN ('draft','pending_review','changes_requested') ORDER BY e.created_at DESC LIMIT 1) AS pending_edit_status
      FROM discoveries d WHERE d.creator_id=? AND d.status<>'removed' ORDER BY d.updated_at DESC LIMIT 100`)
      .bind(creator.id).all();
    const discoveries=resultRows(result).map(row=>{
      const {details_json,...discovery}=row;
      return {...discovery,details:parseJson(details_json,{})||{}};
    });
    return response({discoveries});
  }
  const analyticsMatch=path.match(/^\/me\/discoveries\/([a-f0-9-]+)\/analytics$/i);
  if(request.method==="PATCH"&&analyticsMatch){
    const creator=await ensureCreator(db,user.id);
    const id=analyticsMatch[1];
    const body=await readJson(request);
    const measurementId=String(body.measurement_id||"").trim().toUpperCase();
    if(measurementId&&!/^G-[A-Z0-9]{6,20}$/.test(measurementId))fail(422,"invalid_google_analytics_id");
    const current=await db.prepare("SELECT details_json FROM discoveries WHERE id=? AND creator_id=? AND status<>'removed' LIMIT 1")
      .bind(id,creator.id).first();
    if(!current)fail(404,"discovery_not_found");
    const details=parseJson(current.details_json,{})||{};
    if(measurementId)details.google_analytics_id=measurementId;
    else delete details.google_analytics_id;
    const statements=[
      db.prepare("UPDATE discoveries SET details_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND creator_id=?")
        .bind(JSON.stringify(details),id,creator.id)
    ];
    const edits=await db.prepare("SELECT id,snapshot_json FROM discovery_edit_submissions WHERE discovery_id=? AND status IN ('draft','pending_review','changes_requested')")
      .bind(id).all();
    for(const edit of resultRows(edits)){
      const snapshot=parseJson(edit.snapshot_json,{});
      snapshot.fields=snapshot.fields||{};
      snapshot.fields.details=snapshot.fields.details&&typeof snapshot.fields.details==="object"?snapshot.fields.details:{};
      if(measurementId)snapshot.fields.details.google_analytics_id=measurementId;
      else delete snapshot.fields.details.google_analytics_id;
      statements.push(db.prepare("UPDATE discovery_edit_submissions SET snapshot_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(JSON.stringify(snapshot),edit.id));
    }
    await db.batch(statements);
    return response({updated:true,measurement_id:measurementId});
  }
  if (request.method === "POST" && path === "/me/discoveries") {
    return response({discovery:await createDiscoveryDraft(db,user,await readJson(request))},201);
  }

  const itemMatch = path.match(/^\/me\/discoveries\/([a-f0-9-]+)$/i);
  if (request.method === "GET" && itemMatch) {
    const discovery=await getOwnedDiscovery(db,user,itemMatch[1]);
    return discovery ? response({discovery}) : response({error:"discovery_not_found"},404);
  }
  if (request.method === "PATCH" && itemMatch) {
    return response({discovery:await updateDiscoveryDraft(db,user,itemMatch[1],await readJson(request))});
  }
  const permanentDeleteMatch=path.match(/^\/me\/discoveries\/([a-f0-9-]+)\/permanent$/i);
  if(request.method==="DELETE"&&permanentDeleteMatch) {
    const creator=await ensureCreator(db,user.id);
    const owned=await db.prepare("SELECT id FROM discoveries WHERE id=? AND creator_id=? LIMIT 1").bind(permanentDeleteMatch[1],creator.id).first();
    if(!owned)fail(404,"discovery_not_found");
    return response({deletion:await deleteDiscoveryPermanently(db,env,user,permanentDeleteMatch[1])});
  }
  const submitEditMatch = path.match(/^\/me\/discoveries\/([a-f0-9-]+)\/submit-edit$/i);
  if(request.method==="POST"&&submitEditMatch) {
    return response({submission:await submitPublishedEdit(db,env,request,user,submitEditMatch[1],await readJson(request))});
  }
  const submitMatch = path.match(/^\/me\/discoveries\/([a-f0-9-]+)\/submit$/i);
  if (request.method === "POST" && submitMatch) {
    return response({submission:await submitDiscovery(db,env,request,user,submitMatch[1],await readJson(request))});
  }
  return null;
}

function adminHas(membership,permission) {
  const role=membership.role;
  if(role==="owner"||role==="administrator")return true;
  const map={
    read:["editor","moderator","analyst"],
    notifications:[],
    content:["editor"],
    categories:["editor"],
    featured:["editor"],
    seo:["editor"],
    moderation:["moderator"],
    reports:["moderator"],
    rights:["moderator"],
    users:[],
    settings:[],
    roles:[],
    analytics:["analyst","editor","moderator"],
    audit:["analyst","editor","moderator"]
  };
  return (map[permission]||[]).includes(role);
}
function requirePermission(membership,permission) {
  if(!adminHas(membership,permission))fail(403,"permission_denied",{permission});
}
async function auditAdmin(db,user,action,targetType,targetId,metadata={}) {
  await db.prepare(`INSERT INTO admin_audit_log
    (id,actor_user_id,action,target_type,target_id,outcome,metadata_json)
    VALUES (?,?,?,?,?,'success',?)`)
    .bind(crypto.randomUUID(),user.id,action,targetType,targetId||null,JSON.stringify(metadata)).run();
}
function validCategorySlug(value) {
  const slug=String(value||"").trim().toLowerCase();
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>80)return null;
  return slug;
}
async function adminCategories(db) {
  const result=await db.prepare(`SELECT c.id,c.parent_id,c.slug,c.name_en,c.name_pt,
    c.description_en,c.description_pt,c.icon,c.sort_order,c.is_active,
    (SELECT COUNT(*) FROM discovery_categories dc WHERE dc.category_id=c.id) AS discovery_count
    FROM discover_categories c ORDER BY c.sort_order,c.name_en`).all();
  return resultRows(result);
}
async function createAdminCategory(db,user,body) {
  const slug=validCategorySlug(body.slug||slugify(body.name_en));
  const nameEn=cleanText(body.name_en,80,true),namePt=cleanText(body.name_pt,80,true);
  const parentId=body.parent_id?String(body.parent_id):null;
  if(!slug)fail(422,"invalid_category_slug");
  if(parentId&&!await db.prepare("SELECT id FROM discover_categories WHERE id=?").bind(parentId).first())fail(422,"parent_category_not_found");
  const id=crypto.randomUUID();
  try{
    await db.prepare(`INSERT INTO discover_categories
      (id,parent_id,slug,name_en,name_pt,description_en,description_pt,icon,sort_order,is_active)
      VALUES (?,?,?,?,?,?,?,?,?,1)`)
      .bind(id,parentId,slug,nameEn,namePt,cleanText(body.description_en||"",500),cleanText(body.description_pt||"",500),
        cleanText(body.icon||"",40),Number.isInteger(body.sort_order)?body.sort_order:0).run();
  }catch{fail(409,"category_slug_already_exists");}
  await auditAdmin(db,user,"discover.category.create","category",id,{slug});
  return db.prepare("SELECT * FROM discover_categories WHERE id=?").bind(id).first();
}
async function updateAdminCategory(db,user,id,body) {
  const current=await db.prepare("SELECT * FROM discover_categories WHERE id=?").bind(id).first();
  if(!current)fail(404,"category_not_found");
  const slug=body.slug===undefined?current.slug:validCategorySlug(body.slug);
  if(!slug)fail(422,"invalid_category_slug");
  const nameEn=body.name_en===undefined?current.name_en:cleanText(body.name_en,80,true);
  const namePt=body.name_pt===undefined?current.name_pt:cleanText(body.name_pt,80,true);
  const descriptionEn=body.description_en===undefined?current.description_en:cleanText(body.description_en,500);
  const descriptionPt=body.description_pt===undefined?current.description_pt:cleanText(body.description_pt,500);
  const icon=body.icon===undefined?current.icon:cleanText(body.icon,40);
  const active=body.is_active===undefined?current.is_active:(body.is_active?1:0);
  const order=body.sort_order===undefined?current.sort_order:Number(body.sort_order);
  try{
    await db.prepare(`UPDATE discover_categories SET slug=?,name_en=?,name_pt=?,description_en=?,description_pt=?,
      icon=?,sort_order=?,is_active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .bind(slug,nameEn,namePt,descriptionEn,descriptionPt,icon,order,active,id).run();
  }catch{fail(409,"category_slug_already_exists");}
  await auditAdmin(db,user,"discover.category.update","category",id,{slug,is_active:active});
  return db.prepare("SELECT * FROM discover_categories WHERE id=?").bind(id).first();
}
async function listAdminCreators(db,url) {
  const query=(url.searchParams.get("q")||"").trim().slice(0,100);
  const status=url.searchParams.get("verification")||"";
  let sql=`SELECT cp.id,cp.handle,cp.public_name,cp.account_kind,cp.headline,cp.country_code,
    cp.visibility,cp.verification_status,cp.created_at,du.email,
    (SELECT COUNT(*) FROM discoveries d WHERE d.creator_id=cp.id) AS discovery_count
    FROM creator_profiles cp JOIN discover_users du ON du.id=cp.user_id WHERE 1=1`;
  const params=[];
  if(query){const pattern="%"+query+"%";sql+=" AND (cp.public_name LIKE ? OR cp.handle LIKE ? OR du.email LIKE ?)";params.push(pattern,pattern,pattern);}
  if(status){if(!["unverified","pending","verified","rejected"].includes(status))fail(400,"invalid_verification_filter");sql+=" AND cp.verification_status=?";params.push(status);}
  sql+=" ORDER BY cp.created_at DESC LIMIT 100";
  return resultRows(await db.prepare(sql).bind(...params).all());
}
async function setCreatorVerification(db,user,id,body) {
  const status=body.status;
  if(!["unverified","pending","verified","rejected"].includes(status))fail(422,"invalid_verification_status");
  const current=await db.prepare("SELECT id FROM creator_profiles WHERE id=?").bind(id).first();
  if(!current)fail(404,"creator_not_found");
  await db.prepare("UPDATE creator_profiles SET verification_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,id).run();
  await auditAdmin(db,user,"discover.creator.verification","creator_profile",id,{status});
  return {id,status};
}
async function listAdminUsers(db,url) {
  const query=(url.searchParams.get("q")||"").trim().slice(0,100);
  const status=url.searchParams.get("status")||"";
  let sql=`SELECT du.id,du.email,du.email_verified,du.display_name,du.preferred_language,
    du.account_status,du.created_at,du.last_login_at,
    cp.handle AS creator_handle,cp.public_name AS creator_name,
    am.role AS admin_role,am.is_active AS admin_active
    FROM discover_users du LEFT JOIN creator_profiles cp ON cp.user_id=du.id
    LEFT JOIN admin_memberships am ON am.user_id=du.id WHERE 1=1`;
  const params=[];
  if(query){const p="%"+query+"%";sql+=" AND (du.email LIKE ? OR du.display_name LIKE ? OR cp.handle LIKE ?)";params.push(p,p,p);}
  if(status){if(!["active","suspended","deleted"].includes(status))fail(400,"invalid_user_status_filter");sql+=" AND du.account_status=?";params.push(status);}
  sql+=" ORDER BY du.created_at DESC LIMIT 100";
  return resultRows(await db.prepare(sql).bind(...params).all());
}
async function setUserStatus(db,user,id,body) {
  const status=body.status;
  if(!["active","suspended","deleted"].includes(status))fail(422,"invalid_user_status");
  if(id===user.id&&status!=="active")fail(409,"cannot_suspend_current_admin");
  const existing=await db.prepare("SELECT id,account_status FROM discover_users WHERE id=?").bind(id).first();
  if(!existing)fail(404,"user_not_found");
  await db.prepare("UPDATE discover_users SET account_status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(status,id).run();
  await auditAdmin(db,user,"discover.user.status","user",id,{from:existing.account_status,to:status});
  return {id,status};
}
async function listReports(db,url) {
  const status=url.searchParams.get("status")||"open";
  if(!["open","in_review","resolved","dismissed","all"].includes(status))fail(400,"invalid_report_status");
  let sql=`SELECT r.*,du.email AS reporter_email FROM content_reports r
    LEFT JOIN discover_users du ON du.id=r.reporter_user_id`;
  const params=[];
  if(status!=="all"){sql+=" WHERE r.status=?";params.push(status);}
  sql+=" ORDER BY r.created_at DESC LIMIT 100";
  return resultRows(await db.prepare(sql).bind(...params).all());
}
async function updateReport(db,user,id,body) {
  const status=body.status;
  if(!["open","in_review","resolved","dismissed"].includes(status))fail(422,"invalid_report_status");
  const note=cleanText(body.resolution_note||"",1500);
  const result=await db.prepare(`UPDATE content_reports SET status=?,assigned_to=?,
    resolution_note=?,resolved_at=CASE WHEN ? IN ('resolved','dismissed') THEN CURRENT_TIMESTAMP ELSE NULL END
    WHERE id=?`).bind(status,user.id,note,status,id).run();
  if(!result.meta?.changes)fail(404,"report_not_found");
  await auditAdmin(db,user,"discover.report.update","content_report",id,{status});
  return {id,status};
}
async function listRightsRequests(db,url) {
  const status=url.searchParams.get("status")||"received";
  if(!["received","reviewing","more_information","action_taken","rejected","closed","all"].includes(status))fail(400,"invalid_rights_status");
  let sql="SELECT * FROM rights_requests",params=[];
  if(status!=="all"){sql+=" WHERE status=?";params.push(status);}
  sql+=" ORDER BY created_at DESC LIMIT 100";
  return resultRows(await db.prepare(sql).bind(...params).all());
}
async function updateRightsRequest(db,user,id,body) {
  const status=body.status;
  if(!["received","reviewing","more_information","action_taken","rejected","closed"].includes(status))fail(422,"invalid_rights_status");
  const note=cleanText(body.resolution_note||"",2000);
  const result=await db.prepare(`UPDATE rights_requests SET status=?,assigned_to=?,
    resolution_note=?,updated_at=CURRENT_TIMESTAMP,
    resolved_at=CASE WHEN ? IN ('action_taken','rejected','closed') THEN CURRENT_TIMESTAMP ELSE NULL END
    WHERE id=?`).bind(status,user.id,note,status,id).run();
  if(!result.meta?.changes)fail(404,"rights_request_not_found");
  await auditAdmin(db,user,"discover.rights.update","rights_request",id,{status});
  return {id,status};
}
async function listAdminProducts(db,url) {
  const query=String(url.searchParams.get("q")||"").trim().slice(0,100);
  const status=String(url.searchParams.get("status")||"all").trim().toLowerCase();
  const allowedStatuses=new Set(["all","published","hidden","featured","unfeatured"]);
  if(!allowedStatuses.has(status))fail(400,"invalid_product_status");
  const page=Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
  const limit=Math.max(1,Math.min(100,Number(url.searchParams.get("limit")||50)));
  const where=["1=1"],params=[];
  if(status==="published"||status==="hidden"){where.push("s.status=?");params.push(status);}
  if(status==="featured"){where.push("s.status='published'","s.is_featured=1");}
  if(status==="unfeatured"){where.push("s.status='published'","s.is_featured=0");}
  if(query){
    const pattern="%"+query+"%";
    where.push("(s.website_name LIKE ? OR s.website_url LIKE ? OR s.short_description LIKE ? OR s.description LIKE ? OR s.category_slug LIKE ? OR s.tags_json LIKE ?)");
    params.push(pattern,pattern,pattern,pattern,pattern,pattern);
  }
  const filter=where.join(" AND ");
  const [count,items]=await Promise.all([
    db.prepare("SELECT COUNT(*) AS total FROM directory_sites s WHERE "+filter).bind(...params).first(),
    db.prepare("SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug,s.description,"+
      "s.tagline,s.short_description,s.favicon_url,s.image_url,s.language_code,s.status,"+
      "s.published_at,s.updated_at,s.is_featured,s.featured_order,s.featured_badge,"+
      "s.source_submission_id,s.source_discovery_id "+
      "FROM directory_sites s WHERE "+filter+
      " ORDER BY CASE WHEN s.status='published' AND s.is_featured=1 THEN 0 ELSE 1 END,"+
      "CASE WHEN s.is_featured=1 THEN s.featured_order ELSE 999999 END,"+
      "s.published_at DESC,s.website_name COLLATE NOCASE ASC LIMIT ? OFFSET ?")
      .bind(...params,limit,(page-1)*limit).all()
  ]);
  const total=Number(count?.total||0);
  const rows=resultRows(items);
  return {items:rows,total,page,limit,has_more:page*limit<total};
}

async function setAdminProductFeatured(db,user,id,body) {
  const item=await db.prepare("SELECT id,website_name,status FROM directory_sites WHERE id=? LIMIT 1").bind(id).first();
  if(!item)fail(404,"product_not_found");
  const featured=body.is_featured===true;
  if(featured&&item.status!=="published")fail(409,"only_published_products_can_be_featured");
  const badge=String(body.featured_badge||"").trim().toLowerCase();
  const allowedBadges=new Set(["","editor_pick","quick","blue","gold","diamond"]);
  if(!allowedBadges.has(badge))fail(422,"invalid_featured_badge");
  const requestedOrder=body.featured_order===undefined||body.featured_order===""?100:Number(body.featured_order);
  if(featured&&(!Number.isInteger(requestedOrder)||requestedOrder<1||requestedOrder>9999))fail(422,"invalid_featured_order");
  const featuredOrder=featured?requestedOrder:0;
  const featuredBadge=featured?badge:"";
  await db.prepare("UPDATE directory_sites SET is_featured=?,featured_order=?,featured_badge=?,"+
    "updated_at=CURRENT_TIMESTAMP WHERE id=?")
    .bind(featured?1:0,featuredOrder,featuredBadge,id).run();
  await auditAdmin(db,user,"discover.product.feature","directory_site",id,{
    website_name:item.website_name,is_featured:featured,featured_order:featuredOrder,featured_badge:featuredBadge
  });
  return {id,is_featured:featured,featured_order:featuredOrder,featured_badge:featuredBadge};
}

async function listAdminDiscoveries(db,url) {
  const status=url.searchParams.get("status")||"all";
  const query=(url.searchParams.get("q")||"").trim().slice(0,100);
  const page=Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
  const limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")||20)));
  if(status!=="all"&&!["draft","pending_review","changes_requested","approved","published","rejected","archived","removed"].includes(status))fail(400,"invalid_discovery_status");
  let sql=`SELECT d.id,d.slug,d.item_type,d.title,d.tagline,d.short_description,d.status,d.visibility,
    d.is_featured,d.featured_rank,d.created_at,d.updated_at,d.published_at,
    cp.handle AS creator_handle,cp.public_name AS creator_name
    FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id WHERE 1=1`;
  const params=[];
  if(status!=="all"){sql+=" AND d.status=?";params.push(status);}
  if(query){const p="%"+query+"%";sql+=" AND (d.title LIKE ? OR d.short_description LIKE ? OR cp.public_name LIKE ?)";params.push(p,p,p);}
  sql+=" ORDER BY d.updated_at DESC LIMIT ? OFFSET ?";
  params.push(limit,(page-1)*limit);
  return {items:resultRows(await db.prepare(sql).bind(...params).all()),page,limit};
}

async function getAdminDiscovery(db,id) {
  const item=await db.prepare(`SELECT d.*,cp.handle AS creator_handle,cp.public_name AS creator_name,cp.avatar_url AS creator_avatar,
    cp.user_id AS creator_user_id,du.email AS creator_email
    FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
    JOIN discover_users du ON du.id=cp.user_id WHERE d.id=? LIMIT 1`).bind(id).first();
  if(!item)return null;
  const [categories,tags,media,links,history,editResult]=await Promise.all([
    db.prepare("SELECT c.id,c.slug,c.name_en,c.name_pt,dc.is_primary FROM discovery_categories dc JOIN discover_categories c ON c.id=dc.category_id WHERE dc.discovery_id=? ORDER BY dc.is_primary DESC").bind(id).all(),
    db.prepare("SELECT t.slug,t.name_en,t.name_pt FROM discovery_tags dt JOIN discover_tags t ON t.id=dt.tag_id WHERE dt.discovery_id=?").bind(id).all(),
    db.prepare("SELECT id,media_role,source_type,asset_url,storage_file_id,mime_type,byte_size,alt_text,moderation_status,position FROM discovery_media WHERE owner_type='discovery' AND owner_id=? ORDER BY position").bind(id).all(),
    db.prepare("SELECT link_type,label,url,position FROM discovery_links WHERE discovery_id=? ORDER BY position").bind(id).all(),
    db.prepare("SELECT decision,from_status,to_status,creator_message,internal_note,created_at FROM moderation_events WHERE discovery_id=? ORDER BY created_at DESC").bind(id).all(),
    db.prepare("SELECT id,status,snapshot_json,creator_message,submitted_at,rights_confirmed_at,rights_declaration_version FROM discovery_edit_submissions WHERE discovery_id=? AND status='pending_review' LIMIT 1").bind(id).all()
  ]);
  const edit=resultRows(editResult)[0]||null;
  return {...item,details:parseJson(item.details_json,{}),categories:resultRows(categories),tags:resultRows(tags),media:resultRows(media),links:resultRows(links),
    moderation_history:resultRows(history),pending_edit:edit?{id:edit.id,status:edit.status,creator_message:edit.creator_message,submitted_at:edit.submitted_at,
      rights_confirmed_at:edit.rights_confirmed_at,rights_declaration_version:edit.rights_declaration_version,snapshot:parseJson(edit.snapshot_json,{})}:null};
}
async function deleteDiscoveryPermanently(db,env,user,id) {
  const item=await db.prepare("SELECT id,slug,title,creator_id FROM discoveries WHERE id=? LIMIT 1").bind(id).first();
  if(!item)fail(404,"discovery_not_found");
  const [mediaResult,revisionResult,editResult]=await Promise.all([
    db.prepare("SELECT storage_file_id,source_type,asset_url FROM discovery_media WHERE owner_type='discovery' AND owner_id=?").bind(id).all(),
    db.prepare("SELECT snapshot_json FROM discovery_revisions WHERE discovery_id=?").bind(id).all(),
    db.prepare("SELECT snapshot_json FROM discovery_edit_submissions WHERE discovery_id=?").bind(id).all()
  ]);
  const assets=new Map();
  for(const media of resultRows(mediaResult)) {
    if(media.source_type==="imagekit"&&media.storage_file_id)assets.set(String(media.storage_file_id),String(media.asset_url||""));
  }
  const collectSnapshot=value=>{
    const snapshot=parseJson(value,{});
    for(const media of Array.isArray(snapshot.media)?snapshot.media:[]) {
      const fileId=media.file_id||media.storage_file_id;
      if(fileId)assets.set(String(fileId),String(media.url||media.asset_url||""));
    }
  };
  for(const row of resultRows(revisionResult))collectSnapshot(row.snapshot_json);
  for(const row of resultRows(editResult))collectSnapshot(row.snapshot_json);

  // Remove the discovery from the product immediately. ImageKit cleanup is queued
  // separately so a temporary CDN/API failure can never block a creator deletion.
  const statements=[
    ...Array.from(assets.entries()).map(([fileId,assetUrl])=>
      db.prepare(`INSERT INTO discover_imagekit_cleanup_queue(file_id,asset_url)
        VALUES (?,?) ON CONFLICT(file_id) DO UPDATE SET
        asset_url=CASE WHEN excluded.asset_url<>'' THEN excluded.asset_url ELSE discover_imagekit_cleanup_queue.asset_url END`)
        .bind(fileId,assetUrl)),
    db.prepare("DELETE FROM content_reports WHERE target_type='discovery' AND target_id=?").bind(id),
    db.prepare("DELETE FROM rights_requests WHERE target_discovery_id=?").bind(id),
    db.prepare("DELETE FROM creator_notifications WHERE related_type='discovery' AND related_id=?").bind(id),
    db.prepare("DELETE FROM discovery_comments WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_edit_submissions WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_reviews WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_revisions WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM moderation_events WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_favorites WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_daily_metrics WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_links WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_media WHERE owner_type='discovery' AND owner_id=?").bind(id),
    db.prepare("DELETE FROM discovery_categories WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM discovery_tags WHERE discovery_id=?").bind(id),
    db.prepare("DELETE FROM admin_audit_log WHERE target_type='discovery' AND target_id=?").bind(id),
    db.prepare("DELETE FROM directory_sites WHERE source_discovery_id=?").bind(id),
    db.prepare("DELETE FROM discoveries WHERE id=?").bind(id),
    db.prepare(`INSERT INTO admin_audit_log(id,actor_user_id,action,target_type,target_id,outcome,metadata_json)
      VALUES (?,?,?,'system',NULL,'success',?)`).bind(crypto.randomUUID(),user.id,"discover.discovery.permanently_delete",
        JSON.stringify({imageKitCleanupQueued:assets.size}))
  ];
  await db.batch(statements);
  return {id,slug:item.slug,deleted:true,imageKitCleanupQueued:assets.size};
}
async function editAdminDiscovery(db,user,id,body) {
  const item=await db.prepare("SELECT * FROM discoveries WHERE id=?").bind(id).first();
  if(!item)fail(404,"discovery_not_found");
  if(item.status==="published")fail(409,"published_discovery_edits_require_review");
  await db.prepare(`INSERT OR IGNORE INTO discovery_revisions(id,discovery_id,revision_number,snapshot_json,created_by)
    VALUES (?,?,?,?,?)`)
    .bind(crypto.randomUUID(),id,Date.now(),JSON.stringify(item),user.id).run();
  const title=body.title===undefined?item.title:cleanText(body.title,80,true);
  const tagline=body.tagline===undefined?item.tagline:cleanText(body.tagline,100,true);
  const shortDescription=body.short_description===undefined?item.short_description:cleanText(body.short_description,280,true);
  const description=body.description_markdown===undefined?item.description_markdown:cleanText(body.description_markdown,8000);
  const primaryUrl=body.primary_url===undefined?item.primary_url:isHttpsUrl(body.primary_url,{optional:true});
  if(primaryUrl===false)fail(422,"invalid_primary_url");
  const seoTitle=body.seo_title===undefined?item.seo_title:cleanText(body.seo_title,90);
  const seoDescription=body.seo_description===undefined?item.seo_description:cleanText(body.seo_description,200);
  const currentDetails=parseJson(item.details_json,{});
  const slug=await resolveDiscoverySlug(db,currentDetails,title,id);
  retainDiscoverySlugAlias(currentDetails,item.slug,slug);
  await db.prepare(`UPDATE discoveries SET slug=?,title=?,tagline=?,short_description=?,description_markdown=?,
    primary_url=?,details_json=?,seo_title=?,seo_description=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .bind(slug,title,tagline,shortDescription,description,primaryUrl,JSON.stringify(currentDetails),seoTitle,seoDescription,id).run();
  await auditAdmin(db,user,"discover.discovery.edit","discovery",id,{fields:Object.keys(body)});
  return {id,slug,title,tagline,status:item.status};
}
async function setFeatured(db,user,id,body) {
  const featured=body.is_featured===true;
  const item=await db.prepare("SELECT id,status FROM discoveries WHERE id=?").bind(id).first();
  if(!item)fail(404,"discovery_not_found");
  if(featured&&item.status!=="published")fail(409,"only_published_discoveries_can_be_featured");
  const requestedRank=body.featured_rank===undefined?100:Number(body.featured_rank);
  if(featured&&(!Number.isInteger(requestedRank)||requestedRank<1||requestedRank>9999))fail(422,"invalid_featured_rank");
  const rank=featured?requestedRank:null;
  await db.prepare("UPDATE discoveries SET is_featured=?,featured_rank=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
    .bind(featured?1:0,rank,id).run();
  await auditAdmin(db,user,"discover.discovery.feature","discovery",id,{is_featured:featured,featured_rank:rank});
  return {id,is_featured:featured,featured_rank:rank};
}
async function getSettings(db) {
  const rows=resultRows(await db.prepare("SELECT setting_key,value_json,updated_at FROM discover_settings ORDER BY setting_key").all());
  return rows.map(row=>({key:row.setting_key,value:parseJson(row.value_json,{}),updated_at:row.updated_at}));
}
async function updateSetting(db,user,key,value) {
  const allowed=new Set(["site.identity","site.languages","site.seo","site.indexing","site.submissions","media.policy"]);
  if(!allowed.has(key))fail(422,"setting_not_editable");
  if(value===undefined)fail(422,"setting_value_required");
  const serialized=JSON.stringify(value);
  if(serialized.length>12000)fail(413,"setting_value_too_large");
  await db.prepare(`INSERT INTO discover_settings(setting_key,value_json,updated_by,updated_at)
    VALUES (?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(setting_key) DO UPDATE SET value_json=excluded.value_json,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP`)
    .bind(key,serialized,user.id).run();
  await auditAdmin(db,user,"discover.setting.update","setting",key,{});
  return {key,value};
}
async function getAdminAnalytics(db) {
  const [totals,statuses,daily,categories,topDiscoveries,topCreators]=await Promise.all([
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM discover_users) AS users,
      (SELECT COUNT(*) FROM creator_profiles) AS creators,
      (SELECT COUNT(*) FROM discoveries) AS discoveries,
      (SELECT COUNT(*) FROM discoveries WHERE status='published' AND visibility='public') AS published,
      (SELECT COUNT(*) FROM discoveries WHERE status='pending_review') AS pending,
      (SELECT COUNT(*) FROM discoveries WHERE status='draft') AS drafts,
      (SELECT COUNT(*) FROM content_reports WHERE status IN ('open','in_review')) AS open_reports,
      (SELECT COUNT(*) FROM rights_requests WHERE status IN ('received','reviewing','more_information')) AS open_rights,
      (SELECT COUNT(*) FROM discovery_favorites) AS favorites,
      (SELECT COUNT(*) FROM discovery_likes) AS likes,
      (SELECT COUNT(*) FROM discovery_comments WHERE status='published') AS comments,
      (SELECT COUNT(*) FROM discovery_reviews WHERE status='published') AS reviews,
      (SELECT COUNT(*) FROM creator_follows) AS follows,
      (SELECT COUNT(*) FROM creator_notifications) AS notifications
    `).first(),
    db.prepare("SELECT status,COUNT(*) AS total FROM discoveries GROUP BY status ORDER BY total DESC").all(),
    Promise.resolve({results:[]}),
    db.prepare(`SELECT c.id,c.slug,c.name_en,c.name_pt,
      COUNT(DISTINCT CASE WHEN d.status='published' AND d.visibility='public' THEN d.id END) AS published_discoveries
      FROM discover_categories c LEFT JOIN discovery_categories dc ON dc.category_id=c.id
      LEFT JOIN discoveries d ON d.id=dc.discovery_id
      WHERE c.is_active=1 GROUP BY c.id,c.slug,c.name_en,c.name_pt
      ORDER BY published_discoveries DESC,c.sort_order,c.name_en`).all(),
    db.prepare(`SELECT d.id,d.slug,d.title,cp.handle AS creator_handle,cp.public_name AS creator_name,
      (SELECT COUNT(*) FROM discovery_favorites f WHERE f.discovery_id=d.id) AS favorites,
      (SELECT COUNT(*) FROM discovery_comments c WHERE c.discovery_id=d.id AND c.status='published') AS comments
      FROM discoveries d JOIN creator_profiles cp ON cp.id=d.creator_id
      WHERE d.status='published' AND d.visibility='public'
      ORDER BY favorites DESC,comments DESC,d.published_at DESC LIMIT 8`).all(),
    db.prepare(`SELECT cp.id,cp.handle,cp.public_name,
      (SELECT COUNT(*) FROM discoveries d WHERE d.creator_id=cp.id AND d.status='published') AS published_discoveries,
      (SELECT COUNT(*) FROM creator_follows f WHERE f.creator_profile_id=cp.id) AS followers
      FROM creator_profiles cp
      ORDER BY followers DESC,published_discoveries DESC LIMIT 8`).all()
  ]);
  return {
    totals:totals||{},
    discoveries_by_status:resultRows(statuses),
    daily:resultRows(daily),
    categories:resultRows(categories),
    top_discoveries:resultRows(topDiscoveries),
    top_creators:resultRows(topCreators)
  };
}
async function listAdminMembers(db) {
  const result=await db.prepare(`SELECT am.user_id,am.role,am.permissions_json,am.is_active,
    am.granted_at,am.updated_at,u.email,u.display_name
    FROM admin_memberships am JOIN discover_users u ON u.id=am.user_id
    ORDER BY CASE am.role WHEN 'owner' THEN 0 WHEN 'administrator' THEN 1 WHEN 'moderator' THEN 2 WHEN 'editor' THEN 3 ELSE 4 END,u.email`).all();
  return resultRows(result).map(row=>({...row,permissions:parseJson(row.permissions_json,[])}));
}
async function setAdminMemberRole(db,actor,targetId,body) {
  const role=body.role;
  if(!["administrator","editor","moderator","analyst"].includes(role))fail(422,"invalid_admin_role");
  if(targetId===actor.id)fail(409,"cannot_change_own_admin_role");
  const target=await db.prepare("SELECT id FROM discover_users WHERE id=? AND account_status='active'").bind(targetId).first();
  if(!target)fail(404,"active_user_not_found");
  const existing=await db.prepare("SELECT role FROM admin_memberships WHERE user_id=?").bind(targetId).first();
  if(existing?.role==="owner")fail(409,"owner_role_cannot_be_changed");
  await db.prepare(`INSERT INTO admin_memberships(user_id,role,permissions_json,is_active,granted_by,granted_at,updated_at)
    VALUES (?,?, '[]',1,?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
    ON CONFLICT(user_id) DO UPDATE SET role=excluded.role,is_active=1,granted_by=excluded.granted_by,updated_at=CURRENT_TIMESTAMP`)
    .bind(targetId,role,actor.id).run();
  await auditAdmin(db,actor,"discover.admin.role","admin_membership",targetId,{from:existing?.role||null,to:role});
  return {user_id:targetId,role,is_active:true};
}
async function deactivateAdminMember(db,actor,targetId) {
  if(targetId===actor.id)fail(409,"cannot_deactivate_own_admin_membership");
  const existing=await db.prepare("SELECT role FROM admin_memberships WHERE user_id=?").bind(targetId).first();
  if(!existing)fail(404,"admin_membership_not_found");
  if(existing.role==="owner")fail(409,"owner_membership_cannot_be_deactivated");
  await db.prepare("UPDATE admin_memberships SET is_active=0,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(targetId).run();
  await auditAdmin(db,actor,"discover.admin.deactivate","admin_membership",targetId,{role:existing.role});
  return {user_id:targetId,is_active:false};
}

async function listAdminAudit(db,url) {
  const page=Math.max(1,Math.min(10000,Number(url.searchParams.get("page")||1)));
  const result=await db.prepare(`SELECT a.id,a.action,a.target_type,a.target_id,a.outcome,a.metadata_json,a.created_at,
    u.email AS actor_email FROM admin_audit_log a LEFT JOIN discover_users u ON u.id=a.actor_user_id
    ORDER BY a.created_at DESC LIMIT 50 OFFSET ?`).bind((page-1)*50).all();
  return {items:resultRows(result).map(row=>({...row,metadata:parseJson(row.metadata_json,{})})),page,limit:50};
}

async function backfillAdminInboxEntries(db,userId) {
  // Reconcile notifications on every inbox load so pending work is never hidden
  // by a missed insert, a delayed deployment, or a previous API failure.
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO admin_inbox_notifications
      (id,event_key,user_id,event_type,related_type,related_id,title,body,target_url,created_at)
      SELECT lower(hex(randomblob(16))),
        COALESCE(me.id,'pending:'||d.id||':'||COALESCE(d.submitted_at,d.updated_at)),
        membership.user_id,'new_discovery','discovery',d.id,
        'Nova descoberta para revisão',
        d.title||' aguarda avaliação da equipa.',
        '/admin/review-queue',CURRENT_TIMESTAMP
      FROM discoveries d
      JOIN admin_memberships membership ON membership.user_id=? AND membership.is_active=1
      LEFT JOIN moderation_events me ON me.id=(
        SELECT event.id FROM moderation_events event
        WHERE event.discovery_id=d.id AND event.decision='submit'
          AND event.to_status='pending_review'
        ORDER BY event.created_at DESC LIMIT 1
      )
      WHERE d.status='pending_review'
      AND NOT EXISTS(
        SELECT 1 FROM admin_inbox_notifications notification
        WHERE notification.user_id=membership.user_id
          AND notification.event_key=COALESCE(me.id,'pending:'||d.id||':'||COALESCE(d.submitted_at,d.updated_at))
      )`).bind(userId),
    db.prepare(`INSERT OR IGNORE INTO admin_inbox_notifications
      (id,event_key,user_id,event_type,related_type,related_id,title,body,target_url,created_at)
      SELECT lower(hex(randomblob(16))),
        COALESCE(me.id,'pending-edit:'||edit.id||':'||COALESCE(edit.submitted_at,edit.updated_at)),
        membership.user_id,'edit_submission','discovery',edit.discovery_id,
        'Alteração enviada para revisão',
        COALESCE(json_extract(edit.snapshot_json,'$.fields.title'),'Uma descoberta')||' foi atualizada e aguarda avaliação.',
        '/admin/review-queue',CURRENT_TIMESTAMP
      FROM discovery_edit_submissions edit
      JOIN admin_memberships membership ON membership.user_id=? AND membership.is_active=1
      LEFT JOIN moderation_events me ON me.id=(
        SELECT event.id FROM moderation_events event
        WHERE event.discovery_id=edit.discovery_id AND event.decision='submit_edit'
          AND event.to_status='pending_review'
        ORDER BY event.created_at DESC LIMIT 1
      )
      WHERE edit.status='pending_review'
      AND NOT EXISTS(
        SELECT 1 FROM admin_inbox_notifications notification
        WHERE notification.user_id=membership.user_id
          AND notification.event_key=COALESCE(me.id,'pending-edit:'||edit.id||':'||COALESCE(edit.submitted_at,edit.updated_at))
      )`).bind(userId)
  ]);
}

async function handleAdminRoutes(request,env,url,db,path) {
  const user=await requireDiscoverUser(request,env);
  const membership=await requireAdmin(db,user);

  if(request.method==="POST"&&path==="/admin/payments/verify-provider") {
    if(!["owner","administrator"].includes(membership.role))fail(403,"owner_access_required");
    const target=new URL("/api/admin/payments/verify-provider",url.origin);
    const forwarded=new Request(target,{
      method:"POST",
      headers:request.headers
    });
    return await handleRebuildApi(forwarded,env);
  }

  if(request.method==="GET"&&path==="/admin/inbox") {
    requirePermission(membership,"read");
    await backfillAdminInboxEntries(db,user.id);
    const limit=Math.max(1,Math.min(50,Number(url.searchParams.get("limit")||20)));
    const [itemsResult,unreadResult,pendingResult]=await Promise.all([
      db.prepare(`SELECT id,event_type,related_type,related_id,title,body,target_url,read_at,created_at
        FROM admin_inbox_notifications WHERE user_id=? ORDER BY created_at DESC LIMIT ?`)
        .bind(user.id,limit).all(),
      db.prepare("SELECT COUNT(*) AS total FROM admin_inbox_notifications WHERE user_id=? AND read_at IS NULL")
        .bind(user.id).first(),
      db.prepare(`SELECT
        (SELECT COUNT(*) FROM discoveries WHERE status='pending_review') +
        (SELECT COUNT(*) FROM discovery_edit_submissions WHERE status='pending_review') AS total`).first()
    ]);
    return response({
      items:resultRows(itemsResult),
      unread_count:Number(unreadResult?.total||0),
      pending_review_count:Number(pendingResult?.total||0)
    });
  }
  const inboxReadMatch=path.match(/^\/admin\/inbox\/([a-f0-9]{32})\/read$/);
  if(request.method==="POST"&&inboxReadMatch) {
    requirePermission(membership,"read");
    await db.prepare("UPDATE admin_inbox_notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?")
      .bind(inboxReadMatch[1],user.id).run();
    return response({id:inboxReadMatch[1],read:true});
  }

  if(request.method==="GET"&&path==="/admin/members") {
    if(membership.role!=="owner")fail(403,"owner_access_required");
    return response({members:await listAdminMembers(db)});
  }
  const adminMemberMatch=path.match(/^\/admin\/members\/([A-Za-z0-9_-]{1,128})$/);
  if(request.method==="PUT"&&adminMemberMatch) {
    if(membership.role!=="owner")fail(403,"owner_access_required");
    return response({member:await setAdminMemberRole(db,user,adminMemberMatch[1],await readJson(request))});
  }
  if(request.method==="DELETE"&&adminMemberMatch) {
    if(membership.role!=="owner")fail(403,"owner_access_required");
    return response({member:await deactivateAdminMember(db,user,adminMemberMatch[1])});
  }
  if(request.method==="GET"&&path==="/admin/notifications"){
    requirePermission(membership,"notifications");
    return response(await getAdminPushOverview(db,env));
  }
  if(request.method==="POST"&&path==="/admin/notifications"){
    requirePermission(membership,"notifications");
    const result=await sendAdminPush(db,env,user,await readJson(request),url.origin);
    await auditAdmin(db,user,"discover.admin.notification.send","notification",result.id,result);
    return response({notification:result},201);
  }
  if(request.method==="GET"&&path==="/admin/overview") {
    requirePermission(membership,"read");
    return response({overview:await getAdminOverview(db)});
  }
  if(request.method==="GET"&&path==="/admin/role") {
    requirePermission(membership,"read");
    return response({role:membership.role,permissions:parseJson(membership.permissions_json,[])});
  }
  if(request.method==="GET"&&path==="/admin/analytics") {
    requirePermission(membership,"analytics");
    return response({analytics:await getAdminAnalytics(db)});
  }
  if(request.method==="GET"&&path==="/admin/audit") {
    requirePermission(membership,"audit");
    return response(await listAdminAudit(db,url));
  }
  if(request.method==="GET"&&path==="/admin/categories") {
    requirePermission(membership,"read");
    return response({categories:await adminCategories(db)});
  }
  if(request.method==="POST"&&path==="/admin/categories") {
    requirePermission(membership,"categories");
    return response({category:await createAdminCategory(db,user,await readJson(request))},201);
  }
  const categoryMatch=path.match(/^\/admin\/categories\/([a-z0-9-]{1,80})$/i);
  if(request.method==="PATCH"&&categoryMatch) {
    requirePermission(membership,"categories");
    return response({category:await updateAdminCategory(db,user,categoryMatch[1],await readJson(request))});
  }
  if(request.method==="GET"&&path==="/admin/creators") {
    requirePermission(membership,"read");
    return response({creators:await listAdminCreators(db,url)});
  }
  const creatorVerify=path.match(/^\/admin\/creators\/([A-Za-z0-9_-]{1,128})\/verification$/i);
  if(request.method==="POST"&&creatorVerify) {
    requirePermission(membership,"users");
    return response({creator:await setCreatorVerification(db,user,creatorVerify[1],await readJson(request))});
  }
  if(request.method==="GET"&&path==="/admin/users") {
    requirePermission(membership,"users");
    return response({users:await listAdminUsers(db,url)});
  }
  const userStatus=path.match(/^\/admin\/users\/([A-Za-z0-9_-]{1,128})\/status$/i);
  if(request.method==="POST"&&userStatus) {
    requirePermission(membership,"users");
    return response({user:await setUserStatus(db,user,userStatus[1],await readJson(request))});
  }
  if(request.method==="GET"&&path==="/admin/reports") {
    requirePermission(membership,"reports");
    return response({reports:await listReports(db,url)});
  }
  const reportMatch=path.match(/^\/admin\/reports\/([a-f0-9-]+)\/decision$/i);
  if(request.method==="POST"&&reportMatch) {
    requirePermission(membership,"reports");
    return response({report:await updateReport(db,user,reportMatch[1],await readJson(request))});
  }
  if(request.method==="GET"&&path==="/admin/rights-requests") {
    requirePermission(membership,"rights");
    return response({requests:await listRightsRequests(db,url)});
  }
  const rightsMatch=path.match(/^\/admin\/rights-requests\/([a-f0-9-]+)\/decision$/i);
  if(request.method==="POST"&&rightsMatch) {
    requirePermission(membership,"rights");
    return response({request:await updateRightsRequest(db,user,rightsMatch[1],await readJson(request))});
  }
  if(request.method==="GET"&&path==="/admin/discoveries") {
    requirePermission(membership,"read");
    return response(await listAdminDiscoveries(db,url));
  }
  if(request.method==="GET"&&path==="/admin/products") {
    requirePermission(membership,"read");
    return response(await listAdminProducts(db,url));
  }
  const adminProductFeaturedMatch=path.match(/^\/admin\/products\/([A-Za-z0-9_-]{1,100})\/featured$/);
  if(request.method==="POST"&&adminProductFeaturedMatch) {
    requirePermission(membership,"featured");
    return response({product:await setAdminProductFeatured(db,user,adminProductFeaturedMatch[1],await readJson(request))});
  }
  const permanentDeleteMatch=path.match(/^\/admin\/discoveries\/([a-f0-9-]+)\/permanent$/i);
  if(request.method==="DELETE"&&permanentDeleteMatch) {
    if(membership.role!=="owner")fail(403,"owner_access_required");
    return response({deletion:await deleteDiscoveryPermanently(db,env,user,permanentDeleteMatch[1])});
  }
  const featuredMatch=path.match(/^\/admin\/discoveries\/([a-f0-9-]+)\/featured$/i);
  if(request.method==="POST"&&featuredMatch) {
    requirePermission(membership,"featured");
    return response({featured:await setFeatured(db,user,featuredMatch[1],await readJson(request))});
  }
  const adminDiscoveryMatch=path.match(/^\/admin\/discoveries\/([a-f0-9-]+)$/i);
  if(request.method==="GET"&&adminDiscoveryMatch) {
    requirePermission(membership,"read");
    const discovery=await getAdminDiscovery(db,adminDiscoveryMatch[1]);
    return discovery?response({discovery}):response({error:"discovery_not_found"},404);
  }
  if(request.method==="PATCH"&&adminDiscoveryMatch) {
    requirePermission(membership,"content");
    return response({discovery:await editAdminDiscovery(db,user,adminDiscoveryMatch[1],await readJson(request))});
  }
  if(request.method==="GET"&&path==="/admin/settings") {
    requirePermission(membership,"read");
    return response({settings:await getSettings(db)});
  }
  const settingMatch=path.match(/^\/admin\/settings\/([a-z0-9.-]+)$/);
  if(request.method==="PUT"&&settingMatch) {
    requirePermission(membership,settingMatch[1]==="site.seo"?"seo":"settings");
    const body=await readJson(request);
    return response({setting:await updateSetting(db,user,settingMatch[1],body.value)});
  }
  if(request.method==="GET"&&path==="/admin/review-queue") {
    requirePermission(membership,"read");
    return response(await getReviewQueue(db,url));
  }
  const decisionMatch=path.match(/^\/admin\/discoveries\/([a-f0-9-]+)\/decision$/i);
  if(request.method==="POST"&&decisionMatch) {
    const body=await readJson(request);
    if(membership.role==="moderator") {
      requirePermission(membership,"moderation");
    } else {
      requirePermission(membership,"content");
    }
    return response({discovery:await decideDiscovery(db,user,membership,decisionMatch[1],body)});
  }
  return null;
}

export async function handleDiscoverApi(request,env) {
  const requestId=crypto.randomUUID();
  const url = new URL(request.url);
  const prefix = "/api/v1/discover";
  const path = url.pathname.slice(prefix.length) || "/";
  const origin = request.headers.get("origin");
  if (origin && origin !== url.origin) return response({error:"origin_not_allowed"},403);
  if (request.method === "OPTIONS") {
    return new Response(null,{status:204,headers:{
      "access-control-allow-origin":url.origin,
      "access-control-allow-methods":"GET, HEAD, POST, PATCH, DELETE, OPTIONS",
      "access-control-allow-headers":"authorization, content-type",
      "access-control-max-age":"600",
      "vary":"Origin"
    }});
  }
  if (request.method === "HEAD") {
    return new Response(null,{status:405,headers:{allow:"GET, POST, PATCH, OPTIONS"}});
  }

  try {
    const db = await requireDb(env);
    if (request.method === "GET" && path === "/health") {
      const result = await db.prepare("SELECT 1 AS ok").first();
      return response({ok:result?.ok===1,service:"nexauren-discover-api",database:"connected"});
    }

    const publicResponse = await handlePublicRoutes(request,env,url,db,path);
    if (publicResponse) return publicResponse;

    if (path.startsWith("/me/uploads/")) {
      const uploadResponse = await handleDiscoverUploadRoutes(request,env,path);
      if (uploadResponse) return uploadResponse;
    }

    if (path === "/me" || path.startsWith("/me/")) {
      const creatorResponse = await handleCreatorRoutes(request,env,url,db,path);
      if (creatorResponse) return creatorResponse;
    }

    if (path.startsWith("/admin/")) {
      const adminResponse = await handleAdminRoutes(request,env,url,db,path);
      if (adminResponse) return adminResponse;
    }

    if (["GET","POST","PATCH"].includes(request.method)) return response({error:"discover_route_not_found"},404);
    return response({error:"method_not_allowed"},405);
  } catch (error) {
    if (error instanceof PushError) return response({error:error.code,details:error.details},error.status);
    if (error instanceof DiscoverAuthError || error instanceof ApiError) {
      return response({error:error.code,details:error.details},error.status);
    }
    // Keep internal exception details in Cloudflare observability only. Never
    // return SQL errors, stack traces, credentials or request bodies to clients.
    console.error("Discover API unhandled exception",{
      request_id:requestId,
      method:request.method,
      path,
      error_name:error instanceof Error?error.name:"UnknownError",
      error_message:String(error?.message||error||"unknown_error").slice(0,300)
    });
    return response({error:"discover_api_unavailable",request_id:requestId},503);
  }
}
