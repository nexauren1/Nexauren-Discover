#!/usr/bin/env bash
set -euo pipefail

ROOT="$(pwd)"
cd "$ROOT"

# Hard safety gate: this script may only deploy the dedicated staging Worker and D1.
grep -Fq '"name": "nexauren-discover"' wrangler.jsonc || {
  echo "ERROR: staging Worker name mismatch; refusing deployment." >&2
  exit 1
}
grep -Fq '"database_name": "discover-test-db"' wrangler.jsonc || {
  echo "ERROR: staging D1 name mismatch; refusing deployment." >&2
  exit 1
}
grep -Fq '"database_id": "6a17feac-47fb-40f5-a4e2-d8c171a16954"' wrangler.jsonc || {
  echo "ERROR: staging D1 ID mismatch; refusing deployment." >&2
  exit 1
}
grep -Fq '"pattern": "test.nexaurenstory.com"' wrangler.jsonc || {
  echo "ERROR: staging custom domain mismatch; refusing deployment." >&2
  exit 1
}
branch_value="${WORKERS_CI_BRANCH:-}"
if [[ -n "$branch_value" && "$branch_value" != "develop" ]]; then
  echo "ERROR: expected develop branch, got $branch_value; refusing deployment." >&2
  exit 1
fi

node scripts/build-cloudflare-staging.mjs

node --check worker/index.js
node --check worker/discover/api.js
node --check worker/discover/auth.js
node --check worker/discover/uploads.js
node --check worker/discover/push.js
node --check worker/directory/api.js
node --check worker/directory/owners.js
node --check worker/directory/owner-seo.js
node --check worker/directory/listing-edits.js
node --check worker/directory/verification-security.js
node --check worker/directory/promotion-benefits.js
node --check worker/directory/editorial.js
node --check worker/directory/screenshot.js
node --check worker/directory/validation.js
node --check worker/directory/translation.js
node --input-type=module --check < directory-site/js/app.js
node --input-type=module --check < directory-site/js/owner-studio.js
node --input-type=module --check < directory-site/js/admin-extensions.js
node --input-type=module --check < directory-site/js/budget-geometry.js
node --test test/*.test.mjs
python scripts/test_directory_owner_migrations.py

echo "Applying versioned migrations to the dedicated staging D1 database..."
npx wrangler d1 migrations apply discover-test-db --remote --config wrangler.jsonc

echo "Checking the current Discover schema..."
npx wrangler d1 execute discover-test-db --remote --config wrangler.jsonc --command "SELECT (SELECT COUNT(*) FROM discover_categories WHERE is_active=1) AS active_categories, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('discover_users','creator_profiles','discoveries','discovery_media','discovery_edit_submissions','moderation_events','admin_memberships','discover_rate_limits','directory_categories','directory_submissions','directory_sites')) AS core_tables;"

echo "Deploying only the staging Worker..."
npx wrangler deploy --config wrangler.jsonc

echo "Checking staging API and runtime Firebase configuration..."
node --input-type=module <<'NODE'
const base = "https://test.nexaurenstory.com";
const checks = [
  { path: "/api/v2/directory/health", valid: data => data.ok === true },
  { path: "/api/v2/directory/categories", valid: data => Array.isArray(data.categories) && data.categories.length === 12 },
  { path: "/api/v2/directory/sites?limit=5", valid: data => Array.isArray(data.items) && typeof data.total === "number" }

];
for (const check of checks) {
  const response = await fetch(base + check.path, { headers: { accept: "application/json" } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error || !check.valid(data)) {
    throw new Error("Staging API check failed for " + check.path + ": HTTP " + response.status + " " + JSON.stringify(data).slice(0, 400));
  }
  console.log("PASS " + check.path);
}
const assetResponse = await fetch(base + "/index.html", { headers: { accept: "text/html" } });
const assetHtml = await assetResponse.text();
if (!assetResponse.ok || !/<html\b[^>]*\blang=["']en["']/i.test(assetHtml)) {
  throw new Error("The static directory index.html is not the expected English shell: HTTP " + assetResponse.status +
    " " + (assetResponse.headers.get("content-type") || "unknown content type") + " " + assetHtml.slice(0, 240));
}
const homeResponse = await fetch(base + "/", { headers: { accept: "text/html" } });
const homeHtml = await homeResponse.text();
if (!homeResponse.ok || !/<html\b[^>]*\blang=["']en["']/i.test(homeHtml)) {
  throw new Error("The server-rendered directory shell is not English: HTTP " + homeResponse.status +
    " " + (homeResponse.headers.get("content-type") || "unknown content type") + " " + homeHtml.slice(0, 360));
}
const healthResponse = await fetch(base + "/api/v2/directory/health");
const health = await healthResponse.json().catch(() => ({}));
if (!homeResponse.ok || !homeHtml.includes('id="app"')) {
  throw new Error("Directory homepage did not return its server-rendered shell.");
}
if (Number(health.published_sites || 0) < 1) {
  if (!homeHtml.includes("Useful projects deserve") || !homeHtml.includes('href="/submit"') || homeHtml.includes('id="directory-search"')) {
    throw new Error("The empty-catalogue homepage must invite submissions without showing an empty catalogue.");
  }
} else if (!homeHtml.includes("Find something") || !homeHtml.includes('id="directory-search"')) {
  throw new Error("The populated directory homepage did not return its search form.");
}
if (!homeHtml.includes('name="robots" content="noindex,nofollow"') || !homeResponse.headers.get("x-robots-tag")?.includes("noindex")) {
  throw new Error("Staging homepage must remain noindex.");
}
const cssPath = homeHtml.match(/href="([^"]*\/css\/styles\.css[^"]*)"/)?.[1];
const geometryPath = homeHtml.match(/href="([^"]*\/css\/discover-geometry\.css[^"]*)"/)?.[1];
const appPath = homeHtml.match(/src="([^"]*\/js\/app\.js[^"]*)"/)?.[1];
const ownerPath = homeHtml.match(/src="([^"]*\/js\/owner-studio\.js[^"]*)"/)?.[1];
const adminPath = homeHtml.match(/src="([^"]*\/js\/admin-extensions\.js[^"]*)"/)?.[1];
const budgetPath = homeHtml.match(/src="([^"]*\/js\/budget-geometry\.js[^"]*)"/)?.[1];
if (!cssPath || !geometryPath || !appPath || !ownerPath || !adminPath || !budgetPath) {
  throw new Error("Directory shell is missing its geometric stylesheet or one of its application modules.");
}
const assetPaths=[cssPath,geometryPath,appPath,ownerPath,adminPath,budgetPath];
const assetResponses=await Promise.all(assetPaths.map(path=>fetch(base+path)));
const assetSources=await Promise.all(assetResponses.map(response=>response.text()));
const [cssResponse,geometryResponse,appResponse,ownerResponse,adminResponse,budgetResponse]=assetResponses;
const [cssSource,geometrySource,appSource,ownerSource,adminSource,budgetSource]=assetSources;
if(!cssResponse.ok||!cssSource.includes(".hero-search")||!cssSource.includes(".admin-dashboard")||
   !geometryResponse.ok||!geometrySource.includes(".budget-console")||!geometrySource.includes(".button:before")||!geometrySource.includes(".owner-step")){
  throw new Error("Directory styles did not return the expected geometric interface.");
}
if(!appResponse.ok||!appSource.includes("initSubmission")||!appSource.includes("initSearch")||!appSource.includes("initAdmin")||
   !appSource.includes("listingPreview")||!appSource.includes("initOwnerReview")||appSource.includes("signInWithRedirect")||appSource.includes("getRedirectResult")){
  throw new Error("Directory core frontend module is missing its submission, search or review behaviours.");
}
if(!ownerResponse.ok||!ownerSource.includes('ownerApi("/listing-edits"')||!ownerSource.includes('ownerApi("/settings"')||!ownerSource.includes('ownerApi("/promotions/create-order"')){
  throw new Error("Owner Studio module is missing its editor, SEO or promotion actions.");
}
if(!adminResponse.ok||!adminSource.includes('request("/admin/articles?status="')||!adminSource.includes('data-edit-decision="approved"')||!adminSource.includes('request("/admin/listing-edits?status=pending"')){
  throw new Error("Admin extension module is missing editorial or owner review actions.");
}
if(!budgetResponse.ok||!budgetSource.includes("--budget-progress")){
  throw new Error("The live budget instrument module is not available.");
}
console.log("PASS geometric styles and modular directory frontend assets");
const adminPageResponse = await fetch(base + "/admin", { headers: { accept: "text/html" } });
const adminPageHtml = await adminPageResponse.text();
if (!adminPageResponse.ok || !adminPageHtml.includes('id="admin-dashboard"') || !adminPageHtml.includes('id="admin-stats"') || !adminPageHtml.includes('id="admin-listings"') || !adminPageHtml.includes("Admin dashboard") || !adminPageHtml.includes('id="admin-candidate-form"') || !adminPageHtml.includes('id="admin-listing-edits"') || !adminPageHtml.includes('id="admin-editorial-form"') || !adminPageHtml.includes("source website may be in any language")) {
  throw new Error("The English read-only administration workspace is missing its dashboard structure or language guidance.");
}
if ((adminPageHtml.match(/data-status=/g)||[]).length !== 4) {
  throw new Error("The editorial dashboard must provide four status tabs.");
}
const submitPageResponse = await fetch(base + "/submit", { headers: { accept: "text/html" } });
const submitPageHtml = await submitPageResponse.text();
for (const field of ["tagline","short_description","long_description","tags","pricing_model","platforms","github_url","documentation_url","social_url"]) {
  if (!submitPageResponse.ok || !submitPageHtml.includes('name="' + field + '"')) throw new Error("Submission form is missing rich listing field " + field + ".");
}
console.log("PASS English read-only admin dashboard and rich listing fields");
const ownerPageResponse = await fetch(base + "/owners", { headers: { accept: "text/html" } });
const ownerPageHtml = await ownerPageResponse.text();
for (const field of ['id="owner-listing-edit-form"','id="owner-edit-site"','id="owner-seo-form"','id="owner-edit-history"','id="owner-promotion-history"','class="budget-console"','id="owner-budget"','id="owner-promotion-articles"']) {
  if (!ownerPageResponse.ok || !ownerPageHtml.includes(field)) throw new Error("Owner Studio is missing " + field + ".");
}
console.log("PASS owner claim, Listing Editor and SEO Manager structure");


const robotsResponse = await fetch(base + "/robots.txt");
const robotsText = await robotsResponse.text();
if (!robotsResponse.ok || !robotsText.includes("Sitemap: https://test.nexaurenstory.com/sitemap.xml") || !robotsText.includes("Disallow: /api/")) {
  throw new Error("Staging robots.txt is missing its sitemap or API crawl rule.");
}
console.log("PASS robots.txt");
const sitemapResponse = await fetch(base + "/sitemap.xml");
const sitemapText = await sitemapResponse.text();
if (!sitemapResponse.ok || !sitemapText.includes("<urlset") || !sitemapText.includes(base + "/submit")) {
  throw new Error("Directory sitemap is missing its public pages.");
}
if (Number(health.published_sites || 0) >= 8 && !sitemapText.includes("/category/tools-software")) {
  throw new Error("A populated directory sitemap should include its active categories.");
}
if (Number(health.published_sites || 0) < 1 && sitemapText.includes("/category/tools-software")) {
  throw new Error("Empty category pages must stay out of the pre-launch sitemap.");
}
console.log("PASS directory sitemap");
for (const path of ["/categories","/category/tools-software","/submit","/about","/privacy","/terms","/owners","/admin"]) {
  const response = await fetch(base + path, { headers: { accept: "text/html" } });
  const html = await response.text();
  if (!response.ok || !html.includes('rel="canonical"') || !html.includes('id="app"') || !html.includes('name="robots" content="noindex,nofollow"')) {
    throw new Error("Directory page failed its server-rendered SEO shell check: " + path);
  }
  console.log("PASS page " + path);
}
const submitCheck = await fetch(base + "/api/v2/directory/submissions", {
  method:"POST", headers:{"content-type":"application/json","origin":base}, body:JSON.stringify({})
});
const submitPayload = await submitCheck.json().catch(()=>({}));
if (submitCheck.status !== 422 || submitPayload.error !== "validation_error") {
  throw new Error("Submission validation did not reject an incomplete form safely.");
}
console.log("PASS submission validation (no record created)");
const nonEnglishCheck = await fetch(base + "/api/v2/directory/submissions", {
  method:"POST", headers:{"content-type":"application/json","origin":base},
  body:JSON.stringify({
    website_url:"https://example.com",
    website_name:"Example Tool",
    category:"tools-software",
    language_code:"en",
    short_description:"Conheça a plataforma que permite criar e gerir ferramentas online para trabalhar melhor.",
    contact_email:"qa@example.com",
    confirmation:true
  })
});
const nonEnglishPayload = await nonEnglishCheck.json().catch(()=>({}));
if (nonEnglishCheck.status !== 422 || nonEnglishPayload.error !== "validation_error") {
  throw new Error("The English-only submission policy did not reject Portuguese listing copy.");
}
console.log("PASS English-only listing validation");
const privateReview = await fetch(base + "/review/" + "a".repeat(64), {headers:{accept:"text/html"}});
const privateReviewHtml = await privateReview.text();
if (!privateReview.ok || !privateReviewHtml.includes("Private listing review") || privateReview.headers.get("cache-control") !== "no-store") {
  throw new Error("The private owner review route must be noindex and excluded from cache.");
}
console.log("PASS private owner preview is never cached");
const clientConfigResponse = await fetch(base + "/api/v2/directory/client-config");
const clientConfig = await clientConfigResponse.json().catch(()=>({}));
if (!clientConfigResponse.ok || clientConfig.projectId !== "studio-5739835328-3b0c7" || clientConfig.appId !== "1:905571797091:web:ae41bfedcea8bd0363d056" || !clientConfig.apiKey) {
  throw new Error("Admin sign-in client configuration is not available.");
}
console.log("PASS admin auth client configuration");
const favicon = await fetch(base + "/favicon.svg");
if (!favicon.ok || !(favicon.headers.get("content-type")||"").includes("image/svg+xml")) {
  throw new Error("Directory favicon is not being served correctly.");
}
console.log("PASS favicon");
NODE
