# Nexauren Discover — Page Map & Navigation

**Product:** Nexauren Discover v2  
**Date:** 2026-12-31  
**Implementation branch:** implement/discover-platform-v2-20261231  
**Environment:** test/staging only. This map describes intended routes and implementation state, not a production release.

## Navigation principles

- Keep the primary navigation short: **Discover**, **Explore**, **Collections**, **Campaigns**.
- Put **Owner Studio** as the single owner entry point.
- Keep account actions inside Owner Studio/account surfaces, not as duplicated top-level menu items.
- On mobile, use one compact menu trigger and a right-aligned panel with a backdrop and close action.
- Do not duplicate the same catalogue experience across Search, Categories and Trending pages.
- Keep public editorial, help and legal pages in the footer.
- Never show sample products or made-up performance as real catalogue data.

## Public pages

| Route | Page | Role | Current implementation state |
|---|---|---|---|
| / | Discover home | Search hero, quick filters, Featured horizontal rail, organic catalogue, categories, collections and Owner Studio CTA | Rebuilt in code; live data loaders prepared |
| /explore/ | Explore | One search and filter page; Featured rail first, organic 2-column mobile grid below | Rebuilt in code; live API query |
| /category/:slug/ | Category results | Same Featured-first and organic result pattern, filtered by D1 category | Rebuilt in code; live API query |
| /item/:slug/ | Approved listing detail | Live approved listing, description, features, tags, save/share and external link | Live detail API/client prepared |
| /collections/ | Collections | Curated subject entry points | Rebuilt; editorial collection definitions |
| /collection/:slug/ | Collection detail | Collection-specific Featured and organic catalogue results | Rebuilt in code; live API query |
| /saved/ | Saved discoveries | Products saved on this device, reloaded from the live public listing API | Rebuilt in code |
| /pricing/ | Campaign packages | Quick, Blue, Gold and Diamond reward comparison, US$50 maximum | Rebuilt in code; campaign draft link |
| /about/ | About | Product purpose and trust principles | Information page retained |
| /help/ | Help Center | Guidance and support entry point | Information page retained |
| /privacy/ | Privacy | Staging legal draft; requires final legal review before launch | Placeholder/draft |
| /terms/ | Terms | Staging commercial terms draft; requires legal review before sales | Placeholder/draft |
| /admin/ | Administration entry | Restricted admin entry point; must not expose records without server role checks | Placeholder; admin console not implemented |
| /checkout/:id/ | Checkout status | Payment safety surface, no actual charge until verified server-side flow exists | Reserved route; checkout is initiated from the campaign flow |
| /payment/success/ | Payment return | Server verifies the PayPal Sandbox order and capture before reporting success | Implemented; requires authenticated owner and an approved Sandbox order |
| /payment/cancelled/ | Payment cancelled | Shows cancellation state without activating a campaign | Implemented |

## Account pages

| Route | Page | Role | Current implementation state |
|---|---|---|---|
| /login/ | Sign in | Google or email/password sign-in, mobile redirect return and clear verification errors | Popup/redirect handling, same-origin Firebase helper proxy and initial auth restoration deployed; Firebase Console allowlist + real owner sign-in still pending |
| /register/ | Create account | Email/password registration and verification email | Firebase client configuration is present; safe user-facing messages; verified account QA pending |
| /forgot-password/ | Password reset | Firebase reset email request | Firebase client configuration is present in staging; email reset QA pending |

## Owner Studio pages

| Route | Page | Role | Current implementation state |
|---|---|---|---|
| /studio/ | Overview | Owner workspace summary and onboarding | Session resolver runs after render and resolves to connected/sign-in-required; live test confirms no permanent loading state; real owner session QA pending |
| /studio/listings/ | My Listings | Owned products plus listings eligible for verified-email claim | UI and API prepared; requires Firebase session |
| /studio/listings/new/ | Create Listing | Five-step listing preparation flow | UI preview; save/moderation API still pending |
| /studio/listings/:slug/edit/ | Edit Listing | Owner edits for an existing listing | Route present; full authenticated form/API still pending |
| /studio/competitors/ | Competitor Research | Private competitor records linked to an owned listing | UI and protected GET/POST/DELETE API implemented; requires claimed listing |
| /studio/campaigns/ | Campaigns | Campaign drafts, package and article reward status | UI/API deployed; PayPal Sandbox checkout integrated, owner auth and campaign-fulfilment QA pending |
| /studio/campaigns/new/ | Create Campaign | Three-step setup, total one-time budget, exact input/slider/presets, package rewards and final confirmation | Deployed; browser tests verified amount/tier/duration thresholds and mobile layout; requires claimed listing and owner session |
| /studio/campaigns/:id/ | Campaign detail | Individual campaign state and delivery details | Route placeholder; full detail view pending |
| /studio/analytics/ | Performance Report | First-party Discover metrics and connected-source states | Report UI/API prepared; reconciliation against deployed event data pending |
| /studio/billing/ | Billing & Payments | Secure payment connection check and server-confirmed payment history | Deployed; user-facing copy excludes secret names/provider setup details; OAuth/webhook and test capture QA pending |
| /studio/settings/ | Settings | Account, profile and security settings | Page placeholder; settings actions pending |

## Legacy routes consolidated

| Legacy route | New destination | Reason |
|---|---|---|
| /search/ | /explore/ | Search is a function inside Explore, not a second catalogue page |
| /categories/ | /explore/?view=categories | Category browsing lives on the home page and in Explore filters |
| /trending/ | /explore/?sort=trending | Trending is a ranking/filter mode, not a duplicate page |
| /studio/payments/ | /studio/billing/ | Payment history belongs inside one Billing & Payments workspace |

## Removed until real functionality exists

- /following/: no creator-following data or workflow exists yet.
- /notifications/: no notification inbox or delivery settings exist yet.
- /u/:uid: public profile pages are not implemented.
- /welcome/: onboarding preferences are not wired to a persisted account.
- Separate Search, Categories and Trending pages: consolidated into Explore.
- Separate Payment History page: consolidated into Billing & Payments.

Removed pages must not be linked in navigation. Unknown routes return a Not Found page rather than silently rendering Settings or another unrelated screen.

## Homepage and Explore visual hierarchy

### Homepage order

1. Discover hero with the primary search field.
2. Quick category chips and category/sort filters directly below the search.
3. **Featured discoveries** — horizontally scrollable cards first, with explicit Sponsored label, package-specific badge, visible tier styling and strong card treatment.
4. **Organic discoveries** — normal approved products, ranked by measured signals and quality, below the Featured rail.
5. Category browsing.
6. Curated collections.
7. Owner Studio CTA.

### Explore order

1. Search field and filters.
2. Featured horizontal rail.
3. Organic results grid.
4. Empty states that explain whether no results or no active promotions exist.

### Product card rules

- Mobile organic grid: exactly two columns (a 2×2 visible arrangement for the first four results).
- Mobile Featured rail: a single horizontal row with horizontal scrolling; cards have a comfortable fixed width and snap points.
- Larger screens may use three or more organic columns according to available width.
- Blue badge: bright blue luminous border and blue seal.
- Gold badge: gold seal and warm gold luminous border.
- Diamond badge: crystal/ice-blue badge, the strongest premium border and glow.
- Every paid card shows **SPONSORED**. A badge must never obscure that disclosure.
- Card order within Paid Featured: Diamond, Gold, Blue, Quick; fair exposure rotation within each tier.
- Organic score never uses campaign spend or paid engagement.
- No paid product is inserted into organic results as if it were an unpaid recommendation.

## Competitor research function

Competitor research is an Owner Studio workspace, not a public page. Records are private to the signed-in owner and linked to a listing they own. It stores public competitor URLs and owner-entered observations: public pricing, visible strengths, opportunity notes and positioning. It does not claim access to private traffic, revenue, customers, conversion rates or internal analytics.

## Backend routes supporting the pages

- Public: GET /api/categories, GET /api/catalog, GET /api/listing, GET /api/featured.
- First-party measurement: POST /api/analytics/events.
- Session and owner: GET /api/session, GET /api/owner/listings, POST /api/owner/claims, GET /api/owner/analytics, GET /api/owner/campaigns.
- Competitor research: GET /api/owner/competitors, POST /api/owner/competitors, DELETE /api/owner/competitors/:id.
- Campaign planning: POST /api/campaigns.
- Payment: POST /api/payments/verify-sandbox, POST /api/payments/create-order, POST /api/payments/capture-order and POST /api/payments/webhook support the PayPal Sandbox flow; GET /api/owner/payments returns server-confirmed payment history.

## Remaining page-level release gates

- Test Firebase sign-in/registration/reset end to end with an authorized owner account; staging client configuration is now present.
- Test email-matched listing claiming with a verified account.
- Complete real create/edit listing persistence and moderation.
- Complete campaign detail and editorial article fulfillment views.
- Verify PayPal Sandbox credentials and register the webhook from Billing; complete a Sandbox buyer order/capture and negative-path tests.
- Complete report reconciliation against D1 event records.
- [x] Generate favicon PNG sizes and verify the SVG favicon response and MIME type on the test host.
- [x] Complete the Playwright 390px mobile and 23-route suite; screenshot artifact 18322611154 retained.
- Complete separate desktop/tablet and accessibility checks.
- Keep the test host noindex and do not deploy to production as part of this branch.


## Staging deployment update — 2026-12-31

Discover v2 is deployed to the dedicated test Worker and test D1. Live checks confirm public routes render the v2 page structure, Firebase client configuration is available, and Owner Studio pages require a verified session for private data. The homepage places the horizontal Featured rail before the organic catalogue; mobile CSS computes a two-column organic grid at 390px.

PayPal Sandbox is implemented server-side and is configured with test-only API base URL, test webhook destination and secret bindings. Billing includes the Verify Sandbox credentials action and verified payment history. The PayPal OAuth check, webhook registration and buyer capture remain pending an authenticated owner session. Do not treat presence of secret bindings as proof that credentials are valid.

Production has not been deployed or modified.


## Final staging verification — 2026-12-31

The latest isolated staging deployment passed its Playwright suite. Verified results: 23 routes respond, no browser runtime errors during route navigation, the mobile menu opens/closes, the Featured rail precedes the organic results, the organic mobile grid has exactly two columns, document width is 390px at a 390px viewport, no horizontal overflow, favicon SVG returns the correct MIME type, and staging is noindex. The screenshot artifact is stored in GitHub Actions as `discover-v2-test-mobile-verification` (ID `18322611154`).

The stale cron schedule was removed from the test Worker. Production remains unchanged.

PayPal Sandbox order/capture/webhook code is deployed. The first authenticated owner verification and Sandbox buyer capture are still required before the payment integration can be called end-to-end tested.


## Account, privacy and budget verification — 2026-12-31

Google sign-in supports popup and redirect flows; redirect results and initial Firebase auth state are restored before private session checks. Owner Studio invokes the session resolver after render, and the live browser test confirms the banner resolves to a sign-in-required/connected state rather than remaining in a loading state. A real Google sign-in with the owner's account remains pending.

Public health now returns only `{"ok":true}`. Public errors no longer disclose secret variable names, Worker settings or provider internals. The Firebase Web SDK client configuration remains accessible to the browser because it is public client configuration, not a private credential.

Campaign planning is organized into three sequential steps: setup, total one-time budget, final review. Exact amount, slider and quick presets remain synchronized. Automated tests confirm US$15 => Gold/14 days, US$35 => Diamond/10 articles, and US$7.50 => Blue. The final review requires confirmation before payment.

Latest staging workflows: 42 contract tests passed (52952906964), and live staging/Playwright verification passed (52952907079). Screenshot artifact 18324414304 contains mobile and budget review captures. Production remains untouched.


## Google redirect deployment notes — 2026-12-31

Staging uses test.nexaurenstory.com as its Firebase authDomain and the Worker proxies /__/auth/* and /__/firebase/* helper requests to the Firebase project's helper host. The live Playwright test requests /__/auth/iframe.js successfully through the same-origin proxy. This is required for robust redirect sign-in on browsers that restrict cross-site storage when an app is hosted outside Firebase Hosting.

Before the first real Google account test, the owner must add test.nexaurenstory.com to Firebase Authentication Authorized domains and add https://test.nexaurenstory.com/__/auth/handler to the Google OAuth Web client Authorized redirect URIs. The production domain is not changed.
