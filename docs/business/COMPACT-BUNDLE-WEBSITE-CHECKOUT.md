# Bundle Compact A–E: Website purchase candidate

Scope: PR #1374, five separate EUR one-time products, badges and the Zusatzprodukte tab.
The public cards retain Gumroad until direct delivery is proved. The Stripe live
catalog entries are not activated by this code or by merging this PR.

## Stripe sandbox (owner only)

Use a separate Stripe sandbox and a test-only Stripe credential, supplied privately
as `STRIPE_COMPACT_TEST_SECRET_KEY`. Never use the production key here. In the
sandbox each active product needs tax code `txcd_10302000`, product metadata
`catalog_sku=compact-A` (through E), and one active 49 EUR exclusive one-time price.
Configure the five sandbox price IDs in `STRIPE_COMPACT_TEST_PRICE_A` through
`STRIPE_COMPACT_TEST_PRICE_E`. Enable `STRIPE_COMPACT_TEST_CHECKOUT_ENABLED=true`
only in a controlled owner-test environment. Sandbox automatic tax requires its
own configuration. No real card details, buyer emails/files, or live payments.

The preview route makes a server-side price/tax/SKU check before requesting a
Stripe-hosted test session. Verified owner role and same origin are required.
Foreign origins, invalid identity, mixed-mode credentials and wrong redirect
origins fail closed. No PDF delivery, entitlement or case closure is claimed.

## Still required before direct sales

- Approved direct-sale terms and product-specific licensing for the exact release,
  buyer-facing totals and tax evidence, and separate digital delivery consent.
- Versioned checksummed private PDF storage, with no public or shareable Drive link.
- Signed, idempotent fulfillment, durable confirmation and product-specific,
  account-bound downloads. Revoke future access on refund/dispute.
- One actual sandbox purchase through to delivery and refund for each mapped SKU,
  including wrong account, wrong/revoked SKU, repeat delivery and expired flow checks.
  Verify any production activation separately; no deploy setting is changed here.
