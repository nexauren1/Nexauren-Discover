# Nexauren Discover

Nexauren Discover is a discovery platform for apps, tools, games, websites, creative work, educational projects, services and other creations from independent creators.

## One Flutter codebase for Android and Web

The client is built with **Dart and Flutter**. The same application source powers:

- Android
- Web
- iOS and desktop as later targets

The web build is Flutter Web, not a separate HTML/CSS recreation. The responsive interface uses a mobile bottom navigation and a desktop navigation rail, with the same core screens.

## Run locally

Install the current stable Flutter SDK (Dart 3.13 or newer), then run:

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

## Continuous integration

GitHub Actions runs the Flutter toolchain rather than npm:

1. Installs Flutter stable and Java 17.
2. Runs Dart formatting, static analysis and widget tests.
3. Builds the Android APK and Flutter Web site.
4. Uploads both outputs as workflow artifacts.

Open the repository's **Actions** tab and select the latest `Flutter CI` run to retrieve the Android APK or Web build.

## First-stage features

- Responsive Discover home for mobile and desktop
- Nexauren dark and light themes
- Expanded categories for apps, tools, websites, games, education, design, art, music, videos, books, products and services
- Search over the demonstration catalog, including Portuguese accent-insensitive matching
- Creation detail pages
- Save and unsave creations during the current session
- Initial catalogue featuring Nexauren projects
- Branded Flutter Web metadata, favicon and startup screen

## Implementation status

This is the frontend foundation. The catalogue is still local demonstration data; saved items are held in memory and reset when the app closes. Authentication, Firebase, Cloudflare Worker API endpoints, D1 persistence, public creator accounts, real uploads, comments, ratings, moderation and production publishing are **not connected yet**.

No review scores, download counts or user statistics are fabricated. The detail page marks community feedback as unavailable until real interactions are connected.

## Cloudflare build note

The failed `npm run build` command is not a Flutter command: this repository does not contain a Node `package.json`, and the Cloudflare Workers build image does not include the Flutter SDK. Flutter compilation is therefore handled by GitHub Actions. The generated `build/web` output must be passed to a Wrangler deployment step; the production Worker configuration must be prepared after confirming the exact D1 database binding, so an existing database is not accidentally detached or replaced.

Do not add Firebase service-account private keys, Cloudflare API tokens or other private credentials to this repository. Use environment secrets for them.

## Main structure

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
android/
web/
test/
.github/workflows/flutter-ci.yml
```
