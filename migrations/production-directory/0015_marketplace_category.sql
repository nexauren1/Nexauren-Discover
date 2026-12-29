-- Add the dedicated Marketplace category without changing existing listing URLs or visibility.
INSERT OR IGNORE INTO directory_categories (slug, name, description, sort_order, is_active)
VALUES (
  'marketplace',
  'Marketplace',
  'Platforms to discover, buy, sell and distribute digital products, creative assets and online services.',
  9,
  1
);

UPDATE directory_categories
SET name = 'Marketplace',
    description = 'Platforms to discover, buy, sell and distribute digital products, creative assets and online services.',
    sort_order = 9,
    is_active = 1
WHERE slug = 'marketplace';

UPDATE directory_categories
SET sort_order = 10
WHERE slug = 'other';
