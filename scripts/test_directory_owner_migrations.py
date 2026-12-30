from pathlib import Path
import sqlite3

root = Path(__file__).resolve().parents[1]
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")

# Minimal pre-directory tables matching the existing Discover foreign-key targets.
db.executescript("""
CREATE TABLE discover_users(id TEXT PRIMARY KEY, email TEXT);
CREATE TABLE directory_sites(id TEXT PRIMARY KEY, website_name TEXT, status TEXT NOT NULL DEFAULT 'published');
""")

for name in (
    "0010_directory_owners_analytics_promote.sql",
    "0011_directory_owner_editor.sql",
    "0012_directory_editorial_promotions.sql",
    "0013_directory_category_taxonomy.sql",
):
    db.executescript((root / "migrations" / name).read_text(encoding="utf-8"))

columns = {row[1] for row in db.execute("PRAGMA table_info(directory_site_settings)")}
expected_columns = {"site_id", "owner_user_id", "ga4_measurement_id", "updated_at",
                    "seo_title", "seo_description", "og_title", "og_description"}
missing = expected_columns - columns
if missing:
    raise SystemExit(f"directory_site_settings is missing: {', '.join(sorted(missing))}")

tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
if "directory_listing_edits" not in tables:
    raise SystemExit("directory_listing_edits was not created.")
if "directory_promotion_article_slots" not in tables or "directory_articles" not in tables:
    raise SystemExit("Editorial article entitlements and article tables were not created.")
category_rows = db.execute("SELECT slug,name FROM directory_categories WHERE is_active=1 ORDER BY sort_order").fetchall()
if len(category_rows) != 12:
    raise SystemExit(f"Expected 12 active directory categories, got {len(category_rows)}.")
expected_category_slugs = {"marketing-seo", "security-privacy", "lifestyle", "music-audio"}
if not expected_category_slugs.issubset({row[0] for row in category_rows}):
    raise SystemExit("One or more planned Discover categories are missing.")

promotion_columns = {row[1] for row in db.execute("PRAGMA table_info(directory_promotions)")}
if not {"included_articles", "articles_used"}.issubset(promotion_columns):
    raise SystemExit("directory_promotions is missing article entitlement counters.")


indexes = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='index'")}
for index in ("idx_directory_listing_edits_status", "idx_directory_listing_edits_one_pending"):
    if index not in indexes:
        raise SystemExit(f"Missing owner-edit index: {index}")

db.execute("INSERT INTO discover_users(id,email) VALUES('owner-1','owner@example.com')")
db.execute("INSERT INTO directory_sites(id,website_name) VALUES('site-1','Example')")
db.execute("INSERT INTO directory_site_owners(site_id,user_id,claim_email) VALUES('site-1','owner-1','owner@example.com')")
db.execute("INSERT INTO directory_site_settings(site_id,owner_user_id) VALUES('site-1','owner-1')")
settings = db.execute(
    "SELECT seo_title,seo_description,og_title,og_description FROM directory_site_settings WHERE site_id='site-1'"
).fetchone()
if settings != ("", "", "", ""):
    raise SystemExit(f"Owner SEO fields should default to empty strings, got {settings!r}")

db.execute(
    "INSERT INTO directory_payment_orders(id,user_id,site_id,amount_cents,currency,status,benefits_json) VALUES('order-1','owner-1','site-1',2000,'USD','captured','{}')"
)
db.execute(
    "INSERT INTO directory_promotions(id,site_id,user_id,payment_order_id,amount_cents,badge,placement,duration_days,status,starts_at,ends_at,included_articles,articles_used) VALUES('promo-1','site-1','owner-1','order-1',2000,'gold','homepage_and_category',20,'active','2026-12-30','2027-01-19',3,0)"
)
for slot in range(1,4):
    db.execute(
        "INSERT INTO directory_promotion_article_slots(id,promotion_id,site_id,user_id,slot_number,status) VALUES(?,?,?,?,?,'available')",
        (f"slot-{slot}", "promo-1", "site-1", "owner-1", slot),
    )
slot_count = db.execute(
    "SELECT COUNT(*) FROM directory_promotion_article_slots WHERE promotion_id='promo-1'"
).fetchone()[0]
if slot_count != 3:
    raise SystemExit(f"Expected three editorial article slots, got {slot_count}.")

db.execute(
    "INSERT INTO directory_listing_edits(id,site_id,user_id,changes_json) VALUES('edit-1','site-1','owner-1','{}')"
)
try:
    db.execute(
        "INSERT INTO directory_listing_edits(id,site_id,user_id,changes_json) VALUES('edit-2','site-1','owner-1','{}')"
    )
except sqlite3.IntegrityError:
    pass
else:
    raise SystemExit("The one-pending-edit-per-listing constraint did not reject a duplicate request.")

db.execute(
    "UPDATE directory_listing_edits SET status='approved',reviewed_at=CURRENT_TIMESTAMP,reviewed_by='admin-1' WHERE id='edit-1'"
)
db.execute(
    "INSERT INTO directory_listing_edits(id,site_id,user_id,changes_json) VALUES('edit-2','site-1','owner-1','{}')"
)

fk_errors = db.execute("PRAGMA foreign_key_check").fetchall()
if fk_errors:
    raise SystemExit(f"Owner workflow migration failed foreign-key validation: {fk_errors[:5]}")

print("Owner workflow migration test passed: 12-category taxonomy, SEO fields, review-first edits, promotion article quotas, editorial article schema and foreign keys.")
