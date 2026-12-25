-- Reliable email notification outbox for the Discover project owner.
-- Events are stored before delivery, retried by the scheduled Worker, and kept
-- for operational history. This migration does not alter submission records.
CREATE TABLE IF NOT EXISTS directory_admin_notifications (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  submission_id TEXT,
  recipient TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','sending','sent','failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  locked_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_directory_admin_notifications_due
  ON directory_admin_notifications(status,next_attempt_at,created_at);
CREATE INDEX IF NOT EXISTS idx_directory_admin_notifications_submission
  ON directory_admin_notifications(submission_id,created_at DESC);
