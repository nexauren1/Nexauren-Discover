# Firebase client setup — Nexauren Discover

## Existing project

Use the existing Firebase project:

`studio-5739835328-3b0c7`

Do not create a second identity project. Firebase Authentication remains the source of identity for personal and creator accounts.

## Firebase console checklist

1. Open the existing Firebase project.
2. In **Authentication → Sign-in method**, keep **Email/Password** and **Google** enabled.
3. In **Authentication → Settings → Authorized domains**, add both `discover.nexaurenstory.com` and `test.nexaurenstory.com`.
4. Register an Android app with package ID `com.nexauren.nexauren_discover`.
5. Register a Web app for the Discover website.
6. Record the public API key, sender ID, Android app ID and Web app ID for build configuration.
7. For Android Google sign-in, add the debug and release SHA-1 fingerprints to the Android app settings and use the OAuth **Web client ID** in the build variable `GOOGLE_WEB_CLIENT_ID`.

## Configure GitHub Actions

Open **GitHub → Settings → Secrets and variables → Actions → Variables** and add:

| Variable | Source |
|---|---|
| `FIREBASE_API_KEY` | Firebase Web/Android app config |
| `FIREBASE_MESSAGING_SENDER_ID` | Firebase app config |
| `FIREBASE_ANDROID_APP_ID` | Existing Android Firebase app |
| `FIREBASE_WEB_APP_ID` | Existing Web Firebase app |
| `GOOGLE_WEB_CLIENT_ID` | Google OAuth Web client |
| `FIREBASE_AUTH_DOMAIN` | Optional; usually `studio-5739835328-3b0c7.firebaseapp.com` |
| `FIREBASE_STORAGE_BUCKET` | Optional until Firebase Storage is enabled |

These are Firebase client configuration values, not Admin credentials.

### Cloudflare staging Worker

For `test.nexaurenstory.com`, keep the six Web app values under **Workers & Pages → nexauren-discover → Settings → Variables and secrets** (the Worker runtime section at the top). The same public values are mirrored in the `vars` section of `wrangler.jsonc` on branch `develop`, so deployments keep the dashboard and repository configuration synchronized.

The Worker generates `/js/firebase-config.js` and injects the same values into `/firebase-messaging-sw.js` at request time. Therefore, **do not duplicate Firebase values under Builds → Build variables and secrets**. The staging build does not need Firebase Build variables. ImageKit private credentials remain Worker runtime secrets and must never be copied into `vars`.

Set the Cloudflare **Deploy command** for the staging Worker to:

```bash
bash scripts/deploy-staging.sh
```

That guarded script checks the exact staging Worker and D1 IDs, applies the versioned migrations only to `discover-test-db`, deploys `nexauren-discover`, and runs live API/Firebase smoke checks against `test.nexaurenstory.com`. Do not use this command on the production Worker or branch.

Never add a Firebase service-account JSON, Cloudflare token or private key to public client variables or the repository.

### Firestore status in the current web release

The current Discover web/API backend uses Firebase Authentication for identity and Cloudflare D1 for account, creator, discovery, moderation, analytics and admin data. The production `.github/workflows/deploy.yml` workflow validates Firebase client configuration, synchronizes the existing production D1 binding and deploys the Cloudflare Worker. It does **not** run `firebase deploy`, deploy Firestore rules/indexes, or seed Firestore category documents.

The repository contains Firestore rules and indexes for a separate Firebase data model, but do not assume those files are active in the current D1-backed web API. A dedicated service-account deployment should only be added after the product explicitly chooses a defined Firestore data path and that path has its own access-control tests.

The web client uses Firebase public configuration values and Firebase Authentication; the Worker runtime also needs the corresponding Firebase variables. The Worker validates Firebase ID tokens and applies D1-backed user and admin membership checks. Never add a Firebase service-account JSON, Cloudflare token or private key to public client variables or the repository.

For local builds, pass the same values using `--dart-define`, for example:

```bash
flutter build apk --release \
  --dart-define=FIREBASE_API_KEY=... \
  --dart-define=FIREBASE_MESSAGING_SENDER_ID=... \
  --dart-define=FIREBASE_ANDROID_APP_ID=... \
  --dart-define=GOOGLE_WEB_CLIENT_ID=...

flutter build web --release \
  --dart-define=FIREBASE_API_KEY=... \
  --dart-define=FIREBASE_MESSAGING_SENDER_ID=... \
  --dart-define=FIREBASE_WEB_APP_ID=... \
  --dart-define=FIREBASE_AUTH_DOMAIN=...
```

## Firestore

Create the Firestore database in production mode, then deploy this repository's rules and indexes:

```bash
firebase deploy --only firestore:rules,firestore:indexes --project studio-5739835328-3b0c7
```

The data model and category seed task are documented in [FIREBASE_BACKEND.md](FIREBASE_BACKEND.md).

## Account model

- Email/password and Google both use Firebase Authentication.
- Email/password accounts must verify the email address before using protected Discover features.
- The Firebase UID is the stable user ID in Firestore.
- A personal user can optionally create a `creatorProfiles/{uid}` document.
- A creator profile is not a second Firebase account or second login.
- Administrator access is based on the server-managed Firebase custom claim `admin: true`. The Flutter app never lets a user self-assign administrator access.

## Cloud Storage warning

Firebase Storage is included as an optional media service for private creator draft uploads. Google's current requirements make Cloud Storage for Firebase a Blaze-plan service. Do not provision or use a Storage bucket until the project owner has deliberately linked billing and configured budget alerts. The core Authentication + Firestore version does not require Storage.

## Privacy and credentials

- Never commit Firebase service-account JSON or private keys.
- Do not store passwords, ID tokens or private account data in public discovery documents.
- Keep user account documents private to their owner.
- Public discovery documents must contain only information intentionally published by the creator and approved by moderation.
- A creator cannot publish directly by changing a draft's status. Firestore rules reserve publishing/moderation writes for an administrator claim.
