import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePortfolioDashboard, projectPortfolioDashboard, MAX_PORTFOLIO_IMPORT_BYTES } from './portfolio-dashboard.mjs';
const a = 'a'.repeat(64);
const row = { source: 'GIT_CI_RECEIPTS', scopeDigest:a, methodDigest:a, evidenceDigests:[a],
  windowStart:'2026-01-02T00:00:00.000Z',windowEnd:'2026-01-03T00:00:00.000Z',observedAt:'2026-01-04T00:00:00.000Z',
  numerator:2,denominator:4,rawPrompt:'never project this' };
test('empty dashboard has fourteen null measurements and no eligibility', () => {
  const p = projectPortfolioDashboard();
  assert.equal(p.rows.length,14);
  assert.ok(p.rows.every(r=>r.value===null && r.delta===null && r.status==='NOT_PROVEN'));
  assert.equal(p.timingStatus,'NOT_PROVEN');
  assert.equal(p.publishable,false);
});
test('local dashboard shows only allowlisted review values and comparable delta', () => {
  const p = parsePortfolioDashboard(JSON.stringify({current:{sourceIntegrity:row},
    baseline:{sourceIntegrity:{...row,numerator:1,windowStart:'2026-01-01T00:00:00.000Z',windowEnd:'2026-01-02T00:00:00.000Z'}}}));
  const r = p.rows.find(r=>r.id==='sourceIntegrity');
  assert.equal(r.value,.5);assert.equal(r.delta,.25);assert.equal(r.status,'REVIEW_REQUIRED');
  assert.equal(p.decisionEligible,false);
  assert.ok(!JSON.stringify(p).includes('never project this'));
  assert.ok(!JSON.stringify(p).includes(a));
});
test('oversized, unsupported and self-asserted receipt imports fail closed', () => {
  assert.throws(()=>parsePortfolioDashboard(' '.repeat(MAX_PORTFOLIO_IMPORT_BYTES+1)),/SIZE/);
  assert.throws(()=>parsePortfolioDashboard('{"current":{},"timingStatus":"VERIFIED"}'),/SHAPE/);
  assert.throws(()=>parsePortfolioDashboard('{"current":{"unknown":1}}'),/UNKNOWN_METRIC/);
});
