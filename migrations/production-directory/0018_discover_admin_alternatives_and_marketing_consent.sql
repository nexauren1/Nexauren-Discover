-- Nexauren Discover production expansion.
-- Additive only; existing catalogue and contact records are preserved.
ALTER TABLE directory_submissions ADD COLUMN marketing_opt_in INTEGER NOT NULL DEFAULT 0;
ALTER TABLE directory_submissions ADD COLUMN marketing_opt_in_at TEXT;
CREATE INDEX IF NOT EXISTS idx_directory_submission_marketing_opt_in
  ON directory_submissions(marketing_opt_in, submitted_at DESC);
CREATE TABLE IF NOT EXISTS directory_product_relations (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  related_site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL CHECK(relation_type IN ('alternative','similar')),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(site_id <> related_site_id),
  UNIQUE(site_id, related_site_id, relation_type)
);
CREATE INDEX IF NOT EXISTS idx_directory_product_relations_public
  ON directory_product_relations(site_id, relation_type, is_active, display_order);
CREATE INDEX IF NOT EXISTS idx_directory_product_relations_reverse
  ON directory_product_relations(related_site_id, relation_type, is_active);
