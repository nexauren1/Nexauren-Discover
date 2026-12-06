# Discovery language versions and autosave

## Content model

Each discovery keeps one stable record, slug, creator, primary URL, categories, a single cover image, reviews and analytics identity. The original content remains in the normal discovery columns:

- `title`
- `tagline`
- `short_description`
- `description_markdown`
- `language_code`

Additional, creator-written language versions are stored in `details_json.translations`, keyed by the supported locale code. Each version can contain:

- `title`, `tagline`, `short_description`, `description_markdown`
- `seo_title`, `seo_description`, `seo_keywords`
- `social_image_alt`

The site never generates or silently substitutes machine-translated discovery copy. A visitor receives a complete version only when the creator has supplied a title (3+ characters), tagline (5+), short description (20+) and full description (80+). Optional SEO and accessibility fields do not determine whether the language version is complete.

Supported content locales are `pt`, `en`, `es`, `zh-Hans`, `hi`, `ar`, `fr`, `bn`, `id` and `ur`.

## Public URLs and SEO

The original, unprefixed URL stays permanent: `/discovery/{slug}`. It represents the discovery's source language. Other complete versions use `/{locale}/discovery/{slug}`, for example `/es/discovery/{slug}`.

The Worker renders localized title, description, visible introductory content, Open Graph metadata, Twitter metadata, JSON-LD and the HTML language attribute on the server. It emits a canonical URL and `hreflang` alternates for the source version and complete translations. The discovery, uncategorized and category XML sitemaps list these alternates too. Incomplete variants are excluded from alternate links and return a real not-found response when opened as a language-specific URL.

The browser's saved language choice takes precedence; on a first visit, the interface's existing browser-language detection provides the initial preference. When a complete discovery version exists, the browser opens its corresponding language URL automatically. When it does not exist, the original content is shown with a notice naming its actual language. Crawlers are not redirected based on IP address or browser preference.

## Draft recovery and autosave

Every editor input is copied to local storage after changes. For signed-in, email-verified creators, the editor sends a debounced server autosave once a meaningful title has been entered. The first save creates a private draft; subsequent saves update it. A failed network request never deletes the local copy. When the connection returns, the next edit schedules another server sync.

The editor records when a local copy was last saved and when the corresponding version was last acknowledged by the server. If local edits are newer than the server copy, reopening the editor offers an explicit recovery action. Autosave does not submit or publish a discovery. A published discovery keeps its live version until the creator explicitly saves and submits proposed changes for review.

## Editorial checks

Before submission, every added language version must meet the same minimum content requirements. Only complete versions are exposed in public language routes and `hreflang`. The source language remains the fallback when the visitor's selected locale has no complete version.
