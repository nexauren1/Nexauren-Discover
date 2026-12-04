# Nexauren Discover — implementation roadmap

## Completed in the Firebase-first branch
- Removed D1 from the running Cloudflare Worker configuration.
- Reduced the Worker to static Flutter Web hosting and a health endpoint.
- Added Firebase Authentication client initialization and email/Google sign-in flows.
- Added direct Firestore data access for public categories, discovery feed, discovery details, personal account sync and creator onboarding.
- Added Firestore-backed creator draft listing and creation.
- Added Firestore-backed saved discoveries, loaded only when the Saved tab is opened.
- Added Firestore Security Rules and the initial composite indexes.
- Added an idempotent category/tag seed script.
- Added a private Firebase Storage draft-image service with a 3 MiB image cap; actual use remains disabled until Storage billing is deliberately configured.
- Kept the old D1 database untouched and unbound rather than deleting data without a verified export.

## Sprint 1 — verify Firebase setup
- Create the existing project's Cloud Firestore database in production mode.
- Deploy Firestore rules and indexes.
- Seed the eight public categories and their suggested tags.
- Configure Android and Web client app values in GitHub Actions Variables.
- Add the Discover web domain to Firebase Authentication's authorized domains.
- Verify Google sign-in SHA-1 and the OAuth Web client ID.
- Run a real Android/Web smoke test with a test account and verify Firestore rules deny cross-user reads/writes.

## Sprint 2 — complete creator publishing
- Add full draft editing.
- Add categories, tags, external links and item-type-specific form fields.
- Add a creator preview page.
- Add a submission document workflow.
- Build a private moderation queue for administrators.
- Allow only an administrator custom claim to approve/publish a discovery.
- Add media upload UI only after the project owner has accepted Blaze billing and configured budget alerts.

## Sprint 3 — personal/community features
- Add follow/unfollow creator actions in Firestore.
- Add moderated comments and reviews.
- Add reports and rights-request workflows.
- Add preferences and recommendation feedback.
- Add persistent collections beyond the simple saved-items list.
- Keep aggregates and metrics server-managed; never accept client-written ratings or download counts.

## Sprint 4 — trust, support and administration
- Build a separate Discover Admin experience.
- Grant administrator claims only through a trusted Admin SDK workflow.
- Add audit events for moderation decisions and account actions.
- Finalize Help Centre, FAQ, About, Privacy, Terms and Community Guidelines.
- Complete data retention, export and account deletion workflows.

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
- Public categories and discoveries are read from Firestore.
- Only approved public content is visible to anonymous visitors.
- Personal data is private to its Firebase UID.
- Personal and creator experiences share one Firebase identity.
- Creator drafts are saved to Firestore and cannot be published by their owner.
- Administrator moderation is protected by trusted custom claims.
- Android offline cache works and the feed avoids unnecessary network listeners.
- Reports, privacy contact and account lifecycle processes are operational.
- Flutter CI passes formatting, analysis, tests, Web build, Android build and static Worker dry-run.
