# Firebase client setup — Nexauren Discover

## Existing project

The Discover Worker currently verifies Firebase ID tokens against project ID:

`nexauren-story-e8327`

Keep this identity project unchanged unless a deliberate account migration is planned. The Worker expects a verified Firebase email for normal Discover account access.

## What is already configured vs. what the Flutter app needs

Enabling Google and Email/Password in Firebase Authentication enables those providers on the Firebase project. The Flutter client must still include and initialize the FlutterFire SDKs, and must contain the Firebase app configuration for each platform.

Repository audit on this branch found:
- Worker-side Firebase ID token verification is present.
- Flutter now includes `firebase_core`, `firebase_auth` and `google_sign_in`.
- Firebase initialization reads platform-specific client options from Dart compile-time defines.
- The repository intentionally does not contain a Firebase service-account key or private credential.
- The Android app ID currently in Gradle is `com.nexauren.nexauren_discover`; register that exact package in the existing Firebase project until a deliberate pre-release package change is made.

Do not create a second Firebase project. Use the existing one and select the existing registered Android/Web apps when configuring FlutterFire.

## Client configuration procedure

The current Flutter implementation uses explicit Dart compile-time definitions rather than a generated `firebase_options.dart`. Keep the existing Firebase project and select its existing Android and Web app registrations.

1. Confirm the Android Firebase app uses the exact current Gradle application ID: `com.nexauren.nexauren_discover`.
2. Confirm there is a Firebase Web app registered for the Discover site.
3. In Firebase Authentication, keep Email/Password and Google enabled.
4. Add `discover.nexaurenstory.com` to Firebase Authentication → Settings → Authorized domains.
5. Configure the following **GitHub repository Actions Variables** (Settings → Secrets and variables → Actions → Variables):
   - `FIREBASE_API_KEY`
   - `FIREBASE_MESSAGING_SENDER_ID`
   - `FIREBASE_WEB_APP_ID`
   - `FIREBASE_ANDROID_APP_ID`
   - `GOOGLE_WEB_CLIENT_ID` (OAuth Web client ID, used by native Android Google sign-in)
   - Optional: `FIREBASE_AUTH_DOMAIN` and `FIREBASE_STORAGE_BUCKET`
6. For local builds, pass the corresponding values with `--dart-define`. The CI workflow already passes the repository variables into the separate Web and Android builds.
7. Add the debug and release signing certificate SHA-1 fingerprints to the Firebase Android app settings for Google sign-in. The final release certificate should be recorded before distributing the APK.

These Firebase client values are used in the client application and are not Firebase Admin credentials. Never put a service-account private key in Flutter or a repository variable.

## Required sign-in behaviour

### Email and password
- Sign up with email/password.
- Send an email-verification message.
- Restrict normal Discover API access until the email is verified (the Worker already enforces verified email).
- Include password reset and sign-out.
- Present Firebase errors in clear language.

### Google
- Web uses Firebase Auth's Google popup.
- Android uses the Google Sign-In plugin and the OAuth Web client ID in `GOOGLE_WEB_CLIENT_ID`.
- For Android, make sure the Firebase app has the correct SHA-1 fingerprints and the Google OAuth client is configured.
- Verify that the returned Firebase ID token has the same project issuer/audience expected by the Worker.
- Test first sign-in and repeat sign-in on Android and Web.

### Link identity to D1
After successful Firebase sign-in, send the Firebase ID token as:

`Authorization: Bearer <Firebase ID token>`

The Worker validates the token and uses its Firebase UID as the stable user identifier in `discover_users`. The client must not directly write user records to D1.

## Personal and creator account distinction

Do not make duplicate Firebase accounts.

- A personal account is a normal verified Discover user.
- A creator is the same user after creating an optional public `creator_profiles` record through `POST /api/v1/discover/me/creator-profile`.
- The user can become a creator later and keep the same saved items, follows, reviews and identity.
- Creator actions are available only when a creator profile exists.
- Admin access is never self-selected by the client. The Worker checks its server-side admin membership and permissions.

## Secrets and privacy

- Never commit Firebase service-account JSON or private keys.
- `firebase_options.dart` contains client configuration, not an Admin SDK private key; review the repository's publication policy before committing it.
- Never put Cloudflare API tokens, D1 credentials or ImageKit private keys in Flutter assets or source.
- Use separate test Firebase users and do not put real user passwords or tokens in issue reports or screenshots.


## Implemented client flow (feature branch)

The current implementation provides:
- Firebase initialization before Flutter renders, with public discovery still available when client config is not supplied.
- Email/password registration and sign-in.
- Email verification and resend/refresh actions.
- Password reset.
- Google sign-in on Web and Android.
- Firebase ID token exchange with the existing Worker `GET /api/v1/discover/me` route. This is what creates/updates the user's row in D1.
- Creator onboarding through the existing `POST /api/v1/discover/me/creator-profile` route.

A regular user and a creator use one Firebase identity. A creator profile is an optional public profile record linked to that user; client-selected administrator roles are never accepted.
