-- Reactivate the public Discover catalogue without touching any existing listings.
-- The previous migration disabled browsing; this migration restores categories
-- and adds an Ideas & Inspiration section. It contains no destructive statements.

UPDATE directory_categories
SET is_active = 1
WHERE slug IN (
  'tools-software',
  'ai-technology',
  'websites-platforms',
  'apps-games',
  'business-services',
  'education-resources',
  'design-creativity',
  'other'
);

UPDATE directory_categories
SET sort_order = 9
WHERE slug = 'other';

INSERT OR IGNORE INTO directory_categories (slug, name, description, sort_order, is_active)
VALUES (
  'ideas-inspiration',
  'Ideas & Inspiration',
  'Fresh ideas, practical discoveries and creative ways to work.',
  8,
  1
);

UPDATE directory_categories
SET name = 'Ideas & Inspiration',
    description = 'Fresh ideas, practical discoveries and creative ways to work.',
    sort_order = 8,
    is_active = 1
WHERE slug = 'ideas-inspiration';
