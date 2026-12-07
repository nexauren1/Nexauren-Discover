#!/usr/bin/env bash
set -euo pipefail

ROOT="$(pwd)"
cd "$ROOT"

# Hard safety gate: this script may only deploy the dedicated staging Worker and D1.
grep -Fq '"name": "nexauren-discover"' wrangler.jsonc || {
  echo "ERROR: staging Worker name mismatch; refusing deployment." >&2
  exit 1
}
grep -Fq '"database_name": "discover-test-db"' wrangler.jsonc || {
  echo "ERROR: staging D1 name mismatch; refusing deployment." >&2
  exit 1
}
grep -Fq '"database_id": "6a17feac-47fb-40f5-a4e2-d8c171a16954"' wrangler.jsonc || {
  echo "ERROR: staging D1 ID mismatch; refusing deployment." >&2
  exit 1
}
for branch_var in WORKERS_CI_BRANCH CF_BRANCH CF_PAGES_BRANCH GITHUB_REF_NAME; do
  branch_value="$(printenv "$branch_var" 2>/dev/null || true)"
  if [[ -n "$branch_value" && "$branch_value" != "develop" ]]; then
    echo "ERROR: expected develop branch, got $branch_value; refusing deployment." >&2
    exit 1
  fi
done

node scripts/build-cloudflare-staging.mjs

node --check worker/index.js
node --check worker/discover/api.js
node --check worker/discover/auth.js
node --check worker/discover/uploads.js
node --check worker/discover/push.js
node --test test/*.test.mjs

echo "Applying versioned migrations to the dedicated staging D1 database..."
npx wrangler d1 migrations apply discover-test-db --remote --config wrangler.jsonc

echo "Checking the current Discover schema..."
npx wrangler d1 execute discover-test-db --remote --config wrangler.jsonc --command "SELECT (SELECT COUNT(*) FROM discover_categories WHERE is_active=1) AS active_categories, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('discover_users','creator_profiles','discoveries','discovery_media','discovery_edit_submissions','moderation_events','admin_memberships','discover_rate_limits')) AS core_tables;"

echo "Deploying only the staging Worker..."
npx wrangler deploy --config wrangler.jsonc

echo "Checking public staging API routes..."
node --input-type=module <<'NODE'
const base = "https://test.nexaurenstory.com";
const checks = [
  { path: "/api/v1/discover/health", valid: data => data.ok === true },
  { path: "/api/v1/discover/public/categories", valid: data => Array.isArray(data.categories) },
  { path: "/api/v1/discover/public/discoveries?limit=5", valid: data => Array.isArray(data.items) }
];

for (const check of checks) {
  let lastError = null;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const response = await fetch(base + check.path, { headers: { accept: "application/json" } });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.error || !check.valid(data)) {
        throw new Error("HTTP " + response.status + " " + JSON.stringify(data).slice(0, 400));
      }
      console.log("PASS " + check.path);
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      if (attempt < 5) await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }
  if (lastError) throw new Error("Staging API check failed for " + check.path + ": " + lastError.message);
}
NODE
