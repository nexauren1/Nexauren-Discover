
# Nexauren Discover — Implementation Tracker

**Plan authority:** DISCOVER_MASTER_PLAN.md, sections 29.12–29.13  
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
- [x] Existing favicon links audited: rebuild initially referenced only /favicon.svg.
- [x] Staging D1 schema inspected before changes.
- [x] Additive v2 staging migration applied and verified: six nd_* tables are present.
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
- [ ] Connect listing and category data to D1.
- [ ] Add candidate verification and moderation queue.
- [ ] Replace fictional live-facing content with empty/verified states.
- [ ] Keep submissions as a suggestion path, not product identity.

## Gate 3 — First-party analytics

- [ ] Inspect existing analytics tables and event constraints in staging D1.
- [x] Add first-party v2 event table and indexes in the additive migration.
- [ ] Instrument real impressions, views, search, outbound clicks, saves and shares.
- [ ] Filter bots, duplicates, internal traffic and invalid events.
- [ ] Aggregate daily metrics.
- [ ] Connect Owner Studio reports to real aggregates.
- [ ] Label external metrics unavailable until integrations are authorized.

## Gate 4 — Ranking

- [x] Implement separate paid Featured inventory query with Sponsored flag and package order (requires staging deployment and QA).
- [x] Implement initial configurable organic ranking formula from measured D1 events and listing quality (requires real traffic/QA).
- [x] Keep paid campaign events out of the organic ranking score.
- [ ] Add confidence thresholds, exposure rotation and anti-abuse rules.
- [ ] Test ordering deterministically with controlled data.

## Gate 5 — Promotion rewards

- [x] Define server-side Quick Highlight package: US$1.00–4.99, 3 days.
- [x] Define server-side Blue Spotlight package: US$5.00–9.99, 7 days, blue badge, 2 articles.
- [x] Define server-side Gold Spotlight package: US$10.00–19.99, 14 days, gold badge, 2 articles, Launch Kit.
- [x] Define server-side Diamond Spotlight package: US$20.00–50.00, 30 days, diamond badge, 10 articles, full Launch Kit.
- [x] Enforce maximum total budget of US$50.00 in API validation and D1 constraints.
- [x] Add campaign article entitlement slots; editorial fulfillment UI and publication workflow remain pending.
- [ ] Generate tracked campaign URL and QR code.
- [ ] Never guarantee traffic, sales or external search rankings.

## Gate 6 — PayPal Sandbox

- [ ] Confirm test credentials exist in staging without exposing values.
- [ ] Implement server-authoritative order creation.
- [ ] Implement capture and webhook verification.
- [ ] Add idempotency and payment-state reconciliation.
- [ ] Keep live payment functionality disabled.

## Gate 7 — SEO and favicon

- [ ] Add favicon.ico, favicon.svg, favicon-96x96.png and high-resolution square icon.
- [x] Declare /favicon.ico and /favicon.svg in the rebuild homepage HTML.
- [ ] Verify HTTP status, MIME type and crawler access.
- [ ] Keep staging noindex.
- [ ] Verify public-host canonical metadata and sitemap without production changes.

## Gate 8 — QA and release

- [ ] Desktop/tablet/mobile functional checks.
- [ ] Keyboard and accessibility checks.
- [ ] Security and abuse tests.
- [ ] Reconcile reports against source events.
- [ ] Reconcile package entitlements against fulfilled deliverables.
- [ ] PayPal Sandbox success and negative-path tests.
- [ ] Staging-only deployment and rollback verification.
- [ ] Owner review before any production release.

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
