import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const api = await readFile(new URL("../worker/rebuild/api.js", import.meta.url), "utf8");
const worker = await readFile(new URL("../worker/rebuild-test.js", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/rebuild-test/0003_paypal_sandbox.sql", import.meta.url), "utf8");
const captureMigration = await readFile(new URL("../migrations/rebuild-test/0004_paypal_pending_capture_reconciliation.sql", import.meta.url), "utf8");
const wrangler = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
const stagingWrangler = JSON.parse(await readFile(new URL("../wrangler.discover-v2-test.jsonc", import.meta.url), "utf8"));
const app = await readFile(new URL("../rebuild-site/js/app.js", import.meta.url), "utf8");
const studio = await readFile(new URL("../rebuild-site/js/pages/studio.js", import.meta.url), "utf8");
const publicPages = await readFile(new URL("../rebuild-site/js/pages/public.js", import.meta.url), "utf8");
const runbook = await readFile(new URL("../docs/PAYPAL_SANDBOX_OPERATIONS.md", import.meta.url), "utf8");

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
  assert.match(api, /return_url:\s*origin\s*\+\s*["']\/payment\/success\//);
  assert.match(api, /cancel_url:\s*origin\s*\+\s*["']\/payment\/cancelled\//);
  assert.match(api, /intent:\s*"CAPTURE"/);
  assert.match(api, /custom_id:\s*campaignId/);
  assert.match(api, /amount:\s*\{\s*currency_code:\s*"USD"/);
});

test("campaign payments are created only for the authenticated owner and fixed database budget", () => {
  const start = api.indexOf("async function createPaypalOrder");
  const end = api.indexOf("async function verifyPaypalSandbox", start);
  const section = api.slice(start, end);
  assert.match(section, /const user\s*=\s*await userFrom\(request,\s*env\)/);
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
  assert.match(api, /UPDATE nd_campaign_payments SET provider_order_id=\?,provider_capture_id=\?[\s\S]*status='captured'/);
});

test("PayPal webhooks require signature verification and deduplicate event IDs", () => {
  assert.match(api, /paypal-auth-algo/);
  assert.match(api, /paypal-cert-url/);
  assert.match(api, /paypal-transmission-id/);
  assert.match(api, /verify-webhook-signature/);
  assert.match(api, /verification\.verification_status\s*!==\s*"SUCCESS"/);
  assert.match(api, /nd_paypal_webhook_events/);
  assert.match(api, /INSERT OR IGNORE INTO nd_paypal_webhook_events/);
});

test("the webhook can finish an approved Sandbox order if the browser return never happens", () => {
  assert.match(api, /CHECKOUT\.ORDER\.APPROVED/);
  assert.match(api, /const result=await capturePaypalOrder\(\s*env,\s*\{\.\.\.refreshed,provider_order_id:orderId\},\s*\{allowNewCapture:/);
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

test("Owner Studio shows simple payment history without PayPal connection diagnostics", () => {
  assert.doesNotMatch(studio, /data-paypal-verify|PAYMENT CONNECTION|Secure payment setup/);
  assert.match(studio, /data-owner-payments/);
  assert.doesNotMatch(app, /\/api\/payments\/verify-sandbox/);
  assert.match(app, /\/api\/owner\/payments/);
  assert.match(app, /\/api\/payments\/create-order/);
  assert.match(app, /\/api\/payments\/capture-order/);
  assert.match(api, /async function verifyPaypalSandbox/);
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
  assert.match(section, /new Set\(\["CREATED",\s*"PAYER_ACTION_REQUIRED"\]\)/);
  assert.match(section, /!acceptedOrderStatuses\.has\(created\.status\)/);
  assert.match(section, /link\.rel\s*===\s*"approve"\s*\|\|\s*link\.rel\s*===\s*"payer-action"/);
  assert.ok(api.includes("paypal_order_creation_failed:"));
});


test("PayPal checks existing pending captures before creating another capture request", () => {
  const start = api.indexOf("async function capturePaypalOrder");
  const end = api.indexOf("async function createPaypalOrder", start);
  const section = api.slice(start, end);
  const pendingCheck = section.indexOf('captures.find(item => item.status === "PENDING")');
  const captureRequest = section.indexOf("/capture");
  assert.ok(pendingCheck >= 0 && captureRequest > pendingCheck);
});

test("campaigns with a pending PayPal capture reuse the existing order and do not create another invoice", () => {
  const start = api.indexOf("async function createPaypalOrder");
  const end = api.indexOf("async function verifyPaypalSandbox", start);
  const section = api.slice(start, end);
  assert.match(section, /status='review'/);
  assert.match(section, /if\(unresolved\?\.provider_order_id\)/);
  assert.match(section, /const invoiceId=/);
  assert.match(section, /INSERT INTO nd_campaign_payment_orders/);
  assert.match(section, /if\(existing\?\.payment_status===\"captured\"\)/);
});

test("PayPal order history allows an earlier pending capture to reconcile after a later order exists", () => {
  assert.match(captureMigration, /CREATE TABLE IF NOT EXISTS nd_campaign_payment_orders/);
  assert.match(api, /JOIN nd_campaign_payment_orders po ON po.campaign_id=p.campaign_id/);
  assert.match(api, /SELECT campaign_id FROM nd_campaign_payment_orders WHERE provider_order_id=\?/);
  assert.match(api, /provider_order_id=\?,provider_capture_id=COALESCE/);
  assert.match(api, /status IN \('created','approved','review','captured'\)/);
  assert.match(captureMigration, /CREATE TABLE IF NOT EXISTS nd_campaign_payment_orders/);
  assert.match(captureMigration, /provider_capture_status/);
});

test("pending payment messages never invite a second checkout attempt", () => {
  const start = api.indexOf("const safeMessages = {");
  const end = api.indexOf("if (safeMessages[code])", start);
  const messages = api.slice(start, end);
  assert.match(messages, /Do not submit another payment until its status is reconciled/);
});


test("PayPal reconciliation never starts a second capture while any campaign order is pending", () => {
  const reconcileStart = api.indexOf("async function reconcilePaypalPayment");
  const reconcileEnd = api.indexOf("async function paypalWebhook", reconcileStart);
  const reconcile = api.slice(reconcileStart, reconcileEnd);
  assert.match(reconcile, /const hasPendingReview\s*=\s*payment\.payment_status\s*===\s*"review"\s*\|\|\s*orders\.some/);
  assert.match(reconcile, /allowNewCapture:\s*!hasPendingReview\s*&&\s*order\.status\s*!==\s*"review"/);

  const createStart = api.indexOf("async function createPaypalOrder");
  const createEnd = api.indexOf("async function verifyPaypalSandbox", createStart);
  const create = api.slice(createStart, createEnd);
  assert.match(create, /provider_order_id:unresolved\.provider_order_id,payment_status:"review"\}\s*,?\s*\{allowNewCapture:false\}/);

  const returnStart = api.indexOf("async function capturePaypalOrderRoute");
  const returnEnd = api.indexOf("async function reconcilePaypalPayment", returnStart);
  const returnRoute = api.slice(returnStart, returnEnd);
  assert.match(returnRoute, /allowNewCapture:orderState\?\.status!=="review"&&payment\.payment_status!=="review"/);

  const webhookStart = api.indexOf("async function paypalWebhook");
  const webhookEnd = api.indexOf("async function ownerPayments", webhookStart);
  const webhook = api.slice(webhookStart, webhookEnd);
  assert.match(webhook, /allowNewCapture:orderState\?\.status!=="review"&&payment\.payment_status!=="review"/);
});


test("capture reconciliation honors allowNewCapture and never posts a second capture while another order is pending", () => {
  const start = api.indexOf("async function capturePaypalOrder");
  const end = api.indexOf("async function createPaypalOrder", start);
  const section = api.slice(start, end);
  assert.match(section, /async function capturePaypalOrder\(env, payment, \{allowNewCapture=true\}=\{\}\)/);
  assert.ok(section.indexOf("if (!allowNewCapture)") < section.indexOf('"/v2/checkout/orders/" + encodeURIComponent(payment.provider_order_id) + "/capture"'));
  assert.match(section, /another_campaign_order_is_pending/);
});

test("pending capture reconciliation polls PayPal's capture resource and recognizes released holds", () => {
  const start = api.indexOf("async function capturePaypalOrder");
  const end = api.indexOf("async function createPaypalOrder", start);
  const section = api.slice(start, end);
  assert.match(section, /\/v2\/payments\/captures\//);
  assert.ok(section.includes('const refreshedCapture = await paypalRequest('));
  assert.ok(section.includes('"/v2/payments/captures/" + encodeURIComponent(capture.id)'));
  assert.match(section, /refreshedCapture\.status === "COMPLETED"/);
  assert.match(section, /recordPendingPaypalCapture\(env, payment, payment\.provider_order_id, refreshedCapture\)/);
});

test("owner sees a clear payment-waiting state without provider internals", () => {
  assert.match(api, /p\.status AS payment_status/);
  const ownerStart = api.indexOf("async function ownerCampaigns");
  const ownerEnd = api.indexOf("async function createCampaign", ownerStart);
  const ownerResponse = api.slice(ownerStart, ownerEnd);
  assert.doesNotMatch(ownerResponse, /provider_capture_status|provider_capture_reason/);
  assert.match(app, /PayPal Sandbox has placed this capture under manual review/);
  assert.match(app, /Business \(seller\) Sandbox account/);
  assert.match(app, /turn Payment Review off for normal checkout tests/);
  assert.match(app, /Do not pay again/);
  assert.match(app, /AWAITING PAYMENT/);
});

test("an old approval webhook cannot capture a second order after the campaign is already paid", () => {
  const start = api.indexOf("async function paypalWebhook");
  const end = api.indexOf("async function ownerPayments", start);
  const section = api.slice(start, end);
  assert.match(section, /payment\.payment_status==="captured"&&payment\.provider_capture_id/);
  assert.match(section, /already_captured_campaign/);
});


test("campaign payment reconciliation shows live feedback beside the button that was pressed", () => {
  const start = app.indexOf("async function loadOwnerCampaigns");
  const end = app.indexOf("async function loadOwnerPayments", start);
  const section = app.slice(start, end);
  assert.match(section, /campaign-reconcile-feedback/);
  assert.match(section, /checkout\.setAttribute\("aria-describedby",feedback\.id\)/);
  assert.match(section, /setAttribute\("aria-live","polite"\)/);
  assert.match(section, /checkout\.textContent=isPaymentPending\?"Checking PayPal…"/);
  assert.match(section, /No new payment will be created/);
  assert.match(section, /setCheckoutFeedback\(paypalPendingMessage\(result\.payment\.capture_reason\)\)/);
  assert.match(section, /result\.payment\?\.status==="failed"/);
  assert.match(section, /checkout\.removeAttribute\("aria-busy"\)/);
});


test("PayPal pending captures are reconciled automatically every minute in the isolated test Worker", () => {
  assert.deepEqual(wrangler.triggers?.crons, ["* * * * *"]);
  assert.deepEqual(stagingWrangler.triggers?.crons, ["* * * * *"]);
  assert.match(worker, /async scheduled\(_controller,env,ctx\)/);
  assert.match(worker, /reconcilePendingPaypalCaptures\(env\)/);
  assert.match(api, /export async function reconcilePendingPaypalCaptures/);
});

test("automatic reconciliation only polls existing pending captures and activates after PayPal confirms completion", () => {
  const start = api.indexOf("export async function reconcilePendingPaypalCaptures");
  const end = api.indexOf("async function paypalWebhook", start);
  const section = api.slice(start, end);
  assert.match(section, /p\.status='review'/);
  assert.match(section, /p\.provider_capture_status='PENDING'/);
  assert.match(section, /p\.provider_capture_id IS NOT NULL/);
  assert.match(section, /p\.provider_order_id IS NOT NULL/);
  assert.match(section, /allowNewCapture:false/);
  assert.match(section, /current\.status === "captured"/);
  assert.doesNotMatch(section, /\/capture["']/);
  assert.match(app, /Discover checks automatically and will activate the campaign/);
});

test("PayPal webhook verifies every delivery before duplicate-event acknowledgement", () => {
  const start = api.indexOf("async function paypalWebhook");
  const end = api.indexOf("async function ownerPayments", start);
  const section = api.slice(start, end);
  const verification = section.indexOf("const verification = await paypalRequest");
  const duplicate = section.indexOf("const duplicate = await env.DB.prepare");
  assert.ok(verification >= 0 && duplicate > verification);
});

test("PayPal capture notifications correlate by order ID and fall back to stored capture ID", () => {
  const helperStart = api.indexOf("async function findPaypalEventPayment");
  const helperEnd = api.indexOf("async function paypalWebhook", helperStart);
  const resolver = api.slice(helperStart, helperEnd);
  assert.match(resolver, /po\.provider_order_id=\?/);
  assert.match(resolver, /WHERE p\.provider_order_id=\?/);
  assert.match(resolver, /WHERE p\.provider_capture_id=\?/);

  const webhookStart = api.indexOf("async function paypalWebhook");
  const webhookEnd = api.indexOf("async function ownerPayments", webhookStart);
  const webhook = api.slice(webhookStart, webhookEnd);
  assert.match(webhook, /findPaypalEventPayment\(env,orderId,resource\.id\)/);
  assert.match(webhook, /unmatched_capture_completed/);
  assert.match(webhook, /unmatched_capture_pending/);
  assert.match(webhook, /unmatched_capture_denied/);
});


test("PayPal Sandbox operations runbook matches the deployed test configuration and capture lifecycle", () => {
  assert.match(runbook, /test\.nexaurenstory\.com/);
  assert.match(runbook, /discover-test-db/);
  assert.match(runbook, /PAYPAL_ENVIRONMENT=sandbox/);
  assert.match(runbook, /PAYPAL_WEBHOOK_URL=https:\/\/test\.nexaurenstory\.com\/api\/payments\/webhook/);
  assert.match(runbook, /paypal_sandbox_webhook_id/);
  assert.match(runbook, /PAYPAL_WEBHOOK_ID.*not used/);
  assert.match(runbook, /PENDING_REVIEW/);
  assert.match(runbook, /Do not pay again/);
  assert.match(runbook, /does not create another capture/);
  assert.match(runbook, /US\$20\.00–50\.00/);
});
