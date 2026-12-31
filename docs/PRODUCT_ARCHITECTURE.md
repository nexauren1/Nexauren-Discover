# Nexauren Discover — product architecture

## Runtime

- Web frontend: HTML, CSS and vanilla JavaScript in `site/`.
- Android application: Kotlin WebView host in `android/`.
- Identity and authentication: Firebase Authentication (Google and email/password).
- Platform data: Cloudflare D1, accessed only through the Worker API.
- Static hosting and application API: Cloudflare Worker Assets and `worker/index.js`.
- Delivery: GitHub Actions validates the frontend, reads the existing D1 binding, applies versioned SQL migrations, and deploys the Worker.

## Data ownership

Firebase Authentication is the identity provider. The browser obtains a Firebase ID token and sends it to the Worker over HTTPS. The Worker verifies the token signature and claims before using the Firebase UID as the account key.

D1 is the only source of truth for application records:

- User profile fields and language preferences.
- Creator profiles and unique public handles.
- Categories and tags.
- Discoveries, drafts and publication status.
- Saved projects, likes and creator follows.
- Comments, reviews, reports and moderation submissions.

The frontend must never connect directly to D1. All reads and writes go through the Worker API. Cloudflare credentials and database bindings remain server-side.

## Visual system

The technology migration is not a redesign. Preserve the Nexauren identity: midnight background, violet and magenta gradients, cyan highlights, N mark, vivid hero banner, project cards, category chips, responsive navigation, light/dark themes and data-saving behaviour.

## SEO and growth

Public discovery pages use stable URLs. The Worker generates `robots.txt` and a sitemap from approved, public D1 records. When the catalogue grows beyond the per-file sitemap limit, the Worker automatically switches to a sitemap index with numbered child sitemaps. Only genuine published language variants may be indexed.

## Migration policy

The existing Firestore rules and helper scripts are retained as historical references only; production application data is no longer read from or written to Firestore. Do not delete the Firebase project: Firebase Authentication remains active for sign-in and account identity.