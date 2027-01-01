import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../migrations/rebuild-test/0001_discover_v2_automation.sql", import.meta.url), "utf8");
const api = await readFile(new URL("../worker/rebuild/api.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../rebuild-site/js/firebase-auth.js", import.meta.url), "utf8");
const app = await readFile(new URL("../rebuild-site/js/app.js", import.meta.url), "utf8");
const studio = await readFile(new URL("../rebuild-site/js/pages/studio.js", import.meta.url), "utf8");
const index = await readFile(new URL("../rebuild-site/index.html", import.meta.url), "utf8");
const analytics = await readFile(new URL("../rebuild-site/js/analytics.js", import.meta.url), "utf8");
const publicPages = await readFile(new URL("../rebuild-site/js/pages/public.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../worker/rebuild-test.js", import.meta.url), "utf8");
const adminApi = await readFile(new URL("../worker/discover/api.js", import.meta.url), "utf8");
const unifiedCatalogMigration = await readFile(new URL("../migrations/production-directory/0021_unify_discoveries_public_catalog.sql", import.meta.url), "utf8");
const adminPage = await readFile(new URL("../rebuild-site/js/pages/admin.js", import.meta.url), "utf8");
const components = await readFile(new URL("../rebuild-site/js/components.js", import.meta.url), "utf8");
const accountPages = await readFile(new URL("../rebuild-site/js/pages/account.js", import.meta.url), "utf8");
const utilities = await readFile(new URL("../rebuild-site/js/utils.js", import.meta.url), "utf8");
const favicon96 = await readFile(new URL("../rebuild-site/favicon-96x96.png", import.meta.url));
const favicon192 = await readFile(new URL("../rebuild-site/favicon-192x192.png", import.meta.url));

test("campaign database enforces the requested $1 to $50 package bands", () => {
  assert.match(migration, /budget_cents INTEGER NOT NULL CHECK\(budget_cents BETWEEN 100 AND 5000\)/);
  assert.match(migration, /package_id='quick' AND budget_cents BETWEEN 100 AND 499/);
  assert.match(migration, /package_id='blue' AND budget_cents BETWEEN 500 AND 999/);
  assert.match(migration, /package_id='gold' AND budget_cents BETWEEN 1000 AND 1999/);
  assert.match(migration, /package_id='diamond' AND budget_cents BETWEEN 2000 AND 5000/);
});

test("editorial article entitlements match the approved reward ladder", () => {
  assert.match(migration, /package_id='quick'[\s\S]*?articles_entitled=0/);
  assert.match(migration, /package_id='blue'[\s\S]*?articles_entitled=2/);
  assert.match(migration, /package_id='gold'[\s\S]*?articles_entitled=2/);
  assert.match(migration, /package_id='diamond'[\s\S]*?articles_entitled=10/);
  assert.match(api, /id: "gold", badge: "gold", duration: 14, articles: 2/);
  assert.match(api, /id: "diamond", badge: "diamond", duration: 30, articles: 10/);
});

test("paid Featured is separate from organic ranking and paid activity is excluded", () => {
  assert.match(api, /async function featuredCampaigns/);
  assert.match(api, /async function organicListings/);
  assert.match(api, /package_id WHEN 'diamond' THEN 4 WHEN 'gold' THEN 3 WHEN 'blue' THEN 2/);
  assert.match(api, /organic_score/);
  assert.doesNotMatch(api, /normalize\([^\n]*budget_cents/);
});

test("campaign API requires ownership and rejects budgets over $50", () => {
  assert.match(api, /cents < 100 \|\| cents > 5000/);
  assert.match(api, /listing_not_owned/);
  assert.match(api, /INSERT INTO nd_campaign_article_entitlements/);
});

test("Firebase client provides Google, email/password, verification and reset flows", () => {
  assert.match(auth, /signInWithGoogle/);
  assert.match(auth, /signInWithEmail/);
  assert.match(auth, /registerWithEmail/);
  assert.match(auth, /sendPasswordReset/);
  assert.match(auth, /emailVerified/);
  assert.match(api, /requireDiscoverUser/);
});

test("campaign planner uses US$1–50 and renders package rewards", () => {
  assert.match(studio, /min="1" max="50"/);
  assert.match(studio, /Blue Spotlight/);
  assert.match(studio, /Gold Spotlight/);
  assert.match(studio, /Diamond Spotlight/);
  assert.match(app, /function activeTier/);
  assert.match(app, /getDiscoverToken/);
});

test("homepage exposes one stable Google Search PNG favicon and staging stays noindex", () => {
  // Google Search needs a crawlable, square favicon declared on the hostname homepage.
  assert.match(index, /rel="icon" type="image\/png" sizes="96x96" href="https:\/\/discover\.nexaurenstory\.com\/favicon-96x96\.png"/);
  assert.doesNotMatch(index, /rel="icon"[^>]+favicon\.(?:ico|svg)/);
  assert.match(index, /name="robots" content="noindex,nofollow"/);
});

test("organic ranking excludes campaign-linked activity and paid slots require captured payment", () => {
  assert.match(api, /e\.campaign_id IS NULL AND e\.created_at/);
  assert.match(api, /JOIN nd_campaign_payments p ON p\.campaign_id=c\.id AND p\.status='captured'/);
  assert.match(api, /CASE c\.package_id WHEN 'diamond' THEN 4 WHEN 'gold' THEN 3 WHEN 'blue' THEN 2/);
});

test("real catalogue search and public detail are served from published D1 records", () => {
  assert.match(api, /async function listingDetail/);
  assert.match(api, /FROM directory_sites WHERE status='published' AND/);
  assert.match(api, /id=\?/);
  assert.match(api, /slug=\?/);
  assert.match(api, /organicListings\(env\.DB,[^\n]*\{ query, category, sort, offset \}\)/);
  assert.match(app, /fetch\(url/);
  assert.match(app, /fetch\("\/api\/listing\?slug=/);
});

test("Owner Studio reads authenticated analytics and campaign records", () => {
  assert.match(api, /async function ownerAnalytics/);
  assert.match(api, /async function ownerCampaigns/);
  assert.match(app, /\/api\/owner\/analytics\?days=/);
  assert.match(app, /\/api\/owner\/campaigns/);
  assert.match(studio, /data-owner-analytics/);
  assert.match(studio, /data-owner-campaigns/);
});

test("analytics events are session-scoped, origin-checked and rate limited", () => {
  assert.match(api, /const eventOrigin = request\.headers\.get\("origin"\)/);
  assert.match(api, /visitor_session_required/);
  assert.match(api, /event_rate_limited/);
  assert.match(api, /COUNT\(\*\) AS total FROM nd_analytics_events WHERE visitor_hash/);
});

test("featured-first page hierarchy and mobile 2-column catalogue are present", async () => {
  const publicPages = await readFile(new URL("../rebuild-site/js/pages/public.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../rebuild-site/css/site.css", import.meta.url), "utf8");
  assert.match(publicPages, /data-catalog-featured/);
  assert.match(publicPages, /data-catalog-organic/);
  assert.match(publicPages, /featured\s+rail|Featured discoveries/i);
  assert.match(css, /\.featured-track\s*\{/);
  assert.match(css, /\.live-catalog-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test("competitor research is private, owner-authenticated and owner-linked", () => {
  assert.match(api, /async function ownerCompetitors/);
  assert.match(api, /async function createCompetitor/);
  assert.match(api, /requireDiscoverUser/);
  assert.match(api, /listing_not_owned/);
  assert.match(api, /nd_competitors/);
  assert.match(studio, /function competitorsPage/);
  assert.match(app, /loadOwnerCompetitors/);
});

test("legacy duplicate pages are redirected into the consolidated navigation", () => {
  assert.match(app, /"\/search\/":"\/explore\//);
  assert.match(app, /"\/categories\/":"\/explore\//);
  assert.match(app, /"\/trending\/":"\/explore\//);
  assert.match(studio, /\/studio\/competitors\//);
  assert.doesNotMatch(app, /function\s+renderFollowingPage/);
});

test("page map is versioned in the repository", async () => {
  const pageMap = await readFile(new URL("../docs/DISCOVER_PAGE_MAP.md", import.meta.url), "utf8");
  assert.match(pageMap, /Public pages/);
  assert.match(pageMap, /Owner Studio pages/);
  assert.match(pageMap, /Competitor research function/);
  assert.match(pageMap, /Mobile organic grid: exactly two columns/);
});

test("paid product detail shows its verified promotion badge and attribution", () => {
  assert.ok(api.includes("JOIN nd_campaign_payments p ON p.campaign_id=c.id AND p.status='captured'"));
  assert.ok(api.includes("promotion: promotion ? {"));
  assert.ok(api.includes("campaign_not_active"));
  assert.ok(app.includes("listing.promotion?.sponsored"));
  assert.ok(app.includes("?campaign="));
  assert.ok(analytics.includes('recordDiscoverEvent("campaign_click"'));
});

test("favicon raster assets exist and are declared by the homepage", () => {
  assert.equal(favicon96.subarray(1, 4).toString("ascii"), "PNG");
  assert.equal(favicon192.subarray(1, 4).toString("ascii"), "PNG");
  assert.ok(index.includes('rel="icon" type="image/png" sizes="96x96" href="https://discover.nexaurenstory.com/favicon-96x96.png"'));
  assert.ok(index.includes('sizes="192x192" href="/favicon-192x192.png"'));
  assert.equal(favicon96.readUInt32BE(16), favicon96.readUInt32BE(20));
  assert.ok(favicon96.readUInt32BE(16) >= 48);
});

test("Owner Studio exposes Firebase account state and sign-out", () => {
  assert.match(studio, /data-studio-signout/);
  assert.match(app, /loadStudioSession/);
  assert.match(app, /signOutDiscover/);
});

test("competitor research renders a side-by-side owner listing comparison", () => {
  assert.match(app, /competitor-comparison/);
  assert.match(app, /YOUR PRODUCT/);
  assert.match(app, /PUBLIC COMPETITOR/);
  assert.match(api, /own_listing_summary/);
  assert.match(api, /pricing_notes/);
});

test("paid interactions keep campaign IDs out of the organic ranking pool", () => {
  assert.ok(analytics.includes('campaign_id: details.campaign_id || new URLSearchParams(location.search).get("campaign") || null'));
  assert.ok(analytics.includes('campaign_id: card?.dataset.campaignId || null'));
  assert.ok(api.includes("e.campaign_id IS NULL"));
  assert.ok(api.includes("WHERE c.id=? AND c.site_id=?"));
});

test("owner reports separate sponsored and organic channels", () => {
  assert.ok(api.includes("AS campaign_clicks"));
  assert.ok(api.includes("channel_breakdown: channelBreakdown"));
  assert.ok(studio.includes('data-channel-metric="impressions"'));
  assert.ok(studio.includes('data-channel-metric="campaign_clicks"'));
});

test("Studio sign-out control and dynamic category taxonomy are wired", () => {
  assert.ok(studio.includes('data-studio-signout'));
  assert.ok(app.includes("signOutDiscover"));
  assert.ok(studio.includes('id="listingCategory"'));
  assert.ok(app.includes('fetch("/api/categories"'));
});

test("rising-interest filter sorts by seven-day activity and paid events stay excluded", async () => {
  assert.ok(api.includes('const sort = ["newest", "trending", "popular"].includes(filters.sort) ? filters.sort : "recommended"'));
  assert.ok(api.includes('if (sort === "trending") {'));
  assert.ok(api.includes("e.campaign_id IS NULL"));
});

test("analytics separates catalogue surfaces and does not miscount outbound links as search clicks", () => {
  assert.ok(analytics.includes('const isOutbound = Boolean(target.closest("[data-outbound-site-id]"))'));
  assert.ok(analytics.includes('location.pathname.startsWith("/category/") ? "category"'));
  assert.ok(analytics.includes('location.pathname.startsWith("/collection/") ? "collection"'));
});


test("Owner listing submission route persists a pending directory submission", () => {
  assert.match(api, /async function createOwnerListingSubmission/);
  assert.match(api, /INSERT INTO directory_submissions/);
  assert.match(api, /source_type,owner_approval_status,owner_approved_at/);
  assert.match(api, /listing_submission_limit/);
  assert.match(api, /listing_already_submitted/);
  assert.ok(api.includes('path === "/api/owner/listings" && request.method === "POST"'));
});
test("My Listings includes pending review submissions and hides unavailable edit actions", () => {
  assert.match(api, /submissions: submissions\.results/);
  assert.match(studio, /data-owner-submissions/);
  assert.match(app, /data-owner-submission-list/);
  assert.doesNotMatch(app, /Edit details/);
});

test("catalogue pagination returns all approved listings and load-more continues beyond the first page", () => {
  assert.match(api, /total_organic: totalOrganic/);
  assert.match(api, /has_more: offset \+ organic\.length < totalOrganic/);
  assert.match(api, /organicListings\(env\.DB, limit, \{ query, category, sort, offset \}\)/);
  assert.match(app, /catalog-load-more/);
  assert.match(app, /searchParams\.set\("offset",String\(offset\)\)/);
  assert.match(app, /void loadRecentProducts\(\)/);
  assert.match(publicPages, /data-catalog-recent/);
});

test("organic ranking automatically prioritizes real visitors while sponsored placements remain separate", () => {
  assert.match(api, /normalize\(views, maxViews\) \* 35/);
  assert.match(api, /normalize\(recent, maxRecentViews\) \* 20/);
  assert.match(api, /sort === "popular"/);
  assert.match(api, /payment_is_not_an_organic_signal: true/);
  assert.match(api, /featuredCampaigns\(env\.DB, 8/);
});

test("product detail shows related approved products from the same category", () => {
  assert.match(api, /const relatedResult = row\.category_slug/);
  assert.match(api, /s\.category_slug=\? AND s\.id<>\?/);
  assert.match(api, /related,/);
  assert.match(app, /Similar products/);
  assert.match(app, /related-products-grid/);
});

test("PayPal provider verification is available only through the protected Admin console", () => {
  assert.match(worker, /handleDiscoverApi/);
  assert.match(adminApi, /admin\/payments\/verify-provider/);
  assert.match(adminPage, /verify-paypal/);
  assert.match(adminPage, /\/payments\/verify-provider/);
  assert.match(adminPage, /ROLE_ACCESS/);
  assert.match(adminPage, /data-admin-root/);
  assert.match(app, /path==="\/admin\/"/);
  assert.match(app, /initAdmin\(\)/);
  assert.match(api, /admin_access_required/);
  assert.doesNotMatch(studio, /data-paypal-verify|Check payment connection/);
});

test("catalogue default page size is 48 and ranking is based on visitor activity", () => {
  assert.match(api, /url\.searchParams\.get\("limit"\) \|\| "48"/);
  assert.match(api, /limit = 48, filters = \{\}/);
  assert.match(api, /normalize\(views, maxViews\) \* 35/);
  assert.match(api, /normalize\(recent, maxRecentViews\) \* 20/);
  assert.match(api, /sort === "popular"/);
  assert.match(api, /e\.campaign_id IS NULL/);
});

test("newly published Admin discoveries are mirrored into the public catalogue", () => {
  assert.match(adminApi, /import \{ normalizeWebsiteUrl \} from "\.\.\/directory\/validation\.js"/);
  assert.match(adminApi, /async function syncPublishedDiscoveryToDirectory/);
  assert.match(adminApi, /syncPublishedDiscoveryToDirectory\(db,id\)/);
  assert.match(adminApi, /hideDiscoveryFromDirectory\(db,id\)/);
  assert.match(adminApi, /DELETE FROM directory_sites WHERE source_discovery_id=\?/);
  assert.match(adminApi, /directoryCategoryForDiscovery/);
  assert.match(unifiedCatalogMigration, /ADD COLUMN source_discovery_id TEXT REFERENCES discoveries\(id\)/);
  assert.match(unifiedCatalogMigration, /INSERT OR IGNORE INTO directory_sites/);
  assert.match(unifiedCatalogMigration, /WHERE d\.status='published'/);
  assert.match(unifiedCatalogMigration, /cp\.visibility='public'/);
});

test("the unified public catalogue assigns app installs separately from online tools", () => {
  assert.match(adminApi, /details\?\.primary_action_type==="install"\|\|itemType==="game"\)return "apps-games"/);
  assert.match(adminApi, /return "tools-software"/);
  assert.ok(unifiedCatalogMigration.includes("json_extract(d.details_json,'$.primary_action_type')='install'"));
  assert.match(unifiedCatalogMigration, /THEN 'apps-games'/);
  assert.match(unifiedCatalogMigration, /ELSE 'tools-software'/);
});

test("Google mobile sign-in restores Firebase currentUser when the redirect result is empty", () => {
  assert.match(auth, /const resumedUser = redirectResult\?\.user \|\| authStateUser \|\| auth\.currentUser/);
  assert.match(auth, /activeUser\.emailVerified/);
  assert.match(auth, /signInWithPopup/);
  assert.match(auth, /embedded browsers that commonly block/);
});

test("non-functional heart and local-only saved library are removed from Discover", () => {
  assert.doesNotMatch(app, /[♡♥]|data-save-id|savedIds|saveIds|loadSavedListings/);
  assert.doesNotMatch(components, /[♡♥]|data-save-id|save-button|\/saved\//);
  assert.doesNotMatch(publicPages, /[♡♥]|data-saved-list|savedPage|Select the heart|Saved discoveries|\/saved\//i);
  assert.doesNotMatch(accountPages, /personal library|save useful discoveries/i);
  assert.doesNotMatch(utilities, /savedIds|saveIds|nd_saved/);
  assert.doesNotMatch(adminPage, /metric\("Favorites"|row\.favorites/);
  assert.match(app, /"\/saved\/":"\/explore\/"/);
});
