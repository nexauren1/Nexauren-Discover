-- Additive metadata and email-delivery tracking for the public directory.
-- Existing submissions and published sites are preserved.
ALTER TABLE directory_submissions ADD COLUMN metadata_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE directory_submissions ADD COLUMN metadata_fetched_at TEXT;
ALTER TABLE directory_submissions ADD COLUMN email_status TEXT NOT NULL DEFAULT 'not_sent';
ALTER TABLE directory_submissions ADD COLUMN email_sent_at TEXT;
