-- Owner claims, first-party analytics, GA4 settings and PayPal promotion foundations.
-- Additive only. Existing directory records and legacy Discover data remain untouched.

CREATE TABLE IF NOT EXISTS directory_site_owners (
  site_id TEXT PRIMARY KEY REFERENCES directory_sites(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  claim_email TEXT NOT NULL,
  claimed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(site_id,user_id)
);

CREATE INDEX IF NOT EXISTS idx_directory_site_owners_user
  ON directory_site_owners(user_id,claimed_at DESC);

CREATE TABLE IF NOT EXISTS directory_owner_claims (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  claim_email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','expired','cancelled')),
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_directory_owner_claims_user_status
  ON directory_owner_claims(user_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS directory_site_settings (
  site_id TEXT PRIMARY KEY REFERENCES directory_sites(id) ON DELETE CASCADE,
  owner_user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  ga4_measurement_id TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS directory_site_analytics_daily (
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('listing_view','listing_impression','website_click')),
  event_count INTEGER NOT NULL DEFAULT 0 CHECK(event_count >= 0),
  PRIMARY KEY(site_id,metric_date,event_type)
);

CREATE TABLE IF NOT EXISTS directory_site_analytics_uniques (
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  metric_date TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('listing_view','listing_impression','website_click')),
  visitor_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(site_id,metric_date,event_type,visitor_hash)
);

CREATE INDEX IF NOT EXISTS idx_directory_site_analytics_daily_date
  ON directory_site_analytics_daily(metric_date,site_id);

CREATE TABLE IF NOT EXISTS directory_payment_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  paypal_order_id TEXT UNIQUE,
  amount_cents INTEGER NOT NULL CHECK(amount_cents BETWEEN 100 AND 6000),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency='USD'),
  status TEXT NOT NULL DEFAULT 'creating' CHECK(status IN ('creating','created','captured','failed','cancelled','review')),
  benefits_json TEXT NOT NULL DEFAULT '{}',
  captured_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_directory_payment_orders_owner
  ON directory_payment_orders(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS directory_promotions (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES directory_sites(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  payment_order_id TEXT NOT NULL UNIQUE REFERENCES directory_payment_orders(id),
  amount_cents INTEGER NOT NULL CHECK(amount_cents BETWEEN 100 AND 6000),
  badge TEXT NOT NULL DEFAULT '' CHECK(badge IN ('','blue','gold','diamond')),
  placement TEXT NOT NULL DEFAULT 'category' CHECK(placement IN ('category','homepage_and_category')),
  duration_days INTEGER NOT NULL CHECK(duration_days BETWEEN 1 AND 60),
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','expired','cancelled')),
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_directory_promotions_active
  ON directory_promotions(site_id,status,ends_at DESC);
