# Nexauren Discover

Nexauren Discover is a discovery platform for apps, tools, games, websites, creative work, educational projects, services and other creations from independent creators.

## One Flutter codebase for Android and Web

The client is built with **Dart and Flutter**. The same application source powers Android and the web. The responsive interface uses mobile and desktop layouts with the same core screens.

## Run locally

Install the current stable Flutter SDK, then run:

```bash
flutter pub get
flutter run
```

Run the web version:

```bash
flutter run -d chrome
```

Build release outputs:

```bash
flutter build apk --release
flutter build web --release
```

## Platform architecture

- **Frontend:** Flutter Web, generated into `build/web`.
- **Hosting and API runtime:** Cloudflare Worker named `discover`.
- **Database:** the existing Cloudflare D1 database `nexauren-discover`, attached through the `DB` binding.
- **Backend API:** `worker/discover/api.js`, with Firebase token verification and image upload routes.
- **Creation form data:** versioned JSON schemas in `web/data/discover/`.

The Worker is configured in `wrangler.jsonc` to serve the Flutter build through its `ASSETS` binding and to route API requests to the Discover API. The real-data branch connects the public Flutter feed, categories, detail pages and search to the Worker API. The public sample catalogue has been removed; an empty D1 feed is displayed as an honest empty state rather than replaced with fictional entries.

Useful endpoints:

- `GET /api/v1/health` — Worker and D1 health check.
- `GET /api/v1/discover/health` — Discover API and D1 health check.
- `/api/v1/discover/*` — public discovery, creator, account, review and moderation API routes.

## Database safety

The D1 binding points to the existing database ID configured for this project. **No D1 migrations are run by the build or deployment workflow.** Do not create, reset, replace or migrate this database as part of a frontend deployment.

The backend files were separated from the former combined Nexauren Story repository. The old database schema is not copied or applied by this project; the existing D1 contents remain the source of truth.

## Authentication and media

The API keeps the legacy Firebase project ID as its default so existing Discover identities are not silently switched to another Firebase project. The Worker supports an optional `FIREBASE_PROJECT_ID` variable when a deliberate authentication migration is planned.

Image uploads use ImageKit. They remain unavailable until the Worker is configured with:
- `IMAGEKIT_PRIVATE_KEY` as a Worker secret.
- `IMAGEKIT_PUBLIC_KEY` as a Worker variable.
- `IMAGEKIT_URL_ENDPOINT` as a Worker variable.

No private credentials belong in this repository.

## Continuous integration and Cloudflare deployment

GitHub Actions:

1. Installs Flutter stable and Java 17.
2. Runs Dart formatting, static analysis and Flutter tests.
3. Builds Android APK and Flutter Web.
4. Checks the Worker bundle with Wrangler.
5. Deploys the existing Cloudflare Worker on pushes to `main`, when both deployment credentials are configured.
6. Uploads the APK and web preview artifacts.

To enable automatic deployment, configure these GitHub repository settings:

- **Actions secret:** `CLOUDFLARE_API_TOKEN` — an account-owned token with Workers Editor access scoped to the existing `discover` Worker.
- **Actions variable:** `CLOUDFLARE_ACCOUNT_ID` — the Cloudflare account ID that owns the Worker.

The workflow deliberately skips deployment when these values are absent. Pull requests build and validate the project but never deploy production.

Cloudflare Workers Builds must not try to run `npm run build` for this Flutter repository. Flutter compilation happens in GitHub Actions; Wrangler then deploys `build/web` and the Worker together.

## Current implementation status

Implemented in the real-data branch:
- Responsive Flutter foundation with a bright light theme as default and dark theme available.
- Public categories and discovery feed loaded from the existing Worker API.
- Real discovery cards, API pagination, loading/error/empty states and official cover images.
- Server-side search through the existing public discoveries endpoint.
- Discovery detail requests, approved media gallery, rating summary when real ratings exist, and official HTTPS project links.
- The hard-coded six-item demonstration catalogue has been removed from the public app.
- SEO-ready Portuguese metadata and a prototype noindex safeguard.
- Product architecture, account model, keyword research, ten-language rollout, About/FAQ/legal drafts, Firebase setup guidance, research notes and phased roadmap.
- An in-app About, FAQ and community-guidelines information page is accessible from the Profile area.

Still to be implemented or verified:
- Firebase client SDK configuration and Google/email-password UI. The Worker verifies Firebase ID tokens, but the Flutter project still needs its FlutterFire client configuration and sign-in screens.
- Personal/creator onboarding UI. The intended model uses one Firebase identity with an optional creator profile.
- Persistent favourites and follows; the current save/unsave control is still local UI state.
- Creator publishing UI, ImageKit upload credentials and complete publication flow.
- Comments, reviews, notifications and community features in the client.
- Separate Discover Admin app, using the Worker’s existing server-side admin membership and permissions.
- Full public Privacy Policy and Terms pages. Legal copy is a working draft until operator/contact, age policy, retention and jurisdiction details are confirmed.
- Server-rendered or pre-rendered discovery and creator pages, hreflang, dynamic sitemap and route-specific metadata. These are required before removing noindex.
- CI validation and live API/D1 verification before merging or deploying this branch.

The existing D1 database has not been reset or migrated. No secrets or private credentials were added. Saved items remain in memory until the authenticated persistence flow is built. No review scores, downloads or user statistics are fabricated.

## Main structure

```text
worker/
  index.js
  discover/
    api.js
    auth.js
    uploads.js
wrangler.jsonc
lib/
  app.dart
  main.dart
  core/
  features/
web/
  data/discover/
    categories.json
    form-schemas.json
    media-policy.json
.github/workflows/flutter-ci.yml
```
