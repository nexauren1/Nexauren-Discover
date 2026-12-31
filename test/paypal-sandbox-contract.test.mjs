import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../worker/rebuild/api.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../worker/rebuild-test.js", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/rebuild-test/0003_paypal_sandbox.sql", import.meta.url), "utf8");
const wrangler = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
const stagingWrangler = JSON.parse(await readFile(new URL("../wrangler.discover-v2-test.jsonc", import.meta.url), "utf8"));
const app = await readFile(new URL("../rebuild-site/js/app.js", import.meta.url), "utf8");
const studio = await readFile(new URL("../rebuild-site/js/pages/studio.js", import.meta.url), "utf8");
const publicPages = await readFile(new URL("../rebuild-site/js/pages/public.js", import.meta.url), "utf8");

test("Discover v2 deploy target is isolated to the test Worker and test D1", () => {
  assert.equal(wrangler.name, "nexauren-discover");
  assert.equal(wrangler.main, "./worker/rebuild-test.js");
  assert.equal(wrangler.assets.directory, "./rebuild-site");
  assert.deepEqual(wrangler.routes.map(route => route.pattern), ["test.nexaurenstory.com"]);
  assert.equal(wrangler.d1_databases[0].database_id, "6a17feac-47fb-40f5-a4e2-d8c171a16954");
  assert.equal(wrangler.vars.PAYPAL_ENVIRONMENT, "sandbox");
  assert.equal(wrangler.vars.PAYPAL_WEBHOOK_URL, "https://test.nexaurenstory.com/api/payments/webhook");
  assert.ok(wrangler.secrets.required.includes("PAYPAL_CLIENT_ID"));
  assert.ok(wrangler.secrets.required.includes("PAYPAL_CLIENT_SECRET"));
  assert.equal(wrangler.workers_dev, false);
  assert.equal(wrangler.preview_urls, false);
  assert.equal(stagingWrangler.main, "./worker/rebuild-test.js");
  assert.equal(stagingWrangler.assets.directory, "./rebuild-site");
  assert.deepEqual(stagingWrangler.routes.map(route => route.pattern), ["test.nexaurenstory.com"]);
  assert.equal(stagingWrangler.d1_databases[0].database_id, "6a17feac-47fb-40f5-a4e2-d8c171a16954");
  assert.equal(stagingWrangler.vars.PAYPAL_ENVIRONMENT, "sandbox");
  assert.equal(stagingWrangler.vars.FIREBASE_AUTH_DOMAIN, "test.nexaurenstory.com");
  assert.equal(stagingWrangler.vars.PAYPAL_WEBHOOK_URL, "https://test.nexaurenstory.com/api/payments/webhook");
});

test("PayPal API endpoint is pinned to Sandbox and live checkout is not present", () => {
  assert.match(api, /const PAYPAL_SANDBOX_API = "https:\/\/api-m\.sandbox\.paypal\.com"/);
  assert.match(api, /PAYPAL_ENVIRONMENT/);
  assert.match(api, /config\.mode !== "sandbox"/);
  assert.doesNotMatch(api, /https:\/\/api-m\.paypal\.com(?:\/|["])/);
});

test("PayPal order creation uses the current PayPal payment-source experience context", () => {
  assert.match(api, /payment_source:\s*\{\s*paypal:\s*\{\s*experience_context:/);
  assert.match(api, /return_url: origin \+ "\/payment\/success\//);
  assert.match(api, /cancel_url: origin \+ "\/payment\/cancelled\//);
  assert.match(api, /intent: "CAPTURE"/);
  assert.match(api, /custom_id: campaignId/);
  assert.match(api, /amount: \{\s*currency_code: "USD"/);
});

test("campaign payments are created only for the authenticated owner and fixed database budget", () => {
  const start = api.indexOf("async function createPaypalOrder");
  const end = api.indexOf("async function verifyPaypalSandbox", start);
  const section = api.slice(start, end);
  assert.match(section, /const user = await userFrom\(request, env\)/);
  assert.match(section, /c\.owner_user_id=\?/);
  assert.match(section, /campaign_not_found/);
  assert.match(section, /campaign\.budget_cents/);
  assert.match(section, /amount_cents/);
});

test("capture verifies PayPal completion, USD amount and campaign ownership before activation", () => {
  assert.match(api, /capture\.status !== "COMPLETED"/);
  assert.match(api, /amount\.currency_code !== "USD"/);
  assert.match(api, /amountMatches\(amount\.value, payment\.amount_cents\)/);
  assert.match(api, /function applyCompletedPaypalCapture/);
  assert.match(api, /UPDATE nd_campaigns SET status='active'/);
  assert.match(api, /UPDATE nd_campaign_payments SET provider_capture_id=.*status='captured'/);
});

test("PayPal webhooks require signature verification and deduplicate event IDs", () => {
  assert.match(api, /paypal-auth-algo/);
  assert.match(api, /paypal-cert-url/);
  assert.match(api, /paypal-transmission-id/);
  assert.match(api, /verify-webhook-signature/);
  assert.match(api, /verification\.verification_status !== "SUCCESS"/);
  assert.match(api, /nd_paypal_webhook_events/);
  assert.match(api, /INSERT OR IGNORE INTO nd_paypal_webhook_events/);
});

test("the webhook can finish an approved Sandbox order if the browser return never happens", () => {
  assert.match(api, /CHECKOUT\.ORDER\.APPROVED/);
  assert.match(api, /await capturePaypalOrder\(env, refreshed \|\| payment\)/);
  assert.match(api, /PAYMENT\.CAPTURE\.COMPLETED/);
  assert.match(api, /PAYMENT\.CAPTURE\.PENDING/);
  assert.match(api, /PAYMENT\.CAPTURE\.DENIED/);
});

test("Sandbox webhook and payment records have a dedicated additive migration", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS nd_payment_provider_config/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS nd_paypal_webhook_events/);
  assert.match(migration, /0003_paypal_sandbox\.sql/);
  assert.match(worker, /return json\(\{ok:true\}\)/);
  assert.doesNotMatch(worker, /paypalWebhookConfigured|paypalCredentialsPresent|firebaseProjectId|X-Discover-Release/);
  assert.doesNotMatch(worker, /environment:"test"|release:RELEASE/);
});

test("public payment error messages do not reveal secret names or infrastructure settings", () => {
  const start = api.indexOf("const safeMessages = {");
  const end = api.indexOf("if (safeMessages[code])", start);
  const messages = api.slice(start, end);
  assert.doesNotMatch(messages, /PAYPAL_CLIENT_ID|PAYPAL_CLIENT_SECRET|Cloudflare|Worker secret|Sandbox credentials/);
  assert.match(messages, /No payment has been taken/);
});

test("Owner Studio verifies Sandbox credentials and lists server-confirmed payments", () => {
  assert.match(studio, /data-paypal-verify/);
  assert.match(studio, /data-owner-payments/);
  assert.match(app, /\/api\/payments\/verify-sandbox/);
  assert.match(app, /\/api\/owner\/payments/);
  assert.match(app, /\/api\/payments\/create-order/);
  assert.match(app, /\/api\/payments\/capture-order/);
});

test("the payment return page never treats a browser redirect as proof of payment", () => {
  assert.match(app, /completePaypalReturn/);
  assert.match(app, /\/api\/payments\/capture-order/);
  assert.match(publicPages, /data-paypal-capture-status/);
  assert.match(publicPages, /server-side capture verification/);
});

test("PayPal order creation accepts PAYER_ACTION_REQUIRED while awaiting buyer approval", () => {
  const start = api.indexOf("async function createPaypalOrder");
  const end = api.indexOf("async function verifyPaypalSandbox", start);
  const section = api.slice(start, end);
  assert.ok(section.includes('new Set(["CREATED", "PAYER_ACTION_REQUIRED"])'));
  assert.ok(section.includes("!acceptedOrderStatuses.has(created.status)"));
  assert.ok(section.includes('link.rel === "approve" || link.rel === "payer-action"'));
  assert.ok(api.includes("paypal_order_creation_failed:"));
});
