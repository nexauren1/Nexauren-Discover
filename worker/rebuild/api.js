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

async function organicListings(db, limit = 24, filters = {}) {
  const query = String(filters.query || "").trim().slice(0, 80);
  const category = String(filters.category || "").trim().slice(0, 60);
  const sort = ["newest", "trending"].includes(filters.sort) ? filters.sort : "recommended";
  const result = await db.prepare(
    "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug,s.description,s.tagline,s.short_description,s.long_description,s.favicon_url,s.image_url,s.published_at," +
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
    "GROUP BY s.id ORDER BY s.published_at DESC LIMIT 2000"
  ).bind(category, category, query, query, query, query).all();

  const rows = result.results || [];
  const maxViewSignal = Math.max(0, ...rows.map(row => {
    const views = Number(row.views_30) || 0;
    const impressions = Number(row.impressions_30) || 0;
    return impressions > 0 ? views / impressions : views;
  }));
  const maxGrowth = Math.max(0, ...rows.map(row => {
    const recent = Number(row.views_7) || 0;
    const previousWeekly = (Number(row.views_previous_23) || 0) * 7 / 23;
    return Math.max(0, recent - previousWeekly);
  }));
  const maxSearch = Math.max(0, ...rows.map(row => Number(row.search_clicks_30) || 0));
  const maxShares = Math.max(0, ...rows.map(row => Number(row.shares_30) || 0));
  const maxSaves = Math.max(0, ...rows.map(row => Number(row.saves_30) || 0));

  const ranked = rows.map(site => {
    const views = Number(site.views_30) || 0;
    const recent = Number(site.views_7) || 0;
    const previousWeekly = (Number(site.views_previous_23) || 0) * 7 / 23;
    const growthSignal = Math.max(0, recent - previousWeekly);
    const impressions = Number(site.impressions_30) || 0;
    const viewRate = impressions > 0 ? views / impressions : views;
    const score =
      normalize(viewRate, maxViewSignal) * 25 +
      normalize(growthSignal, maxGrowth) * 20 +
      normalize(site.search_clicks_30, maxSearch) * 15 +
      normalize(site.shares_30, maxShares) * 15 +
      normalize(site.saves_30, maxSaves) * 15 +
      qualityScore(site) * 10;
    const measuredEvents = views + (Number(site.search_clicks_30) || 0) +
      (Number(site.shares_30) || 0) + (Number(site.saves_30) || 0) +
      (Number(site.impressions_30) || 0);
    return {
      id: site.id,
      slug: site.slug,
      name: site.website_name,
      url: site.website_url,
      category: site.category_slug,
      description: site.short_description || site.description,
      image: site.image_url || site.favicon_url || null,
      badge: null,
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
    if (sort === "newest") return String(b.published_at || "").localeCompare(String(a.published_at || ""));
    if (sort === "trending" && Number(b.metrics?.views_7d || 0) !== Number(a.metrics?.views_7d || 0)) {
      return Number(b.metrics?.views_7d || 0) - Number(a.metrics?.views_7d || 0);
    }
    if (b.organic_score !== a.organic_score) return b.organic_score - a.organic_score;
    return String(b.published_at || "").localeCompare(String(a.published_at || ""));
  });
  return ranked.slice(0, Math.max(1, Math.min(48, limit)));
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

async function catalog(request, env, url) {
  const limit = Number.parseInt(url.searchParams.get("limit") || "24", 10);
  const query = String(url.searchParams.get("q") || "").trim().slice(0, 80);
  const category = String(url.searchParams.get("category") || "").trim().slice(0, 60);
  const sort = String(url.searchParams.get("sort") || "recommended").trim();
  const [featured, organic] = await Promise.all([
    featuredCampaigns(env.DB, 8, { query, category }),
    organicListings(env.DB, Number.isFinite(limit) ? limit : 24, { query, category, sort })
  ]);
  return json({
    ok: true,
    featured,
    organic,
    filters: { query, category, sort: ["newest","trending"].includes(sort) ? sort : "recommended" },
    ranking: {
      mode: "measured_organic_signals",
      window_days: 30,
      weights: { views: 25, growth: 20, search: 15, shares: 15, saves: 15, quality: 10 },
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
    "favicon_url,image_url,language_code,pricing_model,platforms_json,gallery_json,features_json,tags_json,published_at " +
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

async function ownerListings(request, env) {
  const user = await userFrom(request, env);
  const [owned, claimable] = await Promise.all([
    env.DB.prepare(
      "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug FROM directory_site_owners o " +
      "JOIN directory_sites s ON s.id=o.site_id WHERE o.user_id=? AND s.status='published' ORDER BY s.website_name"
    ).bind(user.id).all(),
    env.DB.prepare(
      "SELECT s.id,s.slug,s.website_name,s.website_url,s.category_slug FROM directory_sites s " +
      "JOIN directory_submissions d ON d.id=s.source_submission_id " +
      "LEFT JOIN directory_site_owners o ON o.site_id=s.id " +
      "WHERE s.status='published' AND d.status='published' AND d.owner_approval_status='approved' " +
      "AND lower(d.contact_email)=lower(?) AND o.site_id IS NULL ORDER BY s.website_name"
    ).bind(user.email).all()
  ]);
  return json({
    ok: true,
    listings: owned.results || [],
    claimable_listings: claimable.results || [],
    claim_rule: "A listing can be self-claimed only when its approved submission contact email exactly matches your verified Firebase email."
  });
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
    "SELECT c.id,c.site_id,s.slug,s.website_name,c.campaign_name,c.objective,c.audience_region,c.placement,c.package_id,c.budget_cents,c.currency,c.duration_days,c.badge,c.articles_entitled,c.status,c.starts_at,c.ends_at,c.created_at," +
    "(SELECT COUNT(*) FROM nd_campaign_article_entitlements a WHERE a.campaign_id=c.id) AS article_slots," +
    "(SELECT COUNT(*) FROM nd_campaign_article_entitlements a WHERE a.campaign_id=c.id AND a.status='published') AS articles_published " +
    "FROM nd_campaigns c JOIN directory_sites s ON s.id=c.site_id WHERE c.owner_user_id=? ORDER BY c.created_at DESC LIMIT 100"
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
    return fail("firebase_client_config_missing", 503, "Firebase Web configuration is incomplete on the staging Worker. Authentication is not available yet.");
  }
  return json({ ok: true, configured: true, ...config });
}

export async function handleRebuildApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-methods": "GET,POST,OPTIONS",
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
    if (path === "/api/campaigns" && request.method === "POST") {
      if (!env.DB) return fail("database_unavailable", 503, "Campaign creation is unavailable.");
      return await createCampaign(request, env);
    }
    if (path === "/api/payments/create-order" && request.method === "POST") {
      return fail("paypal_sandbox_flow_not_enabled", 503, "Payment checkout remains disabled until Sandbox credentials and webhook verification are confirmed.");
    }
    if (path.startsWith("/api/")) return fail("route_not_found", 404, "This API route does not exist.");
    return fail("route_not_found", 404, "This API route does not exist.");
  } catch (error) {
    const status = Number(error?.status) || 500;
    const code = String(error?.code || error?.message || "request_failed");
    if (status >= 500) {
      // Keep technical details and SQL errors out of public responses.
      return fail("service_error", status, "Discover could not complete this request safely. Please try again later.");
    }
    return fail(code, status, code === "authentication_required" ? "Sign in to continue." : "The request could not be completed.");
  }
}
