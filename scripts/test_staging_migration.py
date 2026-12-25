from pathlib import Path
import sqlite3

root = Path(__file__).resolve().parents[1]
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")

for migration in (
    "0001_initial.sql",
    "0002_modern_discover_schema.sql",
    "0003_current_schema_indexes.sql",
    "0004_admin_inbox.sql",
    "0005_directory.sql",
):
    db.executescript((root / "migrations" / migration).read_text(encoding="utf-8"))

required = {
    "discover_users": {"id", "auth_provider", "auth_subject", "email", "email_verified", "account_status"},
    "creator_profiles": {"id", "user_id", "handle", "public_name", "google_analytics_id"},
    "discover_categories": {"id", "slug", "name_en", "name_pt", "is_active"},
    "discover_tags": {"id", "slug", "name_en", "name_pt"},
    "discoveries": {"id", "creator_id", "slug", "item_type", "title", "details_json", "status", "visibility", "featured_rank"},
    "discovery_categories": {"discovery_id", "category_id", "is_primary"},
    "discovery_tags": {"discovery_id", "tag_id"},
    "discovery_media": {"id", "owner_type", "owner_id", "media_role", "source_type", "asset_url", "storage_file_id", "mime_type", "byte_size", "alt_text", "position", "moderation_status", "created_at"},
    "discovery_links": {"id", "discovery_id", "link_type", "label", "url", "position"},
    "discovery_edit_submissions": {"id", "discovery_id", "creator_user_id", "snapshot_json", "status", "creator_message", "submitted_at", "updated_at", "created_at", "reviewed_by", "reviewed_at", "rights_confirmed_at", "rights_declaration_version"},
    "moderation_events": {"id", "discovery_id", "actor_user_id", "from_status", "to_status", "decision", "creator_message", "internal_note", "created_at"},
    "admin_memberships": {"user_id", "role", "permissions_json", "is_active", "granted_by", "granted_at", "updated_at"},
    "admin_audit_log": {"id", "actor_user_id", "action", "target_type", "target_id", "outcome", "metadata_json", "created_at"},
    "rights_requests": {"id", "claimant_name", "claimant_email", "claim_type", "target_url", "description", "evidence_urls_json", "status", "assigned_to", "resolution_note", "resolved_at", "created_at", "updated_at"},
    "admin_inbox_notifications": {"id", "event_key", "user_id", "event_type", "related_type", "related_id", "title", "body", "target_url", "read_at", "created_at"},
    "directory_categories": {"slug", "name", "description", "sort_order", "is_active", "created_at"},
    "directory_submissions": {"id", "website_url", "url_key", "website_name", "category_slug", "description", "contact_email", "status", "consent_at", "submitted_at", "reviewed_at", "reviewed_by", "review_note", "created_at", "updated_at"},
    "directory_sites": {"id", "slug", "website_url", "url_key", "website_name", "category_slug", "description", "favicon_url", "image_url", "language_code", "status", "source_submission_id", "published_at", "updated_at"},
}

for table, expected in required.items():
    actual = {row[1] for row in db.execute(f"PRAGMA table_info({table})")}
    missing = expected - actual
    if missing:
        raise SystemExit(f"{table} is missing columns: {', '.join(sorted(missing))}")

tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
legacy = {
    "creator_profiles_legacy_0001",
    "discoveries_legacy_0001",
    "creator_follows_legacy_0001",
    "discovery_comments_legacy_0001",
    "discovery_likes_legacy_0001",
    "discovery_reviews_legacy_0001",
}
if not legacy.issubset(tables):
    raise SystemExit("One or more legacy tables were not preserved.")

directory_category_count = db.execute(
    "SELECT COUNT(*) FROM directory_categories WHERE is_active=1"
).fetchone()[0]
if directory_category_count != 8:
    raise SystemExit(f"Expected 8 directory categories, got {directory_category_count}.")

category_count = db.execute(
    "SELECT COUNT(*) FROM discover_categories WHERE is_active=1"
).fetchone()[0]
if category_count != 8:
    raise SystemExit(f"Expected 8 seeded categories, got {category_count}.")

indexes = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='index'")}
required_indexes = {
    "idx_v2_discoveries_public_feed",
    "idx_v2_discovery_media_owner",
    "idx_v2_discovery_categories_category",
    "idx_v2_creator_follows_profile",
    "idx_admin_inbox_user_unread",
}
if not required_indexes.issubset(indexes):
    raise SystemExit("One or more core query indexes are missing.")

foreign_key_errors = db.execute("PRAGMA foreign_key_check").fetchall()
if foreign_key_errors:
    raise SystemExit(f"Foreign-key check failed: {foreign_key_errors[:5]}")

print("D1 migration test passed: legacy schema preserved and directory tables, 8 categories and indexes created additively.")
