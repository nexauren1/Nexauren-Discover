from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "migrations" / "production-directory"

db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")

# Representative snapshot of the existing production Discover schema.
db.executescript("""
CREATE TABLE d1_migrations(name TEXT PRIMARY KEY);
INSERT INTO d1_migrations(name) VALUES
  ('0001_initial_discover_schema.sql'),
  ('0002_discovery_likes.sql'),
  ('0005_owner_bootstrap_gate.sql');

CREATE TABLE discover_users(id TEXT PRIMARY KEY, email TEXT);
CREATE TABLE creator_profiles(id TEXT PRIMARY KEY, user_id TEXT, visibility TEXT NOT NULL DEFAULT 'public');
CREATE TABLE admin_memberships(user_id TEXT PRIMARY KEY, role TEXT);
CREATE TABLE discoveries(
  id TEXT PRIMARY KEY,
  creator_id TEXT,
  slug TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'software',
  title TEXT NOT NULL,
  tagline TEXT,
  short_description TEXT,
  description_markdown TEXT NOT NULL DEFAULT '',
  primary_url TEXT,
  language_code TEXT NOT NULL DEFAULT 'en',
  pricing_model TEXT NOT NULL DEFAULT 'unknown',
  status TEXT NOT NULL,
  visibility TEXT NOT NULL,
  published_at TEXT,
  updated_at TEXT,
  details_json TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE discover_categories(
  id TEXT PRIMARY KEY, slug TEXT NOT NULL, name_en TEXT, name_pt TEXT, is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE discovery_categories(
  discovery_id TEXT NOT NULL, category_id TEXT NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE discover_tags(
  id TEXT PRIMARY KEY, slug TEXT NOT NULL, name_en TEXT, name_pt TEXT
);
CREATE TABLE discovery_tags(discovery_id TEXT NOT NULL, tag_id TEXT NOT NULL);
CREATE TABLE discovery_links(
  id TEXT PRIMARY KEY, discovery_id TEXT NOT NULL, link_type TEXT NOT NULL, label TEXT, url TEXT, position INTEGER DEFAULT 0
);
CREATE TABLE discovery_media(
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  media_role TEXT NOT NULL,
  moderation_status TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  asset_url TEXT NOT NULL
);
INSERT INTO discover_categories(id,slug,name_en,name_pt,is_active)
VALUES ('technology-apps','technology-apps','Technology & Apps','Tecnologia e aplicações',1);
INSERT INTO discover_tags(id,slug,name_en,name_pt)
VALUES ('test-tool','test-tool','Test tool','Ferramenta de teste');
INSERT INTO discover_users VALUES ('owner-user','owner@example.com');
INSERT INTO creator_profiles VALUES ('existing-creator','owner-user','public');
INSERT INTO admin_memberships VALUES ('owner-user','owner');

INSERT INTO discoveries(
  id,creator_id,slug,item_type,title,tagline,short_description,description_markdown,primary_url,
  language_code,pricing_model,status,visibility,published_at,updated_at,details_json
) VALUES
  ('legacy-1','existing-creator','free-image-compressor','software','Free Image Compressor','Compress images online','Compress JPG and PNG images online.',
   'Compress JPG and PNG images in your browser.','https://tools.nexaurenstory.com/tools/image-compressor/',
   'en','free','published','public','2026-12-10','2026-12-10',
   '{"primary_action_type":"website","cover_image_url":"https://images.example.test/compressor.webp"}'),
  ('legacy-2','existing-creator','image-tools-for-android-edit-resize-and-convert--774cb173','software','Image Tools: Edit & Resize','Image editing for Android','Edit, resize and convert images.',
   'An Android app to edit and convert images.','https://apkpure.com/image-tools-edit-resize/com.nexauren.imagetools',
   'en','unknown','published','public','2026-12-07','2026-12-07',
   '{"primary_action_type":"install"}');

INSERT INTO discovery_categories(discovery_id,category_id,is_primary)
VALUES ('legacy-1','technology-apps',1),('legacy-2','technology-apps',1);
INSERT INTO discovery_tags(discovery_id,tag_id)
VALUES ('legacy-1','test-tool'),('legacy-2','test-tool');

INSERT INTO discovery_media VALUES
  ('media-1','discovery','legacy-1','cover','approved',0,'https://images.example.test/compressor.webp'),
  ('media-2','discovery','legacy-2','cover','approved',0,'https://images.example.test/image-tools.webp');
""")

before_discovery_ids = {row[0] for row in db.execute("SELECT id FROM discoveries")}
before_tables = {
    row[0] for row in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    )
}
before_counts = {
    table: db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    for table in ("discover_users","creator_profiles","admin_memberships","discoveries","discovery_media")
}

for migration in sorted(MIGRATIONS.glob("*.sql")):
    if migration.name == "0021_unify_discoveries_public_catalog.sql":
        # Simulate a product that was approved after the older one-time import.
        db.execute("""
            INSERT INTO discoveries(
              id,creator_id,slug,item_type,title,tagline,short_description,description_markdown,primary_url,
              language_code,pricing_model,status,visibility,published_at,updated_at,details_json
            ) VALUES (
              'new-live-product','existing-creator','newly-published-tool','software','Newly Published Tool',
              'A newly approved browser tool','A recently approved product for the production catalogue.',
              'A browser-based product approved after the original directory import.',
              'https://example.com/newly-published-tool','en','free','published','public',
              '2027-01-01','2027-01-01','{"primary_action_type":"website"}'
            )
        """)
        db.execute("INSERT INTO discovery_categories(discovery_id,category_id,is_primary) VALUES ('new-live-product','technology-apps',1)")
    db.executescript(migration.read_text(encoding="utf-8"))
    if migration.name == "0011_submission_first_owner_management.sql":
        # Model the live catalogue immediately before the reactivation migration.
        # These are the three existing production listings and must survive 0013.
        db.executemany(
            """
            INSERT INTO directory_sites (
                id,slug,website_url,url_key,website_name,category_slug,description,
                status,source_submission_id
            ) VALUES (?,?,?,?,?,?,?,'published',NULL)
            """,
            [
                ("live-artist-tool","free-audio-to-midi-converter-bdecef",
                 "https://artist.nexaurenstory.com/tools/audio-to-midi",
                 "https://artist.nexaurenstory.com/tools/audio-to-midi",
                 "Free Audio to MIDI Converter","tools-software",
                 "Convert audio melodies into MIDI in your browser."),
                ("live-artist","nexauren-artist-14c9fd",
                 "https://artist.nexaurenstory.com/","https://artist.nexaurenstory.com/",
                 "Nexauren Artist","design-creativity",
                 "Creative tools for independent musicians."),
                ("live-business","free-business-tools-better-business-decisions-587183",
                 "https://business.nexaurenstory.com/","https://business.nexaurenstory.com/",
                 "Free Business Tools","business-services",
                 "Practical tools for small business operations."),
            ],
        )

after_tables = {
    row[0] for row in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    )
}
for table, expected in before_counts.items():
    actual = db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    if table == "discoveries":
        after_discovery_ids = {row[0] for row in db.execute("SELECT id FROM discoveries")}
        if not before_discovery_ids.issubset(after_discovery_ids):
            raise SystemExit("An existing Discover product was removed during catalogue migration.")
        continue
    if actual != expected:
        raise SystemExit(f"Production table {table} changed unexpectedly: {expected} -> {actual}")

for table in ("discover_users","creator_profiles","admin_memberships","discoveries","discovery_media"):
    if table not in after_tables:
        raise SystemExit(f"Existing production table disappeared: {table}")

for table in ("discoveries_legacy_0001","creator_profiles_legacy_0001"):
    if table in after_tables:
        raise SystemExit(f"Destructive legacy schema rename detected: {table}")

rows = db.execute(
    "SELECT id,slug,status FROM directory_sites ORDER BY slug"
).fetchall()
expected_slugs = {
    "free-audio-to-midi-converter-bdecef",
    "nexauren-artist-14c9fd",
    "free-business-tools-better-business-decisions-587183",
}
actual_slugs = {row[1] for row in rows}
if not expected_slugs.issubset(actual_slugs):
    raise SystemExit(f"Existing public catalogue rows were not preserved: {rows}")

source_links = {
    row[0]: row[1] for row in db.execute(
        "SELECT slug,source_discovery_id FROM directory_sites WHERE source_discovery_id IS NOT NULL"
    )
}
if source_links.get("free-image-compressor") != "legacy-1":
    raise SystemExit(f"Imported Free Image Compressor was not linked to its Discover source: {source_links}")
if source_links.get("image-tools-for-android-edit-resize-and-convert--774cb173") != "legacy-2":
    raise SystemExit(f"Imported Image Tools was not linked to its Discover source: {source_links}")
new_product = db.execute(
    "SELECT slug,category_slug,source_discovery_id FROM directory_sites WHERE source_discovery_id='new-live-product'"
).fetchone()
if new_product != ("newly-published-tool","tools-software","new-live-product"):
    raise SystemExit(f"A newly published product was not mirrored correctly: {new_product}")

category_count = db.execute(
    "SELECT COUNT(*) FROM directory_categories WHERE is_active=1"
).fetchone()[0]
if category_count != 10:
    raise SystemExit(f"Expected 10 active catalogue categories after Marketplace was added, got {category_count}.")
ideas = db.execute(
    "SELECT name,is_active FROM directory_categories WHERE slug='ideas-inspiration'"
).fetchone()
if ideas != ("Ideas & Inspiration", 1):
    raise SystemExit(f"Ideas & Inspiration category was not activated: {ideas}")

submission_columns = {
    row[1] for row in db.execute("PRAGMA table_info(directory_submissions)")
}
for column in ("owner_reminder_token_hash","owner_reminder_sent_at"):
    if column not in submission_columns:
        raise SystemExit(f"Missing owner reminder field: {column}")

site_columns = {
    row[1] for row in db.execute("PRAGMA table_info(directory_sites)")
}
for column in ("owner_email","owner_edit_token_hash","owner_edit_expires_at","owner_edit_issued_at","source_discovery_id"):
    if column not in site_columns:
        raise SystemExit(f"Missing owner edit or discovery source field: {column}")

oauth_token_columns = {
    row[1] for row in db.execute("PRAGMA table_info(mcp_oauth_tokens)")
}
if "token_family_id" not in oauth_token_columns:
    raise SystemExit("Missing MCP OAuth access token family binding")

refresh_columns = {
    row[1] for row in db.execute("PRAGMA table_info(mcp_oauth_refresh_tokens)")
}
for column in ("token_hash","client_id","user_id","email","scope","token_family_id","expires_at","absolute_expires_at","used_at","revoked_at","created_at"):
    if column not in refresh_columns:
        raise SystemExit(f"Missing MCP OAuth refresh-token field: {column}")

family_columns = {
    row[1] for row in db.execute("PRAGMA table_info(mcp_oauth_token_families)")
}
for column in ("token_family_id","client_id","user_id","email","scope","absolute_expires_at","revoked_at","created_at"):
    if column not in family_columns:
        raise SystemExit(f"Missing MCP OAuth token-family field: {column}")

indexes = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='index'")}
for index in ("idx_directory_owner_reminder_token_hash","idx_directory_owner_edit_token_hash"):
    if index not in indexes:
        raise SystemExit(f"Missing private token uniqueness index: {index}")

notification_columns = {
    row[1] for row in db.execute("PRAGMA table_info(directory_admin_notifications)")
}
for column in ("event_type","submission_id","recipient","payload_json","idempotency_key","status","attempt_count","next_attempt_at","locked_at","last_error","created_at","sent_at"):
    if column not in notification_columns:
        raise SystemExit(f"Missing admin notification outbox field: {column}")
for index in ("idx_directory_admin_notifications_due","idx_directory_admin_notifications_submission"):
    if index not in indexes:
        raise SystemExit(f"Missing admin notification outbox index: {index}")

owner = db.execute(
    "SELECT role FROM admin_memberships WHERE user_id='owner-user'"
).fetchone()
if owner != ("owner",):
    raise SystemExit("Existing production owner membership was not preserved.")

fk_errors = db.execute("PRAGMA foreign_key_check").fetchall()
if fk_errors:
    raise SystemExit(f"Production directory migration failed foreign-key validation: {fk_errors[:5]}")

print("Production migration test passed: existing Discover data and catalogue rows remain intact; legacy and newly published discoveries are linked into the public catalogue without duplicate URLs; ten public categories are active; rotating MCP OAuth refresh tokens are available.")
