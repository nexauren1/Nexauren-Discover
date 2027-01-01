import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../migrations/rebuild-test/0001_discover_v2_automation.sql", import.meta.url), "utf8");
const api = await readFile(new URL("../worker/rebuild/api.js", import.meta.url), "utf8");
const auth = await readFile(new URL("../rebuild-site/js/firebase-auth.js", import.meta.url), "utf8");
const app = await readFile(new URL("../rebuild-site/js/app.js", import.meta.url), "utf8");
const studio = await readFile(new URL("../rebuild-site/js/pages/studio.js", import.meta.url), "utf8");
const components = await readFile(new URL("../rebuild-site/js/components.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../rebuild-site/css/site.css", import.meta.url), "utf8");
const index = await readFile(new URL("../rebuild-site/index.html", import.meta.url), "utf8");
const analytics = await readFile(new URL("../rebuild-site/js/analytics.js", import.meta.url), "utf8");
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

test("homepage exposes stable root favicon URLs and staging stays noindex", () => {
  assert.match(index, /rel="icon" href="\/favicon\.ico"/);
  assert.match(index, /rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"/);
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
  assert.match(api, /organicListings\(env\.DB,[^\n]*\{ query, category, sort \}\)/);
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
  assert.ok(index.includes('sizes="96x96" href="/favicon-96x96.png"'));
  assert.ok(index.includes('sizes="192x192" href="/favicon-192x192.png"'));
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
  assert.ok(api.includes('const sort = ["newest", "trending"].includes(filters.sort)'));
  assert.ok(api.includes('if (sort === "trending" && Number(b.metrics?.views_7d || 0)'));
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
test("public discovery navigation is separate from creator promotion tools", () => {
  assert.equal(components.includes('["/pricing/","Campaigns"]'), false);
  assert.ok(components.includes("For creators"));
  assert.ok(studio.includes('"Promote"'));
});
test("owner billing shows payment history only, never PayPal setup diagnostics", () => {
  assert.equal(studio.includes("data-paypal-verify"), false);
  assert.equal(studio.includes("Secure payment setup"), false);
  assert.equal(app.includes("Checking PayPal credentials"), false);
  assert.ok(studio.includes("Payment history"));
});
test("owner campaign cards do not expose tracked campaign-page links", () => {
  assert.equal(app.includes("tracked_url"), false);
  assert.equal(api.includes("tracked_url"), false);
});
test("test visual previews are staging-only and never settle real payments", () => {
  assert.ok(api.includes("allowTestVisualSimulation"));
  assert.ok(api.includes("https://test.nexaurenstory.com"));
  assert.ok(api.includes("p.status='captured'"));
  assert.ok(api.includes("json_extract(c.benefits_json,'$.test_visual_simulation')"));
  assert.ok(app.includes("SPONSORED · TEST PREVIEW"));
  assert.ok(app.includes("isSponsored&&!item.test_visual_simulation"));
});
test("featured catalogue selects only the highest campaign per product", () => {
  assert.ok(api.includes("c.id=(SELECT c2.id"));
  assert.ok(api.includes("c2.site_id=c.site_id"));
  assert.ok(api.includes("WHEN 'diamond' THEN 4 WHEN 'gold' THEN 3 WHEN 'blue' THEN 2"));
});
test("product cards have a resilient visual fallback when a preview image fails", () => {
  assert.ok(app.includes("live-card-placeholder"));
  assert.ok(app.includes('referrerPolicy="strict-origin-when-cross-origin"'));
  assert.ok(styles.includes(".live-card-placeholder"));
});
