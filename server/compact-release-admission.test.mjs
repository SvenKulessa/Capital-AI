import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compactReleasePin, admitCompactPrivatePdf, admitCompactStripePrice, compactGrantFromStripe,
} from './compact-release-admission.mjs';

const pin = compactReleasePin('A');
const userId = '11111111-1111-4111-8111-111111111111';
const orderId = '22222222-2222-4222-8222-222222222222';
const sessionId = 'cs_live_fixture0123456789';
const paymentIntentId = 'pi_fixture01234567';
const chargeId = 'ch_fixture01234567';
const promoId = 'promo_fixture01234567';
function fixture(kind = 'purchase') {
  const trial = kind === 'trial';
  return {
    order: { id: orderId, userId, checkoutSessionId: sessionId, sku: 'A', kind, releaseSha256: pin.sha256,
      termsAccepted: true, immediateDelivery: true, withdrawalAcknowledged: true },
    approvedTrialPromoId: promoId,
    session: { id: sessionId, livemode: true, status: 'complete', mode: 'payment', client_reference_id: orderId,
      metadata: { order_id: orderId, release_sha256: pin.sha256, campaign: kind, catalog_sku: 'compact-A' },
      automatic_tax: { enabled: true, status: 'complete' }, currency: 'eur', amount_subtotal: 4900,
      amount_total: trial ? 0 : 5243, total_details: { amount_discount: trial ? 4900 : 0, amount_tax: trial ? 0 : 343 },
      discounts: trial ? [{ promotion_code: promoId }] : [], payment_status: trial ? 'no_payment_required' : 'paid',
      payment_intent: trial ? null : paymentIntentId },
    lineItems: { has_more: false, data: [{ quantity: 1, price: { id: pin.priceId, product: pin.productId,
      type: 'one_time', currency: 'eur', unit_amount: 4900, tax_behavior: 'exclusive' } }] },
    intent: { id: paymentIntentId, livemode: true, status: 'succeeded', currency: 'eur',
      amount_received: 5243, latest_charge: chargeId },
    charge: { id: chargeId, livemode: true, paid: true, refunded: false, disputed: false,
      amount_refunded: 0, currency: 'eur', amount: 5243, payment_intent: paymentIntentId },
  };
}

test('Compact release admission distinguishes all five exact releases and rejects substitute bytes', () => {
  const pins = ['A','B','C','D','E'].map(compactReleasePin);
  assert.equal(new Set(pins.map(p => p.sha256)).size, 5);
  assert.equal(new Set(pins.map(p => p.priceId)).size, 5);
  assert.equal(compactReleasePin('__proto__'), null);
  const bytes = Buffer.alloc(pin.bytes);
  bytes.write('%PDF-');
  assert.equal(admitCompactPrivatePdf('A', bytes), false);
  assert.equal(admitCompactPrivatePdf('A', bytes.toString('base64')), false);
  const price = { id: pin.priceId, livemode: true, active: true, type: 'one_time', currency: 'eur',
    unit_amount: 4900, tax_behavior: 'exclusive', product: { id: pin.productId,
      livemode: true, active: true, metadata: { catalog_sku: 'compact-A' },
      tax_code: 'txcd_10302000', default_price: pin.priceId } };
  assert.equal(admitCompactStripePrice('A', price), true);
  assert.equal(admitCompactStripePrice('A', { ...price, product: { ...price.product, active: false } }), false);
  assert.equal(admitCompactStripePrice('B', price), false);
});

test('Compact paid evidence must match order, provider Checkout data, tax, line and unreversed charge', () => {
  const candidate = fixture();
  assert.deepEqual(compactGrantFromStripe(candidate), { _user_id: userId, _sku: 'A', _kind: 'purchase',
    _session_id: sessionId, _release_sha256: pin.sha256, _payment_intent_id: paymentIntentId });
  for (const corrupt of [
    x => { x.session.livemode = false; }, x => { x.session.id = 'cs_test_fixture0123456789'; },
    x => { x.order.termsAccepted = false; }, x => { x.order.checkoutSessionId = 'cs_live_other0123456789'; },
    x => { x.session.client_reference_id = userId; }, x => { x.session.automatic_tax.status = 'failed'; },
    x => { x.lineItems.data[0].quantity = 2; }, x => { x.lineItems.data[0].price.tax_behavior = 'inclusive'; },
    x => { x.charge.amount_refunded = 1; }, x => { x.charge.disputed = true; }, x => { x.intent.amount_received = 4900; },
  ]) {
    const changed = fixture();
    corrupt(changed);
    assert.equal(compactGrantFromStripe(changed), null);
  }
});

test('Compact trial requires approved real 100 percent promotion, zero total and no debit', () => {
  assert.deepEqual(compactGrantFromStripe(fixture('trial')), { _user_id: userId, _sku: 'A', _kind: 'trial',
    _session_id: sessionId, _release_sha256: pin.sha256, _payment_intent_id: null });
  for (const corrupt of [
    x => { x.session.payment_intent = paymentIntentId; },
    x => { x.session.discounts[0].promotion_code = 'promo_other0123456789'; },
    x => { x.session.amount_total = 1; }, x => { x.session.total_details.amount_discount = 0; },
    x => { x.order.sku = 'B'; }, x => { x.session.mode = 'subscription'; },
    x => { delete x.session.total_details; },
  ]) {
    const changed = fixture('trial');
    corrupt(changed);
    assert.equal(compactGrantFromStripe(changed), null);
  }
});
