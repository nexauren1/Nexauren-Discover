# Nexauren Discover

Nexauren Discover is a discovery and creator platform for apps, tools, games, websites, educational resources, creative work, services, brands and other public discoveries. It is not an online store and does not provide a checkout or payment flow.

## Application architecture

- **Frontend:** semantic HTML, CSS and vanilla JavaScript in \`site/\`.
- **Authentication:** Firebase Authentication (Google and Email/Password).
- **Application API:** Cloudflare Worker in \`worker/\`.
- **Primary application database:** Cloudflare D1. The Worker owns public discovery, creator profiles, moderation, categories, follows, saves, comments, ratings, notifications, audit records and platform metrics.
- **Media:** ImageKit. Browsers receive short-lived signed upload credentials from the Worker. The ImageKit private key stays in the Worker environment and is never shipped to the browser.
- **Hosting and delivery:** Cloudflare Workers Static Assets; GitHub Actions deploys the website and Worker through Wrangler.
- **Android:** the Android project currently hosts the responsive Discover experience in a Kotlin WebView. The current web dashboard is shared across phone and desktop; dedicated native Creator and Discover apps can be built as separate Android clients later.

Firebase Authentication is the identity provider. D1 is the primary source for Discover application data. Do not move production application records to a new database or create a replacement D1 database without an explicit migration plan.

## Product areas

### Discover members
- Public discovery feed, categories, search and creator profiles.
- Saved discoveries, likes, creator follows, comments and ratings.
- A personal account area with saved/following and community activity summaries.

### Creators
- A public creator profile linked to the same Firebase account as the personal account.
- Creator Studio for discovery drafts, image uploads, submission status and published work.
- ImageKit profile photos, discovery covers and gallery uploads.
- Creator analytics for views, outbound clicks, follows, saves, likes, comments, ratings and top-performing discoveries.

### Platform administration
- Protected Admin Console based on D1 admin memberships and role permissions.
- Submission review, approval, publication, change requests, rejection and archiving.
- Publication featuring, categories, creator verification and account status management.
- Reports, rights requests, platform analytics and audit history.
- Admin API permissions are checked by the Worker. Hiding a UI control is not a substitute for server-side authorization.

## SEO and sitemaps

The Worker generates XML dynamically from current public D1 records:

- \`/robots.txt\`
- \`/sitemap.xml\` — sitemap index
- \`/sitemap-static.xml\`
- \`/sitemap-categories.xml\`
- \`/sitemap-creators.xml\`
- \`/sitemap-discoveries-N.xml\` — paginated public discoveries
- \`/sitemap-category-{slug}-{page}.xml\` — public discoveries grouped by category

Public category pages use \`/category/{slug}\`; public creator pages use \`/creator/{handle}\`; public discovery pages use \`/discovery/{slug}\`. Private, removed, draft and non-public records must not be included in public sitemaps.

After deployment, submit \`https://discover.nexaurenstory.com/sitemap.xml\` in Google Search Console and Bing Webmaster Tools.

## Firebase configuration

The existing Firebase project remains in use:

- Project ID: \`studio-5739835328-3b0c7\`
- Authentication providers: Google and Email/Password

GitHub Actions generates \`site/js/firebase-config.js\` from repository variables:

- \`FIREBASE_API_KEY\`
- \`FIREBASE_PROJECT_ID\`
- \`FIREBASE_MESSAGING_SENDER_ID\`
- \`FIREBASE_WEB_APP_ID\`
- \`FIREBASE_AUTH_DOMAIN\`
- \`FIREBASE_STORAGE_BUCKET\` (optional)

These are public Firebase web-client configuration values. Never put service-account JSON, Firebase Admin credentials or Cloudflare tokens in the browser bundle.

Keep \`discover.nexaurenstory.com\` in Firebase Authentication's authorized domains and enable Google and Email/Password sign-in.

## Cloudflare and ImageKit

GitHub Actions deploys the \`site/\` assets and Worker through Wrangler. Keep Cloudflare Workers Builds disabled when GitHub Actions is the chosen deployment owner.

Required GitHub repository secrets / variables:

- \`CLOUDFLARE_API_TOKEN\` (secret)
- \`CLOUDFLARE_ACCOUNT_ID\` (repository variable, or secret)

Required Cloudflare Worker secrets:

- \`IMAGEKIT_PRIVATE_KEY\`
- \`IMAGEKIT_PUBLIC_KEY\`
- \`IMAGEKIT_URL_ENDPOINT\`

The Worker signing and verification routes enforce the media policy and validate ImageKit file metadata before adding media records to D1. The ImageKit private key must never be exposed in GitHub source files or frontend JavaScript.

## Web Push notifications

The Admin notification console is available at `/admin` for accounts with the `owner` or `administrator` role. It sends Firebase Cloud Messaging Web Push to browsers that have explicitly opted in. FCM acceptance does not guarantee delivery or that a user read the notification.

Additional configuration is documented in [docs/WEB_PUSH_SETUP.md](docs/WEB_PUSH_SETUP.md). The first-version functional criteria and manual test plan are in [docs/V1_ACCEPTANCE.md](docs/V1_ACCEPTANCE.md).

Required GitHub Actions repository variable:

- `FIREBASE_WEB_PUSH_CERTIFICATE_KEY` (public VAPID key)

Required Cloudflare Worker secret:

- `FCM_SERVICE_ACCOUNT_JSON` (private service-account JSON; never commit or expose it)

## D1 protection and deployment

The deployment script \`scripts/sync-d1-binding.mjs\` identifies the existing Discover D1 binding, checks the required tables, reports small aggregate counts, and applies only additive \`IF NOT EXISTS\` changes. It must not create or silently switch to a replacement database.

The deployment workflow validates frontend and Worker JavaScript before running \`wrangler deploy --config wrangler.jsonc\`. Required ImageKit secrets are declared in Wrangler configuration so a deployment is stopped if one is missing.

## Low-data and responsive design

- The frontend does not ship a Flutter Web runtime or a large UI framework.
- Public discovery requests are paginated.
- Images use lazy loading where appropriate, and the data-saver option can suppress image loading.
- The same responsive visual system supports desktop navigation and mobile bottom navigation.
- The product identity uses the Nexauren N mark, dark navy surfaces, violet/blue/cyan gradients, luminous highlights and rounded discovery cards.

## Operational checklist

1. Confirm the existing D1 binding is still named \`DB\` in the Worker.
2. Confirm the Firebase authorized domain and sign-in providers.
3. Confirm all three ImageKit secrets exist in the Cloudflare Worker.
4. Check GitHub Actions after every push; a commit in \`main\` is not proof of a successful production deployment.
5. Test a real signed-in creator upload and a protected Admin action after configuration changes.
6. Submit the sitemap index to search engines after the new sitemap deployment.
