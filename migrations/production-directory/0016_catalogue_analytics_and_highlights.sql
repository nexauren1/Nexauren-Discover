-- Add privacy-preserving catalogue analytics and editorial highlights.
-- Only public route/search aggregates are recorded. No IP, cookie, session or visitor ID is stored.
ALTER TABLE directory_sites ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0;
ALTER TABLE directory_sites ADD COLUMN featured_order INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS directory_analytics_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type IN ('page_view','search')),
  page_path TEXT NOT NULL DEFAULT '',
  page_type TEXT NOT NULL DEFAULT 'other' CHECK (page_type IN ('home','category','product','public_page','search')),
  product_slug TEXT,
  search_query TEXT,
  category_slug TEXT,
  result_count INTEGER,
  referrer_host TEXT,
  country_code TEXT,
  device_type TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_directory_analytics_date_type
  ON directory_analytics_events(created_at,event_type);
CREATE INDEX IF NOT EXISTS idx_directory_analytics_page_date
  ON directory_analytics_events(page_path,created_at);
CREATE INDEX IF NOT EXISTS idx_directory_analytics_search_date
  ON directory_analytics_events(search_query,created_at);

-- Payhip is a storefront marketplace for creator products, courses and services.
UPDATE directory_sites
SET category_slug='marketplace', updated_at=CURRENT_TIMESTAMP
WHERE slug='payhip-016' AND status='published';

UPDATE directory_submissions
SET category_slug='marketplace', updated_at=CURRENT_TIMESTAMP
WHERE id IN (
  SELECT source_submission_id FROM directory_sites
  WHERE slug='payhip-016' AND source_submission_id IS NOT NULL
) AND status='published';

-- Editorial selections are unpaid, selected for usefulness and category diversity.
UPDATE directory_sites SET is_featured=0, featured_order=0 WHERE status='published';
UPDATE directory_sites SET is_featured=1, featured_order=1, updated_at=CURRENT_TIMESTAMP WHERE slug='photopea-001' AND status='published';
UPDATE directory_sites SET is_featured=1, featured_order=2, updated_at=CURRENT_TIMESTAMP WHERE slug='pdf24-tools-002' AND status='published';
UPDATE directory_sites SET is_featured=1, featured_order=3, updated_at=CURRENT_TIMESTAMP WHERE slug='excalidraw-004' AND status='published';
UPDATE directory_sites SET is_featured=1, featured_order=4, updated_at=CURRENT_TIMESTAMP WHERE slug='payhip-016' AND status='published';
