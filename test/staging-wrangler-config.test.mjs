import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));

test("staging Wrangler config can only target the dedicated test Worker and D1", () => {
  assert.equal(config.name, "nexauren-discover");
  assert.equal(config.main, "./worker/index.js");
  assert.equal(config.assets?.binding, "ASSETS");
  assert.equal(config.browser?.binding, "BROWSER");
  assert.equal(config.browser?.remote, true);
  assert.equal(config.ai?.binding, "AI");
  assert.equal(config.ai?.remote, true);
  assert.equal(config.assets?.directory, "./directory-site");
  assert.equal(config.vars?.DIRECTORY_V1, "true");
  assert.equal(config.vars?.DIRECTORY_ROBOTS, "noindex,nofollow");
  assert.equal(config.vars?.DIRECTORY_FROM_EMAIL, "Nexauren Discover <discover@mail.nexaurenstory.com>");
  assert.equal(config.vars?.DIRECTORY_REPLY_TO_EMAIL, "nexaurenstore@gmail.com");
  assert.equal(config.assets?.run_worker_first, true);

  assert.equal(config.d1_databases?.length, 1);
  assert.equal(config.d1_databases[0].binding, "DB");
  assert.equal(config.d1_databases[0].database_name, "discover-test-db");
  assert.equal(config.d1_databases[0].database_id, "6a17feac-47fb-40f5-a4e2-d8c171a16954");

  assert.ok(config.routes?.some(route =>
    route.pattern === "test.nexaurenstory.com" && route.custom_domain === true
  ));
  assert.ok(!config.routes?.some(route => route.pattern === "discover.nexaurenstory.com"));

  assert.equal(config.vars?.FIREBASE_PROJECT_ID, "studio-5739835328-3b0c7");
  assert.equal(config.vars?.FIREBASE_WEB_APP_ID, "1:905571797091:web:ae41bfedcea8bd0363d056");
  assert.equal(config.vars?.FIREBASE_API_KEY, "AIzaSyDCsPCeNVaxUUg5OtDHOcp5PrQUn8v1kXQ");

  const requiredSecrets = new Set(config.secrets?.required || []);
  for (const secret of [
    "IMAGEKIT_PRIVATE_KEY",
    "IMAGEKIT_PUBLIC_KEY",
    "IMAGEKIT_URL_ENDPOINT",
    "RESEND_API_KEY"
  ]) {
    assert.ok(requiredSecrets.has(secret), "missing required runtime secret " + secret);
  }
});

test("staging deployment automation is isolated to develop and the guarded staging script",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/deploy-staging.yml",import.meta.url),"utf8");
  assert.match(workflow,/branches:\s*\[develop\]/);
  assert.match(workflow,/WORKERS_CI_BRANCH:\s*develop/);
  assert.match(workflow,/run: bash scripts\/deploy-staging\.sh/);
  assert.match(workflow,/nexauren-discover-staging/);
});

test("staging workflow verifies the English-only owner-approved directory on mobile",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/deploy-staging.yml",import.meta.url),"utf8");
  const browserTest=readFileSync(new URL("../scripts/verify-staging-browser.mjs",import.meta.url),"utf8");
  assert.match(workflow,/Verify discovery navigation in a real mobile browser/);
  assert.match(workflow,/node scripts\/verify-staging-browser\.mjs/);
  for(const token of ["#directory-search","/category/tools-software","#submission-form","website_url","tagline","short_description","long_description","contact_email","#admin-dashboard","#admin-listings","admin-candidate-form","/review/","input[type=\"file\"]","horizontal overflow"])assert.ok(browserTest.includes(token),token);
});

test("production deployment uses a dedicated Worker config, separate from staging",()=>{
 const production=JSON.parse(readFileSync(new URL("../wrangler.production.jsonc",import.meta.url),"utf8"));
 const productionWorkflow=readFileSync(new URL("../.github/workflows/deploy.yml",import.meta.url),"utf8");
 const sync=readFileSync(new URL("../scripts/sync-d1-binding.mjs",import.meta.url),"utf8");
 assert.equal(production.name,"discover");
 assert.equal(config.name,"nexauren-discover");
 assert.ok(!production.routes?.some(route=>route.pattern==="test.nexaurenstory.com"));
 assert.ok(!production.d1_databases?.some(database=>database.database_name==="discover-test-db"));
 assert.match(productionWorkflow,/WRANGLER_CONFIG:\s*wrangler\.production\.jsonc/);
 assert.match(productionWorkflow,/wrangler deploy --config "\$WRANGLER_CONFIG"/);
 assert.ok(sync.includes("process.env.CLOUDFLARE_WORKER_NAME"));
 assert.ok(sync.includes("process.env.WRANGLER_CONFIG"));
 assert.ok(sync.includes("requiredRuntimeSecrets"));
 assert.ok(sync.includes("firebaseRuntimeVars"));
 assert.ok(sync.includes('config.vars = { ...(config.vars || {}), ...firebaseRuntimeVars }'));
 assert.match(productionWorkflow,/FIREBASE_WEB_APP_ID:\s*\$\{\{ vars\.FIREBASE_WEB_APP_ID \}\}/);
});
test("production D1 preflight prepares the persistent Admin inbox before deployment",()=>{
 const sync=readFileSync(new URL("../scripts/sync-d1-binding.mjs",import.meta.url),"utf8");
 for(const token of ["admin_inbox_notifications","idx_admin_inbox_user_unread","event_key","target_url","requiredFirebaseValues","FIREBASE_WEB_APP_ID","IMAGEKIT_PRIVATE_KEY"])assert.ok(sync.includes(token),token);
});
test("Geometric Discover experience loads its modular owner, admin and budget interfaces",()=>{
 const html=readFileSync(new URL("../directory-site/index.html",import.meta.url),"utf8");
 const geometry=readFileSync(new URL("../directory-site/css/discover-geometry.css",import.meta.url),"utf8");
 const owner=readFileSync(new URL("../directory-site/js/owner-studio.js",import.meta.url),"utf8");
 const admin=readFileSync(new URL("../directory-site/js/admin-extensions.js",import.meta.url),"utf8");
 const budget=readFileSync(new URL("../directory-site/js/budget-geometry.js",import.meta.url),"utf8");
 const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
 assert.ok(html.includes("/css/discover-geometry.css"));
 assert.ok(html.includes("/js/owner-studio.js"));
 assert.ok(html.includes("/js/admin-extensions.js"));
 assert.ok(html.includes("/js/budget-geometry.js"));
 assert.ok(geometry.includes(".budget-console"));
 assert.ok(geometry.includes(".button:before"));
 assert.ok(geometry.includes(".owner-step"));
 assert.ok(owner.includes('ownerApi("/listing-edits"'));
 assert.ok(owner.includes('ownerApi("/settings"'));
 assert.ok(owner.includes('ownerApi("/promotions/create-order"'));
 assert.ok(admin.includes('request("/admin/articles?status="'));
 assert.ok(admin.includes('data-edit-decision="approved"'));
 assert.ok(budget.includes("--budget-progress"));
 assert.ok(api.includes('class="budget-console"'));
});

test("Discover admin workspace is English, read-only and uses private owner approval",()=>{
 const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
 const frontend=readFileSync(new URL("../directory-site/js/app.js",import.meta.url),"utf8");
 const validation=readFileSync(new URL("../worker/directory/validation.js",import.meta.url),"utf8");
 const html=readFileSync(new URL("../directory-site/index.html",import.meta.url),"utf8");
 assert.ok(api.includes('appId:env.FIREBASE_WEB_APP_ID||""'));
 assert.ok(api.includes('id="admin-google-signin"'));
 assert.ok(api.includes('id="admin-dashboard"'));
 assert.ok(api.includes('id="admin-stats"'));
 assert.ok(api.includes('id="admin-listings"'));
 assert.ok(api.includes("/admin/candidates"));
 assert.ok(api.includes("normalizeWebsiteUrl, validateDirectorySubmission"));
 assert.ok(api.includes("prepareEnglishListingMetadata(env.AI,rawMetadata)"));
 assert.ok(!api.includes('metadata.language_code!=="en"'));
 assert.ok(api.includes("owner-review"));
 assert.ok(api.includes("/review/"));
 assert.ok(api.includes("owner_approval_token_hash"));
 assert.ok(api.includes("owner_approval_expires_at"));
 assert.ok(api.includes("verifyImageUrl"));
 assert.ok(api.includes("contentType.startsWith(\"image/\")"));
 assert.ok(api.includes("detectTextLanguage"));
 assert.ok(api.includes("listing_image_required"));
 assert.ok(api.includes("listing_logo_required"));
 assert.ok(api.includes('url.pathname.startsWith("/review/")?"no-store"'));
 assert.ok(api.includes('path==="/api/v2/directory/admin/listing-edits"'));
 assert.ok(api.includes('path==="/api/v2/directory/admin/articles"'));
 assert.ok(api.includes('request.method==="PATCH"'));
 assert.ok(api.includes("await adminUser(request,env)"));
 assert.ok(frontend.includes("signInWithPopup"));
 assert.ok(!frontend.includes("signInWithRedirect"));
 assert.ok(!frontend.includes("getRedirectResult"));
 assert.ok(frontend.includes("getIdToken(true)"));
 assert.ok(frontend.includes("admin-candidate-form"));
 assert.ok(frontend.includes("listingPreview"));
 assert.ok(frontend.includes("Send private owner preview"));
 assert.ok(frontend.includes("initOwnerReview"));
 assert.ok(!frontend.includes("admin-editor-form"));
 assert.ok(!frontend.includes("Guardar alterações"));
 assert.ok(!frontend.includes("request.method: \"PATCH\""));
 assert.ok(frontend.includes("GoogleAuthProvider"));
 assert.ok(!frontend.includes("signInWithPassword"));
 assert.ok(validation.includes("detectTextLanguage"));
 assert.ok(validation.includes("English-language projects only")||validation.includes("all product information in English"));
 assert.ok(html.includes('<html lang="en"'));
 assert.ok(!api.includes('id="admin-password"'));
});
test("English owner-approval migration adds secure tokens and hides previous Portuguese test listings",()=>{
 const migration=readFileSync(new URL("../migrations/0008_english_owner_approval_workflow.sql",import.meta.url),"utf8");
 for(const column of ["source_type","owner_approval_status","owner_approval_token_hash","owner_approval_expires_at","owner_approved_at","detected_language","features_json","receipt_email_status"])assert.ok(migration.includes(column),column);
 assert.ok(migration.includes("Tools & Software"));
 assert.ok(migration.includes("Education & Learning"));
 assert.ok(migration.includes("status='hidden'"));
 assert.ok(migration.includes("image_url=NULL"));
 assert.ok(migration.includes("tools.nexaurenstory.com"));
});
test("Portuguese source websites are allowed when the Discover listing is in English",()=>{
 const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
 const translation=readFileSync(new URL("../worker/directory/translation.js",import.meta.url),"utf8");
 const submit=api.slice(api.indexOf("async function submitWebsite"),api.indexOf("async function apiRequest"));
 const candidate=api.slice(api.indexOf('if(path==="/api/v2/directory/admin/candidates"'),api.indexOf("const inviteMatch="));
 assert.ok(submit.includes("value.short_description"));
 assert.ok(!submit.includes("metadata.language_code!==\"en\""));
 assert.ok(translation.includes("target_lang:\"en\""));
 assert.ok(candidate.includes("prepareEnglishListingMetadata(env.AI,rawMetadata)"));
 assert.ok(api.includes("The source website may be in any language"));
});
test("Discover rich listing migration adds editorial fields and localizes directory categories",()=>{
 const migration=readFileSync(new URL("../migrations/0007_directory_rich_listing_fields.sql",import.meta.url),"utf8");
 for(const column of ["tagline","short_description","long_description","tags_json","pricing_model","platforms_json","gallery_json","favicon_url","image_url","github_url","documentation_url","social_url"]){
   assert.ok(migration.includes(column),column);
 }
 assert.ok(migration.includes("Ferramentas e software"));
 assert.ok(migration.includes("Educação e aprendizagem"));
});
test("Directory homepage and categories include every server-rendered component",()=>{
 const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
 assert.ok(api.includes("function categoryCard("));
 assert.ok(api.includes("function card(site)"));
 assert.ok(api.includes("function siteGrid("));
 assert.ok(api.includes("categories.map(category=>categoryCard("));
 assert.ok(api.includes("categories.map(item=>categoryCard("));
});
test("Discover transactional email uses the product sender and Resend idempotency",()=>{
 const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
 assert.ok(api.includes("Nexauren Discover <discover@mail.nexaurenstory.com>"));
 assert.ok(api.includes("DIRECTORY_REPLY_TO_EMAIL"));
 assert.ok(api.includes('"Idempotency-Key"'));
 assert.ok(api.includes('?"accepted":"failed"'));
 assert.ok(api.includes('email_sent_at=CASE WHEN ?=\'accepted\''));
});
test("directory sitemap is generated from approved public website records",()=>{
 const directory=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
 const deployment=readFileSync(new URL("../scripts/deploy-staging.sh",import.meta.url),"utf8");
 assert.ok(directory.includes('WHERE status=\'published\' ORDER BY updated_at DESC LIMIT 45000'));
 assert.ok(directory.includes('"/category/"+encodeURIComponent(category[0])'));
 assert.ok(directory.includes('"/website/"+encodeURIComponent(site.slug)'));
 assert.ok(deployment.includes("directory sitemap"));
});
