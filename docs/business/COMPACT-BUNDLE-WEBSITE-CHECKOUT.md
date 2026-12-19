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

## Mission 7 coupon draft

Use `UNIVERSE7` as the sandbox campaign code. No provider coupon or public
promotion is created by a merge. In the Stripe sandbox, configure a single-use,
100% discount limited to Bundle A, provide its promotion object as
`STRIPE_COMPACT_TRIAL_TEST_PROMOTION_ID`, and the display code as
`STRIPE_COMPACT_TRIAL_TEST_CODE`. Set `STRIPE_COMPACT_TRIAL_TEST_ENABLED=true`
only for a verified owner QA deployment; the app validates the actual 0 EUR
session before returning a URL. An anonymous visitor only sees a Bundle A
navigation link, never a coupon advertisement or live purchase CTA.

A real trial needs a separate account-bound grant that starts after verified
0 EUR completion, expires after 168 hours, and is issued at most once per
account. Scope is the customer-facing Learning Hub and online Bundle A access,
with no billing conversion, no rights elevation and no permanent PDF download.
The pre-existing three-day Enterprise trial must not be changed or reused as an
authorization shortcut. Until both grants and expiry are tested against the real
services, don't advertise the coupon or claim trial access.

## Production groundwork in this PR

- A release manifest binds the five Stripe live product/price identities
  (still inactive) to immutable SHA-256 digests and sizes of the private PDFs.
- The migration creates a private Storage bucket and service-only grants
  with fixed 168-hour Mission 7 eligibility, one claim per account,
  mode isolation, idempotent fulfillment and refund-before-payment safety.
  The existing paid and Enterprise learning rules are retained.
- The production evidence validator requires provider-fetched, live Checkout
  evidence bound to a reserved authenticated order and confirmed licence and
  consent. It must only be invoked after signature verification.
- The download BFF is disabled unless `COMPACT_PRIVATE_DELIVERY_ENABLED=true`.
  Even then it verifies the account and paid grant, reads a bounded object
  through authenticated Storage, checks the exact release bytes and streams
  the PDF as an attachment without leaking a public or signed Storage URL.
  Trial access does not unlock any permanent PDF download.

Still needed: wiring a live checkout order/confirmation store and signed
webhook consumer to the validator, protected online-only Bundle A trial
reader, deployment of the explicitly approved migration and private objects,
fresh sandbox E2E and controlled Stripe activation. The migration and
files are not applied by merging; leave the live CTA and coupon off.
