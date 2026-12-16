import { createHash } from 'node:crypto';
import { natsConnectionAuth } from './nats-auth.mjs';
import { createClient } from 'redis';
import { connect } from '@nats-io/transport-node';
import { jetstream, jetstreamManager, StorageType, DiscardPolicy } from '@nats-io/jetstream';
import { QuoteFactSchema, QuoteDeliverySchema, cacheTtlMs, deliveryReasonCodes, isFresh } from '../shared/market-contracts.mjs';
import { observeCadsOperation } from './cads-observability.mjs';

const STREAM = 'CAPITAL_FACTS';
export function validateStreamConfig(config, replicas) {
  if (!config || config.storage !== StorageType.File || config.discard !== DiscardPolicy.New ||
      !config.deny_delete || !config.deny_purge || config.max_age !== 0 ||
      config.num_replicas !== replicas || config.max_bytes !== 1024 * 1024 * 1024 ||
      config.max_msg_size !== 262144 || config.subjects?.length !== 1 ||
      config.subjects[0] !== 'capital.facts.quote.*') throw new Error('UNSAFE_STREAM_CONFIG');
}
export const QUOTE_CHANNEL = 'capital:quote:events:v1';
export const payloadHash = payload => createHash('sha256').update(JSON.stringify(payload)).digest('hex');
export { natsConnectionAuth };
function createValkeyClient(url) {
  return createClient({ url, disableOfflineQueue: true,
    socket: { connectTimeout: 3000, reconnectStrategy: false } });
}
export class MarketInfrastructure {
  constructor(env = process.env) { this.env = env; this.redis = null; this.cacheProbe = null; this.nc = null; this.js = null; this.manager = null; this.natsConnected = false; this.state = 'unavailable'; this.opening = null; this.subscriber = null; this.listeners = new Set(); this.pendingSymbols = new Set(); this.subscribing = null; this.pubsubEnabled = env.MARKET_PUBSUB_ENABLED !== 'false'; this.deliveryMetrics = { verified: 0, lastVerifiedDeliveryAt: null, lastVerifiedSymbol: null }; }
  brokerRetired() { return true; }
  cacheOnlyEnabled() {
    return this.env.MARKET_BROKER_PAUSED === 'true' && this.env.MARKET_VALKEY_HEALTH_ENABLED === 'true';
  }
  shouldRetry() {
    if (this.cacheOnlyEnabled()) return Boolean(this.env.REDIS_URL) && !this.cacheProbe?.isReady;
    return false; // Permanent broker retirement; legacy flags cannot reconnect.
  }
  async start() {
    if (this.cacheOnlyEnabled() && this.cacheProbe?.isReady) return false;
    if (!this.brokerRetired() && this.status().status === 'connected') return true;
    if (this.opening) return this.opening;
    this.opening = this.open().finally(() => { this.opening = null; });
    return this.opening;
  }
  async openCacheProbe() {
    if (!this.env.REDIS_URL) return false;
    await this.close();
    try {
      this.cacheProbe = createValkeyClient(this.env.REDIS_URL);
      this.cacheProbe.on('error', () => {}); // The bounded retry replaces disconnected clients.
      await observeCadsOperation({ layer: 'network', service: 'valkey', operation: 'health_connect' },
        () => this.cacheProbe.connect());
    } catch {
      await this.close();
    }
    // A health connection grants neither market readiness nor provider-state access.
    return false;
  }
  async open() {
    if (this.cacheOnlyEnabled()) return this.openCacheProbe();
    // Missing or ambiguous pause state must not activate old Render broker credentials.
    // Only a deliberate, exact 'false' permits a connection attempt.
    if (this.brokerRetired()) return false;
    if (!this.env.REDIS_URL) return false;
    // Never fall back to an anonymous connection when the configured broker is reachable.
    let natsAuth = null;
    if (this.env.NATS_URL) {
      try { natsAuth = natsConnectionAuth(this.env); }
      catch { await this.close(); return false; }
    }
    // A cache connection is useful independently; it is never durable evidence.
    if (this.redis?.isReady && !this.env.NATS_URL) { this.state = 'degraded'; return false; }
    try {
      await this.close();
      this.redis = createValkeyClient(this.env.REDIS_URL);
      this.redis.on('error', () => { this.state = 'degraded'; });
      await observeCadsOperation({ layer:'network', service:'valkey', operation:'connect' }, () => this.redis.connect());
      if (this.listeners.size) await this.ensureSubscriber();
      if (!this.env.NATS_URL) { this.state = 'degraded'; return false; }
      const { mode: natsAuthMode, ...credentials } = natsAuth;
      this.natsAuthMode = natsAuthMode;
      this.nc = await observeCadsOperation({ layer:'network', service:'nats', operation:'connect' }, () => connect({ servers: this.env.NATS_URL, ...credentials,
        timeout: 3000, maxReconnectAttempts: 3, reconnectTimeWait: 1000 }));
      this.natsConnected = true;
      const connection = this.nc;
      void (async () => { for await (const event of connection.status()) {
        if (connection !== this.nc) break;
        if (event.type === 'disconnect' || event.type === 'error') this.natsConnected = false;
        if (event.type === 'reconnect') this.natsConnected = true;
      } })().catch(() => { if (connection === this.nc) this.natsConnected = false; });
      this.js = jetstream(this.nc, { timeout: 3000 });
      this.manager = await jetstreamManager(this.nc, { timeout: 3000 });
      const replicas = Number(this.env.NATS_REPLICAS || 1);
      if (![1, 3, 5].includes(replicas)) throw new Error('INVALID_REPLICAS');
      let info;
      try { info = await this.manager.streams.info(STREAM); }
      catch (e) { if (Number(e.code) !== 404 && e.apiError?.().code !== 404) throw e;
        info = await this.manager.streams.add({ name: STREAM, subjects: ['capital.facts.quote.*'],
          storage: StorageType.File, num_replicas: replicas, discard: DiscardPolicy.New,
          max_bytes: 1024 * 1024 * 1024, max_msg_size: 262144,
          max_age: 0, deny_delete: true, deny_purge: true, duplicate_window: 120e9 }); }
      validateStreamConfig(info.config, replicas);
      this.state = 'connected';
      return true;
    } catch {
      await this.nc?.close();
      this.nc = null; this.js = null; this.manager = null; this.natsConnected = false;
      if (this.redis?.isReady) this.state = 'degraded';
      else await this.close();
      return false;
    }
  }
  status() {
    const cacheOnly = this.cacheOnlyEnabled();
    const cacheReady = cacheOnly && this.cacheProbe?.isReady;
    return { status: cacheReady ? 'cache_only' : this.state === 'connected' && (!this.redis?.isReady || !this.natsConnected || this.nc?.isClosed() || (this.listeners.size && !this.subscriber?.isReady)) ? 'degraded' : this.state, redis: (this.redis?.isReady || cacheReady) ? 'connected' : 'unavailable',
    nats: this.natsConnected && this.nc && !this.nc.isClosed() && !this.nc.isDraining() ? 'connected' : 'unavailable',
    pubsub: (cacheOnly || !this.pubsubEnabled) ? 'disabled' : this.redis?.isReady ? 'connected' : 'unavailable',
    subscriber: (cacheOnly || !this.pubsubEnabled) ? 'disabled' : !this.listeners.size ? 'idle' : this.subscriber?.isReady ? 'connected' : 'unavailable',
    subscriberListeners: this.listeners.size,
    verifiedDeliveries: this.deliveryMetrics.verified,
    lastVerifiedDeliveryAt: this.deliveryMetrics.lastVerifiedDeliveryAt,
    lastVerifiedSymbol: this.deliveryMetrics.lastVerifiedSymbol,
    stream: STREAM, storage: 'file', replicasConfigured: Number(this.env.NATS_REPLICAS || 1),
    authMode: this.natsAuthMode || 'unconfigured' }; }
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

  async subscribeQuotes(listener) {
    if (typeof listener !== 'function') throw new TypeError('INVALID_QUOTE_LISTENER');
    if (this.listeners.size >= 32) throw new Error('PUBSUB_LISTENER_LIMIT');
    if (!this.pubsubEnabled || !this.redis?.isReady) throw new Error('PUBSUB_UNAVAILABLE');
    this.listeners.add(listener);
    try { await this.ensureSubscriber(); }
    catch (error) { this.listeners.delete(listener); throw error; }
    return async () => {
      this.listeners.delete(listener);
      if (!this.listeners.size && this.subscriber?.isOpen) { this.subscriber.destroy(); this.subscriber = null; }
    };
  }
  async ensureSubscriber() {
    if (!this.pubsubEnabled || this.subscriber?.isReady) return;
    if (this.subscribing) return this.subscribing;
    this.subscribing = (async () => {
      if (this.subscriber?.isOpen) this.subscriber.destroy();
      this.subscriber = this.redis.duplicate();
      this.subscriber.on('error', () => {}); // Recovered by the bounded infrastructure retry.
      await this.subscriber.connect();
      await this.subscriber.subscribe(QUOTE_CHANNEL, message => { void this.notifyQuote(message); });
    })().finally(() => { this.subscribing = null; });
    return this.subscribing;
  }
  async notifyQuote(message) {
    // Pub/Sub is ephemeral and untrusted. At most one in-flight notification per instrument.
    if (message.length > 262144) return;
    let delivery;
    try { delivery = QuoteDeliverySchema.parse(JSON.parse(message)); } catch { return; }
    if (!isFresh(delivery) || this.pendingSymbols.has(delivery.symbol)) return;
    this.pendingSymbols.add(delivery.symbol);
    try {
      const record = await this.replay(delivery.evidenceId);
      if (!isFresh(delivery) || JSON.stringify(record.fact) !== JSON.stringify(QuoteFactSchema.parse(delivery))) return;
      const verified = QuoteDeliverySchema.parse({ ...record.fact, evidenceId: delivery.evidenceId,
        availability: record.fact.timeSemantics === 'reference' ? 'reference' : 'live',
        validated: true, actionable: false, reasonCodes: deliveryReasonCodes(record.fact) });
      this.deliveryMetrics.verified += 1;
      this.deliveryMetrics.lastVerifiedDeliveryAt = Date.now();
      this.deliveryMetrics.lastVerifiedSymbol = verified.symbol;
      await Promise.allSettled([...this.listeners].map(listener => Promise.resolve().then(() => listener(verified))));
    } catch { /* Missing or invalid durable evidence never becomes an event. */ }
    finally { this.pendingSymbols.delete(delivery.symbol); }
  }
  async persist(fact, rawPayload) {
    QuoteFactSchema.parse(fact);
    if (!isFresh(fact) || payloadHash(rawPayload) !== fact.payloadHash) throw new Error('INVALID_FACT');
    if (!this.redis?.isReady || !this.js || this.nc.isClosed() || !this.natsConnected) throw new Error('INFRASTRUCTURE_UNAVAILABLE');
    const envelope = { schemaVersion: '1.0.0', fact, rawPayload };
    const hash = payloadHash(envelope);
    const ack = await observeCadsOperation({ layer:'stream', service:'nats-jetstream', operation:'quote.publish_ack', correlationId: fact.symbol }, () => this.js.publish(`capital.facts.quote.${fact.symbol}`, JSON.stringify(envelope), { msgID: hash }));
    if (ack.stream !== STREAM || !Number.isInteger(ack.seq) || ack.seq < 1) throw new Error('EVIDENCE_UNCONFIRMED');
    const delivery = QuoteDeliverySchema.parse({ ...fact, evidenceId: `${STREAM}:${ack.seq}:${hash}`,
      availability: fact.timeSemantics === 'reference' ? 'reference' : 'live',
      validated: true, actionable: false, reasonCodes: deliveryReasonCodes(fact) });
    // Store only acknowledged facts. Compare timestamp atomically across ingress instances.
    const script = `local old=redis.call('GET',KEYS[1]); if old then local v=cjson.decode(old); if v.observedAt>tonumber(ARGV[2]) then return 0 end; if v.evidenceId==ARGV[4] then return 0 end end; redis.call('SET',KEYS[1],ARGV[1],'PX',ARGV[3]); if ARGV[5]=='true' then redis.call('PUBLISH',ARGV[6],ARGV[1]) end; return 1`;
    const ttl = cacheTtlMs(fact);
    if (ttl <= 0) throw new Error('FACT_EXPIRED_DURING_WRITE');
    await observeCadsOperation({ layer:'cache', service:'valkey', operation:'quote.atomic_set_publish', correlationId: fact.symbol }, () => this.redis.eval(script, { keys: [`capital:quote:v1:${fact.symbol}`], arguments: [JSON.stringify(delivery), String(fact.observedAt), String(ttl), delivery.evidenceId, String(this.pubsubEnabled), QUOTE_CHANNEL] }));
    return delivery;
  }
  async read(symbol) {
    if (!this.redis?.isReady) return null;
    try {
      const value = await observeCadsOperation({ layer:'cache', service:'valkey', operation:'quote.read', correlationId: symbol }, () => this.redis.get(`capital:quote:v1:${symbol}`));
      if (!value) return null;
      const fact = QuoteDeliverySchema.parse(JSON.parse(value));
      if (fact.symbol !== symbol || !isFresh(fact)) return null;
      // Cache contents are not evidence: verify the durable original before serving.
      const record = await this.replay(fact.evidenceId);
      if (JSON.stringify(record.fact) !== JSON.stringify(QuoteFactSchema.parse(fact))) return null;
      return { ...fact, availability: fact.timeSemantics === 'reference' ? 'reference' : 'cached' };
    } catch { this.state = 'degraded'; return null; }
  }
  async replay(id) {
    const match = /^CAPITAL_FACTS:([1-9][0-9]*):([a-f0-9]{64})$/.exec(id);
    if (!match || !this.manager || !Number.isSafeInteger(Number(match[1]))) throw new Error('INVALID_EVIDENCE_ID');
    const msg = await observeCadsOperation({ layer:'storage', service:'nats-jetstream', operation:'quote.replay' }, () => this.manager.streams.getMessage(STREAM, { seq: Number(match[1]) }));
    if (!msg) throw new Error('EVIDENCE_NOT_FOUND');
    const record = JSON.parse(new TextDecoder().decode(msg.data));
    if (payloadHash(record) !== match[2] || payloadHash(record.rawPayload) !== record.fact.payloadHash) throw new Error('EVIDENCE_HASH_MISMATCH');
    record.fact = QuoteFactSchema.parse(record.fact);
    return record;
  }
  async close() {
    if (this.subscriber?.isOpen) this.subscriber.destroy();
    this.subscriber = null;
    if (this.redis?.isOpen) this.redis.destroy();
    if (this.cacheProbe?.isOpen) this.cacheProbe.destroy();
    this.cacheProbe = null;
    await this.nc?.close();
    this.redis = null; this.nc = null; this.js = null; this.manager = null; this.natsConnected = false; this.natsAuthMode = null; this.state = 'unavailable';
  }
}
export const infrastructure = new MarketInfrastructure();
