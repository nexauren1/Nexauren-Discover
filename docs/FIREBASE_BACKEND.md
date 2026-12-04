# Firebase backend and low-data plan

## Source of truth

Firebase is now the only application data backend for Nexauren Discover.

| Firebase service | Data |
|---|---|
| Authentication | Google and email/password identity |
| Cloud Firestore | Accounts, creator profiles, categories, discoveries, saved discoveries, comments, reviews, reports and settings |
| Cloud Storage | Optional creator draft images and published media; disabled until a Blaze bucket is deliberately enabled |
| Security Rules | Owner, public and administrator access boundaries |

Cloudflare only hosts the compiled Flutter Web application. The Worker has no D1 binding and no longer handles application records.

The old D1 database has been detached from the running Worker, not deleted. No D1 data was read, exported, overwritten or destroyed during this code change. Do not delete the old database until the owner has checked whether it contains anything that needs to be kept.

## Firestore collections

- `discoverUsers/{uid}` — private account profile and preferences.
- `discoverUsers/{uid}/savedDiscoveries/{discoveryId}` — the user's saved items.
- `creatorProfiles/{uid}` — optional public creator profile linked to the same Firebase UID.
- `creatorHandles/{handle}` — unique handle reservation.
- `discoverCategories/{categoryId}` and `discoverTags/{tagId}` — public catalogue taxonomy.
- `discoveries/{discoveryId}` — public approved discoveries and private creator drafts.
- `discoveries/{discoveryId}/comments/{commentId}` — moderated comments.
- `discoveries/{discoveryId}/reviews/{reviewId}` — moderated reviews.
- `discoverySubmissions/{submissionId}` — requests to send a draft to moderation.
- `discoverReports/{reportId}` — user reports.
- `discoverSettings/{settingId}` — public-safe platform settings.

A discovery's public query requires `status == published` and `visibility == public`. Creator drafts use `status == draft` and `visibility == private`. The client is never allowed to publish its own document. Publishing and moderation require an administrator custom claim.

## Initial setup

### 1. Create Firestore

In Firebase Console → Build → Firestore Database, create the database in **production mode**. Choose a location close to the audience and keep that choice consistent; Firestore location cannot be changed after creation.

### 2. Deploy rules and indexes

Install Firebase CLI if it is not already available, sign in, then run:

```bash
firebase login
firebase deploy --only firestore:rules,firestore:indexes --project studio-5739835328-3b0c7
```

Do not use open rules such as `allow read, write: if true`. The included rules keep user documents private, allow creators to manage drafts and reserve publication/moderation for an administrator claim.

### 3. Seed categories and tags once

The initial taxonomy already exists in `web/data/discover/categories.json`. Use the isolated helper:

```bash
npm --prefix scripts install
gcloud auth application-default login
npm --prefix scripts run seed
```

The script writes only `discoverCategories` and `discoverTags` using merge updates. It does not delete collections and does not touch user data. It uses the existing Firebase project ID by default.

Alternatively, set `GOOGLE_APPLICATION_CREDENTIALS` to a local service-account file outside the repository. Never commit that file or put its private key into the Flutter app.

### 4. Administrator access

The Firestore rules and Admin screen look for the Firebase custom claim `admin: true`. Claims must be granted by a trusted Firebase Admin SDK environment to an explicitly approved UID. Do not add an admin button or let the client choose its own role. No admin claim is assigned by the app or by the category seeder.

To grant a claim from a trusted computer after signing in with Google Application Default Credentials:

```bash
npm --prefix scripts install
gcloud auth application-default login
DISCOVER_ADMIN_UID="FIREBASE_UID" \
DISCOVER_ADMIN_CONFIRM_UID="FIREBASE_UID" \
DISCOVER_ADMIN_ACTION=grant \
  npm --prefix scripts run admin
```

To revoke it, use `DISCOVER_ADMIN_ACTION=revoke` with the same explicit UID confirmation. After changing a claim, the administrator must sign out/in again or force a fresh ID token. Keep ADC credentials outside the repository and never upload a service-account JSON file to GitHub.

## Low-data behaviour

The implementation intentionally avoids a live stream for the public catalogue.

- Feed reads use a maximum of 20 documents per page.
- Search reads use a maximum of 40 documents and a stored `search_tokens` array.
- Creator Studio loads at most 100 creator project summaries.
- Saved items are loaded only when the user opens the Saved tab and are capped at 40.
- The feed uses one-shot Firestore reads rather than an always-on listener.
- Public feed cover images are disabled by default; the user can opt in, or open a discovery to load its media.
- Android Firestore persistence is enabled by the Firebase SDK default, allowing cached reads and queued offline writes.
- Web keeps the SDK's default memory-only cache; it does not persist signed-in account records to disk on a shared computer.
- Draft images are capped at 3 MiB and accepted only as JPG, PNG or WebP.
- Use small thumbnails for feed cards. Fetch full media only on the detail page.

Firestore has a documented no-cost quota for the Standard edition, including daily read/write/delete allowances and storage/egress allowances. Activity beyond the no-cost quota can be billed when a billing account is linked. Check current quotas before a public launch.

## Storage billing warning

Cloud Storage for Firebase now requires the Blaze pay-as-you-go plan, even though no-cost usage is still available within applicable Google Cloud quotas. On Spark, Storage requests can fail and an existing bucket can become inaccessible under the current policy.

For a project that must stay on a no-payment setup, keep the image-upload UI disabled. Authentication and Firestore are enough for the current discovery, profile and draft workflow. Enable Storage only after the project owner has consciously configured billing, a budget alert and an upload/download limit.

## Retiring D1 safely

The running Worker no longer has a D1 binding and no longer imports the old D1-backed API files. The D1 database itself was not deleted.

If the old D1 database contains content that must be preserved:
1. Export the D1 database before deleting or changing anything in Cloudflare.
2. Review the exported tables and record counts.
3. Map public approved discoveries into `discoveries`, creator records into `creatorProfiles`, and public categories into `discoverCategories`.
4. Keep account IDs stable only where the original identity is confirmed to be the same Firebase UID. Never invent an identity match based only on display name.
5. Validate sample records and public visibility in Firestore before considering the D1 database disposable.

The current migration does not copy any legacy D1 data because this workspace has no verified D1 export or live database read. The old database is detached, not erased.
