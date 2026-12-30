from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
MIGRATION = ROOT / "migrations" / "0012_directory_owner_submissions_paypal.sql"

db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys = ON")
db.executescript("""
CREATE TABLE discover_users(id TEXT PRIMARY KEY);
CREATE TABLE directory_submissions(
  id TEXT PRIMARY KEY,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE directory_payment_orders(id TEXT PRIMARY KEY);
""")

db.executescript(MIGRATION.read_text(encoding="utf-8"))

submission_columns = {row[1] for row in db.execute("PRAGMA table_info(directory_submissions)")}
payment_columns = {row[1] for row in db.execute("PRAGMA table_info(directory_payment_orders)")}
if not {"owner_user_id", "requested_promotion"}.issubset(submission_columns):
    raise SystemExit("Owner submissions are missing their account or promotion-preference fields.")
if "paypal_capture_id" not in payment_columns:
    raise SystemExit("Payment orders are missing the PayPal capture reference.")

db.execute("INSERT INTO discover_users(id) VALUES('verified-owner')")
db.execute(
    "INSERT INTO directory_submissions(id,owner_user_id,requested_promotion) VALUES(?,?,?)",
    ("submission-1", "verified-owner", "gold"),
)
row = db.execute(
    "SELECT owner_user_id,requested_promotion FROM directory_submissions WHERE id='submission-1'"
).fetchone()
if row != ("verified-owner", "gold"):
    raise SystemExit(f"Owner submission association was not retained: {row!r}")

try:
    db.execute(
        "INSERT INTO directory_submissions(id,owner_user_id,requested_promotion) VALUES(?,?,?)",
        ("submission-invalid-tier", "verified-owner", "platinum"),
    )
except sqlite3.IntegrityError:
    pass
else:
    raise SystemExit("The requested promotion constraint accepted an unsupported tier.")

try:
    db.execute(
        "INSERT INTO directory_submissions(id,owner_user_id,requested_promotion) VALUES(?,?,?)",
        ("submission-invalid-owner", "missing-user", "free"),
    )
except sqlite3.IntegrityError:
    pass
else:
    raise SystemExit("The owner association accepted a missing Discover user.")

db.execute("INSERT INTO directory_payment_orders(id) VALUES('order-1')")
db.execute("INSERT INTO directory_payment_orders(id) VALUES('order-2')")
db.execute("UPDATE directory_payment_orders SET paypal_capture_id='capture-unique' WHERE id='order-1'")
try:
    db.execute("UPDATE directory_payment_orders SET paypal_capture_id='capture-unique' WHERE id='order-2'")
except sqlite3.IntegrityError:
    pass
else:
    raise SystemExit("The PayPal capture reference index accepted a duplicate capture ID.")

if db.execute("PRAGMA foreign_key_check").fetchall():
    raise SystemExit("The owner-submission migration introduced a foreign-key violation.")

print("Owner/payment migration test passed: submissions are account-linked, promotion preferences are constrained, and PayPal capture IDs are unique.")
