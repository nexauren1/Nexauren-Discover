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
node --check worker/directory/screenshot.js
node --check worker/directory/validation.js
node --check worker/directory/translation.js
node --input-type=module --check < directory-site/js/app.js
node --test test/*.test.mjs
python scripts/test_production_directory_migration.py

echo "Applying versioned migrations to the dedicated staging D1 database..."
npx wrangler d1 migrations apply discover-test-db --remote --config wrangler.jsonc

echo "Checking the staging D1 directory state..."
npx wrangler d1 execute discover-test-db --remote --config wrangler.jsonc --command "SELECT (SELECT COUNT(*) FROM directory_sites WHERE status='published') AS public_products, (SELECT COUNT(*) FROM directory_categories WHERE is_active=1) AS active_public_categories;"

echo "Deploying only the staging Worker..."
npx wrangler deploy --config wrangler.jsonc

echo "Checking the staging submission-first workflow..."
node --input-type=module <<'NODE'
const base = "https://test.nexaurenstory.com";
async function get(path, expected = 200) {
  const response = await fetch(base + path, { headers: { accept: "text/html,application/json" } });
  if (response.status !== expected) throw new Error(path + " expected HTTP " + expected + ", got " + response.status);
  return response;
}
const healthResponse = await get("/api/v2/directory/health");
const health = await healthResponse.json();
if (!health.ok || health.mode !== "submission-first") throw new Error("Staging health endpoint is not in submission-first mode.");

for (const path of ["/api/v2/directory/categories", "/api/v2/directory/sites?limit=5"]) {
  const response = await fetch(base + path);
  const payload = await response.json().catch(() => ({}));
  if (response.status !== 410 || payload.error !== "public_catalog_disabled") throw new Error("Public catalogue API is still active: " + path);
}

const indexResponse = await get("/index.html");
const indexHtml = await indexResponse.text();
if (!/<html\b[^>]*\blang=["']en["']/i.test(indexHtml) || indexHtml.includes('href="/categories"')) {
  throw new Error("The static shell is not English or still exposes category navigation.");
}
const homeResponse = await get("/");
const homeHtml = await homeResponse.text();
for (const phrase of ["Your product deserves", "Submit your product", "Review your private draft", "Approve, publish and share"]) {
  if (!homeHtml.includes(phrase)) throw new Error("Submission-first homepage missing: " + phrase);
}
if (homeHtml.includes("New discoveries") || homeHtml.includes("Browse categories") || homeHtml.includes('id="directory-search"')) {
  throw new Error("The homepage still contains a catalogue, category browser or public search.");
}
if (!homeResponse.headers.get("x-robots-tag")?.includes("noindex")) throw new Error("Staging homepage must remain noindex.");

const [cssResponse, appResponse] = await Promise.all([
  fetch(base + "/css/styles.css?v=submission-first-v7"),
  fetch(base + "/js/app.js?v=submission-first-v7")
]);
const [css, app] = await Promise.all([cssResponse.text(), appResponse.text()]);
if (!cssResponse.ok || !css.includes(".workflow-steps") || !css.includes(".owner-edit-form")) throw new Error("Submission-first styles are unavailable.");
if (!appResponse.ok || !app.includes("initSubmission") || !app.includes("initOwnerReview") || !app.includes("initOwnerManage")) throw new Error("Submission-first frontend behaviours are unavailable.");

const submitResponse = await get("/submit");
const submitHtml = await submitResponse.text();
for (const field of ['name="website_url"','name="contact_email"','name="confirmation"']) {
  if (!submitHtml.includes(field)) throw new Error("Submission form is missing " + field);
}
for (const field of ['name="website_name"','name="category"','name="short_description"','name="long_description"']) {
  if (submitHtml.includes(field)) throw new Error("Public form still asks owner to complete editorial field " + field);
}
if (!submitHtml.includes("No account is required") || !submitHtml.includes("not published until you approve")) {
  throw new Error("Submission form does not explain the private approval flow.");
}

for (const path of ["/categories","/category/tools-software"]) {
  const response = await fetch(base + path);
  if (response.status !== 410) throw new Error("Public category route is not retired: " + path);
}
const robotsResponse = await get("/robots.txt");
const robots = await robotsResponse.text();
if (!robots.includes("Disallow: /review/") || !robots.includes("Disallow: /manage/") || !robots.includes("Sitemap: " + base + "/sitemap.xml")) {
  throw new Error("robots.txt does not protect private links or point to the sitemap.");
}
const sitemapResponse = await get("/sitemap.xml");
const sitemap = await sitemapResponse.text();
if (!sitemap.includes(base + "/submit") || sitemap.includes("/website/") || sitemap.includes("/category/")) {
  throw new Error("Sitemap must include only public workflow pages, not catalogue or private pages.");
}

for (const path of ["/review/" + "a".repeat(64), "/manage/" + "b".repeat(64)]) {
  const response = await get(path);
  const html = await response.text();
  if (!html.includes("noindex,nofollow") || response.headers.get("cache-control") !== "no-store" ||
      response.headers.get("referrer-policy") !== "no-referrer") {
    throw new Error("Private page policy failed: " + path);
  }
}

const adminResponse = await get("/admin");
const adminHtml = await adminResponse.text();
if (!adminHtml.includes('id="admin-dashboard"') || !adminHtml.includes('id="admin-candidate-form"')) {
  throw new Error("Editorial admin dashboard is missing.");
}

const incomplete = await fetch(base + "/api/v2/directory/submissions", {
  method: "POST",
  headers: { "content-type": "application/json", origin: base },
  body: JSON.stringify({})
});
const incompleteBody = await incomplete.json().catch(() => ({}));
if (incomplete.status !== 422 || incompleteBody.error !== "validation_error") {
  throw new Error("Incomplete submissions must be rejected safely without creating a record.");
}

const clientConfigResponse = await get("/api/v2/directory/client-config");
const clientConfig = await clientConfigResponse.json();
if (clientConfig.projectId !== "studio-5739835328-3b0c7" || !clientConfig.apiKey) {
  throw new Error("Admin sign-in client configuration is unavailable.");
}
const favicon = await fetch(base + "/favicon.svg");
if (!favicon.ok || !(favicon.headers.get("content-type") || "").includes("image/svg+xml")) {
  throw new Error("Staging favicon is unavailable.");
}
console.log("PASS staging submission-first workflow, private approval/edit routes, English shell, sitemap, robots and Firebase client configuration.");
NODE
