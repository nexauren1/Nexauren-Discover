CREATE TABLE IF NOT EXISTS users (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  email_verified INTEGER NOT NULL DEFAULT 0 CHECK (email_verified IN (0,1)),
  display_name TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'pt',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name_pt TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_pt TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  types_json TEXT NOT NULL DEFAULT '[]',
  suggested_tags_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS creator_profiles (
  uid TEXT PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
  public_name TEXT NOT NULL,
  account_kind TEXT NOT NULL DEFAULT 'person',
  headline TEXT NOT NULL DEFAULT '',
  biography TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  website_url TEXT,
  country_code TEXT,
  region TEXT NOT NULL DEFAULT '',
  profile_language TEXT NOT NULL DEFAULT 'pt',
  visibility TEXT NOT NULL DEFAULT 'public',
  expertise_json TEXT NOT NULL DEFAULT '[]',
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS discoveries (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  creator_uid TEXT NOT NULL REFERENCES users(uid),
  creator_name TEXT NOT NULL DEFAULT '',
  creator_handle TEXT NOT NULL DEFAULT '',
  item_type TEXT NOT NULL DEFAULT 'other',
  title TEXT NOT NULL,
  tagline TEXT NOT NULL,
  short_description TEXT NOT NULL,
  description_markdown TEXT NOT NULL DEFAULT '',
  primary_url TEXT,
  language_code TEXT NOT NULL DEFAULT 'pt',
  pricing_model TEXT NOT NULL DEFAULT 'not_applicable',
  category_id TEXT NOT NULL REFERENCES categories(id),
  primary_category TEXT NOT NULL DEFAULT '',
  categories_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  media_json TEXT NOT NULL DEFAULT '[]',
  links_json TEXT NOT NULL DEFAULT '[]',
  search_tokens_json TEXT NOT NULL DEFAULT '[]',
  search_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  visibility TEXT NOT NULL DEFAULT 'private',
  is_featured INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0,1)),
  favorites_count INTEGER NOT NULL DEFAULT 0,
  likes_count INTEGER NOT NULL DEFAULT 0,
  comments_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER,
  submission_status TEXT NOT NULL DEFAULT 'not_submitted'
);

CREATE TABLE IF NOT EXISTS saved_discoveries (
  uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  saved_at INTEGER NOT NULL,
  PRIMARY KEY (uid, discovery_id)
);

CREATE TABLE IF NOT EXISTS discovery_likes (
  uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (uid, discovery_id)
);

CREATE TABLE IF NOT EXISTS creator_follows (
  follower_uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
  creator_uid TEXT NOT NULL REFERENCES creator_profiles(uid) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_uid, creator_uid)
);

CREATE TABLE IF NOT EXISTS discovery_submissions (
  id TEXT PRIMARY KEY,
  discovery_id TEXT NOT NULL UNIQUE REFERENCES discoveries(id) ON DELETE CASCADE,
  creator_uid TEXT NOT NULL REFERENCES users(uid),
  title TEXT NOT NULL,
  submitted_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_review',
  creator_message TEXT NOT NULL DEFAULT '',
  reviewer_uid TEXT,
  reviewed_at INTEGER,
  moderator_message TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS discovery_comments (
  id TEXT PRIMARY KEY,
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  author_uid TEXT NOT NULL REFERENCES users(uid),
  author_name TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS discovery_reviews (
  id TEXT PRIMARY KEY,
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  author_uid TEXT NOT NULL REFERENCES users(uid),
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  UNIQUE(discovery_id, author_uid)
);

CREATE TABLE IF NOT EXISTS discovery_reports (
  id TEXT PRIMARY KEY,
  discovery_id TEXT NOT NULL REFERENCES discoveries(id) ON DELETE CASCADE,
  reporter_uid TEXT NOT NULL REFERENCES users(uid),
  reason TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_discoveries_public_feed
  ON discoveries(status, visibility, published_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_discoveries_category_feed
  ON discoveries(category_id, status, visibility, published_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_discoveries_creator_updated
  ON discoveries(creator_uid, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_discoveries_search
  ON discoveries(status, visibility, title);
CREATE INDEX IF NOT EXISTS idx_submissions_queue
  ON discovery_submissions(status, submitted_at);
CREATE INDEX IF NOT EXISTS idx_saved_user_recent
  ON saved_discoveries(uid, saved_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_public
  ON discovery_comments(discovery_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_follows_creator
  ON creator_follows(creator_uid, created_at DESC);

INSERT OR IGNORE INTO categories
(id, name_pt, name_en, description_pt, description_en, types_json, suggested_tags_json, is_active, sort_order, created_at, updated_at)
VALUES
('technology-apps','Tecnologia e Aplicações','Technology & Apps','Aplicações, software, ferramentas online, IA e projetos tecnológicos.','Apps, software, online tools, AI and technology projects.','["software","website","digital_product","education_project","other"]','["Android","iOS","Web","AI","Productivity","Developer tools"]',1,0,0,0),
('music-audio','Música e Áudio','Music & Audio','Música, álbuns, podcasts, instrumentais e projetos de áudio.','Music, albums, podcasts, instrumentals and audio projects.','["music_audio","other"]','["Single","Album","Podcast","Instrumental","Electronic","Acoustic"]',1,1,0,0),
('art-design','Arte e Design','Art & Design','Ilustração, fotografia, arte visual, animação e design.','Illustration, photography, visual art, animation and design.','["art_design","digital_product","other"]','["Illustration","Photography","Branding","UI design","Animation","3D"]',1,2,0,0),
('books-writing','Livros e Escrita','Books & Writing','Livros, ebooks, artigos, histórias, poesia e projetos de escrita.','Books, ebooks, articles, stories, poetry and writing projects.','["book_writing","digital_product","other"]','["Book","Ebook","Fiction","Non-fiction","Poetry","Research"]',1,3,0,0),
('video-film','Vídeo e Cinema','Video & Film','Curtas-metragens, documentários, animação e vídeos educativos.','Short films, documentaries, animation and educational video.','["video_film","other"]','["Short film","Documentary","Animation","Tutorial","Education","Series"]',1,4,0,0),
('products-businesses','Produtos e Negócios','Products & Businesses','Produtos físicos, produtos digitais, marcas, empresas e serviços.','Physical products, digital products, brands, businesses and services.','["physical_product","digital_product","business_service","other"]','["Physical product","Digital product","Startup","Local business","Service","Handmade"]',1,5,0,0),
('education-projects','Educação e Projetos','Education & Projects','Recursos educativos, projetos escolares, pesquisa e invenções.','Learning resources, school projects, research and inventions.','["education_project","software","book_writing","other"]','["Learning","Research","School project","Science","Course","Invention"]',1,6,0,0),
('games-entertainment','Jogos e Entretenimento','Games & Entertainment','Jogos, experiências interativas e projetos de entretenimento.','Games, interactive experiences and entertainment projects.','["game","video_film","music_audio","other"]','["Mobile game","PC game","Web game","Indie","Multiplayer","Interactive"]',1,7,0,0);
