-- Link owner-created submissions to their verified Discover account.
-- Store the selected promotion preference, without starting payment at submission time.
-- Add an optional PayPal capture reference for later reconciliation.

ALTER TABLE directory_submissions
  ADD COLUMN owner_user_id TEXT REFERENCES discover_users(id) ON DELETE SET NULL;

ALTER TABLE directory_submissions
  ADD COLUMN requested_promotion TEXT NOT NULL DEFAULT 'free'
  CHECK(requested_promotion IN ('free','blue','gold','diamond'));

CREATE INDEX IF NOT EXISTS idx_directory_submissions_owner_user
  ON directory_submissions(owner_user_id,submitted_at DESC);

ALTER TABLE directory_payment_orders
  ADD COLUMN paypal_capture_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_directory_payment_orders_capture
  ON directory_payment_orders(paypal_capture_id)
  WHERE paypal_capture_id IS NOT NULL;
