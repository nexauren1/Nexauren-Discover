import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [schemaRaw, api, app] = await Promise.all([
  readFile(new URL("../web/data/discover/form-schemas.json", import.meta.url), "utf8"),
  readFile(new URL("../worker/discover/api.js", import.meta.url), "utf8"),
  readFile(new URL("../site/js/app.js", import.meta.url), "utf8")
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
  assert.match(api, /if \(field\.type === "url-list"\)/);
  assert.match(api, /value\.some\(item => !isHttpsUrl\(item\)\)/);
  assert.match(api, /function discoveryPrimaryUrl\(/);
  assert.match(api, /destinationUrl=item\.primary_url\|\|discoveryPrimaryUrl/);
});

test("a submitted draft is idempotent and a pending request does not consume a new rate-limit hit", () => {
  const start = api.indexOf("async function submitDiscovery(db, env, request, user, id, body) {");
  const end = api.indexOf("\nasync function adminMembership", start);
  const submit = api.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(submit, /if \(item\.status === "pending_review"\)/);
  assert.ok(submit.indexOf('if (item.status === "pending_review")') < submit.indexOf("enforceRateLimit("));
  assert.ok(submit.indexOf('if (errors.length) fail(422,"submission_incomplete"') < submit.indexOf("enforceRateLimit("));
  assert.match(submit, /"creator-submit",10,3600/);
});

test("the creator editor can use a type-specific URL as the primary destination", () => {
  assert.match(app, /function editorSchemaPrimaryUrl\(/);
  assert.match(app, /editorSchemaPrimaryUrl\(schemaDetails,f\.item_type\)/);
  assert.match(app, /editorSchemaPrimaryUrl\(data\.details,data\.item_type\)/);
});

test("the editor blocks rapid duplicate clicks and explains rate-limit errors", () => {
  assert.match(app, /if\(formSubmitting\)return;b\.disabled=true;try\{await submitDraft/);
  assert.match(app, /if\(code==="rate_limit_exceeded"\)/);
  assert.match(app, /if\(code==="creator_daily_submission_limit"\)/);
});

test("Admin review queue includes pending new discoveries", () => {
  const queueStart = api.indexOf("async function getReviewQueue");
  const queueEnd = api.indexOf("\nasync function decideDiscoveryEdit", queueStart);
  const queue = api.slice(queueStart, queueEnd);
  assert.match(queue, /WHERE d\.status='pending_review'/);
  assert.match(api, /path==="\/admin\/review-queue"/);
});


test("new discovery submissions create a persistent inbox entry for every active admin", () => {
  const start = api.indexOf("async function submitDiscovery(db, env, request, user, id, body) {");
  const end = api.indexOf("\\nasync function adminMembership", start);
  const submit = api.slice(start, end);
  assert.match(api, /async function createAdminInboxEntries\\(/);
  assert.match(submit, /createAdminInboxEntries\\(db,/);
  assert.match(api, /INSERT OR IGNORE INTO admin_inbox_notifications/);
  assert.match(api, /FROM admin_memberships WHERE is_active=1/);
  assert.match(api, /UNIQUE\\(user_id,event_key\\)/);
  assert.match(api, /path===\"\\/admin\\/inbox\"/);
  assert.match(api, /path.match\\(\\/\^\\\\\\/admin\\\\\\/inbox/);
});

test("the native Admin can read and mark persistent inbox notifications", async () => {
  const { readFile } = await import("node:fs/promises");
  const adminApi = await readFile(new URL("../admin-android/app/src/main/java/com/nexauren/admin/DiscoverAdminApi.kt", import.meta.url), "utf8");
  const mainActivity = await readFile(new URL("../admin-android/app/src/main/java/com/nexauren/admin/MainActivity.kt", import.meta.url), "utf8");
  assert.match(adminApi, /getInbox\\(session: AdminSession\\)/);
  assert.match(adminApi, /markInboxRead\\(session: AdminSession, id: String\\)/);
  assert.match(mainActivity, /\"inbox\" to \"Caixa de entrada\"/);
  assert.match(mainActivity, /renderInbox\\(/);
});
