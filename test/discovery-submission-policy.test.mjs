import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [schemaRaw, api, app, inboxMigration] = await Promise.all([
  readFile(new URL("../web/data/discover/form-schemas.json", import.meta.url), "utf8"),
  readFile(new URL("../worker/discover/api.js", import.meta.url), "utf8"),
  readFile(new URL("../site/js/app.js", import.meta.url), "utf8"),
  readFile(new URL("../migrations/0004_admin_inbox.sql", import.meta.url), "utf8")
]);
const schema = JSON.parse(schemaRaw);

function schemaField(type, key) {
  return (schema.types[type]?.sections || []).flatMap(section => section.fields || []).find(field => field.key === key);
}

test("software store links accept direct HTTPS URLs, not provider names as fake URL options", () => {
  const field = schemaField("software", "store_links");
  assert.ok(field);
  assert.equal(field.type, "url-list");
  assert.equal(field.required, false);
  assert.equal("options" in field, false);
  assert.match(field.label.en, /URLs/i);
  assert.match(field.help.en, /HTTPS URLs/i);
});

test("audio listening links use direct HTTPS destinations too", () => {
  const field = schemaField("music_audio", "listening_links");
  assert.ok(field);
  assert.equal(field.type, "url-list");
  assert.equal(field.required, true);
  assert.equal("options" in field, false);
});

test("URL lists are validated as HTTPS URLs instead of matching store names", () => {
  assert.ok(api.includes('if (field.type === "url-list")'));
  assert.ok(api.includes('value.some(item => !isHttpsUrl(item))'));
  assert.ok(api.includes("function discoveryPrimaryUrl("));
  assert.ok(api.includes("destinationUrl=item.primary_url||discoveryPrimaryUrl"));
});

test("a submitted draft is idempotent and a pending request does not consume a new rate-limit hit", () => {
  const start = api.indexOf("async function submitDiscovery(db, env, request, user, id, body) {");
  const end = api.indexOf("\nasync function adminMembership", start);
  const submit = api.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.ok(submit.includes('if (item.status === "pending_review")'));
  assert.ok(submit.indexOf('if (item.status === "pending_review")') < submit.indexOf("enforceRateLimit("));
  assert.ok(submit.indexOf('if (errors.length) fail(422,"submission_incomplete"') < submit.indexOf("enforceRateLimit("));
  assert.ok(submit.includes('"creator-submit",10,3600'));
});

test("the creator editor can use a type-specific URL as the primary destination", () => {
  assert.ok(app.includes("function editorSchemaPrimaryUrl("));
  assert.ok(app.includes("editorSchemaPrimaryUrl(schemaDetails,f.item_type)"));
  assert.ok(app.includes("editorSchemaPrimaryUrl(data.details,data.item_type)"));
});

test("the editor blocks rapid duplicate clicks and explains rate-limit errors", () => {
  assert.ok(app.includes("if(formSubmitting)return;b.disabled=true;try{await submitDraft"));
  assert.ok(app.includes('if(code==="rate_limit_exceeded")'));
  assert.ok(app.includes('if(code==="creator_daily_submission_limit")'));
});

test("Admin review queue includes pending new discoveries", () => {
  const queueStart = api.indexOf("async function getReviewQueue");
  const queueEnd = api.indexOf("\nasync function decideDiscoveryEdit", queueStart);
  const queue = api.slice(queueStart, queueEnd);
  assert.ok(queue.includes("WHERE d.status='pending_review'"));
  assert.ok(api.includes('path==="/admin/review-queue"'));
});

test("pending submissions are reconciled into each active admin inbox on read", () => {
  assert.ok(api.includes("async function backfillAdminInboxEntries(db,userId)"));
  assert.ok(api.includes("await backfillAdminInboxEntries(db,user.id)"));
  assert.ok(api.includes("COALESCE(me.id,'pending:'||d.id"));
  assert.ok(api.includes("COALESCE(me.id,'pending-edit:'||edit.id"));
  assert.ok(api.includes("notification.user_id=membership.user_id"));
  assert.ok(api.includes("pending_review_count"));
  assert.ok(api.includes("FROM admin_memberships WHERE is_active=1"));
});

test("new discovery submissions create a persistent inbox entry for every active admin", () => {
  const start = api.indexOf("async function submitDiscovery(db, env, request, user, id, body) {");
  const end = api.indexOf("\nasync function adminMembership", start);
  const submit = api.slice(start, end);
  assert.ok(api.includes("async function createAdminInboxEntries("));
  assert.ok(submit.includes("createAdminInboxEntries(db,"));
  assert.ok(api.includes("INSERT OR IGNORE INTO admin_inbox_notifications"));
  assert.ok(inboxMigration.includes("UNIQUE(user_id,event_key)"));
  assert.ok(api.includes('path==="/admin/inbox"'));
});

test("native Admin surfaces pending work and reports inbox refresh failures", async () => {
  const adminApi = await readFile(new URL("../admin-android/app/src/main/java/com/nexauren/admin/DiscoverAdminApi.kt", import.meta.url), "utf8");
  const mainActivity = await readFile(new URL("../admin-android/app/src/main/java/com/nexauren/admin/MainActivity.kt", import.meta.url), "utf8");
  assert.ok(adminApi.includes("fun getInbox(session: AdminSession): JSONObject"));
  assert.ok(adminApi.includes("fun markInboxRead(session: AdminSession, id: String)"));
  assert.ok(mainActivity.includes('"inbox" to "Caixa de entrada"'));
  assert.ok(mainActivity.includes("renderInbox(data: JSONObject)"));
  assert.ok(mainActivity.includes("pending_review_count"));
  assert.ok(mainActivity.includes("Atualizar agora"));
  assert.ok(mainActivity.includes("inboxPollFailureShown"));
  assert.ok(mainActivity.includes("ADMIN_INBOX_REFRESH_MS = 15_000L"));
});
