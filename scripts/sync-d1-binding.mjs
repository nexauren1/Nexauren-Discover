import { appendFile, readFile, writeFile } from "node:fs/promises";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const scriptName = process.env.CLOUDFLARE_WORKER_NAME || "discover";
const configPath = process.env.WRANGLER_CONFIG || "wrangler.production.jsonc";
const expectedBinding = "DB";
if (!accountId || !apiToken) throw new Error("CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN são obrigatórios.");

async function cloudflare(path) {
  const response = await fetch("https://api.cloudflare.com/client/v4" + path, { headers: { authorization: "Bearer " + apiToken } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(error => error.message).join("; ");
    throw new Error("Cloudflare API falhou (" + response.status + "): " + (details || "sem detalhes"));
  }
  return payload.result;
}

async function queryD1(databaseId, sql) {
  const endpoint = "https://api.cloudflare.com/client/v4/accounts/" + accountId + "/d1/database/" + databaseId + "/query";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: "Bearer " + apiToken, "content-type": "application/json" },
    body: JSON.stringify({ sql })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(error => error.message).join("; ");
    throw new Error("A consulta D1 falhou: " + (details || response.status));
  }
  return (Array.isArray(payload.result) ? payload.result : []).flatMap(result => Array.isArray(result.results) ? result.results : []);
}

// Refuse a mismatched config before inspecting or modifying any remote resource.
const config = JSON.parse(await readFile(configPath, "utf8"));
if (config.name !== scriptName) throw new Error("Wrangler config name does not match the explicit Worker target; refusing to continue.");

// Firebase client identifiers are public configuration. Read them from protected
// GitHub Actions variables and write them into this deployment's Wrangler config.
// This lets wrangler deploy the runtime variables instead of requiring stale Worker
// bindings to exist before deployment. Never print or log these values.
const requiredFirebaseValues = [
  "FIREBASE_API_KEY",
  "FIREBASE_AUTH_DOMAIN",
  "FIREBASE_PROJECT_ID",
  "FIREBASE_STORAGE_BUCKET",
  "FIREBASE_WEB_APP_ID",
  "FIREBASE_MESSAGING_SENDER_ID"
];
const missingFirebaseValues = requiredFirebaseValues.filter(name => !String(process.env[name] || "").trim());
if (missingFirebaseValues.length) {
  throw new Error("Missing production Firebase GitHub Actions variables: " + missingFirebaseValues.join(", ") + ". No D1 changes or deployment were performed.");
}
if (process.env.FIREBASE_PROJECT_ID !== "studio-5739835328-3b0c7") {
  throw new Error("FIREBASE_PROJECT_ID does not match Nexauren-Discover production.");
}
const firebaseRuntimeVars = Object.fromEntries(requiredFirebaseValues.map(name => [name, process.env[name]]));
firebaseRuntimeVars.FIREBASE_WEB_PUSH_CERTIFICATE_KEY = process.env.FIREBASE_WEB_PUSH_CERTIFICATE_KEY || "";
config.vars = { ...(config.vars || {}), ...firebaseRuntimeVars };

// Only private ImageKit secrets must already exist as Cloudflare Worker secrets.
// Their values are never requested or logged by this preflight.
const settings = await cloudflare("/accounts/" + accountId + "/workers/scripts/" + scriptName + "/settings");
const runtimeBindings = new Set((settings.bindings || []).map(binding => binding.name).filter(Boolean));
const requiredRuntimeSecrets = ["IMAGEKIT_PRIVATE_KEY","IMAGEKIT_PUBLIC_KEY","IMAGEKIT_URL_ENDPOINT","RESEND_API_KEY"];
const missingRuntimeSecrets = requiredRuntimeSecrets.filter(name => !runtimeBindings.has(name));
if (missingRuntimeSecrets.length) {
  throw new Error("Production Worker is missing required secret binding names: " + missingRuntimeSecrets.join(", ") + ". No D1 changes or deployment were performed.");
}
const bindings = (settings.bindings || []).filter(binding => binding.type === "d1" && (binding.database_id || binding.id));
let databaseId = null;
let databaseName = null;
if (bindings.length) {
  const selected = bindings.find(item => /^(DB|DISCOVER_DB)$/i.test(item.name || "")) || (bindings.length === 1 ? bindings[0] : null);
  if (!selected) throw new Error("Há várias ligações D1 e nenhuma se chama DB/DISCOVER_DB; não vou escolher por adivinhação.");
  databaseId = selected.database_id || selected.id;
  const database = await cloudflare("/accounts/" + accountId + "/d1/database/" + databaseId);
  databaseName = database && database.name;
} else {
  const all = await cloudflare("/accounts/" + accountId + "/d1/database?per_page=100");
  const list = Array.isArray(all) ? all : [];
  const matches = list.filter(item => /discover/i.test(item.name || ""));
  const selected = matches.length === 1 ? matches[0] : (matches.length === 0 && list.length === 1 ? list[0] : null);
  if (!selected) throw new Error("Não consegui identificar uma única base D1 do Discover; não vou criar outra.");
  databaseId = selected.uuid;
  databaseName = selected.name;
}
if (!databaseId || !databaseName) throw new Error("A Cloudflare não devolveu o identificador e o nome da base D1.");

const schema = await queryD1(databaseId, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
const tables = new Set(schema.map(row => row.name));
console.log("D1 tables: " + Array.from(tables).sort().join(", "));
const required = [
  "admin_audit_log","admin_memberships","content_reports","creator_follows","creator_notifications",
  "creator_profiles","discover_categories","discover_rate_limits","discover_settings","discover_tags",
  "discover_users","discoveries","discovery_categories","discovery_comments","discovery_daily_metrics",
  "discovery_edit_submissions","discovery_favorites","discovery_links","discovery_media","discovery_reviews",
  "discovery_revisions","discovery_tags","moderation_events","rights_requests"
];
const missing = required.filter(name => !tables.has(name));
if (missing.length) throw new Error("A base D1 não tem as tabelas necessárias: " + missing.join(", ") + ". Migração interrompida para proteger os dados existentes.");

// Add the Admin inbox table idempotently before deploying the API that reads it.
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS admin_inbox_notifications (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  related_type TEXT NOT NULL DEFAULT '',
  related_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL DEFAULT '/admin/review-queue',
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id,event_key)
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_admin_inbox_user_unread ON admin_inbox_notifications(user_id,read_at,created_at DESC)");
tables.add("admin_inbox_notifications");

// Audit the exact columns used by the authenticated creator save/read path.
// This is read-only and runs before deployment, preserving all existing data.
const requiredColumns = {
  discoveries: ["id","creator_id","slug","item_type","title","tagline","short_description","description_markdown","primary_url","language_code","pricing_model","price_amount_minor","price_currency","country_code","details_json","status","visibility","updated_at","submitted_at","published_at"],
  creator_profiles: ["id","user_id","handle","public_name","google_analytics_id"],
  discovery_categories: ["discovery_id","category_id","is_primary"],
  discover_tags: ["id","slug","name_en","name_pt"],
  discovery_tags: ["discovery_id","tag_id"],
  discovery_media: ["id","owner_type","owner_id","media_role","source_type","asset_url","storage_file_id","mime_type","byte_size","alt_text","position","moderation_status","created_at"],
  discovery_links: ["id","discovery_id","link_type","label","url","position"],
  discovery_edit_submissions: ["id","discovery_id","creator_user_id","snapshot_json","status","creator_message","submitted_at","updated_at","created_at","reviewed_by","reviewed_at","rights_confirmed_at","rights_declaration_version"],
  moderation_events: ["id","discovery_id","actor_user_id","from_status","to_status","decision","creator_message","internal_note","created_at"],
  admin_inbox_notifications: ["id","event_key","user_id","event_type","related_type","related_id","title","body","target_url","read_at","created_at"]
};
const columnErrors=[];
for(const [table,expected] of Object.entries(requiredColumns)){
  const columns=await queryD1(databaseId,"PRAGMA table_info("+table+")");
  const names=new Set(columns.map(column=>column.name));
  const absent=expected.filter(column=>!names.has(column));
  console.log("D1_COLUMNS "+table+"="+Array.from(names).sort().join(","));
  if(absent.length)columnErrors.push(table+": "+absent.join(", "));
}
if(columnErrors.length)throw new Error("A base D1 tem colunas em falta para o editor: "+columnErrors.join("; ")+". Deploy interrompido sem alterar dados.");

// Relatórios pequenos e agregados, sem expor emails ou conteúdo privado nos logs.
for (const table of ["discover_users","creator_profiles","discover_categories","discoveries","discovery_favorites","creator_follows"]) {
  const rows = await queryD1(databaseId, "SELECT COUNT(*) AS total FROM " + table);
  console.log("D1_COUNT " + table + "=" + Number(rows[0] && rows[0].total || 0));
}

// Report active Admin role totals only; never print admin emails or user identifiers.
const adminRoles=await queryD1(databaseId,"SELECT role,COUNT(*) AS total FROM admin_memberships WHERE is_active=1 GROUP BY role ORDER BY role");
for(const row of adminRoles)console.log("D1_ADMIN_ROLE_COUNT "+String(row.role||"unknown")+"="+Number(row.total||0));


// Só adiciona a tabela de gostos se ainda não existir.
await queryD1(databaseId, "CREATE TABLE IF NOT EXISTS discovery_likes (user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE, discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (user_id, discovery_id))");
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_discovery_likes_discovery ON discovery_likes(discovery_id, created_at DESC)");

// Browser push subscriptions and the Admin delivery history are additive tables.
// They are created in the existing Discover D1 database; no existing rows are rewritten.
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS discover_push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  installation_id TEXT NOT NULL UNIQUE,
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_discover_push_user ON discover_push_subscriptions(user_id, updated_at DESC)");
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS discover_admin_notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_url TEXT NOT NULL,
  audience TEXT NOT NULL DEFAULT 'all',
  recipient_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  sent_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_discover_admin_notifications_recent ON discover_admin_notifications(created_at DESC)");

// Consent-based search interests are kept for 90 days only after explicit permission.
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS discover_search_interests (
  id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  query_text TEXT NOT NULL,
  consent_version TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_discover_search_interests_recent ON discover_search_interests(created_at DESC, expires_at)");

// Creator-owned analytics: aggregate counters and daily pseudonymous unique visits.
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS discovery_analytics_daily (
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(discovery_id,metric_date,event_type)
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_discovery_analytics_daily_date ON discovery_analytics_daily(metric_date DESC, discovery_id)");
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS discovery_analytics_uniques (
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(discovery_id,metric_date,visitor_hash)
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_discovery_analytics_uniques_date ON discovery_analytics_uniques(metric_date DESC)");

// Creator profile visits are measured independently from discovery-page visits.
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS creator_analytics_daily (
  creator_id TEXT NOT NULL REFERENCES creator_profiles(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(creator_id,metric_date,event_type)
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_creator_analytics_daily_date ON creator_analytics_daily(metric_date DESC, creator_id)");
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS creator_analytics_uniques (
  creator_id TEXT NOT NULL REFERENCES creator_profiles(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(creator_id,metric_date,visitor_hash)
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_creator_analytics_uniques_date ON creator_analytics_uniques(metric_date DESC)");

// ImageKit deletion is asynchronous: a failed cleanup must not block removing a discovery.
await queryD1(databaseId, `CREATE TABLE IF NOT EXISTS discover_imagekit_cleanup_queue (
  file_id TEXT PRIMARY KEY,
  asset_url TEXT NOT NULL DEFAULT '',
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_imagekit_cleanup_recent ON discover_imagekit_cleanup_queue(created_at)");

// Keep each maker's GA4 Measurement ID on their creator profile, not on individual projects.
const creatorColumns = await queryD1(databaseId, "PRAGMA table_info(creator_profiles)");
if (!creatorColumns.some(column => column.name === "google_analytics_id")) {
  await queryD1(databaseId, "ALTER TABLE creator_profiles ADD COLUMN google_analytics_id TEXT NOT NULL DEFAULT ''");
}

// Preserve existing creator GA4 setups by carrying the most recently edited valid
// per-discovery Measurement ID onto the creator profile once.
await queryD1(databaseId, `UPDATE creator_profiles
  SET google_analytics_id=(
    SELECT json_extract(d.details_json,'$.google_analytics_id')
    FROM discoveries d
    WHERE d.creator_id=creator_profiles.id
      AND json_valid(d.details_json)
      AND json_extract(d.details_json,'$.google_analytics_id') GLOB 'G-[A-Z0-9]*'
    ORDER BY d.updated_at DESC
    LIMIT 1
  )
  WHERE google_analytics_id=''`);

// Rename the former product catalogue category to a discovery-oriented category.
// Keep the existing ID/slug so prior discovery links and category associations remain valid.
await queryD1(databaseId, `UPDATE discover_categories
  SET name_en='Brands & Services',
      name_pt='Marcas e Serviços',
      description_en='Discover brands, independent businesses, local services and organisations.',
      description_pt='Descobre marcas, negócios independentes, serviços locais e organizações.'
  WHERE slug='products-businesses'`);




if (tables.has("d1_migrations")) {
  await queryD1(databaseId, "INSERT OR IGNORE INTO d1_migrations(name) VALUES ('0002_discovery_likes.sql')");
}

config.d1_databases = [{ binding: expectedBinding, database_name: databaseName, database_id: databaseId, migrations_dir: "migrations/production-directory" }];
await writeFile(configPath, JSON.stringify(config, null, 2) + "\n");
const output = process.env.GITHUB_OUTPUT;
if (output) {
  await appendFile(output, "binding=" + expectedBinding + "\n");
  await appendFile(output, "database_name=" + databaseName + "\n");
}
console.log("D1 existente validada e preparada: " + expectedBinding + " → " + databaseName);
