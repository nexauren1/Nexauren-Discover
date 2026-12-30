# PayPal Sandbox setup for Nexauren Discover

This project deploys the test directory to `test.nexaurenstory.com`. Its Worker is configured with `PAYPAL_ENV=sandbox`; the staging API also rejects PayPal Live mode.

## Create Sandbox credentials

1. Open the PayPal Developer Dashboard: https://developer.paypal.com/dashboard/
2. Select **Sandbox** and create a REST API app.
3. Copy the app's **Sandbox Client ID** and **Sandbox Secret**. Do not use Live credentials.

## Store the credentials as Cloudflare Worker secrets

From the repository root, run these commands against the test Worker:

```bash
npx wrangler secret put PAYPAL_CLIENT_ID --config wrangler.jsonc
npx wrangler secret put PAYPAL_CLIENT_SECRET --config wrangler.jsonc
```

Wrangler prompts for each value. Paste the corresponding Sandbox value into the prompt; do not put it in `wrangler.jsonc`, a `.env` file committed to Git, GitHub Actions logs, source code, or a chat message.

The secret names must be exactly:

- `PAYPAL_CLIENT_ID`
- `PAYPAL_CLIENT_SECRET`

The non-secret environment variable `PAYPAL_ENV=sandbox` is already set in the test Worker configuration.

## Verify the test payment flow

1. Open https://test.nexaurenstory.com/owners and sign in with Google.
2. Submit a product and wait for editorial approval and owner preview.
3. Approve the listing, then claim the published domain using the verification meta tag.
4. In Owner Studio, select the claimed listing and set a budget between **US$1 and US$60**.
5. Review the server-generated duration, badge and placement quote, then continue to PayPal Sandbox.

### How the chosen budget is applied

The owner chooses any whole-dollar amount from **US$1 to US$60**. The server calculates the campaign before checkout:

| Budget | Sponsored placement | Duration |
| --- | --- | --- |
| US$1–4 | Category rotation, labelled Sponsored | 1–4 days |
| US$5–19 | Blue badge · homepage and category rotation | 7–14 days |
| US$20–59 | Gold badge · homepage and category rotation | 14–30 days |
| US$60 | Diamond badge · homepage and category rotation | 30 days |

The amount shown in the server quote is the exact USD total sent to PayPal. Lower budgets do not receive a Blue, Gold or Diamond badge, and every paid category placement is still labelled **Sponsored**.
6. Complete the payment using a PayPal Sandbox buyer account from the Developer Dashboard.
7. Return to Owner Studio. The Worker captures the order, validates the completed status, amount and USD currency, and only then activates the promotion. Campaign and order status appear in the payment history.

A cancelled, incomplete or mismatched order does not activate a promotion. The test Worker cannot switch to PayPal Live mode.

## Environment boundary

The staging workflow deploys to `test.nexaurenstory.com` and the D1 database named `discover-test-db`. Do not add these Sandbox keys to a production Worker. Do not commit any credential values.
