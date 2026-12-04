# Nexauren Discover — implementation roadmap

## Sprint 0 — protect and understand the existing system
- Preserve the existing D1 database and current production Worker.
- Verify Worker/D1 health and inspect the real D1 schema before migrations.
- Verify Firebase project configuration and provider sign-in from the Flutter client.
- Map existing Worker API routes to Flutter screens.
- Separate demonstration catalogue code from the production data repository.
- Keep all changes in a reviewable branch until CI passes.

## Sprint 1 — make public discovery real
- Connect Flutter to `GET /public/categories` and `GET /public/discoveries`.
- Remove the hard-coded demonstration catalogue from the public experience.
- Add pagination, loading, empty, retry and API error states.
- Add category, content type, language and sort filters.
- Use real approved cover media and creator identity.
- Connect discovery detail pages to `GET /public/discoveries/{slug}`.
- Add an honest "no published discoveries yet" state when D1 has no public content.

## Sprint 2 — Firebase account experience
- Add FlutterFire configuration using the existing Firebase project; do not create a new Firebase project.
- Implement email/password sign-up, sign-in, password reset, sign-out and Google sign-in.
- Verify email state and handle Firebase errors accessibly.
- Send Firebase ID tokens to the Worker using the Authorization Bearer header.
- Add a role-choice screen: personal account or creator profile.
- Personal users do not receive a creator profile by default.
- Creator onboarding calls the existing `/me/creator-profile` endpoints.
- Persist profile and preference changes in D1 through the Worker.

## Sprint 3 — creator publishing
- Creator profile editor.
- Draft creation and editing.
- Dynamic form schemas by item type.
- Image upload authorization and ImageKit completion.
- Submit/review status and change requests.
- Creator dashboard and analytics.
- Follow creators, favourites and notifications.

## Sprint 4 — trust, support and administration
- Report content and rights requests.
- Help Centre, FAQ, About, Privacy, Terms and Community Guidelines.
- Moderation queue and review history.
- Admin app with role-based access using existing Worker permissions.
- Audit log, support and account lifecycle processes.

## Sprint 5 — SEO, localization and launch readiness
- Portuguese and English localization first.
- Server-render or pre-render public discovery and creator pages.
- Locale-aware URLs and reciprocal hreflang.
- Canonical URLs, metadata, Open Graph and accurate structured data.
- Dynamic XML sitemap and robots policy.
- Search Console verification and indexing tests.
- Image optimization, cache policy, pagination and Core Web Vitals checks.
- Security, accessibility and legal review.
- Gradually expand to the other eight target languages.

## Acceptance criteria for public beta
- No fictional discoveries are displayed.
- Listings and categories come from D1 through the Worker API.
- Public details are genuinely published and approved.
- Authentication works on web and Android.
- Personal and creator experiences are distinct and enforced by the backend.
- Creator submissions follow the review process.
- Public pages have stable, crawlable URLs.
- Reports, privacy contact and account lifecycle processes are operational.
- Flutter CI passes formatting, analysis, tests, web build, Android build and Worker dry-run.
