import test from 'node:test';
import assert from 'node:assert/strict';
import { MarketInfrastructure } from './infrastructure.mjs';
import { EnterpriseScorerBus } from './scorer-bus.mjs';

test('provider replay state is centralized in Valkey with NX and bounded TTL', async () => {
  const calls = [];
  const service = new MarketInfrastructure({});
  service.redis = {
    isReady: true,
    async set(key, value, options) {
      calls.push({ key, value, options });
      return calls.length === 1 ? 'OK' : null;
    },
  };

  const first = await service.claimProviderReplay('req-central-1', 1_800_000_010_000, 1_800_000_000_000);
  assert.equal(first.claimed, true);
  assert.equal(first.ttlMs, 10_000);
  assert.equal(calls[0].options.NX, true);
  assert.equal(calls[0].options.PX, 10_000);
  assert.doesNotMatch(calls[0].key, /req-central-1/);
  await assert.rejects(
    service.claimProviderReplay('req-central-1', 1_800_000_010_000, 1_800_000_000_100),
    /QUERY_REPLAY_REJECTED/,
  );
});

test('provider request rate and cost gates use atomic Valkey scripts and fail closed without Valkey', async () => {
  const service = new MarketInfrastructure({});
  await assert.rejects(service.consumeProviderRate('user-1', 30), /PROVIDER_STATE_UNAVAILABLE/);
  await assert.rejects(
    service.claimProviderCostScopes([{ key: 'global:binance:account.snapshot', intervalMs: 60_000 }]),
    /PROVIDER_STATE_UNAVAILABLE/,
  );

  const scripts = [];
  service.redis = {
    isReady: true,
    async eval(script, options) {
      scripts.push({ script, options });
      if (script.includes("INCR")) return scripts.length === 1 ? [1, 60_000] : [31, 42_000];
      return scripts.length === 3 ? [0] : [28_000];
    },
  };

  assert.deepEqual(await service.consumeProviderRate('user-1', 30), { limit: 30, remaining: 29, ttlMs: 60_000 });
  await assert.rejects(service.consumeProviderRate('user-1', 30), error => {
    assert.equal(error.code, 'PRIVATE_PROVIDER_RATE_LIMITED');
    assert.equal(error.retryAfterSeconds, 42);
    return true;
  });

  assert.deepEqual(
    await service.claimProviderCostScopes([{ key: 'global:binance:account.snapshot', intervalMs: 60_000 }]),
    { claimed: true },
  );
  await assert.rejects(
    service.claimProviderCostScopes([{ key: 'global:binance:account.snapshot', intervalMs: 60_000 }]),
    error => {
      assert.equal(error.code, 'PROVIDER_QUERY_COST_THROTTLED');
      assert.equal(error.retryAfterSeconds, 28);
      return true;
    },
  );
});

const enabled = {
  MARKET_BROKER_PAUSED: 'true', MARKET_VALKEY_HEALTH_ENABLED: 'true',
  REDIS_URL: 'redis://127.0.0.1:6379',
};

test('a stale environment cannot reconnect retired transports', async () => {
  for (const value of [undefined, '', 'true', 'false', 'TRUE', '0', ' false ']) {
    const env = { REDIS_URL: enabled.REDIS_URL, MARKET_BROKER_PAUSED: value,
      NATS_URL: 'nats://127.0.0.1:1', MARKET_PUBSUB_ENABLED: 'true', MARKET_QUOTES_ENABLED: 'true' };
    let calls = 0;
    for (const service of [new MarketInfrastructure(env, () => { calls++; }), new EnterpriseScorerBus(env)]) {
      assert.equal(await service.start(), false);
      assert.equal(service.status().status, 'unavailable');
      assert.equal('nats' in service.status(), false);
      assert.equal(await service.read('BTCUSD'), null);
      await assert.rejects(service.persist({}), service instanceof MarketInfrastructure ? /INVALID_FACT/ : /SCORER_INFRASTRUCTURE_UNAVAILABLE/);
      await assert.rejects(service.replay('CAPITAL_FACTS:1:' + '0'.repeat(64)), /INFRASTRUCTURE_UNAVAILABLE/);
    }
    assert.equal(calls, 0);
  }
});

function fixture() {
  const calls = [];
  return {
    calls, isOpen: false, isReady: false,
    on(name, cb) { this[name] = cb; },
    async connect() { calls.push('connect'); this.isOpen = this.isReady = true; },
    async ping() { calls.push('ping'); return 'PONG'; },
    async set(key, value, options) { calls.push(['set', key, value, options]); return 'OK'; },
    async get(key) { calls.push(['get', key]); return 'ok'; },
    destroy() { calls.push('destroy'); this.isOpen = this.isReady = false; },
  };
}

test('cache requires explicit pause, URL and health opt-in', async () => {
  for (const change of [{ MARKET_BROKER_PAUSED: 'false' }, { MARKET_BROKER_PAUSED: undefined },
    { REDIS_URL: '' }, { MARKET_VALKEY_HEALTH_ENABLED: 'TRUE' }]) {
    const service = new MarketInfrastructure({ ...enabled, ...change });
    assert.equal(service.cacheOnlyEnabled(), false);
    assert.equal(service.shouldRetry(), false);
    assert.equal(await service.start(), false);
    assert.equal(service.cacheProbe, null);
  }
});

test('one expiring cache round trip per connection, no provider, replay or quote authority', async () => {
  const client = fixture();
  const service = new MarketInfrastructure(enabled, () => client);
  assert.equal(service.shouldRetry(), true);
  assert.deepEqual(await Promise.all([service.start(), service.start()]), [false, false]);
  assert.equal(service.shouldRetry(), false);
  assert.equal(service.status().status, 'cache_only');
  assert.equal(service.status().valkey, 'connected');
  assert.equal(service.status().pubsub, 'disabled');
  assert.equal('nats' in service.status(), false);
  const key = client.calls[2][1];
  assert.match(key, /^capital:health:v1:[0-9a-f-]{36}$/);
  await service.start();
  assert.deepEqual(client.calls, ['connect', 'ping', ['set', key, 'ok', { EX: 15, NX: true }], ['get', key], 'ping']);
  assert.throws(() => service.requireProviderState(), /PROVIDER_STATE_UNAVAILABLE/);
  await assert.rejects(service.subscribeQuotes(() => {}), /PUBSUB_UNAVAILABLE/);
  await assert.rejects(service.persist({}), /INVALID_FACT/);
  await assert.rejects(service.replay('bad'), /INVALID_EVIDENCE_ID/);
  assert.equal(await service.read('BTCUSD'), null);
  client.error(new Error('private'));
  assert.equal(service.status().status, 'unavailable');
  await service.close();
  assert.equal(client.isOpen, false);
  assert.equal(service.shouldRetry(), true);
});

test('failed connection, PING or mismatched readback is redacted and retried', async () => {
  for (const stage of ['connect', 'ping', 'set', 'get']) {
    const bad = fixture();
    bad[stage] = async () => { if (stage === 'connect') throw new Error('private'); return 'private'; };
    const clients = [bad, fixture()];
    const service = new MarketInfrastructure(enabled, () => clients.shift());
    await service.start();
    assert.equal(service.status().valkey, 'unavailable');
    assert.doesNotMatch(JSON.stringify(service.status()), /private|127\.0/);
    assert.equal(bad.isOpen, false);
    await service.start();
    assert.equal(service.status().valkey, 'connected');
    await service.close();
  }
});

test('closing a pending connection prevents late readiness or writes', async () => {
  const client = fixture();
  let resume;
  client.connect = () => new Promise(resolve => {
    resume = () => { client.isOpen = client.isReady = true; resolve(); };
  });
  const service = new MarketInfrastructure(enabled, () => client);
  const started = service.start();
  await service.close();
  resume();
  assert.equal(await started, false);
  assert.equal(client.isOpen, false);
  assert.deepEqual(client.calls, ['destroy']);
  assert.equal(service.status().status, 'unavailable');
});
