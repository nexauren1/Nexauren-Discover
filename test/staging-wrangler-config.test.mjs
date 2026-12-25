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
  assert.equal(config.assets?.directory,"./directory-site");
  assert.equal(config.vars?.DIRECTORY_V1,"true");
  assert.equal(config.vars?.DIRECTORY_ROBOTS,"noindex,nofollow");
  assert.equal(config.vars?.DIRECTORY_CANONICAL_ORIGIN,"https://test.nexaurenstory.com");
  assert.equal(config.d1_databases?.[0]?.database_name,"discover-test-db");
  assert.equal(config.d1_databases?.[0]?.database_id,"6a17feac-47fb-40f5-a4e2-d8c171a16954");
  assert.ok(config.routes?.some(route=>route.pattern==="test.nexaurenstory.com"&&route.custom_domain===true));
  assert.ok(config.triggers?.crons?.includes("0 7 * * *"));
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

test("public experience is submission-first and exposes no catalogue navigation",()=>{
  assert.ok(html.includes('href="/about" data-nav="about">How it works</a>'));
  assert.ok(!html.includes('href="/categories"'));
  assert.ok(api.includes("SIMPLE OWNER-APPROVAL FLOW"));
  assert.ok(api.includes('path==="/categories"||path.startsWith("/category/")'));
  assert.ok(api.includes("public_catalog_disabled"));
  assert.ok(api.includes('Disallow: /manage/'));
  assert.ok(api.includes('Disallow: /review/'));
  assert.ok(api.includes('const paths=["/","/submit","/about","/privacy","/terms"]'));
});

test("public submission needs only website URL, owner email and authorisation",()=>{
  const submit=api.slice(api.indexOf("async function submitWebsite"),api.indexOf("async function apiRequest"));
  assert.ok(submit.includes("value.website_url"));
  assert.ok(submit.includes("value.contact_email"));
  assert.ok(submit.includes("prepareEnglishListingMetadata(env.AI,rawMetadata)"));
  assert.ok(submit.includes("'pending'"));
  assert.ok(submit.includes("No account is required"));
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

test("owner approval creates a public share URL and private account-free edit URL",()=>{
  assert.ok(api.includes("owner_edit_token_hash"));
  assert.ok(api.includes("owner_edit_expires_at"));
  assert.ok(api.includes("const manageUrl=origin+\"/manage/\"+editToken"));
  assert.ok(api.includes("manage_url:manageUrl"));
  assert.ok(api.includes("ownerManageMatch"));
  assert.ok(frontend.includes("initOwnerManage"));
  assert.ok(frontend.includes("owner-edit-form"));
  assert.ok(frontend.includes('initOwnerManage();'));
  assert.ok(api.includes('url.pathname.startsWith("/manage/")'));
  assert.ok(api.includes('privatePage? "no-store"')||api.includes('privatePage?"no-store"'));
});

test("owner approval reminder sends once in the final 48-hour window",()=>{
  assert.ok(api.includes("runDirectoryOwnerReminders"));
  assert.ok(api.includes("owner_reminder_sent_at IS NULL"));
  assert.ok(api.includes("datetime(owner_approval_expires_at)<=datetime('now','+48 hours')"));
  assert.ok(api.includes("owner_reminder_token_hash"));
  assert.ok(api.includes("OR owner_reminder_token_hash=?"));
  const worker=readFileSync(new URL("../worker/index.js",import.meta.url),"utf8");
  assert.ok(worker.includes("runDirectoryOwnerReminders(env)"));
});

test("submission-first migration removes previous public directory products and preserves legacy Discover tables",()=>{
  const productionMigration=readFileSync(new URL("../migrations/production-directory/0011_submission_first_owner_management.sql",import.meta.url),"utf8");
  const stagingMigration=readFileSync(new URL("../migrations/0012_submission_first_owner_management.sql",import.meta.url),"utf8");
  for(const migration of [productionMigration,stagingMigration]){
    assert.ok(migration.includes("DELETE FROM directory_sites"));
    assert.ok(migration.includes("UPDATE directory_categories SET is_active=0"));
    assert.ok(migration.includes("owner_reminder_token_hash"));
    assert.ok(migration.includes("owner_edit_token_hash"));
    assert.ok(!migration.includes("DELETE FROM discoveries"));
    assert.ok(!migration.includes("DELETE FROM discover_users"));
    assert.ok(!migration.includes("DELETE FROM creator_profiles"));
  }
});

test("staging deployment automation remains isolated to develop and tests the new workflow",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/deploy-staging.yml",import.meta.url),"utf8");
  const browser=readFileSync(new URL("../scripts/verify-staging-browser.mjs",import.meta.url),"utf8");
  assert.match(workflow,/branches:\s*\[develop\]/);
  assert.match(workflow,/run: bash scripts\/deploy-staging\.sh/);
  assert.match(workflow,/submission-first flow/i);
  for(const token of ["#submission-form","website_url","contact_email","confirmation","/manage/","/review/","horizontal overflow"])assert.ok(browser.includes(token),token);
});
