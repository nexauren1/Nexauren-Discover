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

// Read the D1 binding already connected to the live Worker. This prevents
// Wrangler from silently dropping a dashboard-created binding on deployment.
const settings = await cloudflare(`/accounts/${accountId}/workers/scripts/${scriptName}/settings`);
const d1Bindings = (settings.bindings || []).filter(binding => binding.type === "d1" && binding.name && (binding.database_id || binding.id));
if (!d1Bindings.length) {
  throw new Error("Não encontrei uma ligação D1 no Worker 'discover'. O deploy foi interrompido para não substituir a configuração existente.");
}
const preferred = d1Bindings.find(binding => /^(DISCOVER_DB|DB)$/i.test(binding.name));
if (d1Bindings.length > 1 && !preferred) {
  throw new Error("O Worker tem mais de uma ligação D1 e não existe uma ligação chamada DB ou DISCOVER_DB. Não vou escolher uma base de dados por adivinhação.");
}
const binding = preferred || d1Bindings[0];
const databaseId = binding.database_id || binding.id;
const database = await cloudflare(`/accounts/${accountId}/d1/database/${databaseId}`);
if (!database?.name) throw new Error("A Cloudflare API não devolveu o nome da base D1 associada.");

const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
config.d1_databases = [{
  binding: binding.name,
  database_name: database.name,
  database_id: databaseId,
  migrations_dir: "migrations"
}];
await writeFile("wrangler.jsonc", JSON.stringify(config, null, 2) + "\n");

const output = process.env.GITHUB_OUTPUT;
if (output) {
  await appendFile(output, "binding=" + binding.name + "\n");
  await appendFile(output, "database_name=" + database.name + "\n");
}
console.log("Binding D1 confirmado e incluído no Wrangler: " + binding.name + " → " + database.name);
