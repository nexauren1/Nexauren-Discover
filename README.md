# Nexauren Discover

Nexauren Discover is a platform to discover apps, tools, games, websites, creative work, educational projects, services and other creations from independent creators.

## Application technologies

- Website: semantic HTML, CSS and vanilla JavaScript. No Flutter Web runtime or frontend framework is used.
- Android: Kotlin Activity hosting the responsive Nexauren Discover web experience.
- Backend: Firebase Authentication and Cloud Firestore.
- Hosting: Cloudflare Workers Static Assets.
- Delivery: GitHub Actions deploys the web application. A separate workflow builds the Kotlin Android APK.

The original Flutter/Dart source in lib/ is retained temporarily as a migration reference. It is no longer used by the web deployment or Android build.

## Preserved visual identity

The migration changes implementation technology, not product design. The HTML/CSS interface follows the existing Nexauren Discover visual system: violet, blue and cyan gradients, the N brand mark, hero banner, rounded project cards, category chips, responsive side/bottom navigation, light and dark themes, and data-saver option.

## Firebase

The existing Firebase project remains in use:

- Project ID: studio-5739835328-3b0c7
- Authentication: Email/Password and Google
- Firestore: categories, discoveries, personal accounts, saved discoveries, creator profiles and moderation submissions

GitHub Actions generates site/js/firebase-config.js from repository variables before deployment:

- FIREBASE_API_KEY
- FIREBASE_PROJECT_ID
- FIREBASE_MESSAGING_SENDER_ID
- FIREBASE_WEB_APP_ID
- FIREBASE_AUTH_DOMAIN
- FIREBASE_STORAGE_BUCKET (optional)

These are public Firebase client configuration values. Never include service-account JSON or Cloudflare tokens in the website. The FIREBASE_SERVICE_ACCOUNT_JSON secret is only for trusted administrative deployment jobs.

Keep discover.nexaurenstory.com in Firebase Authentication's authorized domains. Enable Google and Email/Password in Firebase Authentication.

## Cloudflare deployment

GitHub Actions deploys the site/ directory through Wrangler. Cloudflare Workers Builds should remain disabled because GitHub Actions owns deployment.

Required GitHub repository secrets:

- CLOUDFLARE_API_TOKEN
- CLOUDFLARE_ACCOUNT_ID (a repository variable with this name is also accepted)

The Worker retains /api/v1/health. Application data is read directly from Firebase; the retired D1 API is not used.

## Android

The Android project is Kotlin-based. The first Kotlin build hosts the same responsive web interface in Android WebView, providing consistent visual design while native Android functions are migrated. The Android CI artifact currently uses debug signing; configure a private release keystore before store publication.

## Low-data performance

- The website has no Flutter runtime and no frontend framework.
- Firestore public feed requests are paginated to 20 discoveries.
- Cover images are disabled in the feed by default; when enabled, images load lazily.
- JavaScript and CSS are static files served by Cloudflare with short browser caching and edge caching.
- The app uses Firebase modular SDK imports and one-shot reads.
