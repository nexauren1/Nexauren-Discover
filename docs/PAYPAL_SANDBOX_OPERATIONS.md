# PayPal Sandbox Operations

This guide applies only to the isolated Discover test deployment:

- Site: https://test.nexaurenstory.com
- Worker: `nexauren-discover`
- D1 database: `discover-test-db`
- D1 database ID: `6a17feac-47fb-40f5-a4e2-d8c171a16954`
- PayPal API: `https://api-m.sandbox.paypal.com`

Production is not part of this setup. Never copy Sandbox credentials into a production Worker, and never use Live credentials on the test site.

## Required configuration

Set these two values as **Worker secrets** on the `nexauren-discover` test Worker:

- `PAYPAL_CLIENT_ID`: Sandbox REST app client ID
- `PAYPAL_CLIENT_SECRET`: Sandbox REST app secret

Set these as non-secret Worker variables:

- `PAYPAL_ENVIRONMENT=sandbox`
- `PAYPAL_WEBHOOK_URL=https://test.nexaurenstory.com/api/payments/webhook`

The environment and webhook URL are already declared in `wrangler.discover-v2-test.jsonc`. The credentials must remain secret bindings and must never be committed to Git.

The Worker registers or validates its Sandbox webhook subscription when checkout is prepared. Its webhook ID is stored in the test D1 table `nd_payment_provider_config` under `paypal_sandbox_webhook_id`. A separate `PAYPAL_WEBHOOK_ID` Worker secret is not used and should not be recreated.

The webhook subscribes to:

- `CHECKOUT.ORDER.APPROVED`
- `CHECKOUT.PAYMENT-APPROVAL.REVERSED`
- `PAYMENT.CAPTURE.PENDING`
- `PAYMENT.CAPTURE.COMPLETED`
- `PAYMENT.CAPTURE.DENIED`
- `PAYMENT.CAPTURE.REFUNDED`
- `PAYMENT.CAPTURE.REVERSED`

## Promotion prices in the current Owner Studio

The server calculates the campaign quote. The browser does not choose the amount that PayPal captures.

| Budget | Package | Duration | Reward |
| --- | --- | ---: | --- |
| US$1.00–4.99 | Quick Highlight | 3 days | Featured card |
| US$5.00–9.99 | Blue Spotlight | 7 days | Blue badge and 2 articles |
| US$10.00–19.99 | Gold Spotlight | 14 days | Gold badge and 2 articles |
| US$20.00–50.00 | Diamond Spotlight | 30 days | Diamond badge and 10 articles |

All amounts are sent as USD. The test Worker rejects Live mode.

## Payment lifecycle

1. The signed-in listing owner saves a campaign draft.
2. `POST /api/payments/create-order` creates one Sandbox order from the server-side campaign budget.
3. The buyer approves that order on PayPal Sandbox.
4. The Worker captures the approved order and verifies the capture against the campaign ID, amount and USD currency.
5. The campaign becomes active only after PayPal reports capture status `COMPLETED` and the server confirms the payment record.
6. PayPal webhooks are signature-verified before processing. Event IDs are deduplicated only after signature verification.
7. If a capture is `PENDING`, the Worker records it for reconciliation. A scheduled trigger polls the existing capture resource every minute. This polling does not create another capture.

An approved order is not proof of a completed payment. A browser redirect is not proof of payment. Only a verified, completed capture activates a real promotion.

## Understanding pending captures

PayPal defines capture status `PENDING` as funds that have not yet been credited to the payee. The reason `PENDING_REVIEW` specifically means that the capture is awaiting manual review by PayPal.

When this occurs:

- Discover must keep the promotion inactive.
- Owner Studio must tell the owner: **Do not pay again.**
- The scheduled reconciliation checks the same capture; it does not retry the charge.
- Discover activates the promotion only after PayPal reports `COMPLETED`.
- If PayPal reports a denied or failed capture, the payment remains inactive and is recorded as failed.

A `PENDING_REVIEW` result is not fixed by changing the webhook URL, recreating the order, or deploying the Worker again. The PayPal Sandbox transaction must change state at PayPal before Discover can activate the campaign. Do not delete or rewrite pending payment records to make a campaign appear paid.

### Turn off Sandbox Payment Review for normal checkout tests

PayPal Sandbox can deliberately hold captures for manual review. To test the normal successful checkout path, open the PayPal Developer Dashboard, go to **Testing Tools → Sandbox Accounts**, locate the **Business (seller)** account whose REST app credentials are configured on the Discover test Worker, and open **View/Edit → Settings**. Set **Payment Review** to **Off**. Use a **Personal (buyer)** Sandbox account for the checkout. PayPal's current Sandbox guide confirms the Business account is the seller and the Personal account is the buyer; the Payment Review switch controls whether test captures are held for review.

This setting applies only to the Sandbox seller used for testing. Do not change Live account settings or replace production credentials. After changing it, use a new small Sandbox test purchase to verify that PayPal returns `COMPLETED`. Existing captures already marked `PENDING_REVIEW` must remain in reconciliation; do not pay for them again or rewrite their database status.

## Safe verification checklist

Before running a new Sandbox purchase, verify:

1. The Worker settings show `PAYPAL_ENVIRONMENT=sandbox` and the exact test webhook URL above.
2. The two PayPal client credentials are present as secrets. Do not print or paste their values into logs, chat or Git.
3. The test D1 contains a configured `paypal_sandbox_webhook_id` value. Inspect only whether it exists; do not expose the identifier.
4. The Worker route `POST /api/payments/webhook` is reachable on the test hostname.
5. The cron trigger `* * * * *` is enabled on the test Worker.
6. Contract tests and the live staging/mobile workflow pass.
7. Use a PayPal Sandbox buyer account and a small test budget. Do not use a real payment instrument.

For an existing payment with `PENDING_REVIEW`, use **Check PayPal status** in Owner Studio. Do not click **Continue to PayPal** again, and do not create a replacement order while the original capture is unresolved.

## Useful official references

- [PayPal Orders v2 capture status](https://developer.paypal.com/api/orders/v2/definitions/capture)
- [PayPal Payments v2 capture status](https://developer.paypal.com/api/payments/v2/definitions/capture_status/)
- [Subscribe to PayPal checkout webhooks](https://developer.paypal.com/payment-methods/webhooks/)
