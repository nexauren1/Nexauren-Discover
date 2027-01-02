-- Admin-managed editorial seals for the unified directory catalogue.
-- This is separate from paid campaign badges and never changes payment state.
ALTER TABLE directory_sites ADD COLUMN featured_badge TEXT NOT NULL DEFAULT ''
  CHECK (featured_badge IN ('','editor_pick','quick','blue','gold','diamond'));

-- Preserve the existing editorial highlights with a clear, non-paid label.
UPDATE directory_sites
SET featured_badge='editor_pick',updated_at=CURRENT_TIMESTAMP
WHERE status='published' AND is_featured=1 AND featured_badge='';
