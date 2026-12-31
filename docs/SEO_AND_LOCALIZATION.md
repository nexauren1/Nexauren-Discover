# Nexauren Discover — SEO and localization strategy

## Language rollout

The first ten language targets use broad total-speaker reach as one input, not as a guarantee of traffic or conversion:

| Language | Locale | SEO rollout |
|---|---|---|
| English | `en` | First wave; international software and creator discovery |
| Portuguese | `pt` | First wave; Mozambique, Portugal, Brazil and Portuguese-speaking markets |
| Spanish | `es` | Second wave |
| Mandarin Chinese (Simplified) | `zh-Hans` | Second wave |
| Hindi | `hi` | Second wave |
| Modern Standard Arabic | `ar` | Second wave; right-to-left layout required |
| French | `fr` | Second wave; Europe and Francophone Africa |
| Bengali | `bn` | Later rollout after translation QA |
| Indonesian | `id` | Later rollout |
| Urdu | `ur` | Later rollout; right-to-left layout required |

The language set is based on broad global speaker reach (including second-language speakers), using a 2026 summary of Ethnologue data as a reference. It is not a fixed ranking of commercial opportunity. Actual rollout order should also consider translation quality, user demand, creator supply and search demand. German and Japanese are sensible candidates for a later expansion because of their digital-product ecosystems.

### Recommended release sequence

- Release 1: Portuguese and English, professionally reviewed.
- Release 2: Spanish, French and Arabic, including RTL review for Arabic.
- Release 3: Simplified Chinese, Hindi, Indonesian, Bengali and Urdu after native-language review.

Do not publish ten low-quality machine translations just to claim ten-language support. It is better to launch two complete languages and add the rest with quality assurance.

## Search-intent clusters

These are seed phrases for research and page copy, not measured search-volume claims. Validate them with Google Search Console and a keyword research tool after real pages and impressions exist.

| Locale | Core seed phrases |
|---|---|
| English | discover apps; best online tools; new websites; indie games; digital projects; creative projects; productivity apps; free software; tools for creators; discover creators |
| Portuguese | descobrir aplicações; ferramentas online; sites úteis; projetos digitais; jogos independentes; aplicações de produtividade; ferramentas gratuitas; criadores digitais; projetos de tecnologia; produtos digitais |
| Spanish | descubrir aplicaciones; herramientas online; sitios web útiles; proyectos digitales; juegos independientes; apps de productividad; herramientas gratuitas; creadores digitales; proyectos tecnológicos |
| Simplified Chinese | 发现应用; 在线工具; 实用网站; 数字项目; 独立游戏; 生产力应用; 创意作品; 创作者 |
| Hindi | ऐप खोजें; ऑनलाइन टूल; उपयोगी वेबसाइट; डिजिटल प्रोजेक्ट; इंडी गेम; उत्पादकता ऐप; मुफ्त सॉफ्टवेयर; क्रिएटर |
| Arabic | اكتشف التطبيقات; أدوات عبر الإنترنت; مواقع مفيدة; مشاريع رقمية; ألعاب مستقلة; تطبيقات الإنتاجية; أدوات مجانية; المبدعون |
| French | découvrir des applications; outils en ligne; sites utiles; projets numériques; jeux indépendants; applications de productivité; logiciels gratuits; créateurs |
| Bengali | অ্যাপ খুঁজুন; অনলাইন টুল; দরকারি ওয়েবসাইট; ডিজিটাল প্রকল্প; স্বাধীন গেম; উৎপাদনশীলতার অ্যাপ; বিনামূল্যের সফটওয়্যার |
| Indonesian | temukan aplikasi; alat online; situs web berguna; proyek digital; game indie; aplikasi produktivitas; software gratis; kreator |
| Urdu | ایپس دریافت کریں; آن لائن ٹولز; مفید ویب سائٹس; ڈیجیٹل منصوبے; آزاد گیمز; پیداواری ایپس; مفت سافٹ ویئر; تخلیق کار |

### Page-level keyword mapping

- Home: discover apps, websites, tools and creative projects.
- Category page: category + discovery intent (for example, online tools, Android apps, indie games).
- Discovery page: exact creation name + item type + purpose + platform + language.
- Creator page: creator name/handle + creator profile + expertise.
- Search results: useful to users, but generally noindex unless there is a stable, curated result page with unique value.
- About/help/legal pages: brand, product purpose and trust-related queries—not broad keyword stuffing.

### Example page titles and descriptions

These are starting templates, not claims of search volume. Use the language of the page and the actual content available.

| Page | Portuguese title | Portuguese description |
|---|---|---|
| Home | Descobrir aplicações, ferramentas e projetos digitais | Nexauren Discover | Explore aplicações, ferramentas online, websites, jogos e criações digitais. Encontre novos projetos e os seus criadores. |
| Software category | Aplicações e software para descobrir | Nexauren Discover | Explore aplicações e software por plataforma, idioma, preço e finalidade. |
| Online tools category | Ferramentas online úteis para o teu dia a dia | Nexauren Discover | Descubra ferramentas online para estudar, trabalhar, criar e resolver tarefas. |
| Creator profile | Projetos de {creator name} | Nexauren Discover | Conheça {creator name}, veja os seus projetos publicados e descubra as suas criações. |
| Discovery page | {discovery title}: {clear purpose} | Nexauren Discover | {Unique factual summary of what it does, its audience and supported platforms.} |

Do not use the same description on every category or discovery. A detail page should explain that specific creation in plain language.

### Search-writing rules

- Use clear terms people actually use in page titles, headings, descriptive copy, links and image alt text.
- Google explicitly ignores the `meta name="keywords"` tag. Do not add it.
- Give every public page a unique, concise title and a genuinely page-specific description.
- Keep content useful and specific; avoid keyword stuffing, thin automatically generated text and titles that promise features not actually present.

### Discovery listing content that supports SEO

Require the creator form to collect:
- Clear name/title and short tagline.
- A unique, factual short description.
- A useful long description: purpose, audience, main features and limitations.
- Correct item type, primary category and up to a few relevant secondary categories.
- Specific tags (not repeated synonyms).
- Platform/device availability.
- Original content language and country/market when relevant.
- Pricing model and currency when applicable.
- An official destination URL.
- Accurate image alt text.
- Optional SEO title and description, with sensible length guidance.

Do not let creators add hidden keyword lists, repeated city names or unsupported superlatives. Search quality is more valuable than keyword density.

## Technical SEO requirements

1. **Crawlable HTML:** the Worker now serves an initial HTML page with a unique title, description, canonical URL, Open Graph/Twitter metadata and useful visible content for public discovery, creator and category routes. The interactive JavaScript app hydrates that page afterwards. Static information and legal routes also receive distinct English metadata and a pre-rendered introduction.
2. **Stable URLs in the current release:**
   - `/` — Discover home.
   - `/categories` and `/category/{slug}` — category index and category pages.
   - `/discovery/{slug}` — permanent public discovery page.
   - `/creator/{handle}` — public creator profile.
   - `/info`, `/privacy`, `/terms`, `/community-guidelines`, `/copyright` — information and policy pages.
   Complete, reviewed discovery translations have their own URLs in the form `/{locale}/discovery/{slug}` (for example `/pt/discovery/example`); the source-language version stays at `/discovery/{slug}`. Only complete translations are emitted as reciprocal `hreflang` links and sitemap URL entries. A language-selector preference by itself does not create a translated URL.
3. **Language alternates:** the Worker emits reciprocal `hreflang` links for the source URL and each complete translated discovery URL. A translation is considered complete only when title, tagline, short description and long description meet the server-side completeness checks. Incomplete translations are not added to canonical metadata or sitemap alternates.
4. **Canonical URLs:** every public detail, creator and category route returns its own canonical URL. The home, information and policy routes also use self-referencing canonicals.
5. **Sitemaps:** submit only `https://discover.nexaurenstory.com/sitemap.xml` in the verified Search Console property. The index dynamically includes `/sitemap-static.xml`, `/sitemap-categories.xml`, paginated `/sitemap-creators-{page}.xml` files and paginated global `/sitemap-discoveries-{page}.xml` files. Global discovery sitemaps include every published, public discovery regardless of category, so uncategorized discoveries are included and multi-category items are not duplicated across category child files. Creator files allow up to 45,000 URLs. Discovery files are limited to 4,500 source records per page to leave room for up to 10 complete language-alternate URLs per discovery while staying below the 50,000-URL sitemap protocol limit.
6. **Robots:** `/robots.txt` references the sitemap index and blocks API endpoints. The Creator Studio and admin shell routes return `noindex`; do not use robots.txt as a substitute for access control.
7. **Metadata:** page-specific English titles/descriptions and social metadata are generated for discovery, creator, category and public information pages. Do not reuse the home description across all pages.
8. **Structured data:** discovery pages use a type that matches the item where possible; creator pages use `ProfilePage`/Person; category pages use `CollectionPage`/ItemList. Never fabricate aggregate ratings, reviews, prices or availability.
9. **404 and removal:** unknown discovery, creator and category slugs return a real 404. Permanently deleted discoveries are removed from D1 and therefore from public feeds and generated sitemaps.
10. **Performance and mobile usability:** discovery images are compressed client-side to WebP before upload, gallery counts are enforced on the server, images load lazily below the fold, and the public feed remains paginated.
11. **Measurement:** verify ownership in Google Search Console, submit the sitemap index, inspect representative discovery/category/creator URLs and monitor indexing, Core Web Vitals and search queries.

### Current SEO limitations and next steps

- The interactive UI still hydrates from a shared application shell; legal pages currently pre-render an English introduction while their full legal content is supplied by the client.
- Language-prefixed public URLs and reciprocal `hreflang` have not been implemented yet. Keep the current self-canonical URLs until a real translation route exists.
- The sitemap index and child sitemap contents are generated dynamically from the live D1 database. New active categories automatically receive category sitemap entries once they have public discoveries; empty categories do not create empty sitemap files. Creator and discovery child files are paginated below the protocol's 50,000-URL limit. The exact number of child files changes as public content grows.
- A sitemap is a discovery hint, not a guarantee of indexing. Search Console should be used to inspect actual crawls and indexing outcomes.

## Internationalization implementation

- Store UI strings in localization resource files; do not scatter Portuguese/English literals through widgets.
- Store the user's preferred locale in the account preferences and allow manual switching.
- Use browser/device language only as a first suggestion; never force redirects based only on IP.
- Keep original user-generated content in its original language.
- Only expose a translated discovery as an alternate indexable page once a real translation exists and has been reviewed.
- Use locale-aware dates, number formats and currency displays.
- Test Arabic and Urdu right-to-left layouts, Chinese fonts and long German/French strings.
- Localize titles, descriptions, FAQs, legal pages, emails, error messages and validation—not only navigation labels.


## Applied December 2026

The current implementation keeps the primary SEO language English while allowing the interface to follow the browser's preferred locale. A manually chosen language takes priority over browser detection; older automatically stored locale values do not override a new browser's language preference.

The Worker pre-renders the English homepage with links to published categories, discoveries and public creators. Public cards and category tiles also use real HTML anchors, enhanced by the single-page application for in-app navigation. The client keeps server-rendered content visible while the first public request resolves, instead of replacing it with a loading shell.

The Creator Studio now builds a discovery URL from the actual discovery slug and provides a separate public creator-profile URL. Sitemap entries are limited to creators and categories that have public published content; empty public profiles and empty categories are marked noindex. Private account areas remain noindex.

The staging workflow checks robots.txt, the sitemap index, the homepage pre-render, the public categories and information pages, and several mobile views. These fixes make the pages more crawlable and their canonical signals more consistent, but they cannot guarantee Google will index them. After production release, submit the sitemap in Google Search Console and use URL Inspection to confirm the canonical, crawl status and rendered page.


### Google Search Console submission checklist

1. Verify ownership of the production URL-prefix property `https://discover.nexaurenstory.com/`.
2. Open **Indexing → Sitemaps** and submit only `https://discover.nexaurenstory.com/sitemap.xml`.
3. Confirm the sitemap index reports **Success**, then inspect one published discovery URL and one category URL using **URL Inspection**.
4. After a discovery is approved and published, inspect its URL and confirm it appears in a child sitemap referenced by the index. No manual sitemap edit is needed.
5. Review indexing and crawl reports over time. A sitemap is a discovery hint, not a guarantee of indexing.
