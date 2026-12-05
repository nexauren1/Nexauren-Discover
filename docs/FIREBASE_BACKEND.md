# Nexauren Discover — Firebase Authentication boundary

Firebase is retained for account identity and authentication only.

| Firebase service | Use |
|---|---|
| Firebase Authentication | Google sign-in, email/password sign-in, email verification, password reset and Firebase UID |
| Cloud Firestore | Not used by the production Discover application |
| Cloud Storage | Not used by the current production Discover application |

## Application data

Cloudflare D1 is the production source of truth for all Discover records. The Worker verifies Firebase ID tokens and uses the verified Firebase UID to associate records with an account.

D1 stores the account profile fields required by the platform, creator profiles, categories, discoveries, drafts, saved items, likes, follows, comments, reviews, reports and moderation submissions. The browser never connects directly to D1 and never receives Cloudflare credentials.

## Authentication requirements

- Keep Google and email/password providers enabled in Firebase Authentication.
- Require email verification for creator publishing, saves and community interactions.
- Send the signed-in user's Firebase ID token in the Authorization header to the Worker API.
- The Worker verifies the JWT signature and checks the Firebase project audience, issuer, subject and expiry before accepting it.
- Admin operations additionally require the trusted Firebase custom claim `admin: true`.
- Never store a Firebase service-account private key or Cloudflare API token in the frontend.

## D1 deployment

The GitHub Actions workflow reads the D1 binding already attached to the live Worker and writes its exact binding name, database ID and database name into the generated Wrangler configuration before deploying. It stops rather than guessing if it cannot find a unique Discover D1 binding.

SQL schema changes are versioned in `migrations/` and applied to the remote D1 database before each deployment. Migrations must be additive or explicitly reviewed; they must not drop user data as part of routine deployment.

Firestore rules and previous Firestore seeding scripts remain in the repository as historical migration references. They are not part of the production data path.