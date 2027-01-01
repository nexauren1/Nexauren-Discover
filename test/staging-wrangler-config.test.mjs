import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
const production=JSON.parse(readFileSync(new URL("../wrangler.production.jsonc",import.meta.url),"utf8"));
const api=readFileSync(new URL("../worker/directory/api.js",import.meta.url),"utf8");
const frontend=readFileSync(new URL("../directory-site/js/app.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../directory-site/index.html",import.meta.url),"utf8");
const validation=readFileSync(new URL("../worker/directory/validation.js",import.meta.url),"utf8");
const translation=readFileSync(new URL("../worker/directory/translation.js",import.meta.url),"utf8");

test("staging Wrangler config targets only the dedicated test Worker and D1",()=>{
  assert.equal(config.name,"nexauren-discover");
  assert.equal(config.main,"./worker/rebuild-test.js");
  assert.equal(config.assets?.directory,"./rebuild-site");
  assert.equal(config.vars?.DIRECTORY_V1,"true");
  assert.equal(config.vars?.DIRECTORY_ROBOTS,"noindex,nofollow");
  assert.equal(config.vars?.DIRECTORY_CANONICAL_ORIGIN,"https://test.nexaurenstory.com");
  assert.equal(config.d1_databases?.[0]?.database_name,"discover-test-db");
  assert.equal(config.d1_databases?.[0]?.database_id,"6a17feac-47fb-40f5-a4e2-d8c171a16954");
  assert.ok(config.routes?.some(route=>route.pattern==="test.nexaurenstory.com"&&route.custom_domain===true));
  assert.ok(config.triggers?.crons?.includes("* * * * *"));
  assert.equal(config.vars?.FIREBASE_AUTH_DOMAIN,"test.nexaurenstory.com");
  assert.equal(config.vars?.PAYPAL_ENVIRONMENT,"sandbox");
  assert.equal(config.vars?.PAYPAL_WEBHOOK_URL,"https://test.nexaurenstory.com/api/payments/webhook");
  for(const secret of ["IMAGEKIT_PRIVATE_KEY","IMAGEKIT_PUBLIC_KEY","IMAGEKIT_URL_ENDPOINT","RESEND_API_KEY"])assert.ok(config.secrets?.required?.includes(secret));
});

test("production deploy config keeps the existing production Worker, route and D1",()=>{
  assert.equal(production.name,"discover-prod");
  assert.equal(production.vars?.DIRECTORY_CANONICAL_ORIGIN,"https://discover.nexaurenstory.com");
  assert.ok(!production.d1_databases?.some(database=>database.database_name==="discover-test-db"));
  const preflight=readFileSync(new URL("../scripts/sync-d1-binding.mjs",import.meta.url),"utf8");
  assert.ok(preflight.includes('databaseName !== "nexauren-discover"'));
  assert.ok(production.routes?.some(route=>route.pattern==="discover.nexaurenstory.com"));
  assert.ok(production.triggers?.crons?.includes("3 7 * * *"));
  assert.ok(production.triggers?.crons?.includes("*/5 * * * *"));
});

test("public experience exposes the searchable editorial catalogue",()=>{
  assert.ok(html.includes('href="/about" data-nav="about">How it works</a>'));
  assert.ok(html.includes('href="/categories" data-nav="categories">Explore</a>'));
  assert.ok(api.includes("Find the right tool."));
  assert.ok(api.includes("EDITOR’S SELECTION"));
  assert.ok(api.includes("is_featured"));
  assert.ok(api.includes("recordDirectorySearch"));
  assert.ok(api.includes("ideas-inspiration"));
  assert.ok(api.includes("public-catalog-editorial"));
  assert.ok(api.includes("/api/v2/directory/categories"));
  assert.ok(api.includes("/api/v2/directory/sites"));
  assert.ok(api.includes('Disallow: /manage/'));
  assert.ok(api.includes('Disallow: /review/'));
  assert.ok(api.includes('Disallow: /mcp'));
  assert.ok(api.includes('const paths=["/","/categories","/submit","/about","/privacy","/terms"]'));
});

test("public submission collects only website URL, contact email and editorial authorisation",()=>{
  const submit=api.slice(api.indexOf("async function submitWebsite"),api.indexOf("async function apiRequest"));
  assert.ok(submit.includes("value.website_url"));
  assert.ok(submit.includes("value.contact_email"));
  assert.ok(submit.includes("prepareEnglishListingMetadata(env.AI,rawMetadata)"));
  assert.ok(submit.includes("'pending'"));
  assert.ok(submit.includes("You will receive one email only after it is published"));
  assert.ok(submit.includes("receipt_email_status='not_sent'"));
  assert.ok(!submit.includes("sendDirectoryEmail"));
  assert.ok(!submit.includes("value.short_description"));
  assert.ok(validation.includes("input.confirmation!==true"));
  assert.ok(validation.includes("contact_email"));
  for(const oldField of ['name="website_name"','name="category"','name="short_description"','name="long_description"','name="tags"'])assert.ok(!submit.includes(oldField));
  for(const field of ['name="website_url"','name="contact_email"','name="confirmation"'])assert.ok(api.includes(field));
});

test("English draft generation preserves paragraphs and uses source feature lists",()=>{
  assert.ok(api.includes("sourceParagraphs"));
  assert.ok(api.includes("structuredLongDescription"));
  assert.ok(api.includes("listFeatures"));
  assert.ok(api.includes("function descriptionHtml"));
  assert.ok(api.includes("descriptionHtml(site.long_description)"));
  assert.ok(translation.includes("preserveParagraphs"));
  assert.ok(translation.includes('target_lang:"en"'));
  assert.ok(api.includes('unknown:"Pricing not specified"'));
});

test("editorial publication creates a public URL without issuing owner edit links",()=>{
  assert.ok(api.includes('const publishMatch=path.match'));
  assert.ok(api.includes('owner_email=NULL'));
  assert.ok(api.includes('discover-publication-confirmation-'));
  assert.ok(api.includes("public_url:publicUrl"));
  assert.ok(!api.includes("const manageUrl=origin+\"/manage/\"+editToken"));
  assert.ok(!api.includes("manage_url:manageUrl"));
  assert.ok(!api.includes("const editToken=randomToken()"));
});

test("owner approval emails and reminders are disabled; editorial publication remains authenticated",()=>{
  assert.ok(api.includes("runDirectoryOwnerReminders"));
  assert.ok(api.includes('reason:"owner_approval_flow_disabled"'));
  assert.ok(api.includes("owner_approval_disabled"));
  assert.ok(api.includes("owner_review_disabled"));
  assert.ok(api.includes("discover-publication-confirmation-"));
  assert.ok(api.includes("email_status='not_sent'"));
  assert.ok(api.includes("owner_email=NULL"));
  const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
  assert.ok(worker.includes("queueDirectoryDailyDigest(env)"));
  assert.ok(!worker.includes("runDirectoryOwnerReminders(env)"));
  assert.ok(worker.includes('url.pathname === "/mcp"'));
  assert.ok(readFileSync(new URL("../worker/directory/mcp.js",import.meta.url),"utf8").includes("DISCOVER_MCP_API_KEY"));
});

test("historical owner migration is unchanged and new catalogue migration is additive",()=>{
  const productionMigration=readFileSync(new URL("../migrations/production-directory/0011_submission_first_owner_management.sql",import.meta.url),"utf8");
  const stagingMigration=readFileSync(new URL("../migrations/0012_submission_first_owner_management.sql",import.meta.url),"utf8");
  for(const migration of [productionMigration,stagingMigration]){
    assert.ok(migration.includes("owner_reminder_token_hash"));
    assert.ok(migration.includes("owner_edit_token_hash"));
    assert.ok(!migration.includes("DELETE FROM discoveries"));
    assert.ok(!migration.includes("DELETE FROM discover_users"));
    assert.ok(!migration.includes("DELETE FROM creator_profiles"));
  }
  const catalogueMigration=readFileSync(new URL("../migrations/production-directory/0013_reactivate_catalog.sql",import.meta.url),"utf8");
  assert.ok(catalogueMigration.includes("UPDATE directory_categories\nSET is_active = 1"));
  assert.match(catalogueMigration,/Ideas & Inspiration/);
  assert.doesNotMatch(catalogueMigration,/DELETE FROM|DROP TABLE|TRUNCATE/i);
});

test("staging deployment automation remains isolated to develop and tests the new workflow",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/deploy-staging.yml",import.meta.url),"utf8");
  const browser=readFileSync(new URL("../scripts/verify-staging-browser.mjs",import.meta.url),"utf8");
  assert.match(workflow,/branches:\s*\[develop\]/);
  assert.match(workflow,/run: bash scripts\/deploy-staging\.sh/);
  assert.match(workflow,/submission-first flow/i);
  for(const token of ["#submission-form","website_url","contact_email","confirmation","/manage/","/review/","horizontal overflow"])assert.ok(browser.includes(token),token);
});
