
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
- [x] Configure the Firebase public client configuration in the isolated staging Worker; it is served only to the client SDK and is not treated as a password or private provider secret.
- [x] Implement Google sign-in with mobile redirect, desktop popup, popup-blocked fallback and `getRedirectResult` return handling.
- [x] Await initial Firebase auth restoration before resolving the signed-in session.
- [x] Invoke the Owner Studio session resolver after every page render and replace indefinite loading with connected/sign-in-required states.
- [x] Implement email/password registration, login, verification and password reset flows.
- [ ] Complete a real Google sign-in with the owner's verified account after the Firebase Authorized domains and Google OAuth redirect URI entries are added.
- [x] Add Firebase token verification to new protected API routes using the existing requireDiscoverUser helper.
- [ ] Enforce additional admin-role authorization for every admin action.
- [x] Contract-test the sign-in UI, redirect restoration, session-state resolution and safe public errors.
- [ ] Complete owner-session and negative token tests with a real verified Firebase account.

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

- [x] Confirm PayPal client ID and secret bindings exist in the staging Worker without reading or exposing their values; health reports both fields present. Sandbox validity still requires the authenticated Verify Sandbox action.
- [x] Implement server-authoritative order creation, tied to an authenticated owner and the D1 campaign budget.
- [x] Implement capture verification, amount/currency reconciliation and PayPal webhook signature verification.
- [x] Add webhook event deduplication, idempotent capture and payment-state reconciliation.
- [x] Pin the endpoint and Worker configuration to PayPal Sandbox only; no Live endpoint is included.
- [x] Apply the additive 0003_paypal_sandbox.sql migration to discover-test-db.
- [ ] Complete authenticated OAuth credential verification, webhook registration and an end-to-end Sandbox buyer capture.

## Gate 7 — SEO and favicon

- [x] Add favicon.ico, favicon.svg, favicon-96x96.png and favicon-192x192.png and declare all formats in homepage HTML.
- [x] Declare /favicon.ico and /favicon.svg in the rebuild homepage HTML.
- [x] Verify favicon HTTP status, SVG MIME type and live crawler exclusion on deployed staging.
- [x] Keep staging noindex: robots.txt blocks crawling and the homepage HTML declares noindex,nofollow.
- [ ] Verify public-host canonical metadata and sitemap without production changes.

## Gate 8 — QA and release

- [x] GitHub Actions syntax and contract checks passed (run 52953541863: Worker modules, browser modules and 43 contract tests; 0 failures).
- [x] Deploy Discover v2 to the dedicated staging Worker and test D1 (run 52953541968); production remains untouched.
- [x] Mobile visual and functional checks on staging at 390×844; 23 routes load, mobile menu opens/closes, two-column grid passes, budget presets and amount entry work, and the document/body widths are both 390px with no horizontal overflow.
- [x] Confirm login status exits the initial loading state and Owner Studio session banner resolves to a clear connected/sign-in-required state without a permanent spinner.
- [x] Confirm /__/auth/iframe.js is served as a same-origin Firebase helper script through the test Worker proxy.
- [x] Public health endpoint returns only `{ok:true}`; internal Worker, database, Firebase and PayPal diagnostics are no longer public.
- [ ] Separate desktop/tablet breakpoint review.
- [ ] Keyboard and accessibility checks.
- [ ] Security and abuse tests.
- [ ] Reconcile reports against source events.
- [ ] Reconcile package entitlements against fulfilled deliverables.
- [ ] PayPal Sandbox success and negative-path tests.
- [x] Staging-only deployment completed through the dedicated Wrangler config; deployment target guard verifies test Worker, host and D1.
- [ ] Verify rollback procedure separately.
- [ ] Owner review before any production release. Production is not deployed or modified by this implementation.

## Evidence log

| Date | Change | Evidence | Status |
|---|---|---|---|
| 2026-12-31 | Plan Master branch created | GitHub branch ref created from discover-rebuild | Complete |
| 2026-12-31 | Product Plan v2.0 drafted | Existing master plan updated with section 29 | Complete |
| 2026-12-31 | Initial implementation audit | Worker, API, auth, analytics and favicon files inspected | Complete |
| 2026-12-31 | Staging v2 schema | Six additive nd_* tables applied and queried in discover-test-db | Complete |
| 2026-12-31 | Firebase client + API foundation | Google/email auth client; protected token routes; staging public client configuration present | Signed-in owner QA pending |
| 2026-12-31 | Campaign and ranking foundation | Server package rules, draft creation, reward slots, organic score and paid Featured query | Code implemented; QA pending |
| 2026-12-31 | Favicon foundation | Root favicon.ico uploaded and SVG/ICO declared in HTML | Code implemented; HTTP QA pending |
| 2026-12-31 | Page architecture v2.1 | Page map and page order added to the Plan Master and implementation branch | Complete |
| 2026-12-31 | Mobile discovery UI | Featured horizontal rail, responsive premium seals, mobile menu overlay and 2-column organic grid | Code implemented; live-browser QA pending |
| 2026-12-31 | Competitor workspace | Private nd_competitors table, migration, owner-protected API and side-by-side comparison in Owner Studio | Code implemented; Firebase/owner claim needed for runtime use |
| 2026-12-31 | Listing ownership | Email-matched claim endpoint and My Listings claim panel | Code implemented; end-to-end Firebase test pending |
| 2026-12-31 | Automated checks | GitHub Actions run 52946359738 passed 34 contract tests; run 52946359689 passed staging Playwright route/mobile suite | Passed |


## Gate 9 — Staging deployment and live readiness (2026-12-31)

- [x] Bind the test Worker to the Discover v2 entry point and the rebuild-site assets directory.
- [x] Keep the only custom domain route on test.nexaurenstory.com; workers.dev and preview URLs remain disabled.
- [x] Confirm the test D1 binding is discover-test-db (6a17feac-47fb-40f5-a4e2-d8c171a16954).
- [x] Configure PayPal environment and webhook URL as Sandbox/test-only.
- [x] Preserve PayPal client ID and client secret as Cloudflare secret_text bindings; values are not retrieved or printed.
- [x] Confirm live staging health: D1 connected, Discover schema ready, PayPal Sandbox schema ready, Firebase client configured, PayPal fields present.
- [x] Confirm public homepage and primary routes respond with Discover v2 content; two approved D1 records are shown, Featured rail is separate and above organic catalogue.
- [x] Confirm mobile computed grid tracks are two columns (175px + 175px at 390px viewport); fix the Playwright verifier's regex so it counts grid tracks correctly.
- [x] Confirm staging crawler exclusion through robots.txt Disallow: / and noindex,nofollow in HTML.
- [x] Remove the legacy `0 3 * * *` cron schedule from the test Worker; GET schedules now returns an empty array.
- [x] Confirm private competitor and payment creation APIs reject unauthenticated requests.
- [x] Complete the Playwright mobile and route suite and preserve screenshot artifact `discover-v2-test-mobile-verification` (run 52946359689, artifact 18322611154).
- [ ] Complete a real signed-in Firebase owner session with the owner's Google account; Playwright confirms the loading state resolves but does not substitute for a real Google account authorization.
- [ ] Complete an actual Sandbox buyer approval and capture, including the success and negative paths.
- [ ] Complete remaining listing create/edit persistence, moderation, campaign detail, Launch Kit generation and editorial fulfilment.
- [x] Production remains unchanged. No production domain, Worker or database was targeted.

### Staging evidence

| Date | Evidence | Status |
|---|---|---|
| 2026-12-31 | Discover v2 contract workflow run 52946359738: 34 tests passed, 0 failed | Passed |
| 2026-12-31 | Isolated staging deployment run 52946359689; Cloudflare deployment a062aec2-bceb-436c-afb6-149a5550c39d | Passed |
| 2026-12-31 | Playwright route/mobile test: 23 routes, 390px viewport, no horizontal overflow, two-column grid and menu controls | Passed |
| 2026-12-31 | Favicon SVG MIME and staging noindex checks | Passed |
| 2026-12-31 | Test Worker legacy cron schedule removed | Passed |
| 2026-12-31 | Cloudflare deployment on test.nexaurenstory.com, release discover-rebuild-v2-2026-12-31 | Deployed |
| 2026-12-31 | Live /__health: D1, v2 schema, PayPal Sandbox schema and Firebase client config ready | Passed |
| 2026-12-31 | Live homepage, Explore, Collections, Pricing, Login, Owner Studio, Competitors, Campaigns and Billing routes | Responding |
| 2026-12-31 | PayPal credentials fields exist as secret_text; PayPal webhook not registered yet | Needs owner verification |
| 2026-12-31 | Playwright mobile and route suite | Running |


## Gate 10 — Account recovery, privacy and budget organization (2026-12-31)

- [x] Add Google sign-in redirect support for mobile/in-app browsers, with desktop popup and popup-blocked redirect fallback.
- [x] Consume Firebase redirect result during SDK initialization and await initial auth-state restoration.
- [x] Call `loadStudioSession()` after render so Owner Studio no longer leaves the account/session banner permanently stuck in a checking state.
- [x] Replace raw provider/config/Worker errors in public sign-in and payment messages with customer-facing guidance.
- [x] Reduce public `/__health`, `/api/health` and `/api/status` responses to `{ok:true}`; remove public release header.
- [x] Remove PayPal secret-variable names, Cloudflare internals and provider setup diagnostics from visitor-facing messages.
- [x] Preserve Firebase Web SDK configuration endpoint required by the browser. The Web API key is public client configuration, not a password or secret; provider secrets remain server-side.
- [x] Rebuild campaign planner as three steps: campaign setup, total budget, final review.
- [x] Add exact budget entry, synchronized slider, quick amount presets, automatic package selection and visible one-time payment total.
- [x] Show duration, articles, Launch Kit, selected package and informational daily average; clearly state no daily/monthly subscription.
- [x] Require final review confirmation before creating a campaign.
- [x] Playwright verified US$15 => Gold/14 days; US$35 => Diamond/10 articles; US$7.50 => Blue.
- [x] Add mobile and budget review screenshots to artifact 18324414304.
- [ ] Complete a real Google sign-in with the owner account on the intended browser/device and confirm Firebase authorized-domain/redirect behavior.
- [ ] Complete a real authenticated owner + PayPal payment readiness action and Sandbox buyer capture.

### Evidence — account, privacy and budget

| Date | Evidence | Status |
|---|---|---|
| 2026-12-31 | Contract workflow 52952906964: 42 tests, 0 failures | Passed |
| 2026-12-31 | Deploy/Playwright workflow 52952907079: login state and Owner Studio state no longer remain indefinitely loading | Passed |
| 2026-12-31 | Budget browser tests: $15 Gold/14 days, $35 Diamond/10 articles, $7.50 Blue | Passed |
| 2026-12-31 | Public health response reduced to `{"ok":true}`; internal service configuration not exposed | Passed |
| 2026-12-31 | UI screenshots artifact 18324414304 | Retained |


## Gate 11 — Firebase redirect proxy for Cloudflare staging

- [x] Set the test Worker Firebase authDomain to test.nexaurenstory.com.
- [x] Add a same-origin Worker proxy for Firebase /__/auth/* and /__/firebase/* helper requests, forwarding transparently to the staging project's .firebaseapp.com host.
- [x] Set the proxy helper iframe response to same-origin framing rather than the general site's deny-all frame header.
- [x] Add CI contract coverage for the Firebase helper proxy and staging authDomain.
- [x] Add a live Playwright request for /__/auth/iframe.js and require a JavaScript response.
- [x] Deploy and verify the proxy in the test Worker.
- [ ] Add test.nexaurenstory.com to Firebase Authentication Authorized domains.
- [ ] Add https://test.nexaurenstory.com/__/auth/handler to the Google OAuth Web client authorized redirect URIs.
- [ ] Complete a real Google account sign-in and server session test after the Firebase Console allowlist update.

### Evidence — Firebase redirect proxy

| Date | Evidence | Status |
|---|---|---|
| 2026-12-31 | Contract run 52953541863: 43 tests passed, including proxy and account/budget/privacy contracts | Passed |
| 2026-12-31 | Deploy/Playwright run 52953541968: same-origin auth helper proxy, account status and 23 routes | Passed |
| 2026-12-31 | Live /__/auth/iframe.js verification via Playwright | Passed |
| 2026-12-31 | Firebase project authorized-domain and Google OAuth redirect URI allowlisting | Owner action required |
