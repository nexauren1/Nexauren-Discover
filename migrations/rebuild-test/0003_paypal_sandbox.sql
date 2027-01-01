-- PayPal Sandbox payment reconciliation for Discover v2 staging only.
CREATE TABLE IF NOT EXISTS nd_payment_provider_config (
  config_key TEXT PRIMARY KEY,
  config_value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS nd_paypal_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'received',
  received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_nd_paypal_webhook_events_received
  ON nd_paypal_webhook_events(received_at DESC);

INSERT OR IGNORE INTO nd_schema_migrations(name)
VALUES ('0003_paypal_sandbox.sql');
