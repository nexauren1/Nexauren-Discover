import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));

test("staging Wrangler config can only target the dedicated test Worker and D1", () => {
  assert.equal(config.name, "nexauren-discover");
  assert.equal(config.main, "./worker/index.js");
  assert.equal(config.assets?.binding, "ASSETS");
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
    "IMAGEKIT_URL_ENDPOINT"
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

test("staging workflow includes a mobile browser verification for SPA navigation",()=>{
  const workflow=readFileSync(new URL("../.github/workflows/deploy-staging.yml",import.meta.url),"utf8");
  const browserTest=readFileSync(new URL("../scripts/verify-staging-browser.mjs",import.meta.url),"utf8");
  assert.match(workflow,/Verify discovery navigation in a real mobile browser/);
  assert.match(workflow,/node scripts\/verify-staging-browser\.mjs/);
  for(const token of ["card.click()","page.reload(","page.waitForURL","restores discoveries"])assert.ok(browserTest.includes(token),token);
});
