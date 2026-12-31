-- Preserve the two already-published Discover products in the new public directory.
-- Source records and media remain untouched in the legacy tables.
-- Re-running this migration is safe because directory_sites.slug and url_key are unique.

WITH legacy_products AS (
  SELECT
    d.id,
    d.slug,
    d.title,
    d.tagline,
    d.short_description,
    d.primary_url,
    COALESCE(d.published_at, CURRENT_TIMESTAMP) AS published_at,
    COALESCE(d.updated_at, d.published_at, CURRENT_TIMESTAMP) AS updated_at,
    COALESCE(
      json_extract(d.details_json, '$.cover_image_url'),
      (
        SELECT m.asset_url
        FROM discovery_media m
        WHERE m.owner_type = 'discovery'
          AND m.owner_id = d.id
          AND m.media_role = 'cover'
          AND m.moderation_status = 'approved'
        ORDER BY m.position
        LIMIT 1
      )
    ) AS cover_image
  FROM discoveries d
  WHERE d.status = 'published'
    AND d.visibility = 'public'
    AND d.slug IN (
      'free-image-compressor',
      'image-tools-for-android-edit-resize-and-convert--774cb173'
    )
)
INSERT OR IGNORE INTO directory_sites (
  id, slug, website_url, url_key, website_name, category_slug, description,
  tagline, short_description, long_description, tags_json, pricing_model,
  platforms_json, favicon_url, image_url, gallery_json, language_code,
  status, published_at, updated_at, features_json
)
SELECT
  'legacy-' || id,
  CASE
    WHEN slug = 'free-image-compressor' THEN 'free-image-compressor'
    ELSE 'image-tools-android'
  END,
  primary_url,
  lower(rtrim(replace(primary_url, 'https://www.', 'https://'), '/')),
  title,
  CASE
    WHEN slug = 'free-image-compressor' THEN 'tools-software'
    ELSE 'apps-games'
  END,
  short_description,
  tagline,
  short_description,
  CASE
    WHEN slug = 'free-image-compressor' THEN
      'Compress images online for free. Reduce JPG, PNG and other image file sizes quickly. The tool helps make images easier to upload, share and store, directly in your browser without requiring installation.'
    ELSE
      'Image Tools is an Android app for editing, resizing, compressing and converting images. It includes cropping, resizing, rotation, colour adjustments, filters, text and watermark overlays; compression and conversion between JPEG, PNG and WebP; PDF and Base64 conversion; collages, colour palettes and practical image effects. Image processing is performed directly on the device.'
  END,
  CASE
    WHEN slug = 'free-image-compressor' THEN '["image compressor","image optimization","online tool"]'
    ELSE '["Android app","image editor","photo editing","image converter"]'
  END,
  CASE WHEN slug = 'free-image-compressor' THEN 'free' ELSE 'unknown' END,
  CASE WHEN slug = 'free-image-compressor' THEN '["Web"]' ELSE '["Android"]' END,
  NULL,
  cover_image,
  CASE WHEN cover_image IS NULL THEN '[]' ELSE json_array(cover_image) END,
  'en',
  'published',
  published_at,
  updated_at,
  CASE
    WHEN slug = 'free-image-compressor' THEN
      '["Compress JPG and PNG images","Reduce file sizes for easier uploads and sharing","Use the online tool without installing software"]'
    ELSE
      '["Edit, crop and resize images","Compress and convert JPEG, PNG and WebP files","Add text, watermarks and visual effects","Create collages and colour palettes","Process images directly on the Android device"]'
  END
FROM legacy_products;
