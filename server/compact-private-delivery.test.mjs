import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompactPrivateDelivery } from './compact-private-delivery.mjs';
import { compactReleasePin } from './compact-release-admission.mjs';

const userId = '11111111-1111-4111-8111-111111111111';
const auth = { verify: async () => ({ userId, emailVerified: true }) };
const env = { COMPACT_PRIVATE_DELIVERY_ENABLED: 'true', SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_fixture_only_abcdefghijklmnop123' };
const pin = compactReleasePin('A');

async function invoke(app, sku = 'A', method = 'GET') {
  let answer;
  const headers = {};
  const res = {
    setHeader: (k,v) => { headers[k] = v; },
    writeHead(status) { answer = { status }; },
    end() {},
  };
  const path = '/api/billing/compact-bundles/download/' + sku;
  const handled = await app.handle({ method }, res, new URL('https://capital-ai.online' + path),
    (_res, status, data) => { answer = { status, data }; });
  assert.equal(handled, true);
  assert.equal(headers['Cache-Control'], 'private, no-store');
  return answer;
}

test('Compact private delivery is off by default and rejects unexpected methods, origins and SKUs before access', async () => {
  const never = async () => assert.fail('no upstream request permitted');
  assert.equal((await invoke(createCompactPrivateDelivery({ env: {}, auth, fetchImpl: never }))).status, 503);
  const external = createCompactPrivateDelivery({ env: { ...env, SUPABASE_URL: 'https://unknown.example' }, auth, fetchImpl: never });
  assert.equal((await invoke(external)).status, 503);
  const app = createCompactPrivateDelivery({ env, auth, fetchImpl: never });
  assert.equal((await invoke(app, 'A', 'POST')).status, 405);
  assert.equal((await invoke(app, 'B%2F..%2FA')).status, 404);
  const noAuth = createCompactPrivateDelivery({ env, fetchImpl: never, auth: { verify: async () => null } });
  assert.equal((await invoke(noAuth)).status, 401);
});

test('Compact private delivery binds identity server-side and never fetches a PDF for trial, wrong SKU or wrong hash', async () => {
  for (const payload of [
    { trialUntil: '2099-01-01', purchases: [] },
    { purchases: [{ sku: 'B', sha256: pin.sha256 }] },
    { purchases: [{ sku: 'A', sha256: '0'.repeat(64) }] },
  ]) {
    const calls = [];
    const app = createCompactPrivateDelivery({ env, auth, fetchImpl: async (url, opts) => {
      calls.push(url);
      assert.equal(opts.redirect, 'error');
      assert.deepEqual(JSON.parse(opts.body), { _user_id: userId });
      return Response.json(payload);
    } });
    assert.equal((await invoke(app)).status, 403);
    assert.deepEqual(calls, [env.SUPABASE_URL + '/rest/v1/rpc/capital_ai_compact_access']);
  }
});

test('Compact paid grant still refuses a replaced or oversized object at the exact private path', async () => {
  for (const size of [pin.bytes, pin.bytes + 1]) {
    const calls = [];
    const data = Buffer.alloc(size);
    data.write('%PDF-');
    const app = createCompactPrivateDelivery({ env, auth, fetchImpl: async (url, opts) => {
      assert.equal(opts.redirect, 'error');
      calls.push(url);
      if (opts.method === 'POST') return Response.json({ purchases: [{ sku: 'A', sha256: pin.sha256 }] });
      return new Response(data, { headers: { 'Content-Type': 'application/pdf' } });
    } });
    assert.equal((await invoke(app)).data.error, 'compact_artifact_not_verified');
    assert.equal(calls[1], env.SUPABASE_URL + '/storage/v1/object/authenticated/compact-bundle-releases/A/' + pin.sha256 + '.pdf');
    assert.equal(calls.some(url => url.includes('/public/') || url.includes('drive.google')), false);
  }
});


test('every allowed SKU uses only its fixed authenticated release object', async () => {
  for (const sku of ['A', 'B', 'C', 'D', 'E']) {
    const {sha256} = compactReleasePin(sku);
    const calls = [];
    const app = createCompactPrivateDelivery({ env, auth, fetchImpl: async (target, options) => {
      calls.push(target);
      assert.equal(new URL(target).origin, env.SUPABASE_URL);
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.apikey, env.SUPABASE_SECRET_KEY);
      return options.method === 'POST'
        ? Response.json({ purchases: [{sku, sha256}] })
        : new Response(null, {status: 404});
    } });
    assert.equal((await invoke(app, sku)).data.error, 'compact_artifact_not_verified');
    assert.deepEqual(calls, [
      env.SUPABASE_URL + '/rest/v1/rpc/capital_ai_compact_access',
      env.SUPABASE_URL + '/storage/v1/object/authenticated/compact-bundle-releases/' + sku + '/' + sha256 + '.pdf',
    ]);
  }
});
