import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';

const CONTRACT = Object.freeze(JSON.parse(readFileSync(
  new URL('../contracts/private-provider-query-operations.json', import.meta.url),
  'utf8',
)));
const MAX_RESPONSE_BYTES = Number(CONTRACT.maxResponseBytes || 262144);
const MAX_TTL_MS = Number(CONTRACT.maxTtlMs || 30000);
const BRIDGE_PROBE_USER = 'capital-ai-runtime-probe';
const BRIDGE_PROBE_PROVIDER = 'kraken';
const BRIDGE_PROBE_OPERATION = 'account.key_info';

function canonicalJson(value) {
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function safeIdentifier(value, max = 96) {
  return typeof value === 'string' && value.length > 0 && value.length <= max &&
    /^[A-Za-z0-9_.:-]+$/.test(value);
}

function normalizeParams(raw, allowed) {
  if (raw == null) return {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('INVALID_PARAMS');
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.has(key)) throw new Error('PARAM_NOT_ADMITTED');
    if (!['string', 'number', 'boolean'].includes(typeof value) || (typeof value === 'string' && value.length > 256)) {
      throw new Error('INVALID_PARAM_VALUE');
    }
    if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new Error('INVALID_PARAM_VALUE');
    out[key] = value;
  }
  if (Buffer.byteLength(JSON.stringify(out), 'utf8') > 32 * 1024) throw new Error('PARAMS_TOO_LARGE');
  return out;
}

function validateParamPolicy(params, policy) {
  for (const required of Array.isArray(policy.requiredParams) ? policy.requiredParams : []) {
    if (!Object.hasOwn(params, required)) throw new Error('REQUIRED_PARAM_MISSING');
  }
  for (const [key, rule] of Object.entries(policy.paramRules || {})) {
    if (!Object.hasOwn(params, key)) continue;
    const value = params[key];
    if (Array.isArray(rule.enum) && !rule.enum.includes(value)) throw new Error('INVALID_PARAM_VALUE');
    if (typeof value === 'number') {
      if (Number.isFinite(rule.min) && value < rule.min) throw new Error('INVALID_PARAM_VALUE');
      if (Number.isFinite(rule.max) && value > rule.max) throw new Error('INVALID_PARAM_VALUE');
    }
  }
  if (Number.isSafeInteger(policy.maxWindowMs) &&
      Number.isSafeInteger(params.startTime) && Number.isSafeInteger(params.endTime)) {
    if (params.endTime < params.startTime || params.endTime - params.startTime > policy.maxWindowMs) {
      throw new Error('QUERY_WINDOW_TOO_LARGE');
    }
  }
  return params;
}

export function validateProviderQueryRequest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('INVALID_REQUEST');
  const provider = String(raw.provider || '').trim().toLowerCase();
  const operation = String(raw.operation || '').trim();
  const operationPolicy = CONTRACT.providers?.[provider]?.operations?.[operation];
  if (!operationPolicy) throw new Error('OPERATION_NOT_ADMITTED');
  const allowedParams = new Set(Array.isArray(operationPolicy.params) ? operationPolicy.params : []);
  const params = validateParamPolicy(normalizeParams(raw.params, allowedParams), operationPolicy);
  return { provider, operation, params };
}

function proofMaterial(envelope) {
  return [
    envelope.schema,
    envelope.requestId,
    envelope.userRef,
    envelope.provider,
    envelope.operation,
    String(envelope.expiresAt),
    canonicalJson(envelope.params),
  ].join('\n');
}

function signingSecret(env) {
  const secret = String(env.PRIVATE_PROVIDER_QUERY_SIGNING_SECRET || '');
  if (Buffer.byteLength(secret, 'utf8') < 32) throw new Error('PRIVATE_PROVIDER_QUERY_SIGNING_SECRET_REQUIRED');
  return secret;
}

export function createProviderQueryEnvelope({ userRef, requestId, provider, operation, params }, env = process.env, now = Date.now()) {
  if (!safeIdentifier(userRef) || !safeIdentifier(requestId)) throw new Error('INVALID_QUERY_IDENTITY');
  const envelope = {
    schema: CONTRACT.requestSchema,
    requestId,
    userRef,
    provider,
    operation,
    expiresAt: now + Math.min(10_000, MAX_TTL_MS),
    params,
  };
  const proof = createHmac('sha256', signingSecret(env)).update(proofMaterial(envelope)).digest('hex');
  return Object.freeze({ ...envelope, proof });
}

export function createProviderBridgeProbeEnvelope(requestId, env = process.env, now = Date.now()) {
  return createProviderQueryEnvelope({
    userRef: BRIDGE_PROBE_USER,
    requestId,
    provider: BRIDGE_PROBE_PROVIDER,
    operation: BRIDGE_PROBE_OPERATION,
    params: {},
  }, env, now);
}

export function isProviderBridgeProbeEnvelope(envelope) {
  return envelope?.userRef === BRIDGE_PROBE_USER &&
    envelope?.provider === BRIDGE_PROBE_PROVIDER &&
    envelope?.operation === BRIDGE_PROBE_OPERATION &&
    envelope?.params && typeof envelope.params === 'object' &&
    !Array.isArray(envelope.params) && Object.keys(envelope.params).length === 0;
}

export function verifyProviderQueryEnvelope(envelope, env = process.env, now = Date.now()) {
  if (!envelope || envelope.schema !== CONTRACT.requestSchema ||
      !safeIdentifier(envelope.requestId) || !safeIdentifier(envelope.userRef) ||
      !safeIdentifier(envelope.provider, 32) || !safeIdentifier(envelope.operation, 80) ||
      !Number.isSafeInteger(envelope.expiresAt) || envelope.expiresAt < now ||
      envelope.expiresAt > now + MAX_TTL_MS || !/^[0-9a-f]{64}$/.test(String(envelope.proof || ''))) {
    return false;
  }
  try {
    validateProviderQueryRequest(envelope);
    const expected = createHmac('sha256', signingSecret(env)).update(proofMaterial(envelope)).digest();
    const actual = Buffer.from(envelope.proof, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function containsSecretMaterial(value) {
  if (Array.isArray(value)) return value.some(containsSecretMaterial);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => {
    const normalized = key.toLowerCase().replace(/[_-]/g, '');
    const forbidden = ['apikey', 'apisecret', 'secret', 'password', 'privatekey', 'authorization', 'credential']
      .some(token => normalized.includes(token));
    return forbidden || containsSecretMaterial(child);
  });
}

export function safeProviderResult(value) {
  if (containsSecretMaterial(value)) throw new Error('SECRET_MATERIAL_IN_PROVIDER_RESULT');
  const serialized = JSON.stringify(value);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_RESPONSE_BYTES) throw new Error('PROVIDER_RESULT_TOO_LARGE');
  return value;
}

export function assertNotReplayed(state, envelope, now = Date.now()) {
  if (!(state instanceof Map) || !safeIdentifier(envelope?.requestId) || !Number.isSafeInteger(envelope?.expiresAt)) {
    throw new Error('INVALID_REPLAY_STATE');
  }
  for (const [requestId, expiresAt] of state) {
    if (expiresAt < now) state.delete(requestId);
  }
  if (state.has(envelope.requestId)) {
    const error = new Error('QUERY_REPLAY_REJECTED');
    error.code = 'QUERY_REPLAY_REJECTED';
    throw error;
  }
  if (state.size >= 8192) throw new Error('REPLAY_WINDOW_CAPACITY_EXCEEDED');
  state.set(envelope.requestId, envelope.expiresAt);
}

export async function executeGuardedProviderQuery({ envelope, env = process.env, state, vault }) {
  if (!verifyProviderQueryEnvelope(envelope, env)) throw new Error('INVALID_QUERY_PROOF');
  if (isProviderBridgeProbeEnvelope(envelope)) {
    return Object.freeze({
      bridgeProbe: true,
      stateIo: false,
      vaultIo: false,
      providerIo: false,
    });
  }
  const policy = CONTRACT.providers[envelope.provider].operations[envelope.operation];
  const intervals = [Number(policy.minIntervalMs || 0), Number(policy.globalMinIntervalMs || 0)];
  const costUnits = Number(policy.costUnits || 1);
  if (intervals.some(interval => !Number.isSafeInteger(interval) || interval < 0 || interval > 3600000) ||
      !Number.isSafeInteger(costUnits) || costUnits < 1) throw new Error('INVALID_OPERATION_COST_POLICY');
  const configured = Number(env.PRIVATE_PROVIDER_QUERY_RATE_LIMIT_PER_MINUTE || 30);
  const rateLimit = Number.isSafeInteger(configured) && configured >= 1 && configured <= 120 ? configured : 30;
  const scopes = [
    { key: `user:${envelope.userRef}:${envelope.provider}:${envelope.operation}`, intervalMs: intervals[0] },
    { key: `global:${envelope.provider}:${envelope.operation}`, intervalMs: intervals[1] },
  ].filter(scope => scope.intervalMs > 0);
  if (!state?.claimProviderQuery) throw new Error('PROVIDER_STATE_UNAVAILABLE');
  await state.claimProviderQuery({ envelope, rateLimit, scopes });
  // A timeout or uncertain commit is never retried. Expiry is checked again after storage I/O.
  if (!verifyProviderQueryEnvelope(envelope, env)) throw new Error('INVALID_QUERY_PROOF');
  return safeProviderResult(await vault.executePrivateQuery(
    envelope.userRef, envelope.provider, envelope.operation, envelope.params,
  ));
}

// Retained HTTP contract for older clients. No transport or credentials are loaded.
export function createPrivateProviderQuery() {
  const readiness = Object.freeze({ status: 'DISABLED', observedAt: null, latencyMs: null, error: null });
  const status = Object.freeze({
    enabled: false, probeEnabled: false,
    requestConnection: 'DISCONNECTED', executorConnection: 'DISCONNECTED',
    readiness, proofScope: 'TRANSPORT_RETIRED',
    stateIoProven: false, vaultIoProven: false, providerIoProven: false,
  });
  return Object.freeze({
    start: async () => false,
    close: async () => {},
    status: () => status,
    probe: async () => readiness,
    async handle(req, res, url, json) {
      if (url.pathname !== '/api/profile/provider-query') return false;
      res.setHeader('Cache-Control', 'no-store');
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        json(res, 405, { error: 'method_not_allowed' });
      } else {
        json(res, 503, { error: 'private_provider_bridge_disabled' });
      }
      return true;
    },
  });
}
