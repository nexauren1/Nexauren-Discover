-- Preserve PayPal capture state details so pending payments can be reconciled safely.
ALTER TABLE nd_campaign_payments ADD COLUMN provider_capture_status TEXT;
ALTER TABLE nd_campaign_payments ADD COLUMN provider_capture_reason TEXT;

INSERT OR IGNORE INTO nd_schema_migrations(name)
VALUES ('0004_paypal_pending_capture_reconciliation.sql');
