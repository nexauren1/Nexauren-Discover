-- Rich editorial metadata for the public directory.
ALTER TABLE directory_submissions ADD COLUMN tagline TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_submissions ADD COLUMN short_description TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_submissions ADD COLUMN long_description TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_submissions ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE directory_submissions ADD COLUMN pricing_model TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE directory_submissions ADD COLUMN platforms_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE directory_submissions ADD COLUMN favicon_url TEXT;
ALTER TABLE directory_submissions ADD COLUMN image_url TEXT;
ALTER TABLE directory_submissions ADD COLUMN gallery_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE directory_submissions ADD COLUMN github_url TEXT;
ALTER TABLE directory_submissions ADD COLUMN documentation_url TEXT;
ALTER TABLE directory_submissions ADD COLUMN social_url TEXT;

ALTER TABLE directory_sites ADD COLUMN tagline TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_sites ADD COLUMN short_description TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_sites ADD COLUMN long_description TEXT NOT NULL DEFAULT '';
ALTER TABLE directory_sites ADD COLUMN tags_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE directory_sites ADD COLUMN pricing_model TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE directory_sites ADD COLUMN platforms_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE directory_sites ADD COLUMN gallery_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE directory_sites ADD COLUMN github_url TEXT;
ALTER TABLE directory_sites ADD COLUMN documentation_url TEXT;
ALTER TABLE directory_sites ADD COLUMN social_url TEXT;

UPDATE directory_submissions SET short_description=description WHERE short_description='';
UPDATE directory_sites SET short_description=description WHERE short_description='';
UPDATE directory_sites SET long_description=description WHERE long_description='';

UPDATE directory_categories SET name='Tools & Software',description='Useful online tools and software for everyday work.' WHERE slug='tools-software';
UPDATE directory_categories SET name='AI & Technology',description='Artificial intelligence, developer tools and emerging technology.' WHERE slug='ai-technology';
UPDATE directory_categories SET name='Websites & Platforms',description='Useful websites, online platforms and independent destinations.' WHERE slug='websites-platforms';
UPDATE directory_categories SET name='Apps & Games',description='Mobile apps, desktop apps and independent games.' WHERE slug='apps-games';
UPDATE directory_categories SET name='Business & Services',description='Products, services and resources that help people and businesses.' WHERE slug='business-services';
UPDATE directory_categories SET name='Education & Learning',description='Learning platforms, guides and educational resources.' WHERE slug='education-resources';
UPDATE directory_categories SET name='Design & Creativity',description='Design tools, creative resources and independent work.' WHERE slug='design-creativity';
UPDATE directory_categories SET name='Other Projects',description='Interesting independent projects that do not fit another category.' WHERE slug='other';
