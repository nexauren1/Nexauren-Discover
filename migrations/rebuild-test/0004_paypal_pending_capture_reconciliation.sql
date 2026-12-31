-- Safe PayPal Sandbox capture reconciliation and durable order history.
ALTER TABLE nd_campaign_payments ADD COLUMN provider_capture_status TEXT;
ALTER TABLE nd_campaign_payments ADD COLUMN provider_capture_reason TEXT;

CREATE TABLE IF NOT EXISTS nd_campaign_payment_orders (
  provider_order_id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'created',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_nd_campaign_payment_orders_campaign
  ON nd_campaign_payment_orders(campaign_id, status, created_at);

INSERT OR IGNORE INTO nd_campaign_payment_orders
  (provider_order_id,campaign_id,amount_cents,currency,status,created_at,updated_at)
SELECT provider_order_id,campaign_id,amount_cents,currency,status,created_at,updated_at
FROM nd_campaign_payments
WHERE provider_order_id IS NOT NULL;

INSERT OR IGNORE INTO nd_schema_migrations(name)
VALUES ('0004_paypal_pending_capture_reconciliation.sql');
