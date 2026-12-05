import { appendFile, readFile, writeFile } from "node:fs/promises";

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const scriptName = "discover";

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

// Preserve a D1 binding already attached to the Worker. If the Worker has none,
// attach only when the account contains one unmistakable Discover database.
const settings = await cloudflare(`/accounts/${accountId}/workers/scripts/${scriptName}/settings`);
const d1Bindings = (settings.bindings || []).filter(binding => binding.type === "d1" && binding.name && (binding.database_id || binding.id));
let binding;
let databaseName;
let databaseId;

if (d1Bindings.length) {
  const preferred = d1Bindings.find(item => /^(DISCOVER_DB|DB)$/i.test(item.name));
  if (d1Bindings.length > 1 && !preferred) {
    throw new Error("O Worker tem mais de uma ligação D1 e não existe uma chamada DB ou DISCOVER_DB. Não vou escolher uma base de dados por adivinhação.");
  }
  binding = preferred || d1Bindings[0];
  databaseId = binding.database_id || binding.id;
  const database = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}`);
  databaseName = database?.name;
  if (!databaseName) throw new Error("A Cloudflare API não devolveu o nome da base D1 associada.");
} else {
  const databases = await cloudflare(`/accounts/${accountId}/d1/database?per_page=100`);
  const list = Array.isArray(databases) ? databases : [];
  const discoverMatches = list.filter(item => /discover/i.test(item.name || ""));
  const candidate = discoverMatches.length === 1 ? discoverMatches[0] : (discoverMatches.length === 0 && list.length === 1 ? list[0] : null);
  if (!candidate?.uuid || !candidate?.name) {
    const names = list.map(item => item.name || "(sem nome)").join(", ") || "nenhuma base D1 visível";
    throw new Error("O Worker não tem binding D1 e não consegui identificar uma única base Discover. Bases encontradas: " + names + ". Não vou escolher nem criar outra base.");
  }
  binding = { name: "DISCOVER_DB", database_id: candidate.uuid };
  databaseId = candidate.uuid;
  databaseName = candidate.name;
  console.log("Não existia binding D1 no Worker. Vou associar a única base de dados inequívoca: " + databaseName);
}

// Inspect the remote schema before applying migrations. The database may contain
// legacy D1 records; never run a new schema over unknown tables automatically.
const schemaResponse = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`, {
  method: "POST",
  headers: {
    authorization: "Bearer " + apiToken,
    "content-type": "application/json"
  },
  body: JSON.stringify({
    sql: "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
  })
});
const schemaPayload = await schemaResponse.json().catch(() => ({}));
if (!schemaResponse.ok || schemaPayload.success !== true) {
  const details = (schemaPayload.errors || []).map(error => error.message).join("; ");
  throw new Error("Não foi possível inspeccionar o esquema D1: " + (details || schemaResponse.status));
}
const queryResults = Array.isArray(schemaPayload.result) ? schemaPayload.result : [];
const tables = queryResults.flatMap(result => Array.isArray(result.results) ? result.results : []);
console.log("D1 tables currently present (schema is read-only):");
for (const table of tables) {
  console.log("D1_SCHEMA " + JSON.stringify({ name: table.name, sql: table.sql }));
}

async function queryD1(sql) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`, {
    method: "POST",
    headers: { authorization: "Bearer " + apiToken, "content-type": "application/json" },
    body: JSON.stringify({ sql })
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success !== true) {
    const details = (payload.errors || []).map(error => error.message).join("; ");
    throw new Error("A leitura SQL da D1 falhou: " + (details || response.status));
  }
  return (Array.isArray(payload.result) ? payload.result : [])
    .flatMap(result => Array.isArray(result.results) ? result.results : []);
}

if (tables.length) {
  const countRows = await queryD1(`
    SELECT 'discover_users' AS table_name, COUNT(*) AS total FROM discover_users
    UNION ALL SELECT 'creator_profiles', COUNT(*) FROM creator_profiles
    UNION ALL SELECT 'discoveries', COUNT(*) FROM discoveries
    UNION ALL SELECT 'discover_categories', COUNT(*) FROM discover_categories
    UNION ALL SELECT 'discovery_categories', COUNT(*) FROM discovery_categories
    UNION ALL SELECT 'discovery_favorites', COUNT(*) FROM discovery_favorites
    UNION ALL SELECT 'creator_follows', COUNT(*) FROM creator_follows
    UNION ALL SELECT 'discovery_comments', COUNT(*) FROM discovery_comments
    UNION ALL SELECT 'discovery_reviews', COUNT(*) FROM discovery_reviews
    UNION ALL SELECT 'discovery_edit_submissions', COUNT(*) FROM discovery_edit_submissions
  `);
  console.log("D1_READ_ONLY_COUNTS " + JSON.stringify(countRows));
  const migrationRows = await queryD1("SELECT name, applied_at FROM d1_migrations ORDER BY id");
  console.log("D1_READ_ONLY_MIGRATIONS " + JSON.stringify(migrationRows));
  const categoryRows = await queryD1("SELECT id, slug, name_pt, name_en, sort_order, is_active FROM discover_categories ORDER BY sort_order LIMIT 20");
  console.log("D1_READ_ONLY_CATEGORIES " + JSON.stringify(categoryRows));
  const discoveryRows = await queryD1("SELECT id, creator_id, slug, item_type, title, language_code, status, visibility, is_featured, published_at, updated_at FROM discoveries ORDER BY updated_at DESC LIMIT 8");
  console.log("D1_READ_ONLY_DISCOVERIES " + JSON.stringify(discoveryRows));
  const creatorRows = await queryD1("SELECT id, user_id, handle, public_name, profile_language, visibility FROM creator_profiles ORDER BY created_at DESC LIMIT 8");
  console.log("D1_READ_ONLY_CREATORS " + JSON.stringify(creatorRows));
  throw new Error("A base D1 contém dados e um esquema de produção existente. Não vou aplicar uma migração incompatível; o Worker será adaptado ao esquema actual.");
}

const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
config.d1_databases = [{
  binding: binding.name,
  database_name: databaseName,
  database_id: databaseId,
  migrations_dir: "migrations"
}];
await writeFile("wrangler.jsonc", JSON.stringify(config, null, 2) + "\n");

const output = process.env.GITHUB_OUTPUT;
if (output) {
  await appendFile(output, "binding=" + binding.name + "\n");
  await appendFile(output, "database_name=" + databaseName + "\n");
}
console.log("Binding D1 confirmado e incluído no Wrangler: " + binding.name + " → " + databaseName);
