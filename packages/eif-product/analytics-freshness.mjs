// Pure owner-side freshness contract. No provider calls, writes or scheduling.
export const REFRESH_MS = 4 * 60 * 60 * 1000;
export function assessAnalytics({snapshot, now, ownerScope, expectedOwnerScope, sourceVerified} = {}) {
  const result = (state, ageMs = null) => Object.freeze({state, ageMs, refreshIntervalMs: REFRESH_MS, refreshDue: state === 'STALE', execution: 'NOT_EXECUTED'});
  if (typeof expectedOwnerScope !== 'string' || !expectedOwnerScope || ownerScope !== expectedOwnerScope) return result('ACCESS_NOT_PROVEN');
  if (sourceVerified !== true || !snapshot || snapshot.ownerScope !== expectedOwnerScope || snapshot.kind !== 'VERIFIED_OBSERVATION' || !Number.isSafeInteger(now) || !Number.isSafeInteger(snapshot.observedAtMs) || snapshot.observedAtMs < 0 || snapshot.observedAtMs > now) return result('NOT_PROVEN');
  const age = now - snapshot.observedAtMs;
  return result(age >= REFRESH_MS ? 'STALE' : 'CURRENT', age);
}
// Caller must independently authorize the scope and verify provenance; input flags are not authority.
