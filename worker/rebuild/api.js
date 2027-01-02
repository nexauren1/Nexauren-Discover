import { requireDiscoverUser } from "../discover/auth.js";

const PROJECT_ID = "studio-5739835328-3b0c7";
const PUBLIC_EVENT_TYPES = new Set([
  "listing_impression", "listing_view", "outbound_click",
  "search_performed", "search_result_click", "category_view",
  "collection_view", "save_added", "save_removed", "share_clicked",
  "tracked_share_visit", "campaign_impression", "campaign_click"
]);
const LISTING_EVENT_TYPES = new Set([
  "listing_impression", "listing_view", "outbound_click",
  "search_result_click", "save_added", "save_removed",
  "share_clicked", "tracked_share_visit"
]);
const BOT_PATTERN = /bot|crawler|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegrambot|discordbot|twitterbot|curl\/|wget\//i;

function json(data, status = 200, extra = {}) {
  return Response.json(data, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      ...extra
    }
  });
}

function fail(code, status, message) {
  return json({ ok: false, error: { code, message } }, status);
}

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).origin === new URL(request.url).origin; }
  catch { return false; }
}

async function readBody(request, maxBytes = 12000) {
  const text = await request.text();
  if (text.length > maxBytes) throw Object.assign(new Error("request_too_large"), { status: 413 });
  try { return JSON.parse(text || "{}"); }
  catch { throw Object.assign(new Error("invalid_json"), { status: 400 }); }
}

async function userFrom(request, env) {
  try { return await requireDiscoverUser(request, env); }
  catch (error) {
    const status = Number(error?.status) || 401;
    const code = String(error?.code || error?.message || "authentication_required");
    throw Object.assign(new Error(code), { status, code });
  }
}

function packageFor(cents) {
  if (cents >= 100 && cents <= 499) {
    return { id: "quick", badge: "", duration: 3, articles: 0, name: "Quick Highlight" };
  }
  if (cents >= 500 && cents <= 999) {
    return { id: "blue", badge: "blue", duration: 7, articles: 2, name: "Blue Spotlight" };
  }
  if (cents >= 1000 && cents <= 1999) {
    return { id: "gold", badge: "gold", duration: 14, articles: 2, name: "Gold Spotlight" };
  }
  if (cents >= 2000 && cents <= 5000) {
    return { id: "diamond", badge: "diamond", duration: 30, articles: 10, name: "Diamond Spotlight" };
  }
  return null;
}

function deviceType(userAgent) {
  const agent = String(userAgent || "").toLowerCase();
  if (/ipad|tablet/.test(agent)) return "tablet";
  if (/mobi|android|iphone|ipod/.test(agent)) return "mobile";
  return "desktop";
}

async function hashVisitor(value, env) {
  if (typeof value !== "string" || value.length < 16 || value.length > 120) return null;
  const prefix = String(env.ANALYTICS_HASH_SECRET || "discover-v2-visitor") + ":";
  const bytes = new TextEncoder().encode(prefix + value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function normalize(value, max) {
  const number = Math.max(0, Number(value) || 0);
  if (!max) return 0;
  return Math.log1p(number) / Math.log1p(max);
}

function qualityScore(site) {
  const checks = [
    String(site.website_name || "").trim().length >= 3,
    String(site.short_description || site.description || "").trim().length >= 40,
    String(site.long_description || "").trim().length >= 150,
    String(site.category_slug || "").length > 0,
    String(site.website_url || "").startsWith("https://"),
    Boolean(site.image_url || site.favicon_url)
  ];
  return checks.filter(Boolean).length / checks.length;
}

async function organicListings(db, limit = 48, filters = {}) {
  const query = String(filters.query || "").trim().slice(0, 80);
  const category = String(filters.category || "").trim().slice(0, 60);
  const sort = ["newest", "trending", "popular"].includes(filters.sort) ? filters.sort : "recommended";
  const offset = Math.max(0, Math.min(100000, Number(filters.offset) || 0));
  const result = await db.prepare(
    "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug,s.description,s.tagline,s.short_description,s.long_description,s.favicon_url,s.image_url,s.published_at," +
    "s.is_featured,s.featured_order,s.featured_badge," +
    "COUNT(DISTINCT CASE WHEN e.event_type='listing_view' THEN COALESCE(e.visitor_hash,e.id) END) AS views_30," +
    "SUM(CASE WHEN e.event_type='listing_impression' THEN 1 ELSE 0 END) AS impressions_30," +
    "COUNT(DISTINCT CASE WHEN e.event_type='listing_view' AND e.created_at>=datetime('now','-7 days') THEN COALESCE(e.visitor_hash,e.id) END) AS views_7," +
    "COUNT(DISTINCT CASE WHEN e.event_type='listing_view' AND e.created_at<datetime('now','-7 days') THEN COALESCE(e.visitor_hash,e.id) END) AS views_previous_23," +
    "COUNT(DISTINCT CASE WHEN e.event_type='search_result_click' THEN COALESCE(e.visitor_hash,e.id) END) AS search_clicks_30," +
    "COUNT(DISTINCT CASE WHEN e.event_type IN ('share_clicked','tracked_share_visit') THEN COALESCE(e.visitor_hash,e.id) END) AS shares_30," +
    "COUNT(DISTINCT CASE WHEN e.event_type='save_added' THEN COALESCE(e.visitor_hash,e.id) END) AS saves_30," +
    "COUNT(DISTINCT CASE WHEN e.event_type='outbound_click' THEN COALESCE(e.visitor_hash,e.id) END) AS outbound_clicks_30 " +
    "FROM directory_sites s LEFT JOIN nd_analytics_events e ON e.site_id=s.id AND e.campaign_id IS NULL AND e.created_at>=datetime('now','-30 days') " +
    "WHERE s.status='published' AND (?='' OR s.category_slug=?) AND (?='' OR instr(lower(s.website_name),lower(?))>0 OR instr(lower(s.description),lower(?))>0 OR instr(lower(s.tags_json),lower(?))>0) " +
    "GROUP BY s.id ORDER BY s.published_at DESC LIMIT 10000"
  ).bind(category, category, query, query, query, query).all();

  const rows = result.results || [];
  const maxViews = Math.max(0, ...rows.map(row => Number(row.views_30) || 0));
  const maxRecentViews = Math.max(0, ...rows.map(row => Number(row.views_7) || 0));
  const maxGrowth = Math.max(0, ...rows.map(row => {
    const recent = Number(row.views_7) || 0;
    const previousWeekly = (Number(row.views_previous_23) || 0) * 7 / 23;
    return Math.max(0, recent - previousWeekly);
  }));
  const maxSearch = Math.max(0, ...rows.map(row => Number(row.search_clicks_30) || 0));
  const maxShares = Math.max(0, ...rows.map(row => Number(row.shares_30) || 0));
  const maxSaves = Math.max(0, ...rows.map(row => Number(row.saves_30) || 0));
  const maxOutbound = Math.max(0, ...rows.map(row => Number(row.outbound_clicks_30) || 0));

  const ranked = rows.map(site => {
    const views = Number(site.views_30) || 0;
    const recent = Number(site.views_7) || 0;
    const previousWeekly = (Number(site.views_previous_23) || 0) * 7 / 23;
    const growthSignal = Math.max(0, recent - previousWeekly);
    const impressions = Number(site.impressions_30) || 0;
    const score =
      normalize(views, maxViews) * 35 +
      normalize(recent, maxRecentViews) * 20 +
      normalize(growthSignal, maxGrowth) * 10 +
      normalize(site.search_clicks_30, maxSearch) * 10 +
      normalize(site.outbound_clicks_30, maxOutbound) * 10 +
      normalize(site.shares_30, maxShares) * 5 +
      normalize(site.saves_30, maxSaves) * 5 +
      qualityScore(site) * 5;
    const measuredEvents = views + recent + (Number(site.search_clicks_30) || 0) +
      (Number(site.outbound_clicks_30) || 0) + (Number(site.shares_30) || 0) +
      (Number(site.saves_30) || 0) + impressions;
    return {
      id: site.id,
      slug: site.slug,
      name: site.website_name,
      url: site.website_url,
      category: site.category_slug,
      description: site.short_description || site.description,
      image: site.image_url || site.favicon_url || null,
      badge: String(site.featured_badge || ""),
      featured_badge: String(site.featured_badge || ""),
      featured_order: Number(site.featured_order) || 0,
      is_featured: Number(site.is_featured) === 1,
      editorial_featured: Number(site.is_featured) === 1,
      sponsored: false,
      organic_score: Math.round(score * 100) / 100,
      confidence: measuredEvents >= 20 ? "measured" : "insufficient_data",
      metrics: {
        valid_views_30d: views,
        valid_impressions_30d: impressions,
        views_7d: recent,
        search_result_clicks_30d: Number(site.search_clicks_30) || 0,
        shares_30d: Number(site.shares_30) || 0,
        saves_30d: Number(site.saves_30) || 0,
        outbound_clicks_30d: Number(site.outbound_clicks_30) || 0
      },
      published_at: site.published_at
    };
  });

  ranked.sort((a, b) => {
    const editorialPriority = Number(b.is_featured) - Number(a.is_featured);
    if (editorialPriority) return editorialPriority;
    if (a.is_featured && b.is_featured) {
      const orderDifference = Number(a.featured_order || 999999) - Number(b.featured_order || 999999);
      if (orderDifference) return orderDifference;
    }
    if (sort === "newest") return String(b.published_at || "").localeCompare(String(a.published_at || ""));
    if (sort === "popular") {
      const viewDifference = Number(b.metrics?.valid_views_30d || 0) - Number(a.metrics?.valid_views_30d || 0);
      if (viewDifference) return viewDifference;
      const recentDifference = Number(b.metrics?.views_7d || 0) - Number(a.metrics?.views_7d || 0);
      if (recentDifference) return recentDifference;
    }
    if (sort === "trending") {
      const recentDifference = Number(b.metrics?.views_7d || 0) - Number(a.metrics?.views_7d || 0);
      if (recentDifference) return recentDifference;
    }
    if (b.organic_score !== a.organic_score) return b.organic_score - a.organic_score;
    return String(b.published_at || "").localeCompare(String(a.published_at || ""));
  });
  return ranked.slice(offset, offset + Math.max(1, Math.min(48, limit)));
}

async function featuredCampaigns(db, limit = 8, filters = {}) {
  const result = await db.prepare(
    "SELECT c.id,c.site_id,c.package_id,c.badge,c.duration_days,c.starts_at,c.ends_at," +
    "s.slug,s.website_name,s.website_url,s.category_slug,s.short_description,s.image_url,s.favicon_url," +
    "SUM(CASE WHEN e.event_type='campaign_impression' THEN 1 ELSE 0 END) AS served_impressions " +
    "FROM nd_campaigns c JOIN directory_sites s ON s.id=c.site_id " +
    "JOIN nd_campaign_payments p ON p.campaign_id=c.id AND p.status='captured' " +
    "LEFT JOIN nd_analytics_events e ON e.campaign_id=c.id AND e.created_at>=datetime('now','-1 day') " +
    "WHERE c.status='active' AND s.status='published' AND datetime(c.starts_at)<=datetime('now') AND datetime(c.ends_at)>datetime('now') " +
    "AND (?='' OR s.category_slug=?) " +
    "AND (?='' OR instr(lower(s.website_name),lower(?))>0 OR instr(lower(s.short_description),lower(?))>0 OR instr(lower(s.tags_json),lower(?))>0) " +
    "GROUP BY c.id ORDER BY CASE c.package_id WHEN 'diamond' THEN 4 WHEN 'gold' THEN 3 WHEN 'blue' THEN 2 ELSE 1 END DESC, " +
    "served_impressions ASC, c.created_at ASC LIMIT ?"
  ).bind(
    String(filters.category || ''), String(filters.category || ''),
    String(filters.query || ''), String(filters.query || ''), String(filters.query || ''), String(filters.query || ''),
    Math.max(1, Math.min(24, limit))
  ).all();

  return (result.results || []).map(row => ({
    id: row.id,
    site_id: row.site_id,
    slug: row.slug,
    name: row.website_name,
    url: row.website_url,
    category: row.category_slug,
    description: row.short_description,
    image: row.image_url || row.favicon_url || null,
    package: row.package_id,
    badge: row.badge,
    sponsored: true,
    duration_days: Number(row.duration_days),
    starts_at: row.starts_at,
    ends_at: row.ends_at
  }));
}

async function editorialFeaturedListings(db, limit = 12, filters = {}) {
  const query=String(filters.query||"").trim().slice(0,80);
  const category=String(filters.category||"").trim().slice(0,60);
  const result=await db.prepare(
    "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug,s.short_description,s.description,"+
    "s.image_url,s.favicon_url,s.published_at,s.featured_badge,s.featured_order "+
    "FROM directory_sites s WHERE s.status='published' AND s.is_featured=1 "+
    "AND (?='' OR s.category_slug=?) "+
    "AND (?='' OR instr(lower(s.website_name),lower(?))>0 OR instr(lower(s.short_description),lower(?))>0 "+
    "OR instr(lower(s.description),lower(?))>0 OR instr(lower(s.tags_json),lower(?))>0) "+
    "ORDER BY s.featured_order ASC,s.published_at DESC LIMIT ?"
  ).bind(category,category,query,query,query,query,query,Math.max(1,Math.min(24,limit))).all();
  return (result.results||[]).map(row=>({
    id:row.id,site_id:row.id,slug:row.slug,name:row.website_name,url:row.website_url,
    category:row.category_slug,description:row.short_description||row.description,
    image:row.image_url||row.favicon_url||null,
    badge:String(row.featured_badge||""),featured_badge:String(row.featured_badge||""),
    featured_order:Number(row.featured_order)||0,is_featured:true,editorial_featured:true,
    sponsored:false,published_at:row.published_at
  }));
}

async function catalog(request, env, url) {
  const rawLimit = Number.parseInt(url.searchParams.get("limit") || "48", 10);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(48, rawLimit)) : 48;
  const rawOffset = Number.parseInt(url.searchParams.get("offset") || "0", 10);
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.min(100000, rawOffset)) : 0;
  const query = String(url.searchParams.get("q") || "").trim().slice(0, 80);
  const category = String(url.searchParams.get("category") || "").trim().slice(0, 60);
  const requestedSort = String(url.searchParams.get("sort") || "recommended").trim();
  const sort = ["newest", "trending", "popular"].includes(requestedSort) ? requestedSort : "recommended";
  const count = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM directory_sites s WHERE s.status='published' " +
    "AND (?='' OR s.category_slug=?) " +
    "AND (?='' OR instr(lower(s.website_name),lower(?))>0 OR instr(lower(s.description),lower(?))>0 OR instr(lower(s.tags_json),lower(?))>0)"
  ).bind(category, category, query, query, query, query).first();
  const [featured, editorialFeatured, organic] = await Promise.all([
    featuredCampaigns(env.DB, 8, { query, category }),
    editorialFeaturedListings(env.DB, 12, { query, category }),
    organicListings(env.DB, limit, { query, category, sort, offset })
  ]);
  const totalOrganic = Number(count?.total || 0);
  return json({
    ok: true,
    featured,
    editorial_featured: editorialFeatured,
    organic,
    total_organic: totalOrganic,
    limit,
    offset,
    has_more: offset + organic.length < totalOrganic,
    filters: { query, category, sort },
    ranking: {
      mode: "dynamic_measured_popularity",
      window_days: 30,
      weights: { views_30d: 35, views_7d: 20, growth: 10, search_clicks: 10, outbound_clicks: 10, shares: 5, saves: 5, quality: 5 },
      updates_automatically: true,
      payment_is_not_an_organic_signal: true
    },
    generated_at: new Date().toISOString()
  }, 200, { "cache-control": "public, max-age=30, s-maxage=60" });
}

async function listingDetail(env, url) {
  const slug = String(url.searchParams.get("slug") || "").trim().slice(0, 180);
  const id = String(url.searchParams.get("id") || "").trim().slice(0, 80);
  if (!slug && !id) return fail("listing_reference_required", 422, "A public listing ID or slug is required.");
  const statement = "SELECT id,slug,website_name,website_url,category_slug,description,tagline,short_description,long_description," +
    "favicon_url,image_url,language_code,pricing_model,platforms_json,gallery_json,features_json,tags_json,published_at," +
    "is_featured,featured_order,featured_badge " +
    "FROM directory_sites WHERE status='published' AND " + (id ? "id=?" : "slug=?") + " LIMIT 1";
  const row = await env.DB.prepare(statement).bind(id || slug).first();
  if (!row) return fail("listing_not_found", 404, "This approved discovery could not be found.");
  let tags = [], platforms = [], gallery = [], features = [];
  try { tags = JSON.parse(row.tags_json || "[]"); } catch {}
  try { platforms = JSON.parse(row.platforms_json || "[]"); } catch {}
  try { gallery = JSON.parse(row.gallery_json || "[]"); } catch {}
  try { features = JSON.parse(row.features_json || "[]"); } catch {}
  let destination = null;
  try {
    const parsed = new URL(row.website_url);
    if (parsed.protocol === "https:") destination = parsed.href;
  } catch {}
  const promotion = await env.DB.prepare(
    "SELECT c.id,c.package_id,c.badge,c.duration_days,c.ends_at FROM nd_campaigns c " +
    "JOIN nd_campaign_payments p ON p.campaign_id=c.id AND p.status='captured' " +
    "WHERE c.site_id=? AND c.status='active' AND datetime(c.starts_at)<=datetime('now') AND datetime(c.ends_at)>datetime('now') " +
    "ORDER BY CASE c.package_id WHEN 'diamond' THEN 4 WHEN 'gold' THEN 3 WHEN 'blue' THEN 2 ELSE 1 END DESC LIMIT 1"
  ).bind(row.id).first();
  const relatedResult = row.category_slug ? await env.DB.prepare(
    "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug,s.short_description,s.description,s.image_url,s.favicon_url,s.published_at," +
    "COUNT(DISTINCT CASE WHEN e.event_type='listing_view' THEN COALESCE(e.visitor_hash,e.id) END) AS views_30 " +
    "FROM directory_sites s LEFT JOIN nd_analytics_events e ON e.site_id=s.id AND e.campaign_id IS NULL AND e.created_at>=datetime('now','-30 days') " +
    "WHERE s.status='published' AND s.category_slug=? AND s.id<>? " +
    "GROUP BY s.id ORDER BY views_30 DESC,s.published_at DESC LIMIT 6"
  ).bind(row.category_slug,row.id).all() : {results:[]};
  const related = (relatedResult.results || []).map(item => ({
    id:item.id,site_id:item.id,slug:item.slug,name:item.website_name,url:item.website_url,
    category:item.category_slug,description:item.short_description||item.description,
    image:item.image_url||item.favicon_url||null,badge:null,sponsored:false,
    confidence:"approved",published_at:item.published_at,
    metrics:{valid_views_30d:Number(item.views_30)||0}
  }));
  return json({
    ok: true,
    listing: {
      id: row.id, slug: row.slug, name: row.website_name,
      url: destination, category: row.category_slug,
      description: row.short_description || row.description,
      long_description: row.long_description || row.description,
      tagline: row.tagline, image: row.image_url || row.favicon_url || null,
      favicon: row.favicon_url || null, language: row.language_code,
      pricing_model: row.pricing_model, platforms, gallery, features, tags,
      published_at: row.published_at, verified_status: "approved",
      is_featured:Number(row.is_featured)===1,
      featured_badge:String(row.featured_badge||""),
      featured_order:Number(row.featured_order)||0,
      related,
      promotion: promotion ? {
        campaign_id: promotion.id,
        package: promotion.package_id,
        badge: promotion.badge,
        duration_days: Number(promotion.duration_days),
        ends_at: promotion.ends_at,
        sponsored: true
      } : null
    }
  }, 200, { "cache-control": "public, max-age=60, s-maxage=120" });
}

async function recordEvent(request, env) {
  const eventOrigin = request.headers.get("origin");
  if (!eventOrigin || !sameOrigin(request)) return fail("origin_not_allowed", 403, "This event source is not allowed.");
  const body = await readBody(request);
  const eventType = String(body.event_type || "");
  if (!PUBLIC_EVENT_TYPES.has(eventType)) return fail("invalid_event_type", 422, "This event type is not accepted.");
  const siteId = typeof body.site_id === "string" ? body.site_id.slice(0, 80) : null;
  const campaignId = typeof body.campaign_id === "string" ? body.campaign_id.slice(0, 80) : null;
  if (LISTING_EVENT_TYPES.has(eventType) && !siteId) return fail("site_required", 422, "A published listing is required for this event.");
  if (BOT_PATTERN.test(request.headers.get("user-agent") || "")) {
    return json({ ok: true, ignored: true, reason: "automated_traffic" }, 202);
  }

  if (siteId) {
    const site = await env.DB.prepare(
      "SELECT id FROM directory_sites WHERE id=? AND status='published' LIMIT 1"
    ).bind(siteId).first();
    if (!site) return fail("listing_not_public", 404, "This listing is not publicly available.");
  }

  if (eventType === "campaign_impression" || eventType === "campaign_click") {
    if (!campaignId || !siteId) return fail("campaign_required", 422, "An active sponsored campaign is required.");
  }
  if (campaignId) {
    if (!siteId) return fail("campaign_site_required", 422, "A campaign-linked listing is required.");
    const campaign = await env.DB.prepare(
      "SELECT c.id FROM nd_campaigns c JOIN nd_campaign_payments p ON p.campaign_id=c.id AND p.status='captured' " +
      "WHERE c.id=? AND c.site_id=? AND c.status='active' AND datetime(c.starts_at)<=datetime('now') AND datetime(c.ends_at)>datetime('now') LIMIT 1"
    ).bind(campaignId, siteId).first();
    if (!campaign) return fail("campaign_not_active", 404, "This campaign is not currently active.");
  }

  const visitorHash = await hashVisitor(body.visitor_id, env);
  if (!visitorHash) return fail("visitor_session_required", 422, "A valid temporary analytics session is required.");
  const recentSessionEvents = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM nd_analytics_events WHERE visitor_hash=? AND created_at>=datetime('now','-5 minutes')"
  ).bind(visitorHash).first();
  if (Number(recentSessionEvents?.total || 0) >= 120) return fail("event_rate_limited", 429, "Too many activity events were recorded for this session.");
  const eventId = /^[A-Za-z0-9_-]{12,96}$/.test(String(body.event_id || ""))
    ? String(body.event_id)
    : crypto.randomUUID();
  const pagePath = String(body.page_path || "/").split("?")[0].slice(0, 240);
  const surfaceAllowed = new Set(["home","explore","category","detail","collection","search","featured","other"]);
  const sourceAllowed = new Set(["direct","discover","search","share","campaign","referral"]);
  const surface = surfaceAllowed.has(body.surface) ? body.surface : "other";
  const source = sourceAllowed.has(body.source) ? body.source : "direct";
  const country = String(request.cf?.country || "").toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(country) ? country : null;
  const device = deviceType(request.headers.get("user-agent"));

  const inserted = await env.DB.prepare(
    "INSERT OR IGNORE INTO nd_analytics_events (id,event_id,event_type,site_id,campaign_id,page_path,surface,source,visitor_hash,country_code,device_type) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(
    crypto.randomUUID(), eventId, eventType, siteId, campaignId,
    pagePath.startsWith("/") ? pagePath : "/", surface, source,
    visitorHash, countryCode, device
  ).run();

  const recorded = Number(inserted?.meta?.changes || 0) > 0;
  return json({ ok: true, recorded, duplicate: !recorded }, recorded ? 201 : 200);
}

function normalizeOwnerHttpsUrl(value, optional = false) {
  const raw = String(value || "").trim();
  if (!raw && optional) return null;
  if (!raw || raw.length > 1800) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
    parsed.hash = "";
    parsed.search = "";
    parsed.pathname = parsed.pathname.replace(/\/+$/g, "") || "/";
    return parsed.href;
  } catch { return null; }
}

function ownerTextList(value, maximumItems, maximumLength) {
  const source = Array.isArray(value) ? value : String(value || "").split(/[,\n]/);
  return [...new Set(source.map(item => String(item || "").trim().replace(/\s+/g, " "))
    .filter(Boolean).map(item => item.slice(0, maximumLength)))].slice(0, maximumItems);
}

function ownerStoredList(value) {
  try {
    const parsed = JSON.parse(value || "[]");
    return Array.isArray(parsed) ? parsed.filter(item => typeof item === "string").slice(0, 12) : [];
  } catch { return []; }
}

async function ownerListings(request, env) {
  const user = await userFrom(request, env);
  const [owned, claimable, submissions] = await Promise.all([
    env.DB.prepare(
      "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug,s.description,s.tagline," +
      "s.short_description,s.long_description,s.tags_json,s.pricing_model,s.platforms_json," +
      "s.favicon_url,s.image_url,s.features_json FROM directory_site_owners o " +
      "JOIN directory_sites s ON s.id=o.site_id WHERE o.user_id=? AND s.status='published' ORDER BY s.website_name"
    ).bind(user.id).all(),
    env.DB.prepare(
      "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug FROM directory_sites s " +
      "JOIN directory_submissions d ON d.id=s.source_submission_id " +
      "LEFT JOIN directory_site_owners o ON o.site_id=s.id " +
      "WHERE s.status='published' AND d.status='published' AND d.owner_approval_status='approved' " +
      "AND lower(d.contact_email)=lower(?) AND o.site_id IS NULL ORDER BY s.website_name"
    ).bind(user.email).all(),
    env.DB.prepare(
      "SELECT id,website_name,website_url,category_slug,status,submitted_at,review_note " +
      "FROM directory_submissions WHERE lower(contact_email)=lower(?) AND source_type='owner_studio' " +
      "AND status IN ('pending','rejected') ORDER BY submitted_at DESC LIMIT 50"
    ).bind(user.email).all()
  ]);
  return json({
    ok: true,
    listings: (owned.results || []).map(row => ({
      ...row,
      tags: ownerStoredList(row.tags_json),
      features: ownerStoredList(row.features_json),
      platforms: ownerStoredList(row.platforms_json)
    })),
    claimable_listings: claimable.results || [],
    submissions: submissions.results || [],
    claim_rule: "A listing can be self-claimed only when its approved submission contact email exactly matches your verified Firebase email."
  });
}

async function updateOwnerListing(request, env, siteId) {
  if (!sameOrigin(request)) return fail("origin_not_allowed", 403, "This listing update is not allowed.");
  const user = await userFrom(request, env);
  if (!user.email || user.email_verified !== 1) {
    return fail("verified_email_required", 403, "Verify your account email before editing a published listing.");
  }
  const id = String(siteId || "").trim().slice(0, 100);
  if (!/^[a-z0-9_-]{1,100}$/i.test(id)) return fail("listing_not_found", 404, "This listing is not available in your account.");

  // Ownership is always checked on the server. A listing ID supplied by the
  // browser is never sufficient permission to edit a public product.
  const owner = await env.DB.prepare(
    "SELECT s.id,s.slug,s.source_submission_id,s.website_name,s.website_url,s.url_key,s.category_slug," +
    "s.description,s.tagline,s.short_description,s.long_description,s.tags_json,s.pricing_model," +
    "s.platforms_json,s.favicon_url,s.image_url,s.features_json " +
    "FROM directory_sites s JOIN directory_site_owners o ON o.site_id=s.id " +
    "WHERE s.id=? AND o.user_id=? AND s.status='published' LIMIT 1"
  ).bind(id, user.id).first();
  if (!owner) return fail("listing_not_owned", 404, "This published product is not connected to your account.");

  const body = await readBody(request, 18000);
  const websiteName = String(body.website_name ?? owner.website_name ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const websiteUrl = normalizeOwnerHttpsUrl(body.website_url ?? owner.website_url);
  const category = String(body.category_slug ?? owner.category_slug ?? "").trim().slice(0, 80);
  const shortDescription = String(body.short_description ?? owner.short_description ?? owner.description ?? "")
    .trim().replace(/\s+/g, " ").slice(0, 180);
  const longDescription = String(body.long_description ?? owner.long_description ?? owner.description ?? "").trim().slice(0, 4000);
  const tagline = String(body.tagline ?? owner.tagline ?? shortDescription.slice(0, 100)).trim().replace(/\s+/g, " ").slice(0, 100);
  const logoInput = String(body.logo_url ?? owner.favicon_url ?? "").trim();
  const coverInput = String(body.cover_url ?? owner.image_url ?? "").trim();
  const logoUrl = normalizeOwnerHttpsUrl(logoInput, true);
  const coverUrl = normalizeOwnerHttpsUrl(coverInput, true);
  const features = body.features === undefined
    ? ownerStoredList(owner.features_json)
    : ownerTextList(body.features, 8, 120);
  const tags = body.tags === undefined
    ? ownerStoredList(owner.tags_json)
    : ownerTextList(body.tags, 8, 36);
  const platforms = body.platforms === undefined
    ? ownerStoredList(owner.platforms_json)
    : ownerTextList(body.platforms, 8, 36);
  const pricingModel = String(body.pricing_model ?? owner.pricing_model ?? "unknown")
    .trim().toLowerCase().replace(/\s+/g, "-").slice(0, 40) || "unknown";

  if (websiteName.length < 2) return fail("listing_name_invalid", 422, "Enter a product name between 2 and 80 characters.");
  if (!websiteUrl) return fail("listing_url_invalid", 422, "Enter a valid HTTPS website address.");
  if (!/^[a-z0-9-]{2,80}$/.test(category)) return fail("listing_category_invalid", 422, "Choose a valid product category.");
  if (shortDescription.length < 40) return fail("listing_summary_too_short", 422, "Write a short description of at least 40 characters.");
  if (longDescription.length < 80) return fail("listing_description_too_short", 422, "Write a full description of at least 80 characters.");
  if (logoInput && !logoUrl) return fail("listing_logo_invalid", 422, "The logo address must use HTTPS.");
  if (coverInput && !coverUrl) return fail("listing_cover_invalid", 422, "The cover image address must use HTTPS.");

  const categoryRow = await env.DB.prepare(
    "SELECT slug FROM directory_categories WHERE slug=? LIMIT 1"
  ).bind(category).first();
  if (!categoryRow) return fail("listing_category_invalid", 422, "Choose one of the available product categories.");

  const [duplicateSite, duplicateSubmission] = await Promise.all([
    env.DB.prepare("SELECT id FROM directory_sites WHERE url_key=? AND id<>? LIMIT 1").bind(websiteUrl, id).first(),
    owner.source_submission_id
      ? env.DB.prepare("SELECT id FROM directory_submissions WHERE url_key=? AND id<>? LIMIT 1").bind(websiteUrl, owner.source_submission_id).first()
      : Promise.resolve(null)
  ]);
  if (duplicateSite || duplicateSubmission) {
    return fail("listing_url_already_used", 409, "Another Discover listing already uses this website address.");
  }

  const statements = [
    env.DB.prepare(
      "UPDATE directory_sites SET website_url=?,url_key=?,website_name=?,category_slug=?,description=?," +
      "tagline=?,short_description=?,long_description=?,tags_json=?,pricing_model=?,platforms_json=?," +
      "favicon_url=?,image_url=?,gallery_json=?,features_json=?,updated_at=CURRENT_TIMESTAMP " +
      "WHERE id=? AND EXISTS(SELECT 1 FROM directory_site_owners WHERE site_id=? AND user_id=?)"
    ).bind(
      websiteUrl, websiteUrl, websiteName, category, shortDescription,
      tagline, shortDescription, longDescription, JSON.stringify(tags), pricingModel,
      JSON.stringify(platforms), logoUrl, coverUrl, JSON.stringify(coverUrl ? [coverUrl] : []),
      JSON.stringify(features), id, id, user.id
    )
  ];
  if (owner.source_submission_id) {
    statements.push(env.DB.prepare(
      "UPDATE directory_submissions SET website_url=?,url_key=?,website_name=?,category_slug=?,description=?," +
      "tagline=?,short_description=?,long_description=?,tags_json=?,pricing_model=?,platforms_json=?," +
      "favicon_url=?,image_url=?,gallery_json=?,features_json=?,owner_user_id=?,updated_at=CURRENT_TIMESTAMP " +
      "WHERE id=? AND EXISTS(SELECT 1 FROM directory_sites s " +
      "JOIN directory_site_owners o ON o.site_id=s.id WHERE s.id=? AND s.source_submission_id=directory_submissions.id AND o.user_id=?)"
    ).bind(
      websiteUrl, websiteUrl, websiteName, category, shortDescription,
      tagline, shortDescription, longDescription, JSON.stringify(tags), pricingModel,
      JSON.stringify(platforms), logoUrl, coverUrl, JSON.stringify(coverUrl ? [coverUrl] : []),
      JSON.stringify(features), user.id, owner.source_submission_id, id, user.id
    ));
  }
  await env.DB.batch(statements);

  return json({
    ok: true,
    updated: true,
    listing: { id, slug: owner.slug, website_name: websiteName, website_url: websiteUrl, category_slug: category },
    message: "Your published product has been updated."
  });
}

async function createOwnerListingSubmission(request, env) {
  if (!sameOrigin(request)) return fail("origin_not_allowed", 403, "This listing request is not allowed.");
  const user = await userFrom(request, env);
  const body = await readBody(request, 16000);
  const websiteName = String(body.website_name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const websiteUrl = normalizeOwnerHttpsUrl(body.website_url);
  const category = String(body.category_slug || "").trim().slice(0, 80);
  const productType = String(body.product_type || "").trim().toLowerCase();
  const allowedTypes = new Set(["tool","software","application","platform","business","service","resource","other"]);
  const shortDescription = String(body.short_description || "").trim().replace(/\s+/g, " ").slice(0, 180);
  const longDescription = String(body.long_description || "").trim().slice(0, 4000);
  const consent = body.consent === true;
  const logoUrl = normalizeOwnerHttpsUrl(body.logo_url, true);
  const coverUrl = normalizeOwnerHttpsUrl(body.cover_url, true);
  const features = ownerTextList(body.features, 8, 120);
  const tags = ownerTextList(body.tags, 8, 36);

  if (websiteName.length < 2) return fail("listing_name_invalid", 422, "Enter a product name between 2 and 80 characters.");
  if (!websiteUrl) return fail("listing_url_invalid", 422, "Enter a valid HTTPS website address.");
  if (!allowedTypes.has(productType)) return fail("listing_type_invalid", 422, "Choose a valid product type.");
  if (!/^[a-z0-9-]{2,80}$/.test(category)) return fail("listing_category_invalid", 422, "Choose a valid category.");
  if (shortDescription.length < 40) return fail("listing_summary_too_short", 422, "Write a short description of at least 40 characters.");
  if (longDescription.length < 80) return fail("listing_description_too_short", 422, "Write a full description of at least 80 characters.");
  if (!consent) return fail("listing_consent_required", 422, "Confirm that you own or are authorized to submit this product.");
  if (body.logo_url && !logoUrl) return fail("listing_logo_invalid", 422, "The logo address must use HTTPS.");
  if (body.cover_url && !coverUrl) return fail("listing_cover_invalid", 422, "The cover image address must use HTTPS.");
  if (!user.email || user.email_verified !== 1) return fail("verified_email_required", 403, "Verify your account email before submitting a listing.");

  const categoryRow = await env.DB.prepare(
    "SELECT slug FROM directory_categories WHERE slug=? LIMIT 1"
  ).bind(category).first();
  if (!categoryRow) return fail("listing_category_invalid", 422, "Choose one of the available product categories.");

  const urlKey = websiteUrl;
  const [duplicateSubmission, duplicateListing, recent] = await Promise.all([
    env.DB.prepare("SELECT id FROM directory_submissions WHERE url_key=? LIMIT 1").bind(urlKey).first(),
    env.DB.prepare("SELECT id FROM directory_sites WHERE url_key=? LIMIT 1").bind(urlKey).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS total FROM directory_submissions " +
      "WHERE lower(contact_email)=lower(?) AND submitted_at>=datetime('now','-1 day')"
    ).bind(user.email).first()
  ]);
  if (duplicateSubmission || duplicateListing) return fail("listing_already_submitted", 409, "This website already exists in Discover or is awaiting review.");
  if (Number(recent?.total || 0) >= 3) return fail("listing_submission_limit", 429, "You have reached the listing submission limit for today.");

  const id = crypto.randomUUID();
  const metadata = JSON.stringify({ source: "owner_studio", product_type: productType, owner_user_id: user.id });
  const statement = env.DB.prepare(
    "INSERT INTO directory_submissions (" +
    "id,website_url,url_key,website_name,category_slug,description,contact_email,status,consent_at," +
    "metadata_json,metadata_fetched_at,tagline,short_description,long_description,tags_json,pricing_model," +
    "platforms_json,favicon_url,image_url,gallery_json,github_url,documentation_url,social_url," +
    "source_type,owner_approval_status,owner_approved_at,detected_language,features_json" +
    ") VALUES (?,?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,?,CURRENT_TIMESTAMP,?,?,?,?,?,?,?,?,?,?,?,?," +
    "'owner_studio','approved',CURRENT_TIMESTAMP,'unknown',?)"
  ).bind(
    id, websiteUrl, urlKey, websiteName, category, shortDescription, user.email,
    metadata, shortDescription.slice(0, 100), shortDescription, longDescription,
    JSON.stringify(tags), "unknown", JSON.stringify(["Web"]), logoUrl, coverUrl, "[]",
    null, null, null, JSON.stringify(features)
  );
  try {
    await statement.run();
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("unique")) {
      return fail("listing_already_submitted", 409, "This website already exists in Discover or is awaiting review.");
    }
    throw error;
  }
  return json({
    ok: true,
    submission: { id, website_name: websiteName, website_url: websiteUrl, category_slug: category, status: "pending" },
    message: "Your listing has been submitted for editorial review. It will not appear publicly until approved."
  }, 201);
}

async function claimOwnerListing(request, env) {
  if (!sameOrigin(request)) return fail("origin_not_allowed", 403, "This ownership request is not allowed.");
  const user = await userFrom(request, env);
  const body = await readBody(request);
  const siteId = String(body.site_id || "").trim().slice(0, 80);
  if (!siteId) return fail("listing_required", 422, "Choose a listing to claim.");
  const candidate = await env.DB.prepare(
    "SELECT s.id,s.slug,s.website_name,d.contact_email FROM directory_sites s " +
    "JOIN directory_submissions d ON d.id=s.source_submission_id " +
    "WHERE s.id=? AND s.status='published' AND d.status='published' AND d.owner_approval_status='approved' LIMIT 1"
  ).bind(siteId).first();
  if (!candidate || String(candidate.contact_email || "").trim().toLowerCase() !== String(user.email || "").trim().toLowerCase()) {
    return fail("ownership_verification_required", 403, "This listing cannot be self-claimed by the signed-in verified email. Contact the Discover team for manual ownership review.");
  }
  const existing = await env.DB.prepare(
    "SELECT user_id FROM directory_site_owners WHERE site_id=? LIMIT 1"
  ).bind(siteId).first();
  if (existing && existing.user_id !== user.id) {
    return fail("listing_already_claimed", 409, "This listing is already linked to another owner account.");
  }
  await env.DB.prepare(
    "INSERT INTO directory_site_owners (site_id,user_id,claim_email) VALUES (?,?,?) " +
    "ON CONFLICT(site_id) DO NOTHING"
  ).bind(siteId,user.id,user.email).run();
  const verified = await env.DB.prepare(
    "SELECT site_id,user_id FROM directory_site_owners WHERE site_id=? AND user_id=? LIMIT 1"
  ).bind(siteId,user.id).first();
  if (!verified) return fail("ownership_claim_conflict", 409, "Ownership could not be linked. Contact Discover support.");
  return json({ ok: true, claimed: true, listing: { id:candidate.id, slug:candidate.slug, name:candidate.website_name } }, 201);
}

async function ownerAnalytics(request, env, url) {
  const user = await userFrom(request, env);
  const requestedDays = Number.parseInt(url.searchParams.get("days") || "30", 10);
  const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
  const owned = await env.DB.prepare(
    "SELECT s.id,s.slug,s.website_name,s.website_url FROM directory_site_owners o " +
    "JOIN directory_sites s ON s.id=o.site_id WHERE o.user_id=? AND s.status='published' ORDER BY s.website_name"
  ).bind(user.id).all();
  const sites = owned.results || [];
  if (!sites.length) {
    return json({
      ok: true, period_days: days, sites: [], summary: {
        impressions: 0, views: 0, outbound_clicks: 0, search_result_clicks: 0, shares: 0, saves: 0
      },
      integrations: { google_search_console: "not_connected", google_analytics: "not_connected", social_platforms: "not_connected", external_conversions: "not_connected" },
      data_state: "no_owned_listings"
    });
  }

  const series = await env.DB.prepare(
    "SELECT e.site_id,date(e.created_at) AS metric_date," +
    "SUM(CASE WHEN e.event_type IN ('listing_impression','campaign_impression') THEN 1 ELSE 0 END) AS impressions," +
    "SUM(CASE WHEN e.event_type='listing_view' THEN 1 ELSE 0 END) AS views," +
    "SUM(CASE WHEN e.event_type='outbound_click' THEN 1 ELSE 0 END) AS outbound_clicks," +
    "SUM(CASE WHEN e.event_type='search_result_click' THEN 1 ELSE 0 END) AS search_result_clicks," +
    "SUM(CASE WHEN e.event_type='campaign_click' THEN 1 ELSE 0 END) AS campaign_clicks," +
    "SUM(CASE WHEN e.event_type IN ('share_clicked','tracked_share_visit') THEN 1 ELSE 0 END) AS shares," +
    "SUM(CASE WHEN e.event_type='save_added' THEN 1 ELSE 0 END) AS saves " +
    "FROM nd_analytics_events e JOIN directory_site_owners o ON o.site_id=e.site_id " +
    "WHERE o.user_id=? AND e.created_at>=datetime('now',?) GROUP BY e.site_id,date(e.created_at) ORDER BY metric_date ASC"
  ).bind(user.id, "-" + days + " days").all();

  const totals = await env.DB.prepare(
    "SELECT SUM(CASE WHEN e.event_type IN ('listing_impression','campaign_impression') THEN 1 ELSE 0 END) AS impressions," +
    "SUM(CASE WHEN e.event_type='listing_view' THEN 1 ELSE 0 END) AS views," +
    "SUM(CASE WHEN e.event_type='outbound_click' THEN 1 ELSE 0 END) AS outbound_clicks," +
    "SUM(CASE WHEN e.event_type='search_result_click' THEN 1 ELSE 0 END) AS search_result_clicks," +
    "SUM(CASE WHEN e.event_type='campaign_click' THEN 1 ELSE 0 END) AS campaign_clicks," +
    "SUM(CASE WHEN e.event_type IN ('share_clicked','tracked_share_visit') THEN 1 ELSE 0 END) AS shares," +
    "SUM(CASE WHEN e.event_type='save_added' THEN 1 ELSE 0 END) AS saves " +
    "FROM nd_analytics_events e JOIN directory_site_owners o ON o.site_id=e.site_id " +
    "WHERE o.user_id=? AND e.created_at>=datetime('now',?)"
  ).bind(user.id, "-" + days + " days").first();

  const channelRows = await env.DB.prepare(
    "SELECT CASE WHEN e.campaign_id IS NULL THEN 'organic' ELSE 'sponsored' END AS channel," +
    "SUM(CASE WHEN e.event_type='listing_impression' OR e.event_type='campaign_impression' THEN 1 ELSE 0 END) AS impressions," +
    "SUM(CASE WHEN e.event_type='listing_view' THEN 1 ELSE 0 END) AS views," +
    "SUM(CASE WHEN e.event_type='outbound_click' THEN 1 ELSE 0 END) AS outbound_clicks," +
    "SUM(CASE WHEN e.event_type='search_result_click' THEN 1 ELSE 0 END) AS search_result_clicks," +
    "SUM(CASE WHEN e.event_type='campaign_click' THEN 1 ELSE 0 END) AS campaign_clicks," +
    "SUM(CASE WHEN e.event_type IN ('share_clicked','tracked_share_visit') THEN 1 ELSE 0 END) AS shares," +
    "SUM(CASE WHEN e.event_type='save_added' THEN 1 ELSE 0 END) AS saves " +
    "FROM nd_analytics_events e JOIN directory_site_owners o ON o.site_id=e.site_id " +
    "WHERE o.user_id=? AND e.created_at>=datetime('now',?) GROUP BY channel"
  ).bind(user.id, "-" + days + " days").all();
  const channelBreakdown = {
    organic: { impressions: 0, views: 0, outbound_clicks: 0, search_result_clicks: 0, campaign_clicks: 0, shares: 0, saves: 0 },
    sponsored: { impressions: 0, views: 0, outbound_clicks: 0, search_result_clicks: 0, campaign_clicks: 0, shares: 0, saves: 0 }
  };
  for (const row of channelRows.results || []) {
    const channel = row.channel === "sponsored" ? "sponsored" : "organic";
    for (const metric of Object.keys(channelBreakdown[channel])) {
      channelBreakdown[channel][metric] = Number(row[metric]) || 0;
    }
  }

  return json({
    ok: true,
    period_days: days,
    sites,
    channel_breakdown: channelBreakdown,
    summary: {
      impressions: Number(totals?.impressions) || 0,
      views: Number(totals?.views) || 0,
      outbound_clicks: Number(totals?.outbound_clicks) || 0,
      search_result_clicks: Number(totals?.search_result_clicks) || 0,
      shares: Number(totals?.shares) || 0,
      saves: Number(totals?.saves) || 0
    },
    time_series: series.results || [],
    integrations: { google_search_console: "not_connected", google_analytics: "not_connected", social_platforms: "not_connected", external_conversions: "not_connected" },
    generated_at: new Date().toISOString(),
    data_state: Number(totals?.impressions || 0) + Number(totals?.views || 0) + Number(totals?.outbound_clicks || 0) > 0 ? "measured" : "no_data_yet"
  });
}

async function ownerCampaigns(request, env) {
  const user = await userFrom(request, env);
  const result = await env.DB.prepare(
    "SELECT c.id,c.site_id,s.slug,s.website_name,c.campaign_name,c.objective,c.audience_region,c.placement,c.package_id,c.budget_cents,c.currency,c.duration_days,c.badge,c.articles_entitled,c.status,c.starts_at,c.ends_at,c.created_at,p.status AS payment_status,p.provider_capture_status,p.provider_capture_reason," +
    "(SELECT COUNT(*) FROM nd_campaign_article_entitlements a WHERE a.campaign_id=c.id) AS article_slots," +
    "(SELECT COUNT(*) FROM nd_campaign_article_entitlements a WHERE a.campaign_id=c.id AND a.status='published') AS articles_published " +
    "FROM nd_campaigns c JOIN directory_sites s ON s.id=c.site_id LEFT JOIN nd_campaign_payments p ON p.campaign_id=c.id WHERE c.owner_user_id=? ORDER BY c.created_at DESC LIMIT 100"
  ).bind(user.id).all();
  const origin = new URL(request.url).origin;
  const campaigns = (result.results || []).map(campaign => {
    const now = Date.now();
    const starts = campaign.starts_at ? Date.parse(campaign.starts_at) : NaN;
    const ends = campaign.ends_at ? Date.parse(campaign.ends_at) : NaN;
    const active = campaign.status === "active" && Number.isFinite(starts) && Number.isFinite(ends) && starts <= now && ends > now;
    const launchKitEligible = campaign.package_id === "gold" || campaign.package_id === "diamond";
    return {
      ...campaign,
      tracked_url: active && launchKitEligible
        ? new URL(
            "/item/" + encodeURIComponent(campaign.slug) + "/?src=share&campaign=" + encodeURIComponent(campaign.id),
            origin
          ).href
        : null
    };
  });
  return json({ ok: true, campaigns });
}

async function createCampaign(request, env) {
  if (!sameOrigin(request)) return fail("origin_not_allowed", 403, "This campaign request is not allowed.");
  const user = await userFrom(request, env);
  const body = await readBody(request);
  const siteId = String(body.site_id || "").slice(0, 80);
  const campaignName = String(body.campaign_name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const objective = String(body.objective || "discovery");
  const region = String(body.region || "global");
  const placement = String(body.placement || "featured");
  const rawBudget = Number(body.budget);
  if (!siteId || campaignName.length < 3 || !Number.isFinite(rawBudget)) return fail("invalid_campaign", 422, "Choose a listing, name the campaign and enter a budget.");
  if (!["visibility","traffic","discovery"].includes(objective)) return fail("invalid_objective", 422, "Choose a supported campaign objective.");
  if (!["global","africa","europe","north_america","asia_pacific","latin_america"].includes(region)) return fail("invalid_region", 422, "Choose a supported audience region.");
  if (!["featured","category"].includes(placement)) return fail("invalid_placement", 422, "Choose a supported campaign placement.");
  const cents = Math.round(rawBudget * 100);
  if (Math.abs(rawBudget * 100 - cents) > 0.0001 || cents < 100 || cents > 5000) {
    return fail("budget_out_of_range", 422, "Campaign budgets must be between US$1.00 and US$50.00.");
  }
  const pack = packageFor(cents);
  if (!pack) return fail("invalid_package", 422, "The selected budget does not match an available campaign package.");

  const site = await env.DB.prepare(
    "SELECT s.id,s.website_name FROM directory_sites s JOIN directory_site_owners o ON o.site_id=s.id " +
    "WHERE s.id=? AND o.user_id=? AND s.status='published' LIMIT 1"
  ).bind(siteId, user.id).first();
  if (!site) return fail("listing_not_owned", 403, "Only a published listing owned by your verified account can be promoted.");

  const campaignId = crypto.randomUUID();
  const benefits = {
    package: pack.id,
    name: pack.name,
    badge: pack.badge || null,
    duration_days: pack.duration,
    articles_entitled: pack.articles,
    sponsored_label: true,
    paid_featured_priority: true,
    organic_ranking_boost: false,
    launch_kit: pack.id === "gold" || pack.id === "diamond",
    placement,
    objective,
    audience_region: region,
    traffic_or_sales_guaranteed: false
  };

  const statements = [
    env.DB.prepare(
      "INSERT INTO nd_campaigns (id,site_id,owner_user_id,package_id,campaign_name,objective,audience_region,placement,budget_cents,currency,duration_days,badge,articles_entitled,benefits_json,status) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(campaignId, site.id, user.id, pack.id, campaignName, objective, region, placement, cents, "USD", pack.duration, pack.badge, pack.articles, JSON.stringify(benefits), "draft")
  ];

  for (let slot = 1; slot <= pack.articles; slot++) {
    statements.push(env.DB.prepare(
      "INSERT INTO nd_campaign_article_entitlements (id,campaign_id,site_id,owner_user_id,slot_number,status) VALUES (?,?,?,?,?,'available')"
    ).bind(crypto.randomUUID(), campaignId, site.id, user.id, slot));
  }
  await env.DB.batch(statements);

  return json({
    ok: true,
    campaign: {
      id: campaignId,
      site_id: site.id,
      listing_name: site.website_name,
      package: pack.id,
      name: pack.name,
      campaign_name: campaignName,
      objective,
      audience_region: region,
      placement,
      budget_cents: cents,
      currency: "USD",
      duration_days: pack.duration,
      badge: pack.badge || null,
      articles_entitled: pack.articles,
      status: "draft"
    },
    next_step: "payment_not_enabled",
    message: "Campaign draft saved. No payment has been created or taken."
  }, 201);
}

async function ownerCompetitors(request, env, url) {
  const user = await userFrom(request, env);
  const siteId = String(url.searchParams.get("site_id") || "").trim().slice(0, 80);
  if (siteId) {
    const owned = await env.DB.prepare(
      "SELECT id FROM directory_sites s JOIN directory_site_owners o ON o.site_id=s.id " +
      "WHERE s.id=? AND o.user_id=? AND s.status='published' LIMIT 1"
    ).bind(siteId, user.id).first();
    if (!owned) return fail("listing_not_owned", 403, "Only your own published listing can be benchmarked.");
  }
  const query = siteId
    ? "SELECT c.id,c.site_id,s.website_name AS own_listing_name,s.website_url AS own_listing_url,s.category_slug AS own_listing_category,s.short_description AS own_listing_summary,s.pricing_model AS own_listing_pricing_model,c.competitor_name,c.competitor_url,c.normalized_host,c.pricing_notes,c.strengths_notes,c.opportunity_notes,c.positioning_notes,c.last_reviewed_at,c.created_at,c.updated_at " +
      "FROM nd_competitors c JOIN directory_sites s ON s.id=c.site_id WHERE c.owner_user_id=? AND c.site_id=? ORDER BY c.updated_at DESC"
    : "SELECT c.id,c.site_id,s.website_name AS own_listing_name,s.website_url AS own_listing_url,s.category_slug AS own_listing_category,s.short_description AS own_listing_summary,s.pricing_model AS own_listing_pricing_model,c.competitor_name,c.competitor_url,c.normalized_host,c.pricing_notes,c.strengths_notes,c.opportunity_notes,c.positioning_notes,c.last_reviewed_at,c.created_at,c.updated_at " +
      "FROM nd_competitors c JOIN directory_sites s ON s.id=c.site_id WHERE c.owner_user_id=? ORDER BY c.updated_at DESC";
  const result = siteId
    ? await env.DB.prepare(query).bind(user.id, siteId).all()
    : await env.DB.prepare(query).bind(user.id).all();
  return json({
    ok: true,
    competitors: result.results || [],
    data_note: "Competitor records contain public website references and owner-entered research notes only. Third-party traffic, sales and private analytics are not available."
  });
}

function normalizeCompetitorUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname) return null;
    const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    if (
      hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") || hostname.endsWith(".internal") ||
      hostname.includes(":") || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname) ||
      !hostname.includes(".")
    ) return null;
    return { url: url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/+$/, "")), host: hostname };
  } catch { return null; }
}

async function createCompetitor(request, env) {
  if (!sameOrigin(request)) return fail("origin_not_allowed", 403, "This competitor request is not allowed.");
  const user = await userFrom(request, env);
  const body = await readBody(request);
  const siteId = String(body.site_id || "").trim().slice(0, 80);
  const competitorName = String(body.competitor_name || "").trim().replace(/\s+/g, " ").slice(0, 100);
  const normalized = normalizeCompetitorUrl(body.competitor_url);
  const fields = {
    pricing_notes: String(body.pricing_notes || "").trim().slice(0, 800),
    strengths_notes: String(body.strengths_notes || "").trim().slice(0, 1200),
    opportunity_notes: String(body.opportunity_notes || "").trim().slice(0, 1200),
    positioning_notes: String(body.positioning_notes || "").trim().slice(0, 1200)
  };
  if (!siteId || competitorName.length < 2 || !normalized) {
    return fail("invalid_competitor", 422, "Choose your listing, enter the competitor name and provide a public HTTPS website URL.");
  }
  const owned = await env.DB.prepare(
    "SELECT s.id FROM directory_sites s JOIN directory_site_owners o ON o.site_id=s.id " +
    "WHERE s.id=? AND o.user_id=? AND s.status='published' LIMIT 1"
  ).bind(siteId, user.id).first();
  if (!owned) return fail("listing_not_owned", 403, "Only a published listing owned by your verified account can have competitor records.");
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(
      "INSERT INTO nd_competitors (id,owner_user_id,site_id,competitor_name,competitor_url,normalized_host,pricing_notes,strengths_notes,opportunity_notes,positioning_notes,last_reviewed_at) " +
      "VALUES (?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP) " +
      "ON CONFLICT(owner_user_id,site_id,normalized_host) DO UPDATE SET " +
      "competitor_name=excluded.competitor_name,competitor_url=excluded.competitor_url,pricing_notes=excluded.pricing_notes," +
      "strengths_notes=excluded.strengths_notes,opportunity_notes=excluded.opportunity_notes,positioning_notes=excluded.positioning_notes," +
      "last_reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP"
    ).bind(id,user.id,siteId,competitorName,normalized.url,normalized.host,fields.pricing_notes,fields.strengths_notes,fields.opportunity_notes,fields.positioning_notes).run();
  } catch {
    return fail("competitor_save_failed", 500, "The competitor record could not be saved. No public data was changed.");
  }
  const saved = await env.DB.prepare(
    "SELECT id,site_id,competitor_name,competitor_url,normalized_host,pricing_notes,strengths_notes,opportunity_notes,positioning_notes,last_reviewed_at,updated_at " +
    "FROM nd_competitors WHERE owner_user_id=? AND site_id=? AND normalized_host=? LIMIT 1"
  ).bind(user.id,siteId,normalized.host).first();
  return json({ ok: true, competitor: saved }, 201);
}

async function deleteCompetitor(request, env, id) {
  if (!sameOrigin(request)) return fail("origin_not_allowed", 403, "This competitor request is not allowed.");
  const user = await userFrom(request, env);
  const result = await env.DB.prepare(
    "DELETE FROM nd_competitors WHERE id=? AND owner_user_id=?"
  ).bind(id, user.id).run();
  if (!Number(result?.meta?.changes || 0)) return fail("competitor_not_found", 404, "This competitor record was not found in your workspace.");
  return json({ ok: true, deleted: true });
}

async function publicCategories(env) {
  const result = await env.DB.prepare(
    "SELECT slug,name,description,sort_order FROM directory_categories WHERE is_active=1 ORDER BY sort_order,name"
  ).all();
  return json({ ok: true, categories: result.results || [] }, 200, { "cache-control": "public, max-age=300, s-maxage=600" });
}

async function firebaseConfig(env) {
  const config = {
    apiKey: String(env.FIREBASE_API_KEY || ""),
    authDomain: String(env.FIREBASE_AUTH_DOMAIN || "studio-5739835328-3b0c7.firebaseapp.com"),
    projectId: String(env.FIREBASE_PROJECT_ID || PROJECT_ID),
    appId: String(env.FIREBASE_WEB_APP_ID || "")
  };
  if (!config.apiKey || !config.authDomain || !config.projectId || !config.appId) {
    return fail("sign_in_unavailable", 503, "Sign-in is temporarily unavailable. Please try again shortly.");
  }
  return json({
    ok: true,
    configured: true,
    ...config,
    analyticsAppId: config.appId,
    measurementId: "G-4N8P7EJW4D"
  });
}


const PAYPAL_SANDBOX_API = "https://api-m.sandbox.paypal.com";
const PAYPAL_LIVE_API = "https://api-m.paypal.com";
const paypalTokenCache = new Map();

function paypalConfiguration(env) {
  const mode = String(env.PAYPAL_ENVIRONMENT || "sandbox").toLowerCase();
  const apiBase = mode === "live" ? PAYPAL_LIVE_API
    : mode === "sandbox" ? PAYPAL_SANDBOX_API : "";
  const credentialsPresent = Boolean(env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET);
  return { mode, apiBase, credentialsPresent, ready: Boolean(apiBase && credentialsPresent) };
}

async function paypalAccessToken(env) {
  const config = paypalConfiguration(env);
  if (!config.apiBase) {
    throw Object.assign(new Error("paypal_environment_invalid"), { status: 503, code: "paypal_environment_invalid" });
  }
  if (!config.credentialsPresent) {
    throw Object.assign(new Error("paypal_credentials_required"), { status: 503, code: "paypal_credentials_required" });
  }

  const cacheKey = config.mode + ":" + String(env.PAYPAL_CLIENT_ID);
  const cached = paypalTokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() + 60000) return cached.value;

  const auth = btoa(String(env.PAYPAL_CLIENT_ID) + ":" + String(env.PAYPAL_CLIENT_SECRET));
  let response;
  try {
    response = await fetch(config.apiBase + "/v1/oauth2/token", {
      method: "POST",
      headers: {
        authorization: "Basic " + auth,
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json"
      },
      body: "grant_type=client_credentials"
    });
  } catch {
    throw Object.assign(new Error("paypal_unreachable"), { status: 503, code: "paypal_unreachable" });
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || typeof payload.access_token !== "string") {
    paypalTokenCache.delete(cacheKey);
    throw Object.assign(new Error("paypal_provider_auth_failed"), { status: 503, code: "paypal_provider_auth_failed" });
  }
  paypalTokenCache.set(cacheKey, {
    value: payload.access_token,
    expiresAt: Date.now() + Math.max(60, Number(payload.expires_in) || 300) * 1000
  });
  return payload.access_token;
}

async function paypalRequest(env, token, path, options = {}) {
  const config = paypalConfiguration(env);
  if (!config.apiBase) {
    throw Object.assign(new Error("paypal_environment_invalid"), { status: 503, code: "paypal_environment_invalid" });
  }
  const headers = {
    authorization: "Bearer " + token,
    accept: "application/json",
    ...(options.headers || {})
  };
  const request = { method: options.method || "GET", headers };
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    request.body = JSON.stringify(options.body);
  }
  let response;
  try {
    response = await fetch(config.apiBase + path, request);
  } catch {
    throw Object.assign(new Error("paypal_unreachable"), { status: 503, code: "paypal_unreachable" });
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const providerStatus = Number(response.status) || 0;
    const code = providerStatus === 401 ? "paypal_provider_auth_failed"
      : providerStatus === 403 ? "paypal_permissions_missing"
      : providerStatus === 404 ? "paypal_resource_not_found"
      : providerStatus === 400 || providerStatus === 422 ? "paypal_request_invalid"
      : providerStatus === 429 ? "paypal_rate_limited"
      : "paypal_request_failed";
    const status = [401, 403, 429].includes(providerStatus) ? 503 : 502;
    throw Object.assign(new Error(code), { status, code, providerStatus });
  }
  return payload;
}

async function ensurePaypalWebhook(env, token) {
  const config = paypalConfiguration(env);
  if (!config.apiBase) {
    throw Object.assign(new Error("paypal_environment_invalid"), { status: 503, code: "paypal_environment_invalid" });
  }
  const webhookKey = "paypal_" + config.mode + "_webhook_id";
  const existing = await env.DB.prepare(
    "SELECT config_value FROM nd_payment_provider_config WHERE config_key=? LIMIT 1"
  ).bind(webhookKey).first();

  const webhookUrl = String(env.PAYPAL_WEBHOOK_URL || "").trim();
  let webhook;
  let canonical;
  try {
    webhook = new URL(webhookUrl);
    canonical = new URL(String(env.DIRECTORY_CANONICAL_ORIGIN || ""));
  } catch {
    throw Object.assign(new Error("paypal_webhook_url_not_configured"), { status: 503, code: "paypal_webhook_url_not_configured" });
  }
  const productionHostMismatch = config.mode === "live" && /(^|\.)test\.|staging|preview/i.test(webhook.hostname);
  if (
    webhook.protocol !== "https:" ||
    canonical.protocol !== "https:" ||
    webhook.origin !== canonical.origin ||
    webhook.pathname !== "/api/payments/webhook" ||
    webhook.search ||
    webhook.hash ||
    productionHostMismatch
  ) {
    throw Object.assign(new Error("paypal_webhook_url_not_configured"), { status: 503, code: "paypal_webhook_url_not_configured" });
  }

  const eventTypes = [
    { name: "CHECKOUT.ORDER.APPROVED" },
    { name: "CHECKOUT.PAYMENT-APPROVAL.REVERSED" },
    { name: "PAYMENT.CAPTURE.PENDING" },
    { name: "PAYMENT.CAPTURE.COMPLETED" },
    { name: "PAYMENT.CAPTURE.DENIED" },
    { name: "PAYMENT.CAPTURE.REFUNDED" },
    { name: "PAYMENT.CAPTURE.REVERSED" }
  ];

  if (existing?.config_value) {
    try {
      const current = await paypalRequest(
        env,
        token,
        "/v1/notifications/webhooks/" + encodeURIComponent(existing.config_value)
      );
      const subscribed = new Set((current.event_types || []).map(item => String(item.name || "")));
      if (current.url === webhookUrl && eventTypes.every(item => subscribed.has(item.name))) {
        return existing.config_value;
      }
    } catch (error) {
      if (error?.code !== "paypal_resource_not_found") throw error;
    }
  }

  const created = await paypalRequest(env, token, "/v1/notifications/webhooks", {
    method: "POST",
    headers: { "paypal-request-id": crypto.randomUUID() },
    body: { url: webhookUrl, event_types: eventTypes }
  });
  if (typeof created.id !== "string" || !created.id) {
    throw Object.assign(new Error("paypal_webhook_registration_failed"), { status: 502, code: "paypal_webhook_registration_failed" });
  }
  await env.DB.prepare(
    "INSERT INTO nd_payment_provider_config (config_key,config_value) VALUES (?,?) " +
    "ON CONFLICT(config_key) DO UPDATE SET config_value=excluded.config_value,updated_at=CURRENT_TIMESTAMP"
  ).bind(webhookKey, created.id).run();
  return created.id;
}

function campaignPaymentQuery() {
  return "SELECT p.id AS payment_id,p.campaign_id,p.provider_order_id,p.provider_capture_id,p.amount_cents,p.currency,p.status AS payment_status," +
    "c.owner_user_id,c.site_id,c.package_id,c.duration_days,c.status AS campaign_status,c.campaign_name,s.website_name " +
    "FROM nd_campaign_payments p JOIN nd_campaigns c ON c.id=p.campaign_id " +
    "JOIN directory_sites s ON s.id=c.site_id ";
}

function amountMatches(value, cents) {
  return typeof value === "string" && /^\d+\.\d{2}$/.test(value) && Math.round(Number(value) * 100) === Number(cents);
}

async function validatePaypalCapture(payment, capture) {
  const amount = capture?.amount || {};
  if (
    !capture?.id ||
    amount.currency_code !== "USD" ||
    !amountMatches(amount.value, payment.amount_cents)
  ) {
    throw Object.assign(new Error("paypal_capture_not_verified"), { status: 409, code: "paypal_capture_not_verified" });
  }
  return amount;
}

async function recordPendingPaypalCapture(env, payment, orderId, capture) {
  await validatePaypalCapture(payment, capture);
  const reason = String(capture.status_details?.reason || "").slice(0, 80) || null;
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE nd_campaign_payments SET provider_order_id=?,provider_capture_id=?,provider_capture_status='PENDING'," +
      "provider_capture_reason=?,status='review',verified_at=NULL,updated_at=CURRENT_TIMESTAMP " +
      "WHERE campaign_id=? AND status IN ('created','approved','review')"
    ).bind(orderId, capture.id, reason, payment.campaign_id),
    env.DB.prepare("UPDATE nd_campaign_payment_orders SET status='review',updated_at=CURRENT_TIMESTAMP WHERE provider_order_id=?").bind(orderId)
  ]);
  return {capture_id:capture.id,status:"review",capture_status:"PENDING",capture_reason:reason,campaign_id:payment.campaign_id};
}

async function recordFailedPaypalCapture(env, payment, orderId, capture) {
  await validatePaypalCapture(payment, capture);
  const providerStatus = String(capture.status || "FAILED").slice(0, 24);
  const reason = String(capture.status_details?.reason || "").slice(0, 80) || null;
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE nd_campaign_payments SET provider_order_id=?,provider_capture_id=?,provider_capture_status=?," +
      "provider_capture_reason=?,status='failed',updated_at=CURRENT_TIMESTAMP " +
      "WHERE campaign_id=? AND status IN ('created','approved','review','failed')"
    ).bind(orderId, capture.id, providerStatus, reason, payment.campaign_id),
    env.DB.prepare("UPDATE nd_campaign_payment_orders SET status='failed',updated_at=CURRENT_TIMESTAMP WHERE provider_order_id=?").bind(orderId)
  ]);
  return {capture_id:capture.id,status:"failed",capture_status:providerStatus,capture_reason:reason,campaign_id:payment.campaign_id};
}

async function applyCompletedPaypalCapture(env, payment, orderId, capture) {
  await validatePaypalCapture(payment, capture);
  if (capture.status !== "COMPLETED") throw Object.assign(new Error("paypal_capture_not_verified"),{status:409,code:"paypal_capture_not_verified"});
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE nd_campaign_payments SET provider_order_id=?,provider_capture_id=?,provider_capture_status='COMPLETED'," +
      "provider_capture_reason=NULL,status='captured',verified_at=CURRENT_TIMESTAMP," +
      "captured_at=COALESCE(captured_at,CURRENT_TIMESTAMP),updated_at=CURRENT_TIMESTAMP " +
      "WHERE campaign_id=? AND status IN ('created','approved','review','captured')"
    ).bind(orderId,capture.id,payment.campaign_id),
    env.DB.prepare("UPDATE nd_campaign_payment_orders SET status='captured',updated_at=CURRENT_TIMESTAMP WHERE provider_order_id=?").bind(orderId),
    env.DB.prepare(
      "UPDATE nd_campaigns SET status='active',starts_at=COALESCE(starts_at,CURRENT_TIMESTAMP)," +
      "ends_at=COALESCE(ends_at,datetime('now','+' || duration_days || ' days')),updated_at=CURRENT_TIMESTAMP " +
      "WHERE id=? AND status IN ('draft','pending_payment','active')"
    ).bind(payment.campaign_id)
  ]);
  const confirmed=await env.DB.prepare("SELECT status,provider_capture_id,captured_at FROM nd_campaign_payments WHERE campaign_id=? LIMIT 1").bind(payment.campaign_id).first();
  if(confirmed?.status!=="captured"||confirmed.provider_capture_id!==capture.id)throw Object.assign(new Error("payment_record_not_updated"),{status:503,code:"payment_record_not_updated"});
  return {capture_id:confirmed.provider_capture_id,status:confirmed.status,captured_at:confirmed.captured_at,campaign_id:payment.campaign_id};
}

async function capturePaypalOrder(env, payment, {allowNewCapture=true}={}) {
  const token = await paypalAccessToken(env);
  const order = await paypalRequest(env, token, "/v2/checkout/orders/" + encodeURIComponent(payment.provider_order_id));
  if (!["APPROVED", "COMPLETED"].includes(String(order.status || ""))) {
    throw Object.assign(new Error("paypal_order_not_approved"), { status: 409, code: "paypal_order_not_approved" });
  }
  const purchase = (order.purchase_units || []).find(unit =>
    unit.custom_id === payment.campaign_id || unit.reference_id === payment.campaign_id
  );
  if (
    !purchase ||
    purchase.amount?.currency_code !== "USD" ||
    !amountMatches(purchase.amount?.value, payment.amount_cents)
  ) {
    throw Object.assign(new Error("paypal_order_amount_mismatch"), { status: 409, code: "paypal_order_amount_mismatch" });
  }

  // A prior capture can be PENDING even while the parent order is COMPLETED.
  // Reuse its reference and never issue a second capture while it is unsettled.
  let captures = purchase.payments?.captures || [];
  let capture = captures.find(item => item.status === "COMPLETED") ||
    captures.find(item => item.status === "PENDING") ||
    captures.find(item => ["DECLINED", "FAILED"].includes(item.status));

  if (!capture && order.status === "APPROVED") {
    if (!allowNewCapture) {
      return {
        campaign_id: payment.campaign_id,
        status: "review",
        capture_status: "NOT_CAPTURED",
        capture_reason: "another_campaign_order_is_pending"
      };
    }
    const captured = await paypalRequest(env, token,
      "/v2/checkout/orders/" + encodeURIComponent(payment.provider_order_id) + "/capture",
      {
        method: "POST",
        headers: { "paypal-request-id": "nexauren-capture-" + payment.provider_order_id },
        body: {}
      }
    );
    const capturedPurchase = (captured.purchase_units || []).find(unit =>
      unit.custom_id === payment.campaign_id || unit.reference_id === payment.campaign_id
    );
    captures = capturedPurchase?.payments?.captures || [];
    capture = captures.find(item => item.status === "COMPLETED") ||
      captures.find(item => item.status === "PENDING") ||
      captures.find(item => ["DECLINED", "FAILED"].includes(item.status));
  }

  if (!capture) {
    throw Object.assign(new Error("paypal_capture_pending"), { status: 409, code: "paypal_capture_pending" });
  }
  if (capture.status === "COMPLETED") {
    return await applyCompletedPaypalCapture(env, payment, payment.provider_order_id, capture);
  }
  if (capture.status === "PENDING") {
    const refreshedCapture = await paypalRequest(env, token,
      "/v2/payments/captures/" + encodeURIComponent(capture.id)
    );
    if (refreshedCapture.id !== capture.id) {
      throw Object.assign(new Error("paypal_capture_not_verified"), {status:409,code:"paypal_capture_not_verified"});
    }
    if (refreshedCapture.status === "COMPLETED") {
      return await applyCompletedPaypalCapture(env, payment, payment.provider_order_id, refreshedCapture);
    }
    if (["DECLINED", "FAILED"].includes(refreshedCapture.status)) {
      return await recordFailedPaypalCapture(env, payment, payment.provider_order_id, refreshedCapture);
    }
    if (refreshedCapture.status !== "PENDING") {
      throw Object.assign(new Error("paypal_capture_not_verified"), {status:409,code:"paypal_capture_not_verified"});
    }
    return await recordPendingPaypalCapture(env, payment, payment.provider_order_id, refreshedCapture);
  }
  if (["DECLINED", "FAILED"].includes(capture.status)) {
    return await recordFailedPaypalCapture(env, payment, payment.provider_order_id, capture);
  }
  throw Object.assign(new Error("paypal_capture_not_verified"), { status: 409, code: "paypal_capture_not_verified" });
}

async function createPaypalOrder(request, env) {
  if (!sameOrigin(request)) return fail("origin_not_allowed",403,"This payment request is not allowed.");
  const user=await userFrom(request,env);
  const body=await readBody(request);
  const campaignId=String(body.campaign_id||"").trim().slice(0,80);
  if(!campaignId)return fail("campaign_required",422,"Choose a saved campaign before starting checkout.");
  const campaign=await env.DB.prepare(
    "SELECT c.id,c.site_id,c.owner_user_id,c.package_id,c.campaign_name,c.budget_cents,c.currency,c.duration_days,c.status,s.website_name "+
    "FROM nd_campaigns c JOIN directory_sites s ON s.id=c.site_id WHERE c.id=? AND c.owner_user_id=? AND s.status='published' LIMIT 1"
  ).bind(campaignId,user.id).first();
  if(!campaign)return fail("campaign_not_found",404,"This campaign does not belong to the signed-in owner.");
  if(!["draft","pending_payment"].includes(campaign.status))return fail("campaign_not_payable",409,"This campaign is not waiting for payment.");
  const existing=await env.DB.prepare(
    "SELECT id AS payment_id,campaign_id,provider_order_id,amount_cents,currency,status AS payment_status "+
    "FROM nd_campaign_payments WHERE campaign_id=? LIMIT 1"
  ).bind(campaignId).first();
  if(existing?.payment_status==="captured")return fail("payment_already_captured",409,"This campaign has already been paid.");

  const unresolved=await env.DB.prepare(
    "SELECT provider_order_id,status FROM nd_campaign_payment_orders WHERE campaign_id=? AND status='review' ORDER BY created_at DESC LIMIT 1"
  ).bind(campaignId).first();
  if(unresolved?.provider_order_id){
    const payment=await env.DB.prepare(campaignPaymentQuery()+"WHERE p.campaign_id=? LIMIT 1").bind(campaignId).first();
    const result=await capturePaypalOrder(env,{...payment,provider_order_id:unresolved.provider_order_id,payment_status:"review"},{allowNewCapture:false});
    return json({ok:true,payment:result,reused:true});
  }
  if(existing?.payment_status==="review"){
    return json({ok:true,payment:{campaign_id:campaignId,status:"review",capture_status:"PENDING",capture_reason:"awaiting_provider_settlement"},reused:true});
  }

  const token=await paypalAccessToken(env);
  await ensurePaypalWebhook(env,token);
  if(existing?.provider_order_id&&["created","approved"].includes(existing.payment_status)){
    const priorOrder=await paypalRequest(env, token,"/v2/checkout/orders/"+encodeURIComponent(existing.provider_order_id));
    if(["CREATED","PAYER_ACTION_REQUIRED"].includes(String(priorOrder.status||""))){
      const approval=(priorOrder.links||[]).find(link=>link.rel==="approve"||link.rel==="payer-action");
      if(approval?.href)return json({ok:true,order_id:priorOrder.id,approval_url:approval.href,reused:true});
    }
    if(["APPROVED","COMPLETED"].includes(String(priorOrder.status||""))){
      const payment=await env.DB.prepare(campaignPaymentQuery()+"WHERE p.campaign_id=? LIMIT 1").bind(campaignId).first();
      const result=await capturePaypalOrder(env,payment);
      return json({ok:true,payment:result,already_approved:true,reused:true});
    }
    return fail("payment_already_in_progress",409,"A previous PayPal order must be reconciled before another payment can be started.");
  }

  const origin=new URL(request.url).origin;
  const invoiceId="NEX-"+campaignId.slice(0,8)+"-"+crypto.randomUUID().slice(0,8);
  const created=await paypalRequest(env, token,"/v2/checkout/orders",{
    method:"POST",
    headers:{"paypal-request-id":"nexauren-order-"+campaignId+"-"+crypto.randomUUID()},
    body:{
      intent:"CAPTURE",
      purchase_units:[{
        reference_id:campaignId,
        custom_id:campaignId,
        invoice_id:invoiceId,
        description:"Nexauren Discover "+campaign.package_id+" campaign",
        amount:{currency_code:"USD",value:(Number(campaign.budget_cents)/100).toFixed(2)}
      }],
      payment_source:{paypal:{experience_context:{
        brand_name:"Nexauren Discover",locale:"en-US",landing_page:"NO_PREFERENCE",
        user_action:"PAY_NOW",shipping_preference:"NO_SHIPPING",
        return_url:origin+"/payment/success/",
        cancel_url:origin+"/payment/cancelled/?campaign="+encodeURIComponent(campaignId)
      }}}
    }
  });
  const acceptedOrderStatuses=new Set(["CREATED","PAYER_ACTION_REQUIRED"]);
  if(!acceptedOrderStatuses.has(created.status)||typeof created.id!=="string")throw Object.assign(new Error("paypal_order_creation_failed"),{status:502,code:"paypal_order_creation_failed"});
  const approval=(created.links||[]).find(link=>link.rel==="approve"||link.rel==="payer-action");
  if(!approval?.href)throw Object.assign(new Error("paypal_approval_link_missing"),{status:502,code:"paypal_approval_link_missing"});

  await env.DB.batch([
    env.DB.prepare("INSERT INTO nd_campaign_payment_orders (provider_order_id,campaign_id,amount_cents,currency,status) VALUES (?,?,?,'USD','created')").bind(created.id,campaignId,campaign.budget_cents),
    env.DB.prepare(
      "INSERT INTO nd_campaign_payments (id,campaign_id,provider,provider_order_id,amount_cents,currency,status) VALUES (?,?, 'paypal', ?, ?, 'USD', 'created') "+
      "ON CONFLICT(campaign_id) DO UPDATE SET provider_order_id=excluded.provider_order_id,provider_capture_id=NULL,provider_capture_status=NULL,"+
      "provider_capture_reason=NULL,amount_cents=excluded.amount_cents,currency='USD',status='created',verified_at=NULL,captured_at=NULL,updated_at=CURRENT_TIMESTAMP"
    ).bind(crypto.randomUUID(),campaignId,created.id,campaign.budget_cents),
    env.DB.prepare("UPDATE nd_campaigns SET status='pending_payment',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='draft'").bind(campaignId)
  ]);
  return json({ok:true,order_id:created.id,approval_url:approval.href,amount_cents:Number(campaign.budget_cents),currency:"USD",mode:paypalConfiguration(env).mode},201);
}

async function verifyPaypalProvider(request, env) {
  if (!sameOrigin(request)) return fail("origin_not_allowed", 403, "This verification request is not allowed.");
  const user = await userFrom(request, env);
  const membership = await env.DB.prepare(
    "SELECT role FROM admin_memberships WHERE user_id=? AND is_active=1 LIMIT 1"
  ).bind(user.id).first();
  if (!membership || !["owner","administrator"].includes(membership.role)) {
    return fail("admin_access_required", 403, "Only authorized Nexauren administrators can verify the payment connection.");
  }
  const token = await paypalAccessToken(env);
  const webhookId = await ensurePaypalWebhook(env, token);
  return json({
    ok: true,
    mode: paypalConfiguration(env).mode,
    credentials_verified: true,
    webhook_configured: Boolean(webhookId),
    checkout_ready: true
  });
}

async function capturePaypalOrderRoute(request, env) {
  if(!sameOrigin(request))return fail("origin_not_allowed",403,"This payment request is not allowed.");
  const user=await userFrom(request,env);
  const body=await readBody(request);
  const orderId=String(body.order_id||"").trim().slice(0,80);
  if(!orderId)return fail("order_id_required",422,"The PayPal order reference is missing.");
  const payment=await env.DB.prepare(
    campaignPaymentQuery()+"JOIN nd_campaign_payment_orders po ON po.campaign_id=p.campaign_id WHERE po.provider_order_id=? AND c.owner_user_id=? LIMIT 1"
  ).bind(orderId,user.id).first();
  if(!payment)return fail("payment_not_found",404,"This payment does not belong to the signed-in owner.");
  if(payment.payment_status==="captured"&&payment.provider_capture_id)return json({ok:true,payment:{campaign_id:payment.campaign_id,capture_id:payment.provider_capture_id,status:"captured"},idempotent:true});
  const orderState=await env.DB.prepare("SELECT status FROM nd_campaign_payment_orders WHERE provider_order_id=? LIMIT 1").bind(orderId).first();
  const result=await capturePaypalOrder(
    env,
    {...payment,provider_order_id:orderId},
    {allowNewCapture:orderState?.status!=="review"&&payment.payment_status!=="review"}
  );
  return json({ok:true,payment:result});
}

async function reconcilePaypalPayment(request, env) {
  if(!sameOrigin(request))return fail("origin_not_allowed",403,"This payment request is not allowed.");
  const user=await userFrom(request,env);
  const body=await readBody(request);
  const campaignId=String(body.campaign_id||"").trim().slice(0,80);
  if(!campaignId)return fail("campaign_required",422,"Choose a campaign to check its PayPal payment.");
  const payment=await env.DB.prepare(campaignPaymentQuery()+"WHERE p.campaign_id=? AND c.owner_user_id=? LIMIT 1").bind(campaignId,user.id).first();
  if(!payment)return fail("payment_not_found",404,"This campaign payment does not belong to the signed-in owner.");
  if(payment.payment_status==="captured"&&payment.provider_capture_id)return json({ok:true,payment:{campaign_id:payment.campaign_id,capture_id:payment.provider_capture_id,status:"captured"},idempotent:true});
  const history=await env.DB.prepare(
    "SELECT provider_order_id,status FROM nd_campaign_payment_orders WHERE campaign_id=? AND status IN ('created','approved','review') ORDER BY CASE status WHEN 'review' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,created_at DESC"
  ).bind(campaignId).all();
  const orders=history.results||[];
  if(!orders.length&&payment.provider_order_id)orders.push({provider_order_id:payment.provider_order_id,status:payment.payment_status});
  if(!orders.length)return fail("payment_not_reconcilable",409,"No open PayPal order exists for this campaign.");
  const hasPendingReview=payment.payment_status==="review"||orders.some(order=>order.status==="review");
  let pending=null;
  for(const order of orders){
    const result=await capturePaypalOrder(
      env,
      {...payment,provider_order_id:order.provider_order_id,payment_status:order.status},
      {allowNewCapture:!hasPendingReview&&order.status!=="review"}
    );
    if(result.status==="captured")return json({ok:true,payment:result});
    if(result.status==="review"){pending=result;break;}
    if(result.status==="failed")return json({ok:true,payment:result});
  }
  return json({ok:true,payment:pending||{campaign_id:campaignId,status:"review",capture_status:"PENDING",capture_reason:"awaiting_provider_settlement"}});
}


/**
 * Scheduled fallback for captures PayPal has already accepted but not settled.
 * This only polls existing captures. It never creates or retries a capture.
 */
export async function reconcilePendingPaypalCaptures(env, {limit = 10} = {}) {
  if (!env.DB) return {checked:0,activated:0,pending:0,failed:0,errors:0};
  const safeLimit = Math.min(25, Math.max(1, Number(limit) || 10));
  const result = await env.DB.prepare(
    campaignPaymentQuery() +
    "WHERE p.status='review' AND p.provider_capture_status='PENDING' " +
    "AND p.provider_capture_id IS NOT NULL AND p.provider_order_id IS NOT NULL " +
    "ORDER BY p.updated_at ASC LIMIT ?"
  ).bind(safeLimit).all();

  const summary = {checked:0,activated:0,pending:0,failed:0,errors:0};
  for (const payment of result.results || []) {
    summary.checked += 1;
    try {
      const current = await capturePaypalOrder(
        env,
        {...payment,payment_status:"review"},
        {allowNewCapture:false}
      );
      if (current.status === "captured") summary.activated += 1;
      else if (current.status === "failed") summary.failed += 1;
      else summary.pending += 1;
    } catch (error) {
      summary.errors += 1;
      console.error("paypal_auto_reconcile_item_failed", String(error?.code || "reconcile_failed"));
    }
  }
  return summary;
}

async function paypalWebhook(request, env) {
  const body = await readBody(request,50000);
  if (!body || typeof body.id !== "string" || typeof body.event_type !== "string") return fail("invalid_webhook",400,"The PayPal event payload is invalid.");
  const header = name => request.headers.get(name) || "";
  const requiredHeaders = [header("paypal-auth-algo"),header("paypal-cert-url"),header("paypal-transmission-id"),header("paypal-transmission-sig"),header("paypal-transmission-time")];
  if (requiredHeaders.some(value=>!value)) return fail("webhook_signature_missing",401,"The PayPal webhook signature is incomplete.");
  const webhookKey = "paypal_" + paypalConfiguration(env).mode + "_webhook_id";
  const storedWebhook = await env.DB.prepare("SELECT config_value FROM nd_payment_provider_config WHERE config_key=? LIMIT 1").bind(webhookKey).first();
  if (!storedWebhook?.config_value) return fail("webhook_not_registered",503,"The PayPal payment notification endpoint is not registered.");
  const duplicate = await env.DB.prepare("SELECT event_id FROM nd_paypal_webhook_events WHERE event_id=? LIMIT 1").bind(body.id).first();
  if (duplicate) return json({ok:true,duplicate:true});

  const token = await paypalAccessToken(env);
  const verification = await paypalRequest(env, token,"/v1/notifications/verify-webhook-signature",{
    method:"POST",
    body:{
      auth_algo:header("paypal-auth-algo"),cert_url:header("paypal-cert-url"),
      transmission_id:header("paypal-transmission-id"),transmission_sig:header("paypal-transmission-sig"),
      transmission_time:header("paypal-transmission-time"),webhook_id:storedWebhook.config_value,webhook_event:body
    }
  });
  if (verification.verification_status!=="SUCCESS") return fail("webhook_signature_invalid",401,"The PayPal webhook signature could not be verified.");

  const resource=body.resource||{};
  const orderId=body.event_type==="CHECKOUT.ORDER.APPROVED"||body.event_type==="CHECKOUT.PAYMENT-APPROVAL.REVERSED"
    ? resource.id
    : resource.supplementary_data?.related_ids?.order_id;
  let outcome="ignored";

  if(body.event_type==="CHECKOUT.ORDER.APPROVED"&&typeof orderId==="string"){
    const payment=await env.DB.prepare(
      campaignPaymentQuery()+"JOIN nd_campaign_payment_orders po ON po.campaign_id=p.campaign_id WHERE po.provider_order_id=? LIMIT 1"
    ).bind(orderId).first();
    if(payment){
      if(payment.payment_status==="captured"&&payment.provider_capture_id){
        outcome="already_captured_campaign";
      }else{
      const orderState=await env.DB.prepare("SELECT status FROM nd_campaign_payment_orders WHERE provider_order_id=? LIMIT 1").bind(orderId).first();
      await env.DB.prepare(
        "UPDATE nd_campaign_payment_orders SET status='approved',updated_at=CURRENT_TIMESTAMP WHERE provider_order_id=? AND status='created'"
      ).bind(orderId).run();
      const refreshed=await env.DB.prepare(campaignPaymentQuery()+"WHERE p.campaign_id=? LIMIT 1").bind(payment.campaign_id).first();
      try{
        const result=await capturePaypalOrder(
          env,
          {...refreshed,provider_order_id:orderId},
          {allowNewCapture:orderState?.status!=="review"&&payment.payment_status!=="review"}
        );
        outcome=result.status==="captured"?"captured":result.status==="review"?"pending_review":result.status==="failed"?"failed":"processed";
      }catch{
        await env.DB.batch([
          env.DB.prepare("UPDATE nd_campaign_payments SET provider_order_id=?,status='review',updated_at=CURRENT_TIMESTAMP WHERE campaign_id=? AND status IN ('created','approved','review')").bind(orderId,payment.campaign_id),
          env.DB.prepare("UPDATE nd_campaign_payment_orders SET status='review',updated_at=CURRENT_TIMESTAMP WHERE provider_order_id=?").bind(orderId)
        ]);
        outcome="capture_reconciliation_required";
      }
      }
    }
  }else if(body.event_type==="PAYMENT.CAPTURE.COMPLETED"&&typeof orderId==="string"){
    const payment=await env.DB.prepare(
      campaignPaymentQuery()+"JOIN nd_campaign_payment_orders po ON po.campaign_id=p.campaign_id WHERE po.provider_order_id=? LIMIT 1"
    ).bind(orderId).first();
    if(payment){
      const order=await paypalRequest(env, token,"/v2/checkout/orders/"+encodeURIComponent(orderId));
      const purchase=(order.purchase_units||[]).find(unit=>unit.custom_id===payment.campaign_id||unit.reference_id===payment.campaign_id);
      const capture=(purchase?.payments?.captures||[]).find(item=>item.id===resource.id&&item.status==="COMPLETED");
      if(order.status!=="COMPLETED"||!purchase||!capture)return fail("webhook_capture_not_verified",409,"The PayPal capture could not be reconciled with the campaign.");
      await applyCompletedPaypalCapture(env,{...payment,provider_order_id:orderId},orderId,capture);
      outcome="captured";
    }
  }else if(body.event_type==="PAYMENT.CAPTURE.PENDING"&&typeof orderId==="string"){
    const order=await env.DB.prepare("SELECT campaign_id FROM nd_campaign_payment_orders WHERE provider_order_id=? LIMIT 1").bind(orderId).first();
    if(order){
      const reason=String(resource.status_details?.reason||"").slice(0,80)||null;
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE nd_campaign_payments SET provider_order_id=?,provider_capture_id=COALESCE(?,provider_capture_id)," +
          "provider_capture_status='PENDING',provider_capture_reason=?,status='review',updated_at=CURRENT_TIMESTAMP " +
          "WHERE campaign_id=? AND status IN ('created','approved','review')"
        ).bind(orderId,typeof resource.id==="string"?resource.id:null,reason,order.campaign_id),
        env.DB.prepare("UPDATE nd_campaign_payment_orders SET status='review',updated_at=CURRENT_TIMESTAMP WHERE provider_order_id=?").bind(orderId)
      ]);
      outcome="pending_review";
    }
  }else if(body.event_type==="PAYMENT.CAPTURE.DENIED"||body.event_type==="CHECKOUT.PAYMENT-APPROVAL.REVERSED"){
    if(typeof orderId==="string"){
      const order=await env.DB.prepare("SELECT campaign_id FROM nd_campaign_payment_orders WHERE provider_order_id=? LIMIT 1").bind(orderId).first();
      if(order){
        await env.DB.batch([
          env.DB.prepare(
            "UPDATE nd_campaign_payments SET provider_order_id=?,provider_capture_id=COALESCE(?,provider_capture_id)," +
            "provider_capture_status=?,provider_capture_reason=?,status='failed',updated_at=CURRENT_TIMESTAMP " +
            "WHERE campaign_id=? AND status IN ('created','approved','review')"
          ).bind(orderId,typeof resource.id==="string"?resource.id:null,String(resource.status||"DENIED").slice(0,24),String(resource.status_details?.reason||"").slice(0,80)||null,order.campaign_id),
          env.DB.prepare("UPDATE nd_campaign_payment_orders SET status='failed',updated_at=CURRENT_TIMESTAMP WHERE provider_order_id=?").bind(orderId)
        ]);
        outcome="failed";
      }
    }
  }else if(body.event_type==="PAYMENT.CAPTURE.REFUNDED"||body.event_type==="PAYMENT.CAPTURE.REVERSED"){
    const payment=await env.DB.prepare(campaignPaymentQuery()+"WHERE p.provider_capture_id=? LIMIT 1").bind(resource.id||"").first();
    if(payment){
      const status=body.event_type==="PAYMENT.CAPTURE.REFUNDED"?"refunded":"review";
      await env.DB.batch([
        env.DB.prepare("UPDATE nd_campaign_payments SET status=?,updated_at=CURRENT_TIMESTAMP WHERE campaign_id=? AND provider_capture_id=?").bind(status,payment.campaign_id,resource.id),
        env.DB.prepare("UPDATE nd_campaigns SET status='paused',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active'").bind(payment.campaign_id)
      ]);
      outcome=status;
    }
  }

  await env.DB.prepare("INSERT OR IGNORE INTO nd_paypal_webhook_events (event_id,event_type,outcome) VALUES (?,?,?)").bind(body.id,body.event_type,outcome).run();
  return json({ok:true,received:true,outcome});
}

async function ownerPayments(request, env) {
  const user = await userFrom(request, env);
  const result = await env.DB.prepare(
    "SELECT p.id,p.campaign_id,p.provider_order_id,p.provider_capture_id,p.provider_capture_status,p.provider_capture_reason," +
    "p.amount_cents,p.currency,p.status,p.verified_at,p.captured_at,p.created_at,c.campaign_name,c.package_id,s.website_name " +
    "FROM nd_campaign_payments p JOIN nd_campaigns c ON c.id=p.campaign_id " +
    "JOIN directory_sites s ON s.id=c.site_id WHERE c.owner_user_id=? ORDER BY p.created_at DESC LIMIT 100"
  ).bind(user.id).all();
  return json({
    ok: true,
    mode: paypalConfiguration(env).mode,
    payments: (result.results || []).map(row => ({
      ...row,
      amount: (Number(row.amount_cents) / 100).toFixed(2)
    }))
  });
}

export async function handleRebuildApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-methods": "GET,POST,PATCH,OPTIONS",
        "access-control-allow-headers": "authorization,content-type",
        "cache-control": "no-store"
      }
    });
  }
  try {
    if (path === "/api/firebase-config" && request.method === "GET") return await firebaseConfig(env);
    if (path === "/api/categories" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Discover categories are temporarily unavailable.");
      return await publicCategories(env);
    }
    if (path === "/api/catalog" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Discover data is temporarily unavailable.");
      return await catalog(request, env, url);
    }
    if (path === "/api/listing" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Discover data is temporarily unavailable.");
      return await listingDetail(env, url);
    }
    if (path === "/api/featured" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Featured discoveries are temporarily unavailable.");
      return json({ ok: true, items: await featuredCampaigns(env.DB, 12) });
    }
    if (path === "/api/analytics/events" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Analytics collection is unavailable.");
      return await recordEvent(request, env);
    }
    if (path === "/api/session" && request.method === "GET") {
      const user = await userFrom(request, env);
      return json({ ok: true, user });
    }
    if (path === "/api/owner/listings" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Owner listings are unavailable.");
      return await ownerListings(request, env);
    }
    if (path === "/api/owner/listings" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Listing submission is unavailable.");
      return await createOwnerListingSubmission(request, env);
    }
    const ownerListingEdit = path.match(/^\/api\/owner\/listings\/([a-z0-9_-]{1,100})$/i);
    if (ownerListingEdit && request.method === "PATCH") {
      if (!env.DB) return fail("database_unavailable", 503, "Listing editing is unavailable.");
      return await updateOwnerListing(request, env, ownerListingEdit[1]);
    }
    if (path === "/api/owner/claims" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Ownership claims are unavailable.");
      return await claimOwnerListing(request, env);
    }
    if (path === "/api/owner/competitors" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Competitor research is unavailable.");
      return await ownerCompetitors(request, env, url);
    }
    if (path === "/api/owner/competitors" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Competitor research is unavailable.");
      return await createCompetitor(request, env);
    }
    const competitorDelete = path.match(/^\/api\/owner\/competitors\/([a-f0-9-]{36})$/i);
    if (competitorDelete && request.method === "DELETE") {
      if (!env.DB) return fail("database_unavailable", 503, "Competitor research is unavailable.");
      return await deleteCompetitor(request, env, competitorDelete[1]);
    }
    if (path === "/api/owner/analytics" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Owner reports are unavailable.");
      return await ownerAnalytics(request, env, url);
    }
    if (path === "/api/owner/campaigns" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Campaign records are unavailable.");
      return await ownerCampaigns(request, env);
    }
    if (path === "/api/owner/payments" && request.method === "GET") {
      if (!env.DB) return fail("database_unavailable", 503, "Payment records are unavailable.");
      return await ownerPayments(request, env);
    }
    if (path === "/api/campaigns" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Campaign creation is unavailable.");
      return await createCampaign(request, env);
    }
    if (path === "/api/admin/payments/verify-provider" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Payment verification is unavailable.");
      return await verifyPaypalProvider(request, env);
    }
    if ((path === "/api/payments/verify-provider" || path === "/api/payments/verify-sandbox") && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Payment verification is unavailable.");
      return await verifyPaypalProvider(request, env);
    }
    if (path === "/api/payments/create-order" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Payment checkout is unavailable.");
      return await createPaypalOrder(request, env);
    }
    if (path === "/api/payments/capture-order" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Payment capture is unavailable.");
      return await capturePaypalOrderRoute(request, env);
    }
    if (path === "/api/payments/reconcile" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Payment reconciliation is unavailable.");
      return await reconcilePaypalPayment(request, env);
    }
    if (path === "/api/payments/webhook" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Payment webhook is unavailable.");
      return await paypalWebhook(request, env);
    }
    if (path.startsWith("/api/")) return fail("route_not_found", 404, "This API route does not exist.");
    return fail("route_not_found", 404, "This API route does not exist.");
  } catch (error) {
    const status = Number(error?.status) || 500;
    const code = String(error?.code || error?.message || "request_failed");
    const safeMessages = {
      paypal_credentials_required: "Secure checkout is temporarily unavailable. Please try again later.",
      paypal_environment_invalid: "Secure checkout is temporarily unavailable. Please try again later.",
      paypal_provider_auth_failed: "We could not authenticate with PayPal. No payment has been taken.",
      paypal_webhook_url_not_configured: "Secure payment notifications are not configured correctly. No payment has been taken.",
      paypal_webhook_registration_failed: "We could not prepare secure checkout. No payment has been taken.",
      paypal_permissions_missing: "PayPal did not allow the requested payment operation. No payment has been taken.",
      paypal_resource_not_found: "PayPal could not find a checkout resource linked to this request. No payment has been taken.",
      paypal_request_invalid: "PayPal could not confirm this checkout attempt. A capture may still be pending. Check Billing & Payments before trying again. Do not submit another payment until its status is reconciled.",
      paypal_rate_limited: "PayPal is temporarily limiting requests. Please try again later. No payment has been taken.",
      paypal_request_failed: "PayPal could not process the checkout request. No payment has been taken.",
      paypal_unreachable: "We could not reach PayPal. No payment has been taken.",
      paypal_order_creation_failed: "PayPal did not return a valid approval order. No payment has been taken.",
      paypal_approval_link_missing: "PayPal did not return an approval link. No payment has been taken.",
      paypal_order_not_approved: "The payment was not approved. Your campaign has not started.",
      paypal_order_amount_mismatch: "The payment amount could not be verified. No campaign has been activated.",
      paypal_capture_pending: "The payment is still awaiting confirmation. Your campaign is not active yet.",
      paypal_capture_not_verified: "The payment could not be confirmed. Your campaign is not active."
    };
    if (safeMessages[code]) return fail("payment_unavailable", status, safeMessages[code]);
    if (status >= 500) {
      return fail("service_error", status, "We could not complete this request safely. Please try again later.");
    }
    const safeAuthCodes = new Set(["authentication_required","verified_email_required","account_not_active","admin_access_required"]);
    const publicCode = code.startsWith("paypal_") ? "payment_unavailable"
      : code.startsWith("identity_") || code.startsWith("account_sync_") ? "sign_in_unavailable"
      : safeAuthCodes.has(code) ? code : "request_failed";
    const publicMessage = publicCode === "authentication_required" ? "Sign in to continue."
      : publicCode === "verified_email_required" ? "Verify your email address before continuing."
      : publicCode === "account_not_active" ? "This account is not currently enabled. Contact support for help."
      : publicCode === "admin_access_required" ? "Only an authorized Nexauren administrator can verify the payment connection."
      : publicCode === "sign_in_unavailable" ? "We could not verify your account. Please try again shortly."
      : publicCode === "payment_unavailable" ? "Secure checkout is temporarily unavailable. No payment has been taken."
      : "The request could not be completed. Please try again.";
    return fail(publicCode, status, publicMessage);
  }
}
