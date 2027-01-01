import { appendFile, readFile, writeFile } from "node:fs/promises";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const scriptName = process.env.CLOUDFLARE_WORKER_NAME || "discover-prod";
const configPath = process.env.WRANGLER_CONFIG || "wrangler.production.jsonc";
const expectedBinding = "DB";

if (!accountId || !apiToken) {
  throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required.");
}

async function cloudflare(path) {
  const response = await fetch("https://api.cloudflare.com/client/v4" + path, {
    headers: { authorization: "Bearer " + apiToken }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(error => error.message).join("; ");
    throw new Error("Cloudflare API failed (" + response.status + "): " + (details || "no details"));
  }
  return payload.result;
}

// This preflight is deliberately read-only on D1. Only the later, versioned
// production-directory migrations may write the new directory schema.
async function queryD1(databaseId, sql) {
  const normalized = sql.trimStart().toUpperCase();
  if (!normalized.startsWith("SELECT") && !normalized.startsWith("PRAGMA")) {
    throw new Error("Production preflight accepts read-only SQL only.");
  }
  const endpoint = "https://api.cloudflare.com/client/v4/accounts/" + accountId +
    "/d1/database/" + databaseId + "/query";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: "Bearer " + apiToken,
      "content-type": "application/json"
    },
    body: JSON.stringify({ sql })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(error => error.message).join("; ");
    throw new Error("D1 read-only audit failed: " + (details || response.status));
  }
  return (Array.isArray(payload.result) ? payload.result : [])
    .flatMap(result => Array.isArray(result.results) ? result.results : []);
}

const config = JSON.parse(await readFile(configPath, "utf8"));
if (config.name !== scriptName) {
  throw new Error("Wrangler config does not match the explicit Worker target; refusing to continue.");
}
if (config.name !== "discover-prod") {
  throw new Error("Production preflight only accepts the existing discover-prod Worker.");
}
if (config.vars?.DIRECTORY_V1 !== "true" ||
    config.vars?.DIRECTORY_CANONICAL_ORIGIN !== "https://discover.nexaurenstory.com" ||
    config.vars?.DISCOVER_SUSPENDED === "true") {
  throw new Error("Production directory routing, canonical host or maintenance flag is unsafe.");
}
if (!Array.isArray(config.routes) ||
    !config.routes.some(route => route.pattern === "discover.nexaurenstory.com" && route.custom_domain === true)) {
  throw new Error("The production custom domain is missing from Wrangler configuration.");
}
if (config.d1_databases?.some(binding => binding.database_name === "discover-test-db" ||
    binding.database_id === "6a17feac-47fb-40f5-a4e2-d8c171a16954")) {
  throw new Error("Staging D1 was detected in the production config; refusing to continue.");
}

const requiredFirebaseValues = [
  "FIREBASE_API_KEY",
  "FIREBASE_AUTH_DOMAIN",
  "FIREBASE_PROJECT_ID",
  "FIREBASE_STORAGE_BUCKET",
  "FIREBASE_WEB_APP_ID",
  "FIREBASE_MESSAGING_SENDER_ID"
];
const missingFirebaseValues = requiredFirebaseValues.filter(
  name => !String(process.env[name] || "").trim()
);
if (missingFirebaseValues.length) {
  throw new Error("Missing production Firebase Actions variables: " +
    missingFirebaseValues.join(", ") + ". No D1 changes or deployment were performed.");
}
if (process.env.FIREBASE_PROJECT_ID !== "studio-5739835328-3b0c7") {
  throw new Error("FIREBASE_PROJECT_ID does not match Nexauren Discover production.");
}
const firebaseRuntimeVars = Object.fromEntries(
  requiredFirebaseValues.map(name => [name, process.env[name]])
);
firebaseRuntimeVars.FIREBASE_WEB_PUSH_CERTIFICATE_KEY =
  process.env.FIREBASE_WEB_PUSH_CERTIFICATE_KEY || "";
config.vars = { ...(config.vars || {}), ...firebaseRuntimeVars };

const settings = await cloudflare(
  "/accounts/" + accountId + "/workers/scripts/" + scriptName + "/settings"
);
const runtimeBindings = new Set(
  (settings.bindings || []).map(binding => binding.name).filter(Boolean)
);
const requiredRuntimeSecrets = [
  "IMAGEKIT_PRIVATE_KEY",
  "IMAGEKIT_PUBLIC_KEY",
  "IMAGEKIT_URL_ENDPOINT",
  "RESEND_API_KEY",
  "PAYPAL_CLIENT_ID",
  "PAYPAL_CLIENT_SECRET"
];
const missingRuntimeSecrets = requiredRuntimeSecrets.filter(
  name => !runtimeBindings.has(name)
);
if (missingRuntimeSecrets.length) {
  throw new Error("Production Worker is missing required secret bindings: " +
    missingRuntimeSecrets.join(", ") +
    ". No D1 changes or deployment were performed.");
}

const d1Bindings = (settings.bindings || []).filter(
  binding => binding.type === "d1" && (binding.database_id || binding.id)
);
let databaseId = null;
let databaseName = null;
if (d1Bindings.length) {
  const selected = d1Bindings.find(
    item => /^(DB|DISCOVER_DB)$/i.test(item.name || "")
  ) || (d1Bindings.length === 1 ? d1Bindings[0] : null);
  if (!selected) {
    throw new Error("Multiple D1 bindings exist and none is named DB/DISCOVER_DB; refusing to guess.");
  }
  databaseId = selected.database_id || selected.id;
  const database = await cloudflare(
    "/accounts/" + accountId + "/d1/database/" + databaseId
  );
  databaseName = database && database.name;
} else {
  const all = await cloudflare(
    "/accounts/" + accountId + "/d1/database?per_page=100"
  );
  const list = Array.isArray(all) ? all : [];
  const matches = list.filter(item => /discover/i.test(item.name || ""));
  const selected = matches.length === 1
    ? matches[0]
    : (matches.length === 0 && list.length === 1 ? list[0] : null);
  if (!selected) {
    throw new Error("Could not identify exactly one Discover D1 database; refusing to create another.");
  }
  databaseId = selected.uuid;
  databaseName = selected.name;
}
if (!databaseId || databaseName !== "nexauren-discover") {
  throw new Error("The production D1 binding is not the existing nexauren-discover database.");
}

const schema = await queryD1(
  databaseId,
  "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
);
const tables = new Set(schema.map(row => row.name));
const requiredTables = [
  "admin_memberships",
  "d1_migrations",
  "discover_users",
  "discoveries",
  "discovery_media",
  "discover_rate_limits"
];
const missingTables = requiredTables.filter(name => !tables.has(name));
if (missingTables.length) {
  throw new Error("Existing production Discover tables are missing: " +
    missingTables.join(", ") + ". No database changes or deployment were performed.");
}

const requiredColumns = {
  discover_users: ["id", "auth_provider", "auth_subject", "email", "email_verified", "account_status"],
  admin_memberships: ["user_id", "role", "is_active"],
  discoveries: [
    "id", "slug", "title", "tagline", "short_description", "primary_url",
    "details_json", "status", "visibility", "published_at", "updated_at"
  ],
  discovery_media: [
    "owner_type", "owner_id", "media_role", "moderation_status", "position", "asset_url"
  ]
};
const columnErrors = [];
for (const [table, expected] of Object.entries(requiredColumns)) {
  const columns = await queryD1(databaseId, "PRAGMA table_info(" + table + ")");
  const names = new Set(columns.map(column => column.name));
  const absent = expected.filter(column => !names.has(column));
  if (absent.length) columnErrors.push(table + ": " + absent.join(", "));
}
if (columnErrors.length) {
  throw new Error("Existing production schema is incompatible: " +
    columnErrors.join("; ") + ". No database changes or deployment were performed.");
}

for (const table of ["discover_users", "admin_memberships", "discoveries", "discovery_media"]) {
  const rows = await queryD1(databaseId, "SELECT COUNT(*) AS total FROM " + table);
  console.log("D1_READ_ONLY_COUNT " + table + "=" +
    Number(rows[0] && rows[0].total || 0));
}

config.d1_databases = [{
  binding: expectedBinding,
  database_name: databaseName,
  database_id: databaseId,
  migrations_dir: "migrations/production-directory"
}];
await writeFile(configPath, JSON.stringify(config, null, 2) + String.fromCharCode(10));

const output = process.env.GITHUB_OUTPUT;
if (output) {
  await appendFile(output, "binding=" + expectedBinding + String.fromCharCode(10));
  await appendFile(output, "database_name=" + databaseName + String.fromCharCode(10));
}
console.log("Production preflight passed. Existing Discover D1 records were read only; only directory migrations may write.");
