# Nexauren Discover

Nexauren Discover is a discovery platform for apps, tools, games, websites, creative work, educational projects, services and other creations from independent creators.

## One Flutter codebase

The application is built with **Dart and Flutter** for Android and Web. The interface uses a bright violet, blue and cyan identity, with a dark theme available as an option.

## Backend architecture

Firebase is the application backend:

- **Firebase Authentication** handles email/password and Google identity.
- **Cloud Firestore** stores users, creator profiles, categories, discoveries, saved items and community data.
- **Cloud Storage for Firebase** is the planned home for creator images and media. Uploads are optional and remain disabled until the project has a suitable Storage bucket and billing setup.
- **Firestore Security Rules** enforce public, owner and administrator access.
- **Cloudflare Worker** serves the compiled Flutter Web assets and a simple health endpoint. It has no database binding and does not process application records.

The old D1 binding and D1 API have been removed from the running Worker. The existing D1 database itself has not been deleted or reset; any old records remain untouched until a deliberate export/import is verified.

## Low-data behaviour

- Public results are fetched as small pages (normally 20 documents, with a maximum of 40 for search).
- Feed and details use one-shot reads instead of permanent real-time listeners.
- Cover downloads are disabled in the feed by default; open a project to load its media, or enable covers manually.
- Android uses Firestore's local offline cache and syncs queued changes when connectivity returns.
- Web keeps the default in-memory cache, avoiding persistence of account data on shared computers.
- Future Firebase Storage uploads are capped at 3 MB per image and accept JPG, PNG or WebP; the upload service is dormant until a Blaze bucket is deliberately enabled.
- Search tokens are stored with a discovery so queries do not need to download the full catalogue.

## Configure the existing Firebase project

The project ID is already set to `studio-5739835328-3b0c7`. Do not create a second Firebase project.

1. Register the Android application ID `com.nexauren.nexauren_discover` and a Web app in the existing Firebase project.
2. Enable Google and Email/Password in Firebase Authentication.
3. Create the Cloud Firestore database in **production mode**.
4. Deploy the rules and indexes from this repository:
   `firebase deploy --only firestore:rules,firestore:indexes --project studio-5739835328-3b0c7`
5. Seed the public category and tag records once using `scripts/seed-firestore.mjs` (see `docs/FIREBASE_BACKEND.md`).
6. Add the Firebase app values as GitHub Actions repository variables. Never commit service-account credentials.

The application expects these public client values:

- `FIREBASE_API_KEY`
- `FIREBASE_MESSAGING_SENDER_ID`
- `FIREBASE_ANDROID_APP_ID`
- `FIREBASE_WEB_APP_ID`
- `GOOGLE_WEB_CLIENT_ID` (OAuth Web client ID for Android Google sign-in)
- Optional: `FIREBASE_AUTH_DOMAIN` and `FIREBASE_STORAGE_BUCKET`

The website domain `discover.nexaurenstory.com` must be added to Firebase Authentication's authorized domains. Android Google sign-in also needs the debug/release signing SHA-1 fingerprints in the Firebase app settings.

See [Firebase client setup](docs/FIREBASE_CLIENT_SETUP.md) and [Firebase backend guide](docs/FIREBASE_BACKEND.md).

## Run and build

Install the stable Flutter SDK, then run:

```bash
flutter pub get
flutter run
```

Build release outputs:

```bash
flutter build apk --release
flutter build web --release
```

For builds with Firebase enabled, pass the same `--dart-define` values used by GitHub Actions. The repository workflow already reads these values from Actions Variables.

## Cloudflare deployment

Wrangler serves `build/web` as a Flutter single-page application. The D1 binding has been removed from `wrangler.jsonc`.

GitHub Actions validates Flutter, tests, the Web build and the static Worker bundle. Production deployment occurs only on pushes to `main`, never from a pull request. Configure `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` if automatic static-site deployment is required.

## Data and billing notes

Cloud Firestore has a no-cost daily quota, but usage above the applicable allowance can be billed on a linked Blaze project. Keep page sizes and image payloads small and configure budget alerts before enabling paid services.

**Cloud Storage for Firebase requires the Blaze pay-as-you-go plan** under Google's current policy. The code includes a private image-upload service, but do not enable or use it until billing is deliberately configured and a budget alert is in place. Storage is not needed for the core Firestore/Auth experience.

## Current implementation

- Public discovery feed, search, categories and detail pages using Firestore.
- Firebase email/password and Google authentication.
- Personal account sync in Firestore.
- Optional creator profile linked to the same Firebase UID.
- Creator Studio reads real Firestore drafts, creates them, and opens a full draft editor.
- Creators can submit drafts for moderation; submissions lock editing until review is complete.
- Discover Admin displays a 20-item moderation queue only for accounts with the trusted `admin: true` Firebase custom claim.
- Admins can approve a project for public visibility or request changes with a message.
- Saved discoveries persist per user in Firestore.
- Firestore rules and indexes enforce public content, owner data and administrator operations.
- The public feed has a data-saver switch and starts with cover downloads disabled.
- About, FAQ, community guidelines and product/SEO planning.

Still to complete before a public launch: item-type-specific creator forms and preview, a separate Discover Admin application, community comment/review UI, public SEO pre-rendering/sitemap/hreflang, final legal review and an export/import decision for any legacy D1 data. The app does not claim that draft creation is the same as publication.
