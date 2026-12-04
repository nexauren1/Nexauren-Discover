# Nexauren Discover — product architecture

## Runtime
- Web frontend: HTML, CSS and vanilla JavaScript in site/.
- Android application: Kotlin WebView host in android/.
- Authentication and data: Firebase Authentication and Cloud Firestore.
- Static hosting: Cloudflare Worker Assets.
- Delivery: GitHub Actions deploys the web application and Android artifact in separate workflows.

## Visual system
The technology migration must not be treated as a redesign. Preserve the existing violet/blue/cyan identity, N mark, hero banner, cards, category chips, responsive navigation, light/dark themes, and data-saving behaviour.

## Firestore collections
- discoverCategories
- discoveries
- discoverUsers/{uid}
- discoverUsers/{uid}/savedDiscoveries
- creatorProfiles/{uid}
- creatorHandles/{handle}
- discoverySubmissions

The Firebase client remains subject to the existing Firestore Security Rules. Never ship Admin credentials or Cloudflare secrets to the browser.

## Migration boundary
Flutter/Dart source remains in lib/ as a temporary reference. Neither production web deployment nor the Kotlin Android Gradle build depends on Flutter.
