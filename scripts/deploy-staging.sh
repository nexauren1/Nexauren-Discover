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
