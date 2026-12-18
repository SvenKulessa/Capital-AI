import { createHash, randomUUID } from 'node:crypto';
import { createClient } from 'redis';
import { QuoteFactSchema, isFresh } from '../shared/market-contracts.mjs';
import { observeCadsOperation } from './cads-observability.mjs';

export const payloadHash = payload => createHash('sha256').update(JSON.stringify(payload)).digest('hex');

function createValkeyClient(url) {
  return createClient({ url, disableOfflineQueue: true,
    socket: { connectTimeout: 3000, reconnectStrategy: false } });
}

function discard(client) {
  if (client?.isOpen) client.destroy();
}

export class MarketInfrastructure {
  constructor(env = process.env, clientFactory = createValkeyClient) {
    this.env = env;
    this.clientFactory = clientFactory;
    this.cacheProbe = null;
    this.verified = false;
    this.opening = null;
    // Provider state must never inherit the disposable cache connection.
    this.redis = null;
  }

  cacheOnlyEnabled() {
    return this.env.MARKET_BROKER_PAUSED === 'true' &&
      this.env.MARKET_VALKEY_HEALTH_ENABLED === 'true' && Boolean(this.env.REDIS_URL);
  }

  shouldRetry() {
    return this.cacheOnlyEnabled() && !this.opening && (!this.verified || !this.cacheProbe?.isReady);
  }

  async start() {
    if (!this.cacheOnlyEnabled()) {
      await this.close();
      return false;
    }
    if (!this.opening) {
      this.opening = this.checkCache().finally(() => { this.opening = null; });
    }
    return this.opening;
  }

  async checkCache() {
    let client = this.cacheProbe;
    let timer;
    try {
      if (!client?.isReady || !this.verified) {
        this.verified = false;
        discard(client);
        client = this.clientFactory(this.env.REDIS_URL);
        this.cacheProbe = client;
        client.on('error', () => {
          if (client === this.cacheProbe) this.verified = false;
        });
      }
      const initial = !this.verified;
      await observeCadsOperation({ layer: 'cache', service: 'valkey', operation: 'health' },
        () => Promise.race([
          (async () => {
            if (!client.isReady) await client.connect();
            if (client !== this.cacheProbe) {
              discard(client);
              throw new Error('CACHE_CLOSED');
            }
            if (await client.ping() !== 'PONG') throw new Error('CACHE_UNAVAILABLE');
            if (initial) {
              // One synthetic expiring key per connection. Never store market or identity data here.
              const key = 'capital:health:v1:' + randomUUID();
              if (await client.set(key, 'ok', { EX: 15, NX: true }) !== 'OK' ||
                  await client.get(key) !== 'ok') throw new Error('CACHE_UNAVAILABLE');
            }
          })(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('CACHE_TIMEOUT')), 4000);
          }),
        ]));
      if (client === this.cacheProbe) this.verified = Boolean(client.isReady);
    } catch {
      if (client === this.cacheProbe) {
        this.cacheProbe = null;
        this.verified = false;
      }
      discard(client);
    } finally {
      clearTimeout(timer);
    }
    return false; // Cache availability never grants market readiness.
  }

  status() {
    const ready = this.cacheOnlyEnabled() && this.verified && this.cacheProbe?.isReady;
    const valkey = ready ? 'connected' : 'unavailable';
    return {
      status: ready ? 'cache_only' : 'unavailable', valkey, redis: valkey,
      pubsub: 'disabled', subscriber: 'disabled', subscriberListeners: 0,
      verifiedDeliveries: 0, lastVerifiedDeliveryAt: null, lastVerifiedSymbol: null,
    };
  }

  providerStateKey(scope) {
    return 'capital:provider:state:v1:' + createHash('sha256').update(String(scope)).digest('hex');
  }
  requireProviderState() {
    if (!this.redis?.isReady) {
      const error = new Error('PROVIDER_STATE_UNAVAILABLE');
      error.code = 'PROVIDER_STATE_UNAVAILABLE';
      throw error;
    }
    return this.redis;
  }
  async claimProviderReplay(requestId, expiresAt, now = Date.now()) {
    if (typeof requestId !== 'string' || !/^[A-Za-z0-9_.:-]{1,96}$/.test(requestId) ||
        !Number.isSafeInteger(expiresAt) || expiresAt <= now) {
      throw new Error('INVALID_REPLAY_STATE');
    }
    const redis = this.requireProviderState();
    const ttlMs = Math.max(1, Math.min(60_000, expiresAt - now));
    const key = this.providerStateKey('replay:' + requestId);
    const claimed = await redis.set(key, String(expiresAt), { NX: true, PX: ttlMs });
    if (claimed !== 'OK') {
      const error = new Error('QUERY_REPLAY_REJECTED');
      error.code = 'QUERY_REPLAY_REJECTED';
      throw error;
    }
    return { claimed: true, ttlMs };
  }
  async consumeProviderRate(userRef, limit, windowMs = 60_000) {
    if (typeof userRef !== 'string' || !userRef || !Number.isSafeInteger(limit) || limit < 1 || limit > 120 ||
        !Number.isSafeInteger(windowMs) || windowMs < 1000 || windowMs > 300_000) {
      throw new Error('INVALID_PROVIDER_RATE_POLICY');
    }
    const redis = this.requireProviderState();
    const key = this.providerStateKey('rate:' + userRef);
    const script = `local count=redis.call('INCR',KEYS[1]); if count==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; local ttl=redis.call('PTTL',KEYS[1]); return {count,ttl}`;
    const result = await redis.eval(script, { keys: [key], arguments: [String(windowMs)] });
    const count = Number(result?.[0]);
    const ttlMs = Number(result?.[1]);
    if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(ttlMs) || ttlMs < 0) {
      throw new Error('PROVIDER_RATE_STATE_INVALID');
    }
    if (count > limit) {
      const error = new Error('PRIVATE_PROVIDER_RATE_LIMITED');
      error.code = 'PRIVATE_PROVIDER_RATE_LIMITED';
      error.retryAfterSeconds = Math.max(1, Math.ceil(ttlMs / 1000));
      throw error;
    }
    return { limit, remaining: Math.max(0, limit - count), ttlMs };
  }
  async claimProviderCostScopes(scopes) {
    if (!Array.isArray(scopes) || !scopes.length || scopes.length > 2) {
      throw new Error('INVALID_PROVIDER_COST_POLICY');
    }
    const normalized = scopes.map(scope => {
      if (!scope || typeof scope.key !== 'string' || !scope.key ||
          !Number.isSafeInteger(scope.intervalMs) || scope.intervalMs < 1 || scope.intervalMs > 24 * 60 * 60_000) {
        throw new Error('INVALID_PROVIDER_COST_POLICY');
      }
      return { key: this.providerStateKey('cost:' + scope.key), intervalMs: scope.intervalMs };
    });
    const redis = this.requireProviderState();
    const script = `
      local max_ttl=0
      for i=1,#KEYS do
        local ttl=redis.call('PTTL',KEYS[i])
        if ttl == -1 then return {-1} end
        if ttl > max_ttl then max_ttl=ttl end
      end
      if max_ttl > 0 then return {max_ttl} end
      for i=1,#KEYS do
        redis.call('SET',KEYS[i],'1','PX',ARGV[i])
      end
      return {0}
    `;
    const result = await redis.eval(script, {
      keys: normalized.map(scope => scope.key),
      arguments: normalized.map(scope => String(scope.intervalMs)),
    });
    const ttlMs = Number(result?.[0]);
    if (!Number.isSafeInteger(ttlMs) || ttlMs < 0) {
      throw new Error('PROVIDER_COST_STATE_INVALID');
    }
    if (ttlMs > 0) {
      const error = new Error('PROVIDER_QUERY_COST_THROTTLED');
      error.code = 'PROVIDER_QUERY_COST_THROTTLED';
      error.retryAfterSeconds = Math.max(1, Math.ceil(ttlMs / 1000));
      throw error;
    }
    return { claimed: true };
  }

  async subscribeQuotes() { throw new Error('PUBSUB_UNAVAILABLE'); }
  async persist(fact, rawPayload) {
    if (!QuoteFactSchema.safeParse(fact).success || !isFresh(fact) ||
        rawPayload === undefined || payloadHash(rawPayload) !== fact.payloadHash) throw new Error('INVALID_FACT');
    throw new Error('INFRASTRUCTURE_UNAVAILABLE');
  }
  async read() { return null; }
  async replay(id) {
    if (!/^CAPITAL_FACTS:[1-9][0-9]*:[a-f0-9]{64}$/.test(id)) throw new Error('INVALID_EVIDENCE_ID');
    throw new Error('INFRASTRUCTURE_UNAVAILABLE');
  }

  async close() {
    this.verified = false;
    const client = this.cacheProbe;
    this.cacheProbe = null;
    discard(client);
    discard(this.redis);
    this.redis = null;
  }
}
export const infrastructure = new MarketInfrastructure();
