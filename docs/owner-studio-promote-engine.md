# Nexauren Discover — Owner Studio and Promote Engine

## Staging environment

All current work is on the \`develop\` branch. The staging Worker is \`nexauren-discover\`, and its only D1 binding is \`discover-test-db\` (\`6a17feac-47fb-40f5-a4e2-d8c171a16954\`). The staging hostname is \`https://test.nexaurenstory.com\`.

The deploy workflow checks the Worker name, D1 database name and ID, branch, and custom domain before it applies migrations or deploys. Do not copy this staging Wrangler configuration into production.

## Owner Studio

- Public visitors browse and search without creating an account.
- Claiming a listing is optional.
- A claimant signs in with Firebase and must use the same verified email address shown by the account.
- The server issues a random, short-lived verification token and returns a meta tag:
  \`<meta name="nexauren-verify" content="...">\`
- The owner places that tag in the homepage \`<head>\`, publishes the change and requests verification.
- The Worker fetches the HTTPS homepage with redirects disabled, validates redirects stay on the same host, limits the response to 256 KB and uses a short timeout. It compares a hash of the token and then links the listing to the account in D1.
- The verification token expires after 48 hours. After a successful claim, normal sign-ins do not require the tag again.

The verification fetch rejects IP-literal hosts, non-HTTPS URLs, non-standard ports and local hostnames. This is a conservative baseline, not a substitute for an externally reviewed SSRF/DNS-rebinding security assessment before opening the claim feature to arbitrary public traffic.

## Analytics

Discover records its own listing views, card impressions and outbound website clicks in D1. Daily unique counts use a pseudonymous SHA-256 hash based on the listing, date, network address and user-agent; the raw IP address is not written to the analytics tables. Automated crawler/monitoring user agents are excluded.

Google Analytics 4 is optional. The owner saves a Measurement ID (\`G-...\`). The GA tag is loaded on the listing page only after the visitor accepts the optional analytics prompt. First-party Discover metrics work independently of GA4.

The optional \`DIRECTORY_ANALYTICS_SECRET\` Worker secret adds a private pepper to the pseudonymous visitor hashes. Set a long random value using Wrangler; never put it in JavaScript, GitHub commits or \`wrangler.jsonc\`.

## Promote Engine and PayPal

The Owner Studio slider selects a budget from USD 1 to USD 60. The server independently calculates the campaign:
- Duration: one day for each whole USD.
- Blue badge: USD 5 or more.
- Gold badge: USD 10 or more.
- Diamond badge: USD 20 or more.
- Homepage rotation + category rotation: USD 5 or more.
- Below USD 5: category rotation.

The badges communicate the paid promotion level, not product quality or an editorial endorsement. Paid promotion never guarantees a fixed rank, visits, sales, search indexing or business outcomes. A promotion is activated only after the server captures and verifies the exact amount and USD currency with PayPal.

### Staging PayPal secrets

The staging configuration defaults to \`PAYPAL_ENV=sandbox\`. Add the sandbox app credentials directly to the staging Worker as secrets:

\`\`\`bash
npx wrangler secret put PAYPAL_CLIENT_ID --config wrangler.jsonc
npx wrangler secret put PAYPAL_CLIENT_SECRET --config wrangler.jsonc
npx wrangler secret put DIRECTORY_ANALYTICS_SECRET --config wrangler.jsonc
\`\`\`

The optional analytics secret is not needed for the Worker to start, but is recommended before collecting production analytics. Existing staging requirements for ImageKit and Resend remain separate.

Do not paste secrets into chat, commit them to GitHub, add them to the static site, or place them in plain-text Wrangler variables. The user must provide their own PayPal sandbox credentials to activate checkout. Without both PayPal secrets, the API returns \`paypal_not_configured\` and no campaign can be activated.

After sandbox testing, production requires a separate production Worker configuration, production D1 review, live PayPal credentials, domain review, legal/privacy review, payment/refund policy and a separate explicit deployment. Do not switch staging to live.

## API surface

All owner routes are served by the Worker under \`/api/v2/directory\`:
- \`POST /owner/claims\`
- \`POST /owner/claims/verify\`
- \`GET /owner/sites\`
- \`GET /owner/analytics?site_id=...\`
- \`PATCH /owner/settings\`
- \`POST /owner/promotions/quote\`
- \`POST /owner/promotions/create-order\`
- \`POST /owner/promotions/capture\`

The browser receives Firebase ID tokens; the Worker verifies them using the existing Discover authentication module. PayPal credentials remain server-side.

## Staging checks

After a push to \`develop\`, verify the GitHub Actions workflows:
- \`Validate Discover staging\`
- \`Deploy Nexauren Discover staging\`

Then check:
- \`https://test.nexaurenstory.com/\`
- \`https://test.nexaurenstory.com/owners\`
- \`https://test.nexaurenstory.com/api/v2/directory/health\`

The test site must remain \`noindex,nofollow\`. Do not merge this branch to \`main\` until the mobile browser test, D1 migration checks, account authorization, ownership validation, analytics, payment sandbox tests and content/policy review have passed.
