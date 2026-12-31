# Nexauren Discover — Phase 1 implementation

## Scope delivered

This build begins a clean HTML, CSS and JavaScript implementation on the \`discover-rebuild\` branch.

Pages included:
- \`/\` — Public discovery homepage.
- \`/explore/\` — Searchable and filterable sample catalogue.
- \`/studio/\` — Owner Studio visual preview and campaign budget interaction.

Shared elements:
- Discover visual tokens.
- Responsive navigation.
- Mobile navigation drawer.
- Button states and toast feedback.
- Local browser-only saved-listing interaction.
- Test environment labels.
- Illustrative sample content and metrics.

## Explicit limitations

This is a frontend design and interaction preview, not a completed production platform.

Not connected in this phase:
- Authentication.
- D1 persistence.
- Listing submission and moderation.
- Real user accounts.
- Real analytics.
- Campaign delivery.
- PayPal payments.
- Email and notifications.

Owner Studio metrics and listings are illustrative. The campaign dialog only calculates the selected budget per day; it does not create a campaign or take payment.

## Deployment target

The dedicated test Worker configuration is \`wrangler.rebuild-test.jsonc\`.

- Worker: \`nexauren-discover\`
- Host: \`test.nexaurenstory.com\`
- Static assets: \`rebuild-site/\`
- Entry point: \`worker/rebuild-test.js\`

The production Worker \`discover-prod\` is not the target of this build.

## Clean rebuild rule

Do not copy, merge, cherry-pick or reuse implementation code from the previous \`develop\` branch. The frontend files under \`rebuild-site/\` and the Worker entry point are new files authored for this rebuild.

## Validation checklist

- [ ] Home loads on test host.
- [ ] Explore loads directly and refreshes correctly.
- [ ] Search filters sample catalogue.
- [ ] Category filters work.
- [ ] Sorting works.
- [ ] Save interaction updates its state.
- [ ] Mobile navigation opens and closes.
- [ ] Owner Studio preview loads.
- [ ] Campaign budget calculation updates.
- [ ] Health endpoint reports the expected release.
- [ ] Test hostname continues to point only at the test Worker.
- [ ] Production Worker remains unchanged.
