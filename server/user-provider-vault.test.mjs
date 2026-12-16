import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import { binanceSignature, createUserProviderVault, krakenSignature, krakenFuturesSignature } from './user-provider-vault.mjs';

const env = {
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SECRET_KEY: 'sb_secret_test_0123456789012345678901234567890123456789',
  AUTH_COOKIE_SIGNING_SECRET: 'test-cookie-signing-secret-0123456789abcdef',
};
const auth = {
  verify: async () => ({ userId: '11111111-1111-1111-1111-111111111111' }),
  sameOrigin: () => true,
};
const secret = 'aGVsbG8tdGVzdC1zZWNyZXQtdGhhdC1pcy1sb25nLWVub3VnaA==';

function request(method, body = null) {
  const stream = Readable.from(body == null ? [] : [Buffer.from(JSON.stringify(body), 'utf8')]);
  stream.method = method;
  stream.headers = { origin: 'https://capital.example', 'content-type': 'application/json' };
  return stream;
}
function responseHarness() {
  const headers = new Map();
  return {
    setHeader(name, value) { headers.set(String(name).toLowerCase(), value); },
    getHeader(name) { return headers.get(String(name).toLowerCase()); },
  };
}
async function invoke(vault, method, body, path='/api/profile/provider-connections/kraken') {
  let status = 0;
  let payload;
  await vault.handle(
    request(method, body),
    responseHarness(),
    new URL('https://capital.example' + path),
    (_res, nextStatus, nextPayload) => { status = nextStatus; payload = nextPayload; },
  );
  return { status, payload };
}

test('Kraken Spot signing matches the published API-Sign test vector', () => {
  const signature = krakenSignature(
    '/0/private/AddOrder',
    { nonce: '1616492376594', ordertype: 'limit', pair: 'XBTUSD', price: '37500', type: 'buy', volume: '1.25' },
    'kQH5HW/8p1uGOVjbgWA7FunAmGO8lsSUXNsu3eow76sz84Q18fWxnyRzBHCd3pd5nE9qa99HAZtuZuj6F1huXg==',
  );
  assert.equal(signature, '4/dpxb3iT4tp/ZCVEwSnEsLxx0bqyhLpdfOpc6fn7OR8+UClSV5n9E6aSS8MPtnRfp32bAb0nmbRn6H8ndwLUQ==');
});

test('Kraken Futures signing binds payload, nonce and endpoint path', () => {
  const endpoint='/api/auth/v1/api-keys/v3/check';
  const nonce='1700000000000';
  const digest=createHash('sha256').update(nonce + endpoint).digest();
  const expected=createHmac('sha512',Buffer.from(secret,'base64')).update(digest).digest('base64');
  assert.equal(krakenFuturesSignature(endpoint,'',nonce,secret),expected);
});

test('DEC03/04: retired Spot and Futures enrollment and balance deny before any provider or Vault I/O', async () => {
  let calls = 0;
  const vault = createUserProviderVault({ env, auth, fetchImpl: async () => { calls++; throw Error('unexpected I/O'); } });
  for (const credentialFamily of ['spot', 'futures']) {
    const result = await invoke(vault, 'PUT', { credentialFamily, apiKey: 'fixture-key', apiSecret: secret, allowTrading: true });
    assert.equal(result.status, 410);
    assert.equal(result.payload.error, 'kraken_permanently_disabled');
  }
  assert.equal((await invoke(vault, 'GET', null, '/api/profile/provider-connections/kraken/balance')).status, 410);
  assert.equal(calls, 0);
});

test('DEC11: authenticated same-origin historical Kraken deletion remains available', async () => {
  let calls = 0;
  const vault = createUserProviderVault({ env, auth, fetchImpl: async (url, init) => {
    calls++;
    assert.match(String(url), /capital_ai_delete_user_provider_secret$/);
    assert.deepEqual(JSON.parse(init.body), { _user_id: '11111111-1111-1111-1111-111111111111', _provider: 'kraken' });
    return new Response('null', { status: 200 });
  } });
  assert.equal((await invoke(vault, 'DELETE')).status, 200);
  assert.equal(calls, 1);
  const denied = createUserProviderVault({ env, auth: { ...auth, sameOrigin: () => false }, fetchImpl: async () => { calls++; throw Error('unexpected'); } });
  assert.equal((await invoke(denied, 'DELETE')).status, 403);
  assert.equal(calls, 1);
});

test('BYOK routes fail closed before provider or Vault I/O without verified session', async () => {
  let networkCalls=0;
  const vault=createUserProviderVault({
    env,
    fetchImpl:async()=>{networkCalls+=1; throw new Error('must not run');},
    auth:{verify:async()=>null,sameOrigin:()=>true},
  });
  const result=await invoke(vault,'GET',null,'/api/profile/provider-connections/kraken/balance');
  assert.equal(result.status,401);
  assert.equal(networkCalls,0);
});

test('BYOK rejects a publishable key in the server secret slot before network I/O', async () => {
  let networkCalls=0;
  const vault=createUserProviderVault({
    env:{...env,SUPABASE_SECRET_KEY:'sb_publishable_wrong_0123456789012345678901234567890'},
    fetchImpl:async()=>{networkCalls+=1; throw new Error('must not run');},
    auth,
  });
  const result=await invoke(vault,'GET',null,'/api/profile/provider-connections');
  assert.equal(result.status,503);
  assert.equal(result.payload.error,'provider_vault_not_configured');
  assert.equal(networkCalls,0);
});


test('Binance signing binds the exact query bytes', () => {
  const query = 'symbol=BTCUSDT&timestamp=1700000000000';
  assert.equal(
    binanceSignature(query, 'binance-test-secret-0123456789'),
    createHmac('sha256', 'binance-test-secret-0123456789').update(query).digest('hex'),
  );
});

test('Binance read-only key is admitted to Vault without exposing credential material', async () => {
  let storedPayload;
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(String(input));
    if (url.origin === 'https://api.binance.com' && url.pathname === '/sapi/v1/account/apiRestrictions') {
      assert.ok(options.headers['X-MBX-APIKEY']);
      assert.match(url.searchParams.get('signature') || '', /^[0-9a-f]{64}$/);
      return Response.json({
        enableReading: true,
        enableWithdrawals: false,
        enableInternalTransfer: false,
        permitsUniversalTransfer: false,
        enableSpotAndMarginTrading: false,
        enableFutures: false,
      });
    }
    if (url.origin === 'https://project.supabase.co') {
      if (url.pathname.endsWith('/capital_ai_get_user_provider_secret')) return Response.json(null);
      if (url.pathname.endsWith('/capital_ai_upsert_user_provider_secret')) {
        const body = JSON.parse(String(options.body));
        assert.equal(body._provider, 'binance');
        storedPayload = JSON.parse(body._secret_payload);
        return Response.json({ provider: 'binance', status: 'PENDING' });
      }
      if (url.pathname.endsWith('/capital_ai_mark_user_provider_status')) return new Response(null, { status: 204 });
    }
    throw new Error('Unexpected upstream ' + url.href);
  };
  const vault = createUserProviderVault({ env, fetchImpl, auth });
  const result = await invoke(
    vault,
    'PUT',
    { apiKey: 'binance-read-key', apiSecret: 'binance-read-secret-0123456789', credentialFamily: 'spot' },
    '/api/profile/provider-connections/binance',
  );
  assert.equal(result.status, 200);
  assert.equal(result.payload.provider, 'binance');
  assert.equal(result.payload.executionEnabled, false);
  assert.equal(storedPayload.spot.apiKey, 'binance-read-key');
  assert.equal(storedPayload.futures, null);
  assert.doesNotMatch(JSON.stringify(result.payload), /binance-read-key|binance-read-secret/);
});

test('Binance transfer/withdrawal-capable key is rejected before Vault write', async () => {
  let writes = 0;
  const fetchImpl = async (input) => {
    const url = new URL(String(input));
    if (url.origin === 'https://api.binance.com' && url.pathname === '/sapi/v1/account/apiRestrictions') {
      return Response.json({
        enableReading: true,
        enableWithdrawals: true,
        enableInternalTransfer: false,
        permitsUniversalTransfer: false,
        enableSpotAndMarginTrading: false,
        enableFutures: false,
      });
    }
    if (url.origin === 'https://project.supabase.co' && url.pathname.endsWith('/capital_ai_upsert_user_provider_secret')) writes += 1;
    if (url.origin === 'https://project.supabase.co' && url.pathname.endsWith('/capital_ai_get_user_provider_secret')) return Response.json(null);
    throw new Error('Unexpected upstream ' + url.href);
  };
  const vault = createUserProviderVault({ env, fetchImpl, auth });
  const result = await invoke(
    vault,
    'PUT',
    { apiKey: 'binance-unsafe-key', apiSecret: 'binance-unsafe-secret-0123456789', credentialFamily: 'spot' },
    '/api/profile/provider-connections/binance',
  );
  assert.equal(result.status, 422);
  assert.equal(result.payload.error, 'binance_transfer_or_withdrawal_permission_forbidden');
  assert.equal(writes, 0);
});

test('Private provider executor resolves Binance credential only inside Vault authority', async () => {
  const secretPayload = JSON.stringify({
    version: 2,
    spot: { apiKey: 'binance-read-key', apiSecret: 'binance-read-secret-0123456789' },
    futures: null,
  });
  const fetchImpl = async (input) => {
    const url = new URL(String(input));
    if (url.origin === 'https://project.supabase.co' && url.pathname.endsWith('/capital_ai_get_user_provider_secret')) {
      return Response.json({ secretPayload, permissions: { executionEnabled: false } });
    }
    if (url.origin === 'https://api.binance.com' && url.pathname === '/sapi/v1/account/apiRestrictions') {
      return Response.json({
        enableReading: true,
        enableWithdrawals: false,
        enableInternalTransfer: false,
        permitsUniversalTransfer: false,
        enableSpotAndMarginTrading: false,
        enableFutures: false,
      });
    }
    if (url.origin === 'https://api.binance.com' && url.pathname === '/api/v3/openOrders') {
      assert.equal(url.searchParams.get('symbol'), 'BTCUSDT');
      return Response.json([{ symbol: 'BTCUSDT', orderId: 42, status: 'NEW' }]);
    }
    throw new Error('Unexpected upstream ' + url.href);
  };
  const vault = createUserProviderVault({ env, fetchImpl, auth });
  const result = await vault.executePrivateQuery(
    '11111111-1111-1111-1111-111111111111',
    'binance',
    'spot.open_orders',
    { symbol: 'BTCUSDT' },
  );
  assert.equal(result[0].orderId, 42);
  assert.doesNotMatch(JSON.stringify(result), /binance-read-key|binance-read-secret/);
});


test('DEC03: Kraken private executor and trading credential resolver deny before Vault or provider I/O', async () => {
  let calls = 0;
  const vault = createUserProviderVault({ env, auth, fetchImpl: async () => { calls++; throw Error('unexpected I/O'); } });
  for (const operation of ['spot.balance', 'futures.accounts', 'spot.key_info']) {
    await assert.rejects(vault.executePrivateQuery('11111111-1111-1111-1111-111111111111', 'kraken', operation), { code: 'KRAKEN_PERMANENTLY_DISABLED' });
  }
  await assert.rejects(vault.readKrakenSpotTradingCredential('11111111-1111-1111-1111-111111111111'), { code: 'KRAKEN_PERMANENTLY_DISABLED' });
  assert.equal(calls, 0);
});

test('Binance safety gate rejects each transfer-capable permission independently', async (t) => {
  for (const flag of ['enableWithdrawals', 'enableInternalTransfer', 'permitsUniversalTransfer']) {
    await t.test(flag, async () => {
      let writes = 0;
      const fetchImpl = async (input) => {
        const url = new URL(String(input));
        if (url.origin === 'https://api.binance.com' && url.pathname === '/sapi/v1/account/apiRestrictions') {
          return Response.json({
            enableReading: true,
            enableWithdrawals: false,
            enableInternalTransfer: false,
            permitsUniversalTransfer: false,
            enableSpotAndMarginTrading: false,
            enableFutures: false,
            [flag]: true,
          });
        }
        if (url.origin === 'https://project.supabase.co' && url.pathname.endsWith('/capital_ai_get_user_provider_secret')) {
          return Response.json(null);
        }
        if (url.origin === 'https://project.supabase.co' && url.pathname.endsWith('/capital_ai_upsert_user_provider_secret')) {
          writes += 1;
          return Response.json({});
        }
        throw new Error('Unexpected upstream ' + url.href);
      };
      const vault = createUserProviderVault({ env, fetchImpl, auth });
      const result = await invoke(
        vault,
        'PUT',
        { apiKey: 'binance-unsafe-key', apiSecret: 'binance-unsafe-secret-0123456789', credentialFamily: 'spot' },
        '/api/profile/provider-connections/binance',
      );
      assert.equal(result.status, 422);
      assert.equal(result.payload.error, 'binance_transfer_or_withdrawal_permission_forbidden');
      assert.equal(writes, 0);
    });
  }
});

test('Massive stores a verified user-owned key only after explicit private market/cache consent', async () => {
  const calls = []; let output;
  const cache = { consumeBudget: async identity => { assert.equal(identity.userId, '11111111-1111-1111-1111-111111111111'); } };
  const vault = createUserProviderVault({ env, auth, privateMarketCache: cache,
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), body: init.body });
      if (new URL(url).hostname === 'api.massive.com') {
        assert.equal(init.headers.Authorization, 'Bearer fixture-massive-key');
        return new Response(JSON.stringify({ status: 'OK', results: [] }));
      }
      return new Response('{}');
    } });
  await vault.handle(request('PUT', { apiKey: 'fixture-massive-key' }), responseHarness(),
    new URL('https://capital.example/api/profile/provider-connections/massive'), (_res, status) => { assert.equal(status, 400); });
  assert.equal(calls.length, 0, 'missing consent performs no provider/Vault I/O');
  await vault.handle(request('PUT', { apiKey: 'fixture-massive-key', marketAccessApproved: true }), responseHarness(),
    new URL('https://capital.example/api/profile/provider-connections/massive'), (_res, status, body) => { assert.equal(status, 200); output = body; });
  assert.equal(output.status, 'VERIFIED');
  assert.equal(output.capabilities.snapshotEntitlements, 'NOT_PROVEN');
  assert.ok(!JSON.stringify(output).includes('fixture-massive-key'));
  const stored = JSON.parse(calls.find(x => x.url.endsWith('/capital_ai_upsert_user_provider_secret')).body);
  assert.equal(stored._user_id, '11111111-1111-1111-1111-111111111111');
  assert.equal(stored._provider, 'massive'); assert.equal(JSON.parse(stored._secret_payload).version, 3);
  assert.equal(stored._permissions.publicMarketDataAdmission, false);
});

test('Massive cache hits still require the current user Vault connection, verified status and consent', async () => {
  const users = []; let revoked = false, reads = 0;
  const vault = createUserProviderVault({ env, auth,
    privateMarketCache: { read: async identity => { reads++; return { user: identity.userId }; } },
    fetchImpl: async (_url, init) => {
      const args = JSON.parse(init.body); users.push(args._user_id);
      return new Response(JSON.stringify({ secretPayload: JSON.stringify({ version: 3, apiKey: 'fixture-massive-key' }),
        status: revoked ? 'REVOKED' : 'VERIFIED', credentialFingerprint: 'a'.repeat(24),
        permissions: { marketAccessApproved: true } }));
    } });
  const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
  assert.equal((await vault.executePrivateQuery(A, 'massive', 'market.asset_class_snapshot', { category: 'AKTIEN' })).user, A);
  assert.equal((await vault.executePrivateQuery(B, 'massive', 'market.asset_class_snapshot', { category: 'AKTIEN' })).user, B);
  revoked = true;
  await assert.rejects(vault.executePrivateQuery(A, 'massive', 'market.asset_class_snapshot', { category: 'AKTIEN' }), /PRIVATE_ACCESS_REQUIRED/);
  assert.equal(reads, 2); assert.deepEqual(users, [A, B, A]);
});
