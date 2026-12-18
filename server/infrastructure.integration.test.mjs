import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MarketInfrastructure } from './infrastructure.mjs';

test('Valkey round trip leaves market delivery and trusted state disabled',
  { skip: !process.env.REDIS_URL }, async () => {
    const service = new MarketInfrastructure({ REDIS_URL: process.env.REDIS_URL,
      MARKET_BROKER_PAUSED: 'true', MARKET_VALKEY_HEALTH_ENABLED: 'true' });
    try {
      assert.equal(await service.start(), false);
      const client = service.cacheProbe;
      assert.equal(service.status().valkey, 'connected');
      assert.equal(service.status().status, 'cache_only');
      assert.equal(await service.start(), false);
      assert.equal(service.cacheProbe, client);
      assert.throws(() => service.requireProviderState(), /PROVIDER_STATE_UNAVAILABLE/);
      await assert.rejects(service.subscribeQuotes(() => {}), /PUBSUB_UNAVAILABLE/);
      await assert.rejects(service.persist({}), /INFRASTRUCTURE_UNAVAILABLE/);
      assert.equal(await service.read('BTCUSD'), null);
    } finally { await service.close(); }
    assert.equal(service.status().status, 'unavailable');
  });
