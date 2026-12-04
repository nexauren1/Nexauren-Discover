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

1. **Crawlable HTML:** the current Flutter Web build is an app shell. Build server-rendered or pre-rendered HTML for each public discovery and creator route. The initial HTML response should contain its own title, description, canonical, visible heading and meaningful text.
2. **Stable URLs:** use readable paths, for example:
   - `/pt/`
   - `/en/`
   - `/pt/explore/apps/`
   - `/pt/discovery/{slug}/`
   - `/pt/creator/{handle}/`
3. **Language alternates:** use reciprocal `hreflang` annotations for real translated equivalents, including an `x-default` where appropriate. Use language tags such as `pt`, `en`, `es`, `zh-Hans`, `hi`, `ar`, `fr`, `bn`, `id` and `ur`.
4. **Canonical URLs:** every translated page has a self-referencing canonical URL. Do not canonicalize all languages to Portuguese or English.
5. **Sitemaps:** generate sitemap XML from approved, published discoveries and public creator pages; include last-modified dates when they are true. Include only indexable canonical URLs and valid language alternates.
6. **Robots:** block private dashboards, account routes, drafts, administration and internal API endpoints from indexing. Do not use robots.txt as a substitute for access control.
7. **Metadata:** unique title, meta description, Open Graph title/description/image and Twitter card for each public page.
8. **Structured data:** use only types that accurately describe the page (for example, WebSite, Organization, SoftwareApplication, Product, VideoObject or Book where appropriate). Never fabricate aggregate ratings, reviews, prices or availability.
9. **404 and removal:** unknown slugs return a real 404. Removed content must leave public listings and sitemap; use an appropriate 404 or 410 response.
10. **Performance and mobile usability:** compressed images, responsive images, lazy loading below the fold, sensible caching, pagination and minimal third-party scripts.
11. **Measurement:** verify ownership in Google Search Console, submit sitemap, inspect representative URLs and monitor indexing, Core Web Vitals and search queries.

### Important current limitation

The present client is Flutter Web and its `web/index.html` is a single app shell. Google can render JavaScript, but rendering is a separate processing stage and not all crawlers execute JavaScript. Dynamic rendering is not the preferred long-term workaround. Public discovery and creator routes therefore need pre-rendered or server-rendered HTML before the site can rely on scalable SEO.

## Internationalization implementation

- Store UI strings in localization resource files; do not scatter Portuguese/English literals through widgets.
- Store the user's preferred locale in the account preferences and allow manual switching.
- Use browser/device language only as a first suggestion; never force redirects based only on IP.
- Keep original user-generated content in its original language.
- Only expose a translated discovery as an alternate indexable page once a real translation exists and has been reviewed.
- Use locale-aware dates, number formats and currency displays.
- Test Arabic and Urdu right-to-left layouts, Chinese fonts and long German/French strings.
- Localize titles, descriptions, FAQs, legal pages, emails, error messages and validation—not only navigation labels.
