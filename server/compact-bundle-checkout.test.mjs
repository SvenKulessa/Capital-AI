import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createCompactBundleCheckout } from './compact-bundle-checkout.mjs';

const origin = 'https://capital-ai.online';
const route = '/api/billing/compact-bundles/';
const key = 'rk_test_exampleFixtureOnly1234';
const priceId = 'price_Testa123456789';
const sessionId = 'cs_test_a1234567890123456789';
const ownerAuth = {
  sameOrigin: req => req.headers.origin === origin,
  verify: async () => ({ userId: 'owner-fixture', emailVerified: true }),
  authorizeIamRole: async (_req, _res, role) => role === 'owner',
};
const testEnv = {
  STRIPE_COMPACT_TEST_CHECKOUT_ENABLED: 'true', STRIPE_COMPACT_TEST_SECRET_KEY: key,
  ...Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map((l, i) => ['STRIPE_COMPACT_TEST_PRICE_' + l, i ? 'price_Testb12345678' + i : priceId])),
};
const price = {
  id: priceId, active: true, livemode: false, type: 'one_time', currency: 'eur',
  unit_amount: 4900, tax_behavior: 'exclusive',
  product: { active: true, livemode: false, tax_code: 'txcd_10302000', metadata: { catalog_sku: 'compact-A' } },
};
const session = { id: sessionId, livemode: false, mode: 'payment', url: 'https://checkout.stripe.com/c/pay/' + sessionId + '#opaque' };

async function invoke(app, suffix, { method = 'POST', payload = { bundle: 'A' }, from = origin } = {}) {
  const request = Readable.from([Buffer.from(JSON.stringify(payload))]);
  request.method = method;
  request.headers = { 'content-type': 'application/json', origin: from };
  const headers = {};
  let answer;
  const handled = await app.handle(request, { setHeader: (k, v) => { headers[k] = v; } }, new URL(origin + route + suffix),
    (_res, status, data) => { answer = { status, data }; });
  assert.equal(handled, true);
  assert.equal(headers['Cache-Control'], 'private, no-store');
  return answer;
}

test('Compact: absent config, normal live key and misconfigured sandbox all fail before Stripe', async () => {
  for (const env of [{}, { ...testEnv, STRIPE_COMPACT_TEST_SECRET_KEY: 'rk_live_fixture1111111111' },
    { ...testEnv, STRIPE_COMPACT_TEST_PRICE_B: priceId }]) {
    const app = createCompactBundleCheckout({ env, auth: ownerAuth, fetchImpl: async () => assert.fail('Stripe must not be called') });
    assert.deepEqual((await invoke(app, 'readiness', { method: 'GET' })).data, { live: false, test: false });
    assert.equal((await invoke(app, 'checkout')).status, 503);
  }
});

test('Compact: non-owner, foreign origin and client-supplied prices are denied', async () => {
  const never = async () => assert.fail('Stripe must not be called');
  const app = createCompactBundleCheckout({ env: testEnv, fetchImpl: never, auth: ownerAuth });
  assert.equal((await invoke(app, 'checkout', { from: 'https://other.invalid' })).status, 403);
  assert.equal((await invoke(app, 'checkout', { payload: { bundle: 'A', price: 1 } })).status, 400);
  assert.equal((await invoke(app, 'checkout', { payload: { bundle: 'toString' } })).status, 400);
  const external = createCompactBundleCheckout({ env: testEnv, fetchImpl: never, auth: { ...ownerAuth, authorizeIamRole: async () => false } });
  assert.equal((await invoke(external, 'checkout')).status, 403);
  assert.deepEqual((await invoke(external, 'readiness', { method: 'GET' })).data, { live: false, test: false });
});

test('Compact: approved sandbox Checkout uses server price, automatic tax and no fulfillment', async () => {
  const calls = [];
  const app = createCompactBundleCheckout({ env: testEnv, auth: ownerAuth,
    fetchImpl: async (url, opts) => { calls.push([url, opts]); return Response.json(opts.method === 'POST' ? session : price); } });
  assert.deepEqual((await invoke(app, 'readiness', { method: 'GET' })).data, { live: false, test: true });
  assert.deepEqual(await invoke(app, 'checkout'), { status: 200, data: { mode: 'test', url: session.url } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], 'https://api.stripe.com/v1/prices/' + priceId + '?expand%5B%5D=product');
  assert.equal(calls[1][0], 'https://api.stripe.com/v1/checkout/sessions');
  const form = calls[1][1].body;
  assert.equal(form.get('line_items[0][price]'), priceId);
  assert.equal(form.get('automatic_tax[enabled]'), 'true');
  assert.equal(form.get('metadata[fulfillment]'), 'test_only_no_delivery');
  assert.equal(form.get('customer_email'), null);
  assert.equal(calls[1][1].redirect, 'error');
});

test('Compact: changed price, tax, bundle binding or external/live Checkout URL fail closed', async () => {
  for (const invalidPrice of [{ ...price, unit_amount: 1 }, { ...price, tax_behavior: 'inclusive' },
    { ...price, product: { ...price.product, metadata: { catalog_sku: 'compact-B' } } }]) {
    const app = createCompactBundleCheckout({ env: testEnv, auth: ownerAuth, fetchImpl: async (_url, opts) => {
      assert.equal(opts.method, 'GET'); return Response.json(invalidPrice);
    } });
    assert.equal((await invoke(app, 'checkout')).status, 503);
  }
  for (const invalidSession of [{ ...session, livemode: true }, { ...session, url: 'https://example.invalid/c/pay/' + sessionId }]) {
    const app = createCompactBundleCheckout({ env: testEnv, auth: ownerAuth, fetchImpl: async (_url, opts) =>
      Response.json(opts.method === 'POST' ? invalidSession : price) });
    assert.equal((await invoke(app, 'checkout')).status, 503);
  }
});

test('Mission 7 submits only Bundle A, uses the pinned sandbox promotion and validates an actual zero total', async () => {
  const env = { ...testEnv, STRIPE_COMPACT_TRIAL_TEST_ENABLED: 'true',
    STRIPE_COMPACT_TRIAL_TEST_CODE: 'UNIVERSE7', STRIPE_COMPACT_TRIAL_TEST_PROMOTION_ID: 'promo_Fixture1234' };
  const discounted = { ...session, currency: 'eur', amount_subtotal: 4900,
    amount_total: 0, total_details: { amount_discount: 4900 } };
  const calls = [];
  const app = createCompactBundleCheckout({ env, auth: ownerAuth,
    fetchImpl: async (url, opts) => { calls.push([url, opts]); return Response.json(opts.method === 'POST' ? discounted : price); } });
  assert.deepEqual((await invoke(app, 'readiness', { method: 'GET' })).data,
    { live: false, test: true, trialTest: { code: 'UNIVERSE7', days: 7 } });
  assert.equal((await invoke(app, 'trial-checkout', { payload: { code: 'OTHER' } })).status, 400);
  assert.equal(calls.length, 0);
  assert.deepEqual(await invoke(app, 'trial-checkout', { payload: { code: 'UNIVERSE7' } }),
    { status: 200, data: { mode: 'test', url: session.url, amountTotal: 0 } });
  const form = calls[1][1].body;
  assert.equal(form.get('mode'), 'payment');
  assert.equal(form.get('line_items[0][price]'), priceId);
  assert.equal(form.get('discounts[0][promotion_code]'), 'promo_Fixture1234');
  assert.equal(form.get('metadata[fulfillment]'), 'test_only_no_delivery');
  assert.equal(form.get('subscription_data[trial_period_days]'), null);
  const disallowPaid = createCompactBundleCheckout({ env, auth: ownerAuth,
    fetchImpl: async (_url, opts) => Response.json(opts.method === 'POST' ? { ...discounted, amount_total: 1 } : price) });
  assert.equal((await invoke(disallowPaid, 'trial-checkout', { payload: { code: 'UNIVERSE7' } })).status, 503);
  const closed = createCompactBundleCheckout({ env: testEnv, auth: ownerAuth, fetchImpl: async () => assert.fail() });
  assert.equal((await invoke(closed, 'trial-checkout', { payload: { code: 'UNIVERSE7' } })).status, 503);
  const nonOwner = createCompactBundleCheckout({ env, auth: { ...ownerAuth, authorizeIamRole: async () => false }, fetchImpl: async () => assert.fail() });
  assert.deepEqual((await invoke(nonOwner, 'readiness', { method: 'GET' })).data, { live: false, test: false });
});
