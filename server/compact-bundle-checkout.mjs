import { boundedJson, createLimiter, readJson } from './http-security.mjs';
import { COMPACT_BUNDLES, COMPACT_BUNDLE_BASE_CENTS, COMPACT_BUNDLE_CURRENCY, COMPACT_BUNDLE_TAX_CODE } from '../shared/compact-bundle-catalog.mjs';

const API = '/api/billing/compact-bundles/';
const STRIPE_API = 'https://api.stripe.com/v1';
const RETURN_URL = 'https://capital-ai.online/pricing';
const SAFE_PRICE_ID = /^price_[a-zA-Z0-9]{6,96}$/u;
const SAFE_TEST_SESSION = /^cs_test_[a-zA-Z0-9]{12,200}$/u;

function trustedStripeCheckoutUrl(value, sessionId) {
  try {
    const url = new URL(value);
    return url.origin === 'https://checkout.stripe.com' && !url.username && !url.password &&
      url.pathname === '/c/pay/' + sessionId;
  } catch { return false; }
}

/**
 * Owner-only Stripe sandbox. Independent of production Stripe credentials,
 * with no fulfillment side effects. Keep live disabled until buyer-bound
 * private delivery, durable confirmation, tax disclosure and revocation
 * have independent end-to-end admission.
 */
export function createCompactBundleCheckout({ env = process.env, auth, fetchImpl = fetch } = {}) {
  const key = String(env.STRIPE_COMPACT_TEST_SECRET_KEY || '');
  const priceIds = Object.fromEntries(COMPACT_BUNDLES.map(({ id }) =>
    [id, String(env['STRIPE_COMPACT_TEST_PRICE_' + id] || '')]));
  const enabled = env.STRIPE_COMPACT_TEST_CHECKOUT_ENABLED === 'true' &&
    /^(?:sk|rk)_test_[a-zA-Z0-9]{10,250}$/u.test(key) &&
    Object.values(priceIds).every(id => SAFE_PRICE_ID.test(id)) &&
    new Set(Object.values(priceIds)).size === COMPACT_BUNDLES.length;
  const code = String(env.STRIPE_COMPACT_TRIAL_TEST_CODE || '');
  const promo = String(env.STRIPE_COMPACT_TRIAL_TEST_PROMOTION_ID || '');
  const trialEnabled = enabled && env.STRIPE_COMPACT_TRIAL_TEST_ENABLED === 'true' &&
    /^[A-Z0-9-]{5,24}$/u.test(code) && /^promo_[a-zA-Z0-9]{6,96}$/u.test(promo);
  const allow = createLimiter(4, 60_000);

  async function stripe(path, body) {
    return boundedJson(await fetchImpl(STRIPE_API + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
      headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
      ...(body ? { body } : {}),
    }));
  }

  async function owner(req, res) {
    const user = await auth?.verify?.(req, res);
    if (!user?.userId || user.emailVerified !== true || !await auth?.authorizeIamRole?.(req, res, 'owner')) return null;
    return user;
  }

  return {
    async handle(req, res, url, json) {
      if (!url.pathname.startsWith(API)) return false;
      res.setHeader('Cache-Control', 'private, no-store');
      if (url.pathname === API + 'readiness' && req.method === 'GET') {
        let canTest = false;
        try { canTest = enabled && Boolean(await owner(req, res)); }
        catch { /* Fail closed without disclosing service details. */ }
        json(res, 200, { live: false, test: canTest, ...(canTest && trialEnabled ? { trialTest: { code, days: 7 } } : {}) }); return true;
      }
      const isTrial = url.pathname === API + 'trial-checkout';
      if (!isTrial && url.pathname !== API + 'checkout') { json(res, 404, { error: 'not_found' }); return true; }
      if (req.method !== 'POST') { json(res, 405, { error: 'method_not_allowed' }); return true; }
      if (!enabled || (isTrial && !trialEnabled)) { json(res, 503, { error: 'compact_checkout_not_released' }); return true; }
      if (!auth?.sameOrigin?.(req)) { json(res, 403, { error: 'origin_invalid' }); return true; }
      try {
        const user = await owner(req, res);
        if (!user) { json(res, 403, { error: 'owner_test_only' }); return true; }
        if (!allow(user.userId)) { json(res, 429, { error: 'try_later' }); return true; }
        let input;
        try { input = await readJson(req, 500); }
        catch { json(res, 400, { error: 'invalid_checkout_request' }); return true; }
        if (!input || Object.keys(input).length !== 1 ||
            (isTrial ? input.code !== code : !COMPACT_BUNDLES.some(bundle => bundle.id === input.bundle))) {
          json(res, 400, { error: isTrial ? 'invalid_trial_code' : 'invalid_bundle' }); return true;
        }
        const bundleId = isTrial ? 'A' : input.bundle;
        const priceId = priceIds[bundleId];
        const price = await stripe('/prices/' + priceId + '?expand%5B%5D=product');
        if (price.livemode !== false || price.active !== true || price.id !== priceId ||
          price.type !== 'one_time' || price.currency !== COMPACT_BUNDLE_CURRENCY ||
          price.unit_amount !== COMPACT_BUNDLE_BASE_CENTS || price.tax_behavior !== 'exclusive' ||
          price.product?.livemode !== false || price.product?.active !== true ||
          price.product?.tax_code !== COMPACT_BUNDLE_TAX_CODE ||
          price.product?.metadata?.catalog_sku !== 'compact-' + bundleId) {
          json(res, 503, { error: 'compact_price_not_ready' }); return true;
        }
        const session = await stripe('/checkout/sessions', new URLSearchParams({
          mode: 'payment',
          success_url: RETURN_URL + '?compact_test=complete',
          cancel_url: RETURN_URL + '?compact_test=cancelled',
          'line_items[0][price]': priceId,
          'line_items[0][quantity]': '1',
          'automatic_tax[enabled]': 'true',
          billing_address_collection: 'required',
          'metadata[catalog_sku]': 'compact-' + bundleId,
          'metadata[fulfillment]': 'test_only_no_delivery',
          ...(isTrial ? { 'discounts[0][promotion_code]': promo, 'metadata[campaign]': 'compact-learning-7d-test' } : {}),
        }));
        if (session.livemode !== false || session.mode !== 'payment' || !SAFE_TEST_SESSION.test(session.id) ||
            !trustedStripeCheckoutUrl(session.url, session.id)) throw new Error('test_session_unverified');
        if (isTrial && (session.currency !== COMPACT_BUNDLE_CURRENCY ||
          session.amount_subtotal !== COMPACT_BUNDLE_BASE_CENTS || session.amount_total !== 0 ||
          session.total_details?.amount_discount !== COMPACT_BUNDLE_BASE_CENTS)) throw new Error('trial_discount_unverified');
        json(res, 200, { url: session.url, mode: 'test', ...(isTrial ? { amountTotal: 0 } : {}) });
      } catch {
        json(res, 503, { error: 'compact_checkout_unavailable' });
      }
      return true;
    },
  };
}
