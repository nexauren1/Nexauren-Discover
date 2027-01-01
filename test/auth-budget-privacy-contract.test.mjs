import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const firebase = await readFile(new URL("../rebuild-site/js/firebase-auth.js", import.meta.url), "utf8");
const app = await readFile(new URL("../rebuild-site/js/app.js", import.meta.url), "utf8");
const account = await readFile(new URL("../rebuild-site/js/pages/account.js", import.meta.url), "utf8");
const studio = await readFile(new URL("../rebuild-site/js/pages/studio.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../worker/rebuild-test.js", import.meta.url), "utf8");
const api = await readFile(new URL("../worker/rebuild/api.js", import.meta.url), "utf8");
const stagingConfig = JSON.parse(await readFile(new URL("../wrangler.discover-v2-test.jsonc", import.meta.url), "utf8"));
const productionConfig = JSON.parse(await readFile(new URL("../wrangler.production.jsonc", import.meta.url), "utf8"));

test("Google redirect results are consumed during Firebase initialization", () => {
  assert.match(firebase, /getRedirectResult\(auth\)/);
  assert.match(firebase, /signInWithRedirect\(auth,\s*provider\)/);
  assert.match(firebase, /redirectSession/);
  assert.match(firebase, /waitForInitialAuthState/);
});

test("blocked Google popup falls back to redirect and never leaves an unexplained loading state", () => {
  assert.match(firebase, /auth\/popup-blocked/);
  assert.match(firebase, /redirectCompleted/);
  assert.match(app, /location\.replace\(postLoginDestination\(\)\)/);
  assert.match(app, /void loadStudioSession\(\)/);
  assert.match(firebase, /auth\/initialization-timeout/);
});

test("Owner Studio updates the session banner after page render", () => {
  assert.match(app, /void loadStudioSession\(\)/);
  assert.match(app, /Account connected/);
  assert.match(app, /Sign-in required/);
  assert.doesNotMatch(studio, /Checking account…/);
});

test("public health endpoints do not disclose environment, credentials, webhook or release data", () => {
  const healthStart = worker.indexOf("if(url.pathname===\"/__health\"");
  const apiStart = worker.indexOf("if(url.pathname.startsWith(\"/api/\"))", healthStart);
  const healthHandler = worker.slice(healthStart, apiStart);
  assert.match(healthHandler, /return json\(\{ok:true\}\)/);
  assert.doesNotMatch(healthHandler, /environment|firebaseProjectId|paypal|database|schema|release|secret/i);
  assert.doesNotMatch(worker, /X-Discover-Release/);
});

test("sign-in UI uses customer-safe messages rather than raw Firebase or worker errors", () => {
  assert.match(app, /We could not complete sign-in/);
  assert.match(app, /Sign-in options loaded/);
  assert.doesNotMatch(app, /Sign-in is ready/);
  assert.doesNotMatch(app, /error\?\.message\|\|\"Firebase client configuration/);
  assert.doesNotMatch(account, /Checking Firebase sign-in configuration/);
  assert.doesNotMatch(account, /Firebase is connected/);
});

test("campaign budget has clear steps, exact amount, presets and a one-time payment confirmation", () => {
  assert.match(studio, /CAMPAIGN SETUP/);
  assert.match(studio, /TOTAL CAMPAIGN BUDGET/);
  assert.match(studio, /FINAL REVIEW/);
  assert.match(studio, /campaignBudgetInput/);
  assert.match(studio, /data-budget-preset/);
  assert.match(studio, /ONE-TIME TOTAL/);
  assert.match(studio, /not a daily or monthly subscription/i);
  assert.match(studio, /campaignConfirm/);
  assert.match(app, /function setCampaignBudget/);
  assert.match(app, /data-budget-average/);
});

test("budget amount bands and reward durations remain aligned with the server payment tiers", () => {
  assert.match(app, /amount<5\?campaignTiers\[0\]:amount<10\?campaignTiers\[1\]:amount<20\?campaignTiers\[2\]:campaignTiers\[3\]/);
  assert.match(studio, /Quick Highlight<\/strong><b>US\$1–4\.99/);
  assert.match(studio, /Blue Spotlight<\/strong><b>US\$5–9\.99/);
  assert.match(studio, /Gold Spotlight<\/strong><b>US\$10–19\.99/);
  assert.match(studio, /Diamond Spotlight<\/strong><b>US\$20–50/);
});

test("staging Google redirect uses the same-origin Firebase auth helper proxy", () => {
  assert.equal(stagingConfig.vars.FIREBASE_AUTH_DOMAIN, "test.nexaurenstory.com");
  assert.match(worker, /proxyFirebaseAuth/);
  assert.ok(worker.includes('incoming.pathname.startsWith("/__/auth/")'));
  assert.ok(worker.includes('new URL(incoming.pathname+incoming.search,"https://"+projectId+".firebaseapp.com")'));
  assert.ok(worker.includes('headers.set("X-Frame-Options","SAMEORIGIN")'));
  assert.match(firebase, /getRedirectResult\(auth\)/);
  assert.match(firebase, /signInWithRedirect\(auth,\s*provider\)/);
});


test("owner listing submission is authenticated, verified and saved as a private moderation record", () => {
  assert.match(api, /async function createOwnerListingSubmission/);
  assert.ok(api.includes('path === "/api/owner/listings" && request.method === "POST"'));
  assert.match(api, /INSERT INTO directory_submissions/);
  assert.match(api, /source_type,owner_approval_status,owner_approved_at/);
  assert.match(api, /status: "pending"/);
  assert.match(api, /sameOrigin\(request\)/);
});

test("Owner Studio explains actual steps and no longer exposes the fake listing wizard or dead settings link", () => {
  assert.match(studio, /data-listing-form/);
  assert.match(studio, /Submit for editorial review/);
  assert.match(studio, /data-owner-submissions/);
  assert.match(studio, /data-overview-session/);
  assert.doesNotMatch(studio, /Preview workspace/);
  assert.doesNotMatch(studio, /data-wizard-next/);
  assert.doesNotMatch(studio, /\/studio\/settings\//);
  assert.match(app, /fetch\("\/api\/owner\/listings"/);
});

test("Owner Studio maps machine auth errors to plain customer-facing guidance", () => {
  assert.match(app, /function ownerErrorMessage/);
  assert.match(app, /ownerErrorMessage\(error,/);
  assert.match(account, /Google and email\/password are separate methods until they are linked/);
  assert.doesNotMatch(app, /message\.textContent=error\?\.message/);
});

test("owner listing category select is populated from the live Discover category taxonomy", () => {
  assert.match(app, /data-owner-category-select/);
  assert.match(app, /Choose a category/);
  assert.match(studio, /data-owner-category-select required/);
  assert.doesNotMatch(studio, /option value="music-audio"/);
});

test("production Google OAuth uses the same-origin Firebase helper domain and keeps Admin private", () => {
  assert.equal(productionConfig.vars.FIREBASE_AUTH_DOMAIN, "discover.nexaurenstory.com");
  assert.match(firebase, /Start observing Firebase before resolving a redirect/);
  assert.match(firebase, /browserSessionPersistence/);
  assert.match(firebase, /\\bandroid\\b/);
  assert.match(worker, /admin\|studio\|login/);
  assert.match(app, /postLoginDestination/);
});
