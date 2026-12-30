-- Expand Discover's taxonomy using the categories already defined by the product plan.
-- Existing category slugs are preserved so public listing URLs and assignments remain valid.

UPDATE directory_categories SET name='Productivity & Utilities',description='Productivity tools, practical utilities and software that make everyday work simpler.',sort_order=1 WHERE slug='tools-software';
UPDATE directory_categories SET name='AI & Developer Tools',description='Artificial intelligence products, developer software, APIs and technical resources.',sort_order=2 WHERE slug='ai-technology';
UPDATE directory_categories SET name='Websites & Platforms',description='Useful websites, online platforms and independent digital destinations.',sort_order=3 WHERE slug='websites-platforms';
UPDATE directory_categories SET name='Mobile Apps',description='Android, iOS and cross-platform applications that solve practical problems.',sort_order=4 WHERE slug='apps-games';
UPDATE directory_categories SET name='Business & Finance',description='Business software, finance tools, professional services and operational resources.',sort_order=5 WHERE slug='business-services';
UPDATE directory_categories SET name='Education & Learning',description='Learning platforms, courses, study tools and educational resources.',sort_order=6 WHERE slug='education-resources';
UPDATE directory_categories SET name='Design & Creative',description='Design software, visual tools, creative platforms and resources for makers.',sort_order=7 WHERE slug='design-creativity';
UPDATE directory_categories SET name='Other Projects',description='Useful independent projects that do not fit another category yet.',sort_order=12 WHERE slug='other';

INSERT OR IGNORE INTO directory_categories(slug,name,description,is_active,sort_order)
VALUES
('marketing-seo','Marketing & SEO','Marketing platforms, SEO tools, analytics and audience growth resources.',1,8),
('security-privacy','Security & Privacy','Privacy, account security, encryption and digital safety tools.',1,9),
('lifestyle','Lifestyle','Useful digital products for personal organization, everyday life and hobbies.',1,10),
('music-audio','Music & Audio','Music production, audio editing, sound libraries and listening tools.',1,11);
