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
node --test test/*.test.mjs

echo "Applying versioned migrations to the dedicated staging D1 database..."
npx wrangler d1 migrations apply discover-test-db --remote --config wrangler.jsonc

echo "Checking the current Discover schema..."
npx wrangler d1 execute discover-test-db --remote --config wrangler.jsonc --command "SELECT (SELECT COUNT(*) FROM discover_categories WHERE is_active=1) AS active_categories, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('discover_users','creator_profiles','discoveries','discovery_media','discovery_edit_submissions','moderation_events','admin_memberships','discover_rate_limits')) AS core_tables;"

echo "Deploying only the staging Worker..."
npx wrangler deploy --config wrangler.jsonc

echo "Checking staging API and runtime Firebase configuration..."
node --input-type=module <<'NODE'
const base = "https://test.nexaurenstory.com";
const checks = [
  { path: "/api/v1/discover/health", valid: data => data.ok === true },
  { path: "/api/v1/discover/public/categories", valid: data => Array.isArray(data.categories) && data.categories.length >= 8 },
  { path: "/api/v1/discover/public/discoveries?limit=5", valid: data => Array.isArray(data.items) },
  { path: "/api/v1/discover/public/creators?limit=5", valid: data => Array.isArray(data.creators) }
];

for (const check of checks) {
  let lastError = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const response = await fetch(base + check.path, { headers: { accept: "application/json" } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error || !check.valid(data)) {
        throw new Error("HTTP " + response.status + " " + JSON.stringify(data).slice(0, 400));
      }
      console.log("PASS " + check.path);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (attempt < 5) await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  if (lastError) throw new Error("Staging API check failed for " + check.path + ": " + lastError.message);
}

async function fetchText(path, accept = "application/javascript") {
  const response = await fetch(base + path, { headers: { accept } });
  if (!response.ok) throw new Error(path + " returned HTTP " + response.status);
  return response.text();
}


// Verify the deployed frontend shell, consolidated CSS and direct discovery refresh route.
const homeResponse = await fetch(base + "/", { headers: { accept: "text/html" } });
const homeHtml = await homeResponse.text();
if (!homeResponse.ok || !homeHtml.includes('id="app"') || !homeHtml.includes('class="seo-prerender"')) {
  throw new Error("Staging homepage did not return the English server-rendered Discover content.");
}
const cssPath = homeHtml.match(/href="([^"]*\/css\/styles\.css[^"]*)"/)?.[1];
const appPath = homeHtml.match(/src="([^"]*\/js\/app\.js[^"]*)"/)?.[1];
if (!cssPath || !appPath) throw new Error("Staging shell is missing its canonical CSS or app module.");
const [cssSource, appSource] = await Promise.all([
  fetchText(cssPath, "text/css"),
  fetchText(appPath, "application/javascript")
]);
const cssChecks = {
  bytes: cssSource.length,
  hasSeoHandoff: cssSource.includes("html.js .seo-prerender"),
  hasDiscoveryCards: cssSource.includes(".discover-card")
};
console.log("Staging CSS check: " + JSON.stringify(cssChecks));
if (!cssChecks.hasSeoHandoff || !cssChecks.hasDiscoveryCards) {
  throw new Error("Consolidated Discover stylesheet did not return its expected CSS content.");
}
if (!appSource.includes("function navigationSnapshot") || !appSource.includes("state.detailLoading=true")) {
  throw new Error("Staging app does not contain the SPA route recovery changes.");
}
console.log("PASS consolidated frontend assets and route recovery");

const robotsResponse = await fetch(base + "/robots.txt");
const robotsText = await robotsResponse.text();
if (!robotsResponse.ok || !robotsText.includes("Sitemap: https://discover.nexaurenstory.com/sitemap.xml") ||
    !robotsText.includes("Disallow: /api/")) {
  throw new Error("Staging robots.txt is missing the canonical sitemap or API crawl rule.");
}
console.log("PASS robots.txt");

const sitemapResponse = await fetch(base + "/sitemap.xml");
const sitemapText = await sitemapResponse.text();
if (!sitemapResponse.ok || !sitemapText.includes("<sitemapindex") ||
    !sitemapText.includes("sitemap-static.xml") || !sitemapText.includes("sitemap-categories.xml")) {
  throw new Error("Staging sitemap index is missing static or category sitemaps.");
}
console.log("PASS sitemap index");
const sitemapLocations=[...sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]).filter(url=>url.includes("/sitemap-"));
const publicFeedForSitemap=await fetch(base+"/api/v1/discover/public/discoveries?limit=1");
const publicFeedData=await publicFeedForSitemap.json().catch(()=>({}));
const hasPublishedDiscovery=Array.isArray(publicFeedData.items)&&publicFeedData.items.length>0;
if(hasPublishedDiscovery&&!sitemapLocations.some(url=>url.includes("/sitemap-discoveries-"))) {
  throw new Error("Sitemap index omits the automatic published-discoveries sitemap.");
}
for(const sitemapUrl of sitemapLocations.slice(0,8)) {
  const childPath=new URL(sitemapUrl).pathname;
  const childResponse=await fetch(base+childPath);
  const childText=await childResponse.text();
  if(!childResponse.ok||!childText.includes("<urlset")||!childText.includes("</urlset>")) {
    throw new Error("Invalid child sitemap: "+childPath);
  }
}
console.log("PASS dynamic sitemap child documents ("+sitemapLocations.length+" referenced)");

for (const path of ["/categories", "/info"]) {
  const response = await fetch(base + path, { headers: { accept: "text/html" } });
  const source = await response.text();
  if (!response.ok || !source.includes('class="seo-prerender"') ||
      !source.includes('rel="canonical"') ||
      !source.includes('name="robots" content="index,follow"') ||
      !source.includes('name="googlebot" content="index,follow"')) {
    throw new Error("Public SEO route did not return its English indexable pre-render: " + path);
  }
}
console.log("PASS pre-rendered categories and information routes");

const publicFeedResponse = await fetch(base + "/api/v1/discover/public/discoveries?limit=1");
const publicFeed = await publicFeedResponse.json().catch(() => ({}));
const firstDiscovery = Array.isArray(publicFeed.items) ? publicFeed.items[0] : null;
if (firstDiscovery?.slug) {
  const routeResponse = await fetch(base + "/discovery/" + encodeURIComponent(firstDiscovery.slug), {
    headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36" }
  });
  const routeHtml = await routeResponse.text();
  if (!routeResponse.ok || !routeHtml.includes('class="seo-prerender"') ||
      !routeHtml.includes('document.documentElement.classList.add("js")') ||
      !routeHtml.includes('id="app"')) {
    throw new Error("Direct discovery refresh did not return the SPA shell with its SEO handoff.");
  }
  console.log("PASS direct discovery refresh route: " + firstDiscovery.slug);
} else {
  console.log("SKIP direct discovery route smoke test: no published discoveries are available.");
}

const configSource = await fetchText("/js/firebase-config.js");
const configPrefix = "export const firebaseConfig = Object.freeze(";
const configStart = configSource.indexOf(configPrefix);
if (configStart < 0) throw new Error("Firebase runtime module did not export its configuration.");
const jsonStart = configStart + configPrefix.length;
const jsonEnd = configSource.indexOf(");", jsonStart);
if (jsonEnd < 0) throw new Error("Firebase runtime configuration is not closed correctly.");
const firebaseConfig = JSON.parse(configSource.slice(jsonStart, jsonEnd));
const requiredConfig = ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"];
for (const key of requiredConfig) {
  if (typeof firebaseConfig[key] !== "string" || !firebaseConfig[key].trim()) {
    throw new Error("Firebase runtime configuration is missing " + key + ".");
  }
}
if (firebaseConfig.projectId !== "studio-5739835328-3b0c7" ||
    firebaseConfig.appId !== "1:905571797091:web:ae41bfedcea8bd0363d056") {
  throw new Error("Firebase runtime config does not match the test Discover Web app.");
}
console.log("PASS /js/firebase-config.js (runtime variables)");

const serviceWorker = await fetchText("/firebase-messaging-sw.js");
if (serviceWorker.includes("__FIREBASE_CONFIG__") ||
    !serviceWorker.includes('"appId":"1:905571797091:web:ae41bfedcea8bd0363d056"')) {
  throw new Error("Firebase messaging service worker does not contain the runtime test-app configuration.");
}
console.log("PASS /firebase-messaging-sw.js (runtime variables)");
NODE
