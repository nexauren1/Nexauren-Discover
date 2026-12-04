# Nexauren Discover

Nexauren Discover is a discovery platform for apps, tools, games, websites, creative work, educational projects and other creations from independent creators.

## One Flutter codebase for the app and the site

The first client is built with **Dart and Flutter**, using Flutter's standalone `material_ui` package. The same source is intended to run on:

- Android
- Web
- iOS and desktop in later releases

The web version is a Flutter Web application, not a separate HTML/CSS clone. Responsive layouts adapt the navigation and content cards to mobile and desktop screens.

## Run locally

Install the Flutter stable SDK, then run:

```bash
flutter pub get
flutter run
```

The repository contains the generated Android and Web platform folders alongside the shared Dart source. To regenerate them, use:

```bash
flutter create . --platforms=android,web --project-name=nexauren_discover --org=com.nexauren --android-language=java
```

The CI pipeline validates the Dart source, tests the interface, builds both targets and uploads downloadable previews from successful runs.

Run the web version:

```bash
flutter run -d chrome
```

Create release builds:

```bash
flutter build apk --release
flutter build web --release
```

## Current first-stage features

- Responsive Discover home
- Nexauren dark and light themes
- Category browsing
- Search across the initial catalog
- Creation detail pages
- Save and unsave creations locally during the current session
- Profile and saved-items entry screens
- Initial featured catalog for Nexauren projects

## Important implementation status

This is the first frontend foundation. The current catalog is local demonstration data; saving is held in memory and resets when the app closes. Authentication, Firebase, Cloudflare Worker APIs, D1 persistence, real creator profiles, uploads, comments, ratings, moderation and production publishing are **not connected yet**.

No review scores, download totals or user statistics are fabricated. The detail page explicitly indicates when community reviews are not available.

## Project structure

```text
lib/
  app.dart
  main.dart
  core/
    data/
    models/
    theme/
  features/
    detail/
    discover/
    shell/
test/
.github/workflows/
```

The next backend stage will connect the Flutter client to the separate Discover API and database after the existing Cloudflare Worker and D1 configuration have been inspected. Existing databases must be backed up and identified before any migration or destructive change.
