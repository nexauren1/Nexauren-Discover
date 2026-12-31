
# Nexauren Discover — Implementation Tracker

**Plan authority:** DISCOVER_MASTER_PLAN.md, sections 29–30; route inventory: DISCOVER_PAGE_MAP.md  
**Plan branch:** master-plan/discover-platform-v2-20261231  
**Implementation branch:** implement/discover-platform-v2-20261231  
**Environment:** staging only; production remains untouched.

A checkbox is checked only after the code exists and a relevant test or live staging check has passed.

## Current baseline audit

- [x] Repository and default branch inspected.
- [x] Existing discover-rebuild branch inspected.
- [x] Existing master plan (2,675 lines before this update) reviewed.
- [x] Existing Firebase architecture documentation reviewed.
- [x] New static rebuild audited.
- [x] Test Worker audited: health endpoint works, but all other /api routes return 501.
- [x] New rebuild auth forms audited: they explicitly report authentication disabled.
- [x] Existing first-party analytics code and older D1 analytics migration inspected.
- [x] Full public, account and Owner Studio page inventory documented in DISCOVER_PAGE_MAP.md.
- [x] Duplicate routes consolidated: Search, Categories and Trending now route through Explore; Payment History now routes through Billing & Payments.
- [x] Existing favicon links audited: rebuild initially referenced only /favicon.svg.
- [x] Staging D1 schema inspected before changes.
- [x] Additive v2 staging migration applied and verified: six nd_* tables are present.
- [x] Additive competitor research migration applied and verified: nd_competitors is present.
- [x] Firebase Worker settings inspected: public client API key and Web App ID are not configured; authentication code must fail closed until configured.

## Gate 0 — Plan and branch safety

- [x] Create dedicated Plan Master branch from current test rebuild baseline.
- [x] Update the existing master plan with the revised product contract.
- [x] Record this tracker in the Plan Master branch.
- [x] Create the implementation branch from the Plan Master branch.
- [x] Preserve main and production (all implementation remains isolated in dedicated branches and the test D1).

## Gate 1 — Firebase identity

- [x] Reuse existing Firebase project ID and existing Worker token-verification helper.
- [ ] Configure the missing staging Firebase API key and Web App ID through the secure Cloudflare/GitHub variable flow (do not commit secrets).
- [x] Implement Google sign-in client flow (end-to-end test blocked by missing staging Firebase client config).
- [x] Implement email/password registration and login client flows (end-to-end test blocked by missing staging Firebase client config).
- [x] Implement password reset client flow; sign-out helper added but Studio logout UI still pending.
- [x] Add Firebase token verification to new protected API routes using the existing requireDiscoverUser helper.
- [ ] Enforce owner and admin authorization.
- [ ] Test missing, expired, malformed and unauthorized tokens.

## Gate 2 — Real discovery records

- [x] Inspect staging D1 schema before changes.
- [x] Create and apply additive staging migration for candidate, campaign, payment, article entitlement and analytics tables.
- [x] Connect public listing, category, collection and search/filter endpoints to published D1 records.
- [x] Remove fictional product cards from the public catalogue and use explicit empty/verified states.
- [ ] Add candidate verification and moderation queue.
- [ ] Replace fictional live-facing content with empty/verified states.
- [ ] Keep submissions as a suggestion path, not product identity.

## Gate 3 — First-party analytics

- [ ] Inspect existing analytics tables and event constraints in staging D1.
- [x] Add first-party v2 event table and indexes in the additive migration.
- [x] Instrument first-party impressions, views, search, outbound clicks, saves and shares.
- [x] Apply bot filtering, event de-duplication, same-origin validation, session validation and event rate limits.
- [ ] Aggregate daily metrics.
- [x] Connect Owner Studio reports to first-party D1 aggregates and daily time-series output.
- [x] Label Google Search Console, Google Analytics, social platforms and external conversions as not connected until authorized integrations exist.

## Gate 4 — Ranking

- [x] Implement separate paid Featured inventory query with Sponsored flag and package order (requires staging deployment and QA).
- [x] Implement initial configurable organic ranking formula from measured D1 events and listing quality, including a real seven-day Rising Interest sort and exclusion of paid events (runtime calibration requires real traffic/QA).
- [x] Keep paid campaign events out of the organic ranking score.
- [x] Add confidence labels based on measured event volume, paid Featured exposure rotation and first-party event abuse controls.
- [ ] Test ordering deterministically with controlled data.

## Gate 5 — Promotion rewards

- [x] Define server-side Quick Highlight package: US$1.00–4.99, 3 days.
- [x] Define server-side Blue Spotlight package: US$5.00–9.99, 7 days, blue badge, 2 articles.
- [x] Define server-side Gold Spotlight package: US$10.00–19.99, 14 days, gold badge, 2 articles, Launch Kit.
- [x] Define server-side Diamond Spotlight package: US$20.00–50.00, 30 days, diamond badge, 10 articles, full Launch Kit.
- [x] Enforce maximum total budget of US$50.00 in API validation and D1 constraints.
- [x] Add campaign article entitlement slots; editorial fulfillment UI and publication workflow remain pending.
- [x] Carry paid campaign IDs into card clicks, product detail views, outbound clicks, saves and tracked shares; server verifies campaign is active and captured.
- [x] Add responsive package badge styling and featured-card tier treatments to the UI.
- [x] Show the active paid badge on listing detail pages, not only in the Featured rail.
- [x] Add side-by-side own-product vs competitor comparison using public listing data and owner-entered competitor observations.
- [x] Add Firebase session status and sign-out controls to the Owner Studio shell.
- [x] Add separate Featured horizontal rail before organic listings on the homepage and Explore page.
- [ ] Generate tracked campaign URL and QR code and fulfil Launch Kit assets.
- [ ] Never guarantee traffic, sales or external search rankings.

## Gate 6 — PayPal Sandbox

- [ ] Confirm test credentials exist in staging without exposing values.
- [ ] Implement server-authoritative order creation.
- [ ] Implement capture and webhook verification.
- [ ] Add idempotency and payment-state reconciliation.
- [ ] Keep live payment functionality disabled.

## Gate 7 — SEO and favicon

- [x] Add favicon.ico, favicon.svg, favicon-96x96.png and favicon-192x192.png and declare all formats in homepage HTML.
- [x] Declare /favicon.ico and /favicon.svg in the rebuild homepage HTML.
- [ ] Verify favicon HTTP status, MIME type and crawler access on deployed staging.
- [ ] Keep staging noindex.
- [ ] Verify public-host canonical metadata and sitemap without production changes.

## Gate 8 — QA and release

- [x] GitHub Actions syntax and contract checks passed (run 52941607659: Worker modules, browser modules and 24 contract tests; 0 failures).
- [ ] Desktop/tablet/mobile visual and functional checks on the deployed staging domain.
- [ ] Keyboard and accessibility checks.
- [ ] Security and abuse tests.
- [ ] Reconcile reports against source events.
- [ ] Reconcile package entitlements against fulfilled deliverables.
- [ ] PayPal Sandbox success and negative-path tests.
- [ ] Staging-only deployment and rollback verification (not yet performed).
- [ ] Owner review before any production release. Production is not deployed or modified by this implementation.

## Evidence log

| Date | Change | Evidence | Status |
|---|---|---|---|
| 2026-12-31 | Plan Master branch created | GitHub branch ref created from discover-rebuild | Complete |
| 2026-12-31 | Product Plan v2.0 drafted | Existing master plan updated with section 29 | Complete |
| 2026-12-31 | Initial implementation audit | Worker, API, auth, analytics and favicon files inspected | Complete |
| 2026-12-31 | Staging v2 schema | Six additive nd_* tables applied and queried in discover-test-db | Complete |
| 2026-12-31 | Firebase client + API foundation | Google/email auth client; protected token routes; staging config still missing | Partial |
| 2026-12-31 | Campaign and ranking foundation | Server package rules, draft creation, reward slots, organic score and paid Featured query | Code implemented; QA pending |
| 2026-12-31 | Favicon foundation | Root favicon.ico uploaded and SVG/ICO declared in HTML | Code implemented; HTTP QA pending |
| 2026-12-31 | Page architecture v2.1 | Page map and page order added to the Plan Master and implementation branch | Complete |
| 2026-12-31 | Mobile discovery UI | Featured horizontal rail, responsive premium seals, mobile menu overlay and 2-column organic grid | Code implemented; live-browser QA pending |
| 2026-12-31 | Competitor workspace | Private nd_competitors table, migration, owner-protected API and side-by-side comparison in Owner Studio | Code implemented; Firebase/owner claim needed for runtime use |
| 2026-12-31 | Listing ownership | Email-matched claim endpoint and My Listings claim panel | Code implemented; end-to-end Firebase test pending |
| 2026-12-31 | Automated checks | GitHub Actions run 52939374127 / retry completed successfully for syntax and contract tests | Passed; staging runtime QA pending |


## Owner workflow correction — 2026-12-31

- [x] Replace the five-step non-persistent Create Listing preview with an authenticated POST to the test D1 moderation table.
- [x] Bind the submission contact email to the verified Firebase account; ignore client-supplied owner identity.
- [x] Validate HTTPS URLs, category membership, content lengths, consent, duplicate URLs and per-email rate limits.
- [x] Show owner-submitted items and pending/rejected editorial status in My Listings.
- [x] Remove unavailable Settings from navigation and redirect its legacy route to Overview.
- [x] Replace the static Preview workspace claim with a session-dependent account message.
- [ ] Authorize the exact Google OAuth callback for the test auth domain and verify Google OAuth in the owner's browser.
- [ ] Confirm Firebase Email/Password provider is enabled and test registration, verification, login and password reset end-to-end.
- [ ] Implement internal editorial review and approval/rejection controls before considering the listing lifecycle complete.
- [ ] Implement authenticated editing of already-approved listings.
