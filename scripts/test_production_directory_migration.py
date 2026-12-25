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
CREATE TABLE creator_profiles(id TEXT PRIMARY KEY, user_id TEXT);
CREATE TABLE admin_memberships(user_id TEXT PRIMARY KEY, role TEXT);
CREATE TABLE discoveries(
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  tagline TEXT,
  short_description TEXT,
  primary_url TEXT,
  status TEXT NOT NULL,
  visibility TEXT NOT NULL,
  published_at TEXT,
  updated_at TEXT,
  details_json TEXT NOT NULL DEFAULT '{}'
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
INSERT INTO discover_users VALUES ('owner-user','owner@example.com');
INSERT INTO creator_profiles VALUES ('existing-creator','owner-user');
INSERT INTO admin_memberships VALUES ('owner-user','owner');

INSERT INTO discoveries(
  id,slug,title,tagline,short_description,primary_url,status,visibility,
  published_at,updated_at,details_json
) VALUES
  ('legacy-1','free-image-compressor','Free Image Compressor','Compress images online','Compress JPG and PNG images online.',
   'https://tools.nexaurenstory.com/tools/image-compressor/','published','public','2026-12-10','2026-12-10',
   '{"cover_image_url":"https://images.example.test/compressor.webp"}'),
  ('legacy-2','image-tools-for-android-edit-resize-and-convert--774cb173','Image Tools: Edit & Resize','Image editing for Android','Edit, resize and convert images.',
   'https://apkpure.com/image-tools-edit-resize/com.nexauren.imagetools','published','public','2026-12-07','2026-12-07','{}');

INSERT INTO discovery_media VALUES
  ('media-2','discovery','legacy-2','cover','approved',0,'https://images.example.test/image-tools.webp');
""")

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
    db.executescript(migration.read_text(encoding="utf-8"))

after_tables = {
    row[0] for row in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    )
}
for table, expected in before_counts.items():
    actual = db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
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
if rows:
    raise SystemExit(f"Submission-first migration must remove old public product pages: {rows}")

category_count = db.execute(
    "SELECT COUNT(*) FROM directory_categories WHERE is_active=1"
).fetchone()[0]
if category_count != 0:
    raise SystemExit(f"Public categories must be disabled, got {category_count} active categories.")

submission_columns = {
    row[1] for row in db.execute("PRAGMA table_info(directory_submissions)")
}
for column in ("owner_reminder_token_hash","owner_reminder_sent_at"):
    if column not in submission_columns:
        raise SystemExit(f"Missing owner reminder field: {column}")

site_columns = {
    row[1] for row in db.execute("PRAGMA table_info(directory_sites)")
}
for column in ("owner_email","owner_edit_token_hash","owner_edit_expires_at","owner_edit_issued_at"):
    if column not in site_columns:
        raise SystemExit(f"Missing owner edit field: {column}")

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

print("Production migration test passed: legacy Discover users, profiles, admin roles, discoveries and media remain intact; old directory products are removed, categories disabled, private owner reminder/edit fields and the durable admin email notification outbox are added.")
