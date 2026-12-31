-- Submission-first owner lifecycle.
-- Additive owner tokens for approval reminders and optional account-free editing.
ALTER TABLE directory_submissions ADD COLUMN owner_reminder_token_hash TEXT;
ALTER TABLE directory_submissions ADD COLUMN owner_reminder_sent_at TEXT;

ALTER TABLE directory_sites ADD COLUMN owner_email TEXT;
ALTER TABLE directory_sites ADD COLUMN owner_edit_token_hash TEXT;
ALTER TABLE directory_sites ADD COLUMN owner_edit_expires_at TEXT;
ALTER TABLE directory_sites ADD COLUMN owner_edit_issued_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_directory_owner_reminder_token_hash
  ON directory_submissions(owner_reminder_token_hash)
  WHERE owner_reminder_token_hash IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_directory_owner_edit_token_hash
  ON directory_sites(owner_edit_token_hash)
  WHERE owner_edit_token_hash IS NOT NULL;

-- The public catalogue is being retired. Keep all internal categories for
-- automatic editorial classification, but disable category browsing.
UPDATE directory_categories SET is_active=0;

-- Remove every product card from the new directory. Legacy Discover records,
-- owners, creator profiles, memberships and media live in separate tables
-- and are intentionally untouched.
DELETE FROM directory_sites;
