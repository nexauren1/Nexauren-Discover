import { appendFile, readFile, writeFile } from "node:fs/promises";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const scriptName = "discover";
const expectedBinding = "DB";

if (!accountId || !apiToken) {
  throw new Error("CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN são obrigatórios.");
}

async function cloudflare(path) {
  const response = await fetch("https://api.cloudflare.com/client/v4" + path, {
    headers: { authorization: "Bearer " + apiToken }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(error => error.message).join("; ");
    throw new Error("Cloudflare API falhou (" + response.status + "): " + (details || "sem detalhes"));
  }
  return payload.result;
}

async function queryD1(databaseId, sql, params = []) {
  const response = await fetch(
    \`https://api.cloudflare.com/client/v4/accounts/\${accountId}/d1/database/\${databaseId}/query\`,
    {
      method: "POST",
      headers: {
        authorization: "Bearer " + apiToken,
        "content-type": "application/json"
      },
      body: JSON.stringify({ sql, params })
    }
  );
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(error => error.message).join("; ");
    throw new Error("A leitura/escrita SQL da D1 falhou: " + (details || response.status));
  }
  return (Array.isArray(payload.result) ? payload.result : [])
    .flatMap(result => Array.isArray(result.results) ? result.results : []);
}

// Find the existing D1 database without creating or replacing any database.
const settings = await cloudflare(\`/accounts/\${accountId}/workers/scripts/\${scriptName}/settings\`);
const d1Bindings = (settings.bindings || []).filter(binding =>
  binding.type === "d1" && (binding.database_id || binding.id)
);
let databaseId = null;
let databaseName = null;

if (d1Bindings.length) {
  const preferred = d1Bindings.find(item => /^(DB|DISCOVER_DB)$/i.test(item.name || ""));
  if (d1Bindings.length > 1 && !preferred) {
    throw new Error("O Worker tem várias ligações D1 e nenhuma se chama DB ou DISCOVER_DB. Não vou escolher uma base por adivinhação.");
  }
  const selected = preferred || d1Bindings[0];
  databaseId = selected.database_id || selected.id;
  const database = await cloudflare(\`/accounts/\${accountId}/d1/database/\${databaseId}\`);
  databaseName = database?.name || null;
} else {
  const databases = await cloudflare(\`/accounts/\${accountId}/d1/database?per_page=100\`);
  const list = Array.isArray(databases) ? databases : [];
  const matches = list.filter(item => /discover/i.test(item.name || ""));
  const selected = matches.length === 1
    ? matches[0]
    : matches.length === 0 && list.length === 1
      ? list[0]
      : null;
  if (!selected?.uuid || !selected?.name) {
    const names = list.map(item => item.name || "(sem nome)").join(", ") || "nenhuma base D1 visível";
    throw new Error("Não consegui identificar uma única base D1 do Discover. Bases encontradas: " + names + ". Não vou criar outra base.");
  }
  databaseId = selected.uuid;
  databaseName = selected.name;
  console.log("Foi identificada a base D1 existente: " + databaseName);
}

if (!databaseId || !databaseName) {
  throw new Error("A Cloudflare não devolveu o identificador e o nome da base D1.");
}

// Read the existing schema first. This database already contains production data;
// never run the old 0001_initial.sql schema against it.
const schemaRows = await queryD1(
  databaseId,
  "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
);
const tableNames = new Set(schemaRows.map(row => row.name));
console.log("D1 schema tables: " + [...tableNames].sort().join(", "));

const requiredTables = [
  "admin_audit_log", "admin_memberships", "content_reports",
  "creator_follows", "creator_notifications", "creator_profiles",
  "discover_categories", "discover_rate_limits", "discover_settings",
  "discover_tags", "discover_users", "discoveries", "discovery_categories",
  "discovery_comments", "discovery_daily_metrics", "discovery_edit_submissions",
  "discovery_favorites", "discovery_links", "discovery_media",
  "discovery_reviews", "discovery_revisions", "discovery_tags",
  "moderation_events", "rights_requests"
];
const missingTables = requiredTables.filter(name => !tableNames.has(name));
if (missingTables.length) {
  throw new Error(
    "A D1 existente não tem todas as tabelas necessárias ao Worker: " +
    missingTables.join(", ") +
    ". Não vou aplicar a migração antiga nem alterar dados sem uma migração compatível."
  );
}

// Log small, aggregate counts only; do not print user emails or project content.
for (const table of ["discover_users", "creator_profiles", "discover_categories", "discoveries", "discovery_favorites", "creator_follows"]) {
  const rows = await queryD1(databaseId, \`SELECT COUNT(*) AS total FROM \${table}\`);
  console.log("D1_COUNT " + table + "=" + Number(rows[0]?.total || 0));
}

// Safe, additive feature table for project likes. Existing records and tables are untouched.
await queryD1(databaseId, \`CREATE TABLE IF NOT EXISTS discovery_likes (
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, discovery_id)
)\`);
await queryD1(databaseId, "CREATE INDEX IF NOT EXISTS idx_discovery_likes_discovery ON discovery_likes(discovery_id, created_at DESC)");
if (tableNames.has("d1_migrations")) {
  await queryD1(databaseId, "INSERT OR IGNORE INTO d1_migrations(name) VALUES ('0002_discovery_likes.sql')");
}

// The Worker code reads env.DB. Use this exact binding name even if the dashboard
// previously exposed the same database under DISCOVER_DB.
const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
config.d1_databases = [{
  binding: expectedBinding,
  database_name: databaseName,
  database_id: databaseId
}];
await writeFile("wrangler.jsonc", JSON.stringify(config, null, 2) + "\n");

const output = process.env.GITHUB_OUTPUT;
if (output) {
  await appendFile(output, "binding=" + expectedBinding + "\n");
  await appendFile(output, "database_name=" + databaseName + "\n");
}
console.log("D1 validada e ligada ao Worker: " + expectedBinding + " → " + databaseName);
