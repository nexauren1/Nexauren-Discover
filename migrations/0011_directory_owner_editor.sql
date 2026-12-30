-- Owner editing requests and per-listing SEO controls.
-- Additive, review-first and safe for existing published records.

ALTER TABLE directory_site_settings ADD COLUMN seo_title TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_site_settings ADD COLUMN seo_description TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_site_settings ADD COLUMN og_title TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_site_settings ADD COLUMN og_description TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS directory_listing_edits (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  changes_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
  review_note TEXT NOT NULL DEFAULT '',
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  reviewed_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_directory_listing_edits_status
  ON directory_listing_edits(status,submitted_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_directory_listing_edits_one_pending
  ON directory_listing_edits(site_id)
  WHERE status='pending';
