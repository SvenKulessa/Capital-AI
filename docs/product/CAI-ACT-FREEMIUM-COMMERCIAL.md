# CAI-ACT Freemium commercial candidate

Baseline dd12e714c47b06549d307cde262eec3e94d3c8f2. User-bound licensing reuses signed OAuth admission and existing stored-subscription normalization. A private WeakMap binds genuine server admissions to the verified subject; no raw identity serialized. Owner exemption remains separate from customer tiers. The candidate function is not wired into public MCP, checkout, database or production entitlement routes. Its injected reader is a fixture boundary, not a proven Stripe integration. Existing billing catalog and Gumroad products remain unchanged. No live or test Stripe objects created.

## Pricing hypotheses (EUR cents)
Free 0; Professional 1990 monthly / 19900 annual; Business 3990 monthly / 39900 annual. Owner 0 private only. No validated willingness-to-pay or live price IDs. Website external checkout is a future gate. Public plugin checkout/upselling remain disabled pending marketplace review.

## Release gates
Verified account-specific product price IDs; authenticated Stripe sandbox webhook verification, replay/refund/revocation tests; customer isolation end-to-end, marketplace and consumer/legal/tax review; price validation. Distribution: website, LinkedIn, YouTube, Gumroad existing complementary products, Product Hunt after beta, GitHub documentation, X and TikTok. No publication or spending.

## Rollback
Revert PR. No live state changes. Native OAuth and lifecycle test suites cover the candidate; actual customer access remains HOLD.

## E02 sandbox hardening
Product-specific four-price allowlist excludes existing billing catalog prices. Raw HMAC verification, 300-second timestamp tolerance, duplicate event rejection, conservative stale-event denial and refund/revocation latch are pure synthetic fixture controls. The reducer is not a webhook endpoint; no durable transaction, real Stripe event, authoritative provider readback or sandbox catalog has been proven. Live account untouched. Partial refunds conservatively revoke the candidate; production policy requires review.
