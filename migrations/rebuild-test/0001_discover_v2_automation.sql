-- Nexauren Discover v2 staging migration.
-- Additive only: keeps all existing directory tables and user records intact.
CREATE TABLE IF NOT EXISTS nd_schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS nd_discovery_candidates (
  id TEXT PRIMARY KEY,
  normalized_url TEXT NOT NULL UNIQUE,
  website_url TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('owner_suggestion','editorial','permitted_crawl','partner_feed')),
  trust_status TEXT NOT NULL DEFAULT 'candidate'
    CHECK(trust_status IN ('candidate','checking','needs_review','approved','rejected','suspended','claimed')),
  evidence_json TEXT NOT NULL DEFAULT '{}',
  site_id TEXT REFERENCES directory_sites(id) ON DELETE SET NULL,
  discovered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  checked_at TEXT,
  reviewed_at TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_nd_candidates_status
  ON nd_discovery_candidates(trust_status, discovered_at DESC);
CREATE INDEX IF NOT EXISTS idx_nd_candidates_site
  ON nd_discovery_candidates(site_id);

CREATE TABLE IF NOT EXISTS nd_campaigns (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL CHECK(package_id IN ('quick','blue','gold','diamond')),
  campaign_name TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT 'discovery' CHECK(objective IN ('visibility','traffic','discovery')),
  audience_region TEXT NOT NULL DEFAULT 'global' CHECK(audience_region IN ('global','africa','europe','north_america','asia_pacific','latin_america')),
  placement TEXT NOT NULL DEFAULT 'featured' CHECK(placement IN ('featured','category')),
  budget_cents INTEGER NOT NULL CHECK(budget_cents BETWEEN 100 AND 5000),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
  duration_days INTEGER NOT NULL CHECK(duration_days IN (3,7,14,30)),
  badge TEXT NOT NULL DEFAULT '' CHECK(badge IN ('','blue','gold','diamond')),
  articles_entitled INTEGER NOT NULL DEFAULT 0 CHECK(articles_entitled IN (0,2,10)),
  benefits_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK(status IN ('draft','pending_payment','pending_review','scheduled','active','paused','completed','rejected','cancelled','expired')),
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK(
    (package_id='quick' AND budget_cents BETWEEN 100 AND 499 AND duration_days=3 AND badge='' AND articles_entitled=0)
    OR (package_id='blue' AND budget_cents BETWEEN 500 AND 999 AND duration_days=7 AND badge='blue' AND articles_entitled=2)
    OR (package_id='gold' AND budget_cents BETWEEN 1000 AND 1999 AND duration_days=14 AND badge='gold' AND articles_entitled=2)
    OR (package_id='diamond' AND budget_cents BETWEEN 2000 AND 5000 AND duration_days=30 AND badge='diamond' AND articles_entitled=10)
  )
);

CREATE INDEX IF NOT EXISTS idx_nd_campaigns_owner
  ON nd_campaigns(owner_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nd_campaigns_featured
  ON nd_campaigns(status, package_id, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS nd_campaign_payments (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL UNIQUE REFERENCES nd_campaigns(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'paypal' CHECK(provider='paypal'),
  provider_order_id TEXT UNIQUE,
  provider_capture_id TEXT UNIQUE,
  amount_cents INTEGER NOT NULL CHECK(amount_cents BETWEEN 100 AND 5000),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
  status TEXT NOT NULL DEFAULT 'created'
    CHECK(status IN ('created','approved','captured','failed','cancelled','review','refunded')),
  verified_at TEXT,
  captured_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS nd_campaign_article_entitlements (
  id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES nd_campaigns(id) ON DELETE CASCADE,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  slot_number INTEGER NOT NULL CHECK(slot_number BETWEEN 1 AND 10),
  status TEXT NOT NULL DEFAULT 'available'
    CHECK(status IN ('available','briefing','draft','pending_review','approved','published','rejected','cancelled')),
  article_title TEXT,
  article_id TEXT REFERENCES directory_articles(id) ON DELETE SET NULL,
  publication_url TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(campaign_id, slot_number)
);

CREATE INDEX IF NOT EXISTS idx_nd_article_entitlements_owner
  ON nd_campaign_article_entitlements(owner_user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS nd_analytics_events (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL CHECK(event_type IN (
    'listing_impression','listing_view','outbound_click','search_performed',
    'search_result_click','category_view','collection_view','save_added',
    'save_removed','share_clicked','tracked_share_visit',
    'campaign_impression','campaign_click'
  )),
  site_id TEXT REFERENCES directory_sites(id) ON DELETE SET NULL,
  campaign_id TEXT REFERENCES nd_campaigns(id) ON DELETE SET NULL,
  page_path TEXT NOT NULL DEFAULT '',
  surface TEXT NOT NULL DEFAULT 'discover',
  source TEXT NOT NULL DEFAULT 'direct',
  visitor_hash TEXT,
  country_code TEXT,
  device_type TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_nd_analytics_site_date
  ON nd_analytics_events(site_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nd_analytics_type_date
  ON nd_analytics_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nd_analytics_campaign_date
  ON nd_analytics_events(campaign_id, created_at DESC);

INSERT OR IGNORE INTO nd_schema_migrations(name)
VALUES ('0001_discover_v2_automation.sql');
