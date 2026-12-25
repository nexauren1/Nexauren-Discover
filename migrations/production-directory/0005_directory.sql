-- Production-only, additive directory schema.
-- These migrations deliberately bypass the legacy schema-rebuild migrations.
-- Existing Discover tables and rows are not renamed or replaced.

CREATE TABLE IF NOT EXISTS directory_categories (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS directory_submissions (
  id TEXT PRIMARY KEY,
  website_url TEXT NOT NULL,
  url_key TEXT NOT NULL UNIQUE,
  website_name TEXT NOT NULL,
  category_slug TEXT NOT NULL REFERENCES directory_categories(slug),
  description TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','rejected')),
  consent_at TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  reviewed_by TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS directory_sites (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  website_url TEXT NOT NULL,
  url_key TEXT NOT NULL UNIQUE,
  website_name TEXT NOT NULL,
  category_slug TEXT NOT NULL REFERENCES directory_categories(slug),
  description TEXT NOT NULL,
  favicon_url TEXT,
  image_url TEXT,
  language_code TEXT NOT NULL DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published','hidden')),
  source_submission_id TEXT UNIQUE REFERENCES directory_submissions(id),
  published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_directory_submissions_status_date
  ON directory_submissions(status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_directory_submissions_email_date
  ON directory_submissions(lower(contact_email), submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_directory_sites_public_feed
  ON directory_sites(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_directory_sites_category_feed
  ON directory_sites(category_slug, status, published_at DESC);

INSERT OR IGNORE INTO directory_categories (slug,name,description,sort_order) VALUES
  ('tools-software','Tools & Software','Useful online tools and software for everyday work.',1),
  ('ai-technology','AI & Technology','Artificial intelligence, developer tools and new technology.',2),
  ('websites-platforms','Websites & Platforms','Useful websites, platforms and online destinations.',3),
  ('apps-games','Apps & Games','Mobile apps, desktop apps and independent games.',4),
  ('business-services','Business & Services','Services and products that help businesses and people.',5),
  ('education-resources','Education & Resources','Learning platforms, guides and useful educational resources.',6),
  ('design-creativity','Design & Creativity','Creative tools, design resources and independent work.',7),
  ('other','Other','Interesting independent projects that do not fit another category.',8);
