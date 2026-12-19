import { createHash } from 'node:crypto';
import { COMPACT_BUNDLE_BASE_CENTS, COMPACT_BUNDLE_CURRENCY, COMPACT_BUNDLE_TAX_CODE } from '../shared/compact-bundle-catalog.mjs';

// 2026-12-19, private Drive release readback and inactive Stripe catalog.
// Digests identify content, not a public download or a rights declaration.
// Keep the original customer files and their private Drive identifiers out of Git.
const PINS = new Map([
  ['A', ['price_1UoHcYPKr4joNbEczJPqkGFl', 72309, '03e19e5b9d6479681fb19a7d239bf0104cde5b61d06812e1b9166d9877cf6f16']],
  ['B', ['price_1UoHcbPKr4joNbEc8UJIr4H1', 73350, '6089fc3dc1c86b4cf74b407ba7ddb00a614f3f9da459293acf84d42dc72b95a3']],
  ['C', ['price_1UoHccPKr4joNbEco4u8aYQ9', 71830, 'aa020dcf0d49397c4a935397835f7b9bf87bac8522f40313de15ebc4419633ed']],
  ['D', ['price_1UoHccPKr4joNbEc1AWhddx3', 72229, 'ac9a7e18324a845e938467b1eab0a154ba10828146478398584360b1db6fadc1']],
  ['E', ['price_1UoHcdPKr4joNbEcEfGnt3dF', 74559, '4f5a93d320f406342366a46201287048797f02f19dc40b6b7f774b3ce068473a']],
]);
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;
const LIVE_CHECKOUT_ID = /^cs_live_[a-zA-Z0-9]{12,200}$/u;
const INTENT_ID = /^pi_[a-zA-Z0-9]{8,200}$/u;
const CHARGE_ID = /^ch_[a-zA-Z0-9]{8,200}$/u;
const PROMOTION_ID = /^promo_[a-zA-Z0-9]{6,96}$/u;

export function compactReleasePin(sku) {
  const values = PINS.get(sku);
  if (!values) return null;
  const [priceId, bytes, sha256] = values;
  return { sku, priceId, bytes, sha256, productId: 'prod_cai_compact_' + sku.toLowerCase() };
}
export function admitCompactPrivatePdf(sku, body) {
  const expected = compactReleasePin(sku);
  return Boolean(expected && Buffer.isBuffer(body) && body.length === expected.bytes &&
    body.subarray(0, 5).toString('ascii') === '%PDF-' &&
    createHash('sha256').update(body).digest('hex') === expected.sha256);
}
export function admitCompactStripePrice(sku, price) {
  const item = compactReleasePin(sku);
  return Boolean(item && price?.id === item.priceId && price.livemode === true && price.active === true &&
    price.type === 'one_time' && price.currency === COMPACT_BUNDLE_CURRENCY &&
    price.unit_amount === COMPACT_BUNDLE_BASE_CENTS && price.tax_behavior === 'exclusive' &&
    price.product?.id === item.productId && price.product?.livemode === true &&
    price.product?.tax_code === COMPACT_BUNDLE_TAX_CODE && price.product?.active === true &&
    price.product?.metadata?.catalog_sku === 'compact-' + item.sku && price.product?.default_price === item.priceId);
}

/**
 * Verify only provider-fetched, live evidence. The caller must first verify
 * the webhook signature, fetch the exact event Checkout ID and pass the
 * independently verified, account-bound consent record from its order store.
 * A success redirect or client payload is never a payment proof.
 */
export function compactGrantFromStripe({ session, lineItems, intent, charge, order, approvedTrialPromoId }) {
  const sku = order?.sku;
  const pin = compactReleasePin(sku);
  if (!pin || !UUID.test(order.userId) || !UUID.test(order.id) ||
      !['purchase', 'trial'].includes(order.kind) || order.releaseSha256 !== pin.sha256 ||
      order.termsAccepted !== true || order.immediateDelivery !== true || order.withdrawalAcknowledged !== true ||
      !LIVE_CHECKOUT_ID.test(session?.id) || order.checkoutSessionId !== session.id ||
      session.client_reference_id !== order.id || session.metadata?.order_id !== order.id ||
      session.metadata?.release_sha256 !== pin.sha256 || session.metadata?.campaign !== order.kind ||
      session.metadata?.catalog_sku !== 'compact-' + sku ||
      session.livemode !== true || session.status !== 'complete' || session.mode !== 'payment' ||
      session.currency !== COMPACT_BUNDLE_CURRENCY || session.amount_subtotal !== COMPACT_BUNDLE_BASE_CENTS ||
      session.automatic_tax?.enabled !== true || session.automatic_tax?.status !== 'complete' ||
      lineItems?.has_more !== false || !Array.isArray(lineItems.data) || lineItems.data.length !== 1) return null;
  const [line] = lineItems.data;
  if (line.quantity !== 1 || line.price?.id !== pin.priceId || line.price?.product !== pin.productId ||
      line.price?.type !== 'one_time' || line.price?.currency !== COMPACT_BUNDLE_CURRENCY ||
      line.price?.unit_amount !== COMPACT_BUNDLE_BASE_CENTS || line.price?.tax_behavior !== 'exclusive') return null;

  if (order.kind === 'trial') {
    if (sku !== 'A' || !PROMOTION_ID.test(approvedTrialPromoId ?? '') ||
        session.amount_total !== 0 || session.total_details?.amount_discount !== COMPACT_BUNDLE_BASE_CENTS ||
        session.total_details?.amount_tax !== 0 || session.payment_status !== 'no_payment_required' ||
        session.payment_intent !== null || !Array.isArray(session.discounts) || session.discounts.length !== 1 ||
        session.discounts[0].promotion_code !== approvedTrialPromoId) return null;
  } else {
    const tax = session.total_details?.amount_tax;
    if (!Number.isSafeInteger(tax) || tax < 0 || session.amount_total !== COMPACT_BUNDLE_BASE_CENTS + tax ||
        session.total_details?.amount_discount !== 0 || session.payment_status !== 'paid' ||
        !INTENT_ID.test(session.payment_intent) || intent?.id !== session.payment_intent ||
        intent.livemode !== true || intent.status !== 'succeeded' || intent.currency !== COMPACT_BUNDLE_CURRENCY ||
        intent.amount_received !== session.amount_total || !CHARGE_ID.test(intent.latest_charge) ||
        charge?.id !== intent.latest_charge || charge.payment_intent !== intent.id || charge.livemode !== true ||
        charge.paid !== true || charge.refunded !== false || charge.disputed !== false ||
        charge.amount_refunded !== 0 || charge.currency !== COMPACT_BUNDLE_CURRENCY ||
        charge.amount !== session.amount_total) return null;
  }
  return {
    _user_id: order.userId, _sku: sku, _kind: order.kind, _session_id: session.id,
    _release_sha256: pin.sha256, _payment_intent_id: order.kind === 'purchase' ? session.payment_intent : null,
  };
}
