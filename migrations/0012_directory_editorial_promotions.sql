-- Promotion article entitlements and Discover editorial CMS foundations.
-- Additive only: existing campaigns remain valid and start with zero article entitlements.

ALTER TABLE directory_promotions
  ADD COLUMN included_articles INTEGER NOT NULL DEFAULT 0
  CHECK(included_articles BETWEEN 0 AND 5);

ALTER TABLE directory_promotions
  ADD COLUMN articles_used INTEGER NOT NULL DEFAULT 0
  CHECK(articles_used BETWEEN 0 AND included_articles);

CREATE TABLE IF NOT EXISTS directory_promotion_article_slots (
  id TEXT PRIMARY KEY,
  promotion_id TEXT NOT NULL REFERENCES directory_promotions(id) ON DELETE CASCADE,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  slot_number INTEGER NOT NULL CHECK(slot_number BETWEEN 1 AND 5),
  status TEXT NOT NULL DEFAULT 'available'
    CHECK(status IN ('available','draft','pending_review','published','rejected','cancelled')),
  article_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(promotion_id,slot_number)
);

CREATE INDEX IF NOT EXISTS idx_directory_promotion_article_slots_owner
  ON directory_promotion_article_slots(user_id,site_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS directory_articles (
  id TEXT PRIMARY KEY,
  site_id TEXT REFERENCES directory_sites(id) ON DELETE SET NULL,
  promotion_id TEXT REFERENCES directory_promotions(id) ON DELETE SET NULL,
  promotion_slot_id TEXT UNIQUE REFERENCES directory_promotion_article_slots(id) ON DELETE SET NULL,
  author_user_id TEXT REFERENCES discover_users(id) ON DELETE SET NULL,
  editor_user_id TEXT REFERENCES discover_users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT NOT NULL DEFAULT '',
  body_markdown TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK(status IN ('draft','pending_review','published','rejected','archived')),
  is_sponsored INTEGER NOT NULL DEFAULT 0 CHECK(is_sponsored IN (0,1)),
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  social_image_url TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_directory_articles_public
  ON directory_articles(status,published_at DESC,slug);

CREATE INDEX IF NOT EXISTS idx_directory_articles_listing
  ON directory_articles(site_id,status,published_at DESC);

CREATE INDEX IF NOT EXISTS idx_directory_articles_promotion
  ON directory_articles(promotion_id,status);
