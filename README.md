# Nexauren Discover

**Discover useful websites and independent projects.**

Nexauren Discover is an international directory for finding useful websites, online tools, independent applications, services, learning resources and projects worth knowing.

The directory is intentionally simple: visitors can browse without an account, and creators can submit a website for free using a short form. Submissions are reviewed before they become public.

## Product scope

The directory has five public areas:

- **Discover** — homepage, search and recently published projects.
- **Categories** — browse the eight directory categories.
- **Website pages** — an individual, useful page for each approved listing.
- **Submit** — a five-field submission form.
- **About** — purpose, privacy information and submission guidelines.

The submission form asks only for:

1. Website URL
2. Website name
3. Category
4. Description
5. Contact email (private)

The submitter also confirms that the details are accurate and that they are allowed to submit the website. No account, payment, logo, screenshot or image upload is required.

## Architecture

- **Frontend:** semantic HTML, CSS and vanilla JavaScript in `directory-site/`.
- **Runtime:** Cloudflare Worker in `worker/index.js`.
- **Directory API and server-rendered pages:** `worker/directory/api.js`.
- **Submission validation:** `worker/directory/validation.js`.
- **Database:** Cloudflare D1 through the `DB` binding.
- **Hosting:** Cloudflare Workers Static Assets.
- **CI/CD:** GitHub Actions and Wrangler.
- **Authentication:** existing Firebase Authentication is used only for the protected moderation area. Public browsing and submission do not require an account.

The directory data uses three additive tables:

- `directory_categories`
- `directory_submissions`
- `directory_sites`

The previous Discover tables and records are retained. The directory migration does not drop, rename or rewrite legacy tables.

## Submission and review

Public submissions are stored with status `pending`. The submitter's contact email is private and is not returned by public listing APIs or rendered on website pages.

Validation includes HTTPS URL checks, supported categories, field length limits, duplicate website checks, a small per-email submission limit and a hidden honeypot field. Only approved listings are published.

The protected moderation page is available at `/admin`. It uses the existing Firebase sign-in configuration and checks the user's D1 admin membership on the server. Publishing creates a public directory record; rejecting a submission keeps it out of the public directory.

## Images and privacy

- The form does not accept image or file uploads.
- The directory does not upload images to ImageKit or R2.
- A listing may reference an icon hosted by the website itself.
- External image URLs, when supported, are stored as URLs only; the directory does not store image files.
- Contact email addresses are private and used only for submission review and related communication.

The directory does not include public profiles, followers, likes, comments, ratings, reviews, a marketplace or checkout.

## SEO

Public pages are rendered by the Worker with page-specific titles, descriptions, canonical URLs and appropriate JSON-LD structured data. The sitemap is generated from approved public records and includes the main public pages, categories and published website pages.

- `/robots.txt`
- `/sitemap.xml`
- `/category/{slug}`
- `/website/{slug}`

Empty category pages are marked `noindex,follow` until they contain useful public listings. Search-engine indexing is never guaranteed; each search engine decides which pages to crawl and index.

## Visual system

The interface is dark, editorial, lightweight and mobile-first.

| Token | Value |
|---|---|
| Midnight | `#0B1220` |
| Surface | `#121C2E` |
| Violet | `#7965F5` |
| Cyan | `#28BDD1` |
| White | `#F4F7FB` |
| Muted | `#9BAAC0` |

The frontend uses plain CSS and JavaScript with no large UI framework or external image library.

## Development and deployment

The current change is developed on `feat/discover-directory-v1` and is intended to merge into `develop` only after CI passes.

The staging configuration `wrangler.jsonc` targets only:

- Worker: `nexauren-discover`
- Domain: `test.nexaurenstory.com`
- D1 database: `discover-test-db`

Staging sends `noindex,nofollow` so it does not compete with the public domain.

The production configuration `wrangler.production.jsonc`, production Worker, production D1 database and existing records are kept separate. This directory release must not be deployed to production until the staging version has been tested and the production rollout is explicitly planned.

## Validation

The project validation workflow checks:

- Worker and frontend JavaScript syntax.
- Directory submission validation.
- D1 migrations against the existing schema, including preservation of legacy tables.
- Staging configuration isolation.
- Mobile browser navigation and the five-field form.
- Directory API, server-rendered routes, robots.txt and sitemap after staging deployment.
