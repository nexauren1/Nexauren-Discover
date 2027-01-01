# Nexauren Discover — Page Map & Navigation

**Product:** Nexauren Discover v2  
**Date:** 2026-12-31  
**Implementation branch:** implement/discover-platform-v2-20261231  
**Environment:** production promotion baseline, 2027-01-01. The production Worker serves this Discover v2 application from `rebuild-site`; the public root redirects to `/explore/`.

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
| /checkout/:id/ | Checkout status | Payment safety surface, no actual charge until verified server-side flow exists | Placeholder; PayPal Sandbox disabled |
| /payment/success/ | Payment return | Clearly says browser return is not proof of capture | Placeholder |
| /payment/cancelled/ | Payment cancelled | Shows cancellation state without activating a campaign | Placeholder |

## Account pages

| Route | Page | Role | Current implementation state |
|---|---|---|---|
| /login/ | Sign in | Google or email/password sign-in | Firebase client flow implemented; blocked by missing staging Web API key and Web App ID |
| /register/ | Create account | Email/password registration and verification email | Firebase client flow implemented; blocked by missing staging Web API key and Web App ID |
| /forgot-password/ | Password reset | Firebase reset email request | Firebase client flow implemented; blocked by missing staging Web API key and Web App ID |

## Owner Studio pages

| Route | Page | Role | Current implementation state |
|---|---|---|---|
| /studio/ | Overview | Owner workspace summary and onboarding | Present; requires Firebase session for owner data |
| /studio/listings/ | My Listings | Owned products plus listings eligible for verified-email claim | UI and API prepared; requires Firebase session |
| /studio/listings/new/ | Submit Listing | One clear form that creates a private moderation record | Live authenticated POST to directory_submissions; editorial approval is still required |
| /studio/listings/:slug/edit/ | Edit Listing | Owner edits for an existing listing | Route present; full authenticated form/API still pending |
| /studio/competitors/ | Competitor Research | Private competitor records linked to an owned listing | UI and protected GET/POST/DELETE API implemented; requires claimed listing |
| /studio/campaigns/ | Campaigns | Campaign drafts, package and article reward status | UI and API prepared; no live checkout |
| /studio/campaigns/new/ | Create Campaign | Budget slider, package rewards, listing selector and secure campaign draft | UI and protected draft API prepared; requires owned listing |
| /studio/campaigns/:id/ | Campaign detail | Individual campaign state and delivery details | Route placeholder; full detail view pending |
| /studio/analytics/ | Performance Report | First-party Discover metrics and connected-source states | Report UI/API prepared; reconciliation against deployed event data pending |
| /studio/billing/ | Billing & Payments | Unified payment history, receipts and payment status | Unified page; PayPal Sandbox flow remains disabled |
| /studio/settings/ | Redirect to Overview | Settings are not exposed until profile/security actions are implemented | Legacy route redirects to Overview; not in navigation |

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
- Session and owner: GET /api/session, GET/POST /api/owner/listings, POST /api/owner/claims, GET /api/owner/analytics, GET /api/owner/campaigns.
- Competitor research: GET /api/owner/competitors, POST /api/owner/competitors, DELETE /api/owner/competitors/:id.
- Campaign planning: POST /api/campaigns.
- Payment: POST /api/payments/create-order remains deliberately disabled pending verified PayPal Sandbox implementation.

## Remaining page-level release gates

- Supply the existing Firebase Web API key and Web App ID through secure staging runtime variables; never commit credentials.
- Complete and test owner authentication end-to-end.
- Test email-matched listing claiming with a verified account.
- Complete real create/edit listing persistence and moderation.
- Complete campaign detail and editorial article fulfillment views.
- Implement and test Live PayPal order, capture, webhook and idempotency. The current Worker is Sandbox-only and production checkout remains blocked.
- Complete report reconciliation against D1 event records.
- Generate favicon PNG sizes and verify icon URLs on the test host.
- Desktop/mobile visual QA and accessibility checks.
- Keep the test host noindex. Production uses the same tested application with production-specific canonical URLs and public indexing metadata; the production D1 migration is additive.


## Owner flow corrections — 2026-12-31

- Create Listing is an authenticated form that creates a private moderation record.
- My Listings displays pending/rejected owner submissions separately from published products.
- The workspace overview reflects the verified account session instead of a static preview disclaimer.
- Settings is removed from the navigation and its old route redirects to Overview.
- Image fields accept public HTTPS links only; direct uploads and approved-listing editing are not presented as available.
- Editorial review and approval controls remain a release gate. Pending submissions do not become public automatically.
- Google OAuth still requires the test callback to be authorized by the external Google OAuth client.
