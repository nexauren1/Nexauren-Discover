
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
- [x] Existing favicon links audited: rebuild currently references only /favicon.svg.

## Gate 0 — Plan and branch safety

- [x] Create dedicated Plan Master branch from current test rebuild baseline.
- [x] Update the existing master plan with the revised product contract.
- [ ] Record this tracker in the Plan Master branch.
- [ ] Create the implementation branch from the Plan Master branch.
- [ ] Preserve main and production.

## Gate 1 — Firebase identity

- [ ] Reuse existing Firebase project and public runtime config.
- [ ] Implement Google sign-in.
- [ ] Implement email/password registration and login.
- [ ] Implement password reset and sign-out.
- [ ] Add token verification to protected Worker routes.
- [ ] Enforce owner and admin authorization.
- [ ] Test missing, expired, malformed and unauthorized tokens.

## Gate 2 — Real discovery records

- [ ] Inspect staging D1 schema before changes.
- [ ] Create additive migration(s) for candidate/claim/trust states if missing.
- [ ] Connect listing and category data to D1.
- [ ] Add candidate verification and moderation queue.
- [ ] Replace fictional live-facing content with empty/verified states.
- [ ] Keep submissions as a suggestion path, not product identity.

## Gate 3 — First-party analytics

- [ ] Inspect existing analytics tables and event constraints in staging D1.
- [ ] Add only missing event types, columns and indexes.
- [ ] Instrument real impressions, views, search, outbound clicks, saves and shares.
- [ ] Filter bots, duplicates, internal traffic and invalid events.
- [ ] Aggregate daily metrics.
- [ ] Connect Owner Studio reports to real aggregates.
- [ ] Label external metrics unavailable until integrations are authorized.

## Gate 4 — Ranking

- [ ] Build separately labelled paid Featured inventory.
- [ ] Implement organic ranking with configurable weights and recency decay.
- [ ] Exclude paid engagement from organic scores.
- [ ] Add confidence thresholds, exposure rotation and anti-abuse rules.
- [ ] Test ordering deterministically with controlled data.

## Gate 5 — Promotion rewards

- [ ] Implement Quick Highlight (US$1.00–4.99).
- [ ] Implement Blue Spotlight (US$5.00–9.99, blue badge, 2 articles).
- [ ] Implement Gold Spotlight (US$10.00–19.99, gold badge, Launch Kit).
- [ ] Implement Diamond Spotlight (US$20.00–50.00, diamond badge, 10 articles, full Launch Kit).
- [ ] Enforce maximum total budget of US$50.00 on the server.
- [ ] Add article entitlement and editorial fulfillment ledger.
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
- [ ] Declare stable icon URLs in homepage HTML.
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
