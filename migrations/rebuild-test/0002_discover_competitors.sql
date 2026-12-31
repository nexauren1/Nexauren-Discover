-- Discover v2: private competitor research workspace.
-- Competitor information is entered by the verified listing owner.
-- No third-party traffic, revenue or private analytics are inferred.
CREATE TABLE IF NOT EXISTS nd_competitors (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  competitor_name TEXT NOT NULL CHECK(length(competitor_name) BETWEEN 2 AND 100),
  competitor_url TEXT NOT NULL,
  normalized_host TEXT NOT NULL,
  pricing_notes TEXT NOT NULL DEFAULT '',
  strengths_notes TEXT NOT NULL DEFAULT '',
  opportunity_notes TEXT NOT NULL DEFAULT '',
  positioning_notes TEXT NOT NULL DEFAULT '',
  last_reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(owner_user_id,site_id,normalized_host)
);
CREATE INDEX IF NOT EXISTS idx_nd_competitors_owner_site
  ON nd_competitors(owner_user_id,site_id,updated_at DESC);
INSERT OR IGNORE INTO nd_schema_migrations(name)
VALUES ('0002_discover_competitors.sql');
