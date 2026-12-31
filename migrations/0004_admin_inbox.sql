-- Persistent, per-administrator inbox for discovery and edit review events.
-- Kept separate from push delivery: admins can always inspect unread submissions in the app.
CREATE TABLE IF NOT EXISTS admin_inbox_notifications (
  id TEXT PRIMARY KEY,
  event_key TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES discover_users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  related_type TEXT NOT NULL DEFAULT '',
  related_id TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  target_url TEXT NOT NULL DEFAULT '/admin/review-queue',
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id,event_key)
);

CREATE INDEX IF NOT EXISTS idx_admin_inbox_user_unread
  ON admin_inbox_notifications(user_id,read_at,created_at DESC);
