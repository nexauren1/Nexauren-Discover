-- English-language editorial workflow with private owner approval.
ALTER TABLE directory_submissions ADD COLUMN source_type TEXT NOT NULL DEFAULT 'submitter';
ALTER TABLE directory_submissions ADD COLUMN owner_approval_status TEXT NOT NULL DEFAULT 'not_sent';
ALTER TABLE directory_submissions ADD COLUMN owner_approval_token_hash TEXT;
ALTER TABLE directory_submissions ADD COLUMN owner_approval_expires_at TEXT;
ALTER TABLE directory_submissions ADD COLUMN owner_approval_sent_at TEXT;
ALTER TABLE directory_submissions ADD COLUMN owner_approved_at TEXT;
ALTER TABLE directory_submissions ADD COLUMN owner_declined_at TEXT;
ALTER TABLE directory_submissions ADD COLUMN owner_review_note TEXT;
ALTER TABLE directory_submissions ADD COLUMN detected_language TEXT NOT NULL DEFAULT 'unknown';
ALTER TABLE directory_submissions ADD COLUMN features_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE directory_submissions ADD COLUMN receipt_email_status TEXT NOT NULL DEFAULT 'not_sent';

ALTER TABLE directory_sites ADD COLUMN features_json TEXT NOT NULL DEFAULT '[]';

CREATE INDEX IF NOT EXISTS idx_directory_submissions_owner_status
  ON directory_submissions(status,owner_approval_status,submitted_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_directory_owner_approval_token_hash
  ON directory_submissions(owner_approval_token_hash)
  WHERE owner_approval_token_hash IS NOT NULL;

UPDATE directory_categories SET name='Tools & Software',description='Useful online tools and software for everyday work.' WHERE slug='tools-software';
UPDATE directory_categories SET name='AI & Technology',description='Artificial intelligence, developer tools and emerging technology.' WHERE slug='ai-technology';
UPDATE directory_categories SET name='Websites & Platforms',description='Useful websites, online platforms and independent products.' WHERE slug='websites-platforms';
UPDATE directory_categories SET name='Apps & Games',description='Mobile apps, desktop apps and independent games.' WHERE slug='apps-games';
UPDATE directory_categories SET name='Business & Services',description='Products, services and resources that help people and businesses.' WHERE slug='business-services';
UPDATE directory_categories SET name='Education & Learning',description='Learning platforms, guides and educational resources.' WHERE slug='education-resources';
UPDATE directory_categories SET name='Design & Creativity',description='Design tools, creative resources and independent work.' WHERE slug='design-creativity';
UPDATE directory_categories SET name='Other Projects',description='Interesting independent projects that do not fit another category.' WHERE slug='other';

-- Keep the two previously rejected/test submissions private and unpublished.
UPDATE directory_sites
SET status='hidden',language_code='pt',image_url=NULL,updated_at=CURRENT_TIMESTAMP
WHERE url_key IN ('https://business.nexaurenstory.com','https://tools.nexaurenstory.com');

UPDATE directory_submissions
SET status='pending',owner_approval_status='not_sent',detected_language='pt',
    image_url=NULL,gallery_json='[]',
    review_note='Held from publication: the English listing and valid product preview must be approved by the project owner.',
    updated_at=CURRENT_TIMESTAMP
WHERE id IN ('396926cb-9249-4982-9b6a-e734d5ef1943','adc5369b-95a8-456a-93d5-26a39387c9a9');
