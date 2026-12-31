-- Rich editorial metadata for Nexauren Discover website listings.
-- Additive migration. Existing approved listings remain published.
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

UPDATE directory_categories SET name='Ferramentas e software',description='Ferramentas online e programas úteis para tarefas do dia a dia.' WHERE slug='tools-software';
UPDATE directory_categories SET name='IA e tecnologia',description='Inteligência artificial, tecnologia e ferramentas para criadores e programadores.' WHERE slug='ai-technology';
UPDATE directory_categories SET name='Sites e plataformas',description='Sites, plataformas digitais e serviços online úteis.' WHERE slug='websites-platforms';
UPDATE directory_categories SET name='Aplicações e jogos',description='Aplicações móveis, programas para computador e jogos independentes.' WHERE slug='apps-games';
UPDATE directory_categories SET name='Negócios e serviços',description='Serviços, produtos e recursos que ajudam pessoas e empresas.' WHERE slug='business-services';
UPDATE directory_categories SET name='Educação e aprendizagem',description='Cursos, recursos educativos e plataformas de aprendizagem.' WHERE slug='education-resources';
UPDATE directory_categories SET name='Design e criatividade',description='Ferramentas de design, recursos visuais e projetos criativos.' WHERE slug='design-creativity';
UPDATE directory_categories SET name='Outros projetos',description='Projetos independentes interessantes que não se enquadram noutras categorias.' WHERE slug='other';
