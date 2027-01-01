-- Keep the new Discover Creator/Admin product system and the legacy public catalogue in sync.
-- Existing 48 classic listings are preserved. Only published, public Discoveries are mirrored.
ALTER TABLE directory_sites
  ADD COLUMN source_discovery_id TEXT REFERENCES discoveries(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_directory_sites_source_discovery
  ON directory_sites(source_discovery_id)
  WHERE source_discovery_id IS NOT NULL;

-- Older migration 0009 imported the original two products before this source
-- link existed. Attach those rows to their Discover records instead of duplicating them.
UPDATE directory_sites
SET source_discovery_id=(
  SELECT d.id
  FROM discoveries d
  JOIN creator_profiles cp ON cp.id=d.creator_id
  WHERE d.status='published' AND d.visibility='public' AND cp.visibility='public'
    AND lower(rtrim(replace(d.primary_url,'https://www.','https://'),'/'))=directory_sites.url_key
  LIMIT 1
)
WHERE source_discovery_id IS NULL
  AND EXISTS (
    SELECT 1
    FROM discoveries d
    JOIN creator_profiles cp ON cp.id=d.creator_id
    WHERE d.status='published' AND d.visibility='public' AND cp.visibility='public'
      AND lower(rtrim(replace(d.primary_url,'https://www.','https://'),'/'))=directory_sites.url_key
  );

INSERT OR IGNORE INTO directory_sites (
  id,slug,website_url,url_key,website_name,category_slug,description,
  favicon_url,image_url,language_code,status,source_submission_id,published_at,updated_at,
  tagline,short_description,long_description,tags_json,pricing_model,platforms_json,gallery_json,
  github_url,documentation_url,social_url,features_json,source_discovery_id
)
SELECT
  'discovery_' || d.id,
  d.slug,
  d.primary_url,
  CASE
    WHEN d.id='18706bca-8c43-4e2d-9a0e-a5752a07f438'
      THEN 'https://tools.nexaurenstory.com/tools/image-compressor'
    WHEN d.id='774cb173-ecbe-4ee2-90d8-70a776aded26'
      THEN 'https://apkpure.com/image-tools-edit-resize/com.nexauren.imagetools'
    ELSE lower(replace(d.primary_url,'https://www.','https://'))
  END,
  d.title,
  CASE
    WHEN json_extract(d.details_json,'$.primary_action_type')='install' OR d.item_type='game' THEN 'apps-games'
    WHEN lower(COALESCE(c.slug,'')) LIKE '%business%' OR lower(COALESCE(c.slug,'')) LIKE '%finance%' THEN 'business-services'
    WHEN lower(COALESCE(c.slug,'')) LIKE '%education%' OR lower(COALESCE(c.slug,'')) LIKE '%learning%' THEN 'education-resources'
    WHEN lower(COALESCE(c.slug,'')) LIKE '%design%' OR lower(COALESCE(c.slug,'')) LIKE '%creative%' THEN 'design-creativity'
    WHEN lower(COALESCE(c.slug,'')) LIKE '%marketplace%' THEN 'marketplace'
    WHEN lower(COALESCE(c.slug,'')) LIKE '%website%' OR lower(COALESCE(c.slug,'')) LIKE '%platform%' THEN 'websites-platforms'
    WHEN lower(COALESCE(c.slug,'')) LIKE '%ai%' THEN 'ai-technology'
    ELSE 'tools-software'
  END,
  COALESCE(NULLIF(d.short_description,''),d.tagline,d.title),
  NULL,
  COALESCE(
    (SELECT m.asset_url FROM discovery_media m
      WHERE m.owner_type='discovery' AND m.owner_id=d.id
        AND m.media_role IN ('cover','logo') AND m.moderation_status='approved'
      ORDER BY CASE m.media_role WHEN 'cover' THEN 0 ELSE 1 END,m.position LIMIT 1),
    json_extract(d.details_json,'$.cover_image_url')
  ),
  COALESCE(d.language_code,'en'),
  'published',
  NULL,
  COALESCE(d.published_at,CURRENT_TIMESTAMP),
  CURRENT_TIMESTAMP,
  COALESCE(d.tagline,''),
  COALESCE(NULLIF(d.short_description,''),d.tagline,d.title),
  COALESCE(NULLIF(d.description_markdown,''),d.short_description,d.tagline,d.title),
  COALESCE((SELECT json_group_array(t.name_en) FROM discovery_tags dt
    JOIN discover_tags t ON t.id=dt.tag_id WHERE dt.discovery_id=d.id),'[]'),
  COALESCE(NULLIF(d.pricing_model,''),'unknown'),
  COALESCE(json_extract(d.details_json,'$.platforms'),'[]'),
  CASE
    WHEN COALESCE(
      (SELECT m.asset_url FROM discovery_media m
       WHERE m.owner_type='discovery' AND m.owner_id=d.id
         AND m.media_role IN ('cover','logo') AND m.moderation_status='approved'
       ORDER BY m.position LIMIT 1),
      json_extract(d.details_json,'$.cover_image_url')
    ) IS NULL THEN '[]'
    ELSE json_array(COALESCE(
      (SELECT m.asset_url FROM discovery_media m
       WHERE m.owner_type='discovery' AND m.owner_id=d.id
         AND m.media_role IN ('cover','logo') AND m.moderation_status='approved'
       ORDER BY m.position LIMIT 1),
      json_extract(d.details_json,'$.cover_image_url')
    ))
  END,
  (SELECT l.url FROM discovery_links l WHERE l.discovery_id=d.id AND lower(l.link_type) IN ('repository','source_code','github') ORDER BY l.position LIMIT 1),
  (SELECT l.url FROM discovery_links l WHERE l.discovery_id=d.id AND lower(l.link_type) IN ('documentation','docs') ORDER BY l.position LIMIT 1),
  (SELECT l.url FROM discovery_links l WHERE l.discovery_id=d.id AND lower(l.link_type) IN ('social','community') ORDER BY l.position LIMIT 1),
  COALESCE(json_extract(d.details_json,'$.features'),'[]'),
  d.id
FROM discoveries d
JOIN creator_profiles cp ON cp.id=d.creator_id
LEFT JOIN discovery_categories dc ON dc.discovery_id=d.id AND dc.is_primary=1
LEFT JOIN discover_categories c ON c.id=dc.category_id AND c.is_active=1
WHERE d.status='published'
  AND d.visibility='public'
  AND cp.visibility='public'
  AND d.primary_url IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM directory_sites s
    WHERE s.slug=d.slug
       OR s.url_key=CASE
         WHEN d.id='18706bca-8c43-4e2d-9a0e-a5752a07f438'
           THEN 'https://tools.nexaurenstory.com/tools/image-compressor'
         WHEN d.id='774cb173-ecbe-4ee2-90d8-70a776aded26'
           THEN 'https://apkpure.com/image-tools-edit-resize/com.nexauren.imagetools'
         ELSE lower(replace(d.primary_url,'https://www.','https://'))
       END
  );
