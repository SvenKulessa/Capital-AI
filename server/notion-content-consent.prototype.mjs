/**
 * #756 / F04: SYNTHETIC-ONLY contract, never imported from a runtime route.
 * No external OAuth, secrets, notes, tokens, provider permissions, storage or export.
 * Single-process synchronous state claim is a test model, NOT distributed atomicity.
 */
import { createHash, randomBytes } from 'node:crypto';

const STATE_TTL = 5 * 60_000;
const MAX_PENDING = 64;
const ID = /^fixture_[a-z0-9_]{1,60}$/;
const STATE = /^[A-Za-z0-9_-]{43}$/;
const isId = value => typeof value === 'string' && ID.test(value);
const isState = value => typeof value === 'string' && STATE.test(value);
const CAPABILITY = 'insert_content'; // logical prototype capability, not a provider scope
const ISSUER = 'fixture_capital_ai_bff';
const CLIENT = 'fixture_notion_content_client';
const digest = value => createHash('sha256').update(value).digest('hex');
const denied = reason => ({ mode: 'COPY_ONLY', outcome: 'DENIED', reason });
const simulated = (outcome, extra = {}) => ({ mode: 'COPY_ONLY', outcome, ...extra });

function principal(context, now) {
  // Synthetic stand-in for an independently re-verified BFF session with a
  // server-derived session identifier. There is deliberately no runtime adapter.
  if (!context || context.source !== 'SYNTHETIC_BFF_VERIFIED' ||
      context.authenticated !== true || context.issuer !== ISSUER ||
      !isId(context.userId) || !isId(context.sessionBinding) ||
      !Number.isSafeInteger(context.expiresAt) || context.expiresAt <= now) return null;
  return JSON.stringify([context.issuer, context.userId, context.sessionBinding, CLIENT]);
}

export function createSyntheticNotionConsent({ now = Date.now } = {}) {
  const pending = new Map(), connected = new Map();
  function prune(t) {
    for (const [k,v] of pending) if (v.expiresAt <= t) pending.delete(k);
    for (const [k,v] of connected) if (v.expiresAt <= t) connected.delete(k);
  }
  function begin(context, request) {
    const t = now(); prune(t);
    const key = principal(context,t);
    if (!key || context.sameOrigin !== true) return denied('SESSION_OR_ORIGIN');
    if (!request || request.explicitConsent !== true || request.client !== CLIENT ||
        !isId(request.workspaceId) || !isId(request.pageId)) return denied('CONSENT_OR_TARGET');
    // A replacement consent invalidates earlier pending and connected state.
    for (const [k,v] of pending) if (v.key === key) pending.delete(k);
    connected.delete(key);
    if (pending.size + connected.size >= MAX_PENDING) return denied('CAPACITY');
    const state = randomBytes(32).toString('base64url');
    const expiresAt = Math.min(t + STATE_TTL, context.expiresAt);
    const hashed = digest(state);
    if (pending.has(hashed)) return denied('STATE_COLLISION');
    pending.set(hashed,{key, workspaceId:request.workspaceId,pageId:request.pageId,expiresAt});
    return simulated('SIMULATED_CONSENT_PENDING',{state,expiresAt});
  }
  function complete(context, response) {
    const t = now(); prune(t);
    const key = principal(context,t);
    if (!key) return denied('SESSION');
    if (!response || !isState(response.state) || response.client !== CLIENT) return denied('STATE_OR_CLIENT');
    const hashed = digest(response.state);
    const record = pending.get(hashed);
    if (!record || record.key !== key) return denied('STATE_OR_BINDING');
    // Atomic in this isolated synchronous model: consume before validating
    // grant. No retries for this state, and foreign sessions cannot claim it.
    pending.delete(hashed);
    const grant = response.grant;
    if (!grant || grant.source !== 'SYNTHETIC_PROVIDER_VERIFIED' ||
        grant.authorized !== true || grant.revoked !== false || grant.client !== CLIENT ||
        grant.workspaceId !== record.workspaceId ||
        !Array.isArray(grant.pageIds) || grant.pageIds.length !== 1 ||
        grant.pageIds[0] !== record.pageId ||
        !Array.isArray(grant.capabilities) || grant.capabilities.length !== 1 ||
        grant.capabilities[0] !== CAPABILITY) return denied('GRANT_OR_SCOPE');
    const expiresAt = Math.min(record.expiresAt,context.expiresAt);
    // Not a token vault: only bounded synthetic connection metadata.
    connected.set(key,{workspaceId:record.workspaceId,pageId:record.pageId,expiresAt});
    return simulated('SIMULATED_CONNECTED',{expiresAt});
  }
  function check(context, request, providerReadback) {
    const t = now(); prune(t);
    const key = principal(context,t);
    if (!key || context.sameOrigin !== true) return denied('SESSION_OR_ORIGIN');
    const grant = connected.get(key);
    if (!grant) return denied('CONNECTION');
    // The logical target is provided by a trusted synthetic grant; client
    // inputs alone may never expand it. No notes or content are accepted.
    if (!request || request.explicitExport !== true || request.client !== CLIENT ||
        request.workspaceId !== grant.workspaceId || request.pageId !== grant.pageId) return denied('TARGET_OR_CONSENT');
    // Synthetic stand-in for a fresh independently verified provider readback.
    // Unknown, revoked, foreign or overbroad access invalidates local consent.
    if (!providerReadback || providerReadback.source !== 'SYNTHETIC_PROVIDER_VERIFIED' ||
        providerReadback.authorized !== true || providerReadback.revoked !== false ||
        providerReadback.client !== CLIENT || providerReadback.workspaceId !== grant.workspaceId ||
        !Array.isArray(providerReadback.pageIds) || providerReadback.pageIds.length !== 1 ||
        providerReadback.pageIds[0] !== grant.pageId ||
        !Array.isArray(providerReadback.capabilities) || providerReadback.capabilities.length !== 1 ||
        providerReadback.capabilities[0] !== CAPABILITY) {
      connected.delete(key); return denied('PROVIDER_READBACK');
    }
    return simulated('SIMULATED_TARGET_ELIGIBLE'); // never an export receipt
  }
  function disconnect(context) {
    const t = now(); prune(t);
    const key = principal(context,t);
    if (!key || context.sameOrigin !== true) return denied('SESSION_OR_ORIGIN');
    for (const [k,v] of pending) if (v.key === key) pending.delete(k);
    connected.delete(key);
    return simulated('SIMULATED_DISCONNECTED'); // no provider revocation claim
  }
  return Object.freeze({begin, complete, check, disconnect});
}
