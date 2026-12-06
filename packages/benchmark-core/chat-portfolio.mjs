// Private evidence projection. No provider calls, writes or authority grants.
export const PORTFOLIO_SCHEMA = 'CAPITAL_AI_CHAT_CAIDS_BA_BI@1';
const define = (group, kind, source, unit) => Object.freeze({ group, kind, source, unit });
export const PORTFOLIO_METRICS = Object.freeze({
  sourceIntegrity: define('CAIDS', 'ratio', 'GIT_CI_RECEIPTS', 'ratio'),
  runtimeIdentity: define('CAIDS', 'ratio', 'DEPLOY_RUNTIME_READBACK', 'ratio'),
  testPassRate: define('CAIDS', 'ratio', 'EXECUTED_TEST_RECEIPTS', 'ratio'),
  replaySafety: define('CAIDS', 'ratio', 'REPLAY_TEST_RECEIPTS', 'ratio'),
  openHighCritical: define('CAIDS', 'count', 'SCOPED_SECURITY_INVENTORY', 'count'),
  remediationLatency: define('CAIDS', 'count', 'INCIDENT_TIMING_RECEIPTS', 'ms'),
  landingToLead: define('BA', 'ratio', 'CONSENTED_FUNNEL_JOIN', 'ratio'),
  leadToQualified: define('BA', 'ratio', 'CRM_TRANSITION_RECEIPTS', 'ratio'),
  qualifiedToPaid: define('BA', 'ratio', 'CRM_PAYMENT_JOIN', 'ratio'),
  paidRetention: define('BA', 'ratio', 'SUBSCRIPTION_COHORT_READBACK', 'ratio'),
  paidRefundRate: define('BA', 'ratio', 'PAYMENT_REFUND_RECEIPTS', 'ratio'),
  grossReceipts: define('BA', 'money', 'PAYMENT_REFUND_RECEIPTS', 'minor_currency_unit'),
  netReceipts: define('BA', 'net', 'PAYMENT_REFUND_RECEIPTS', 'minor_currency_unit'),
  acquisitionCost: define('BA', 'moneyRatio', 'COST_LEDGER_PAYMENT_JOIN', 'minor_currency_unit/customer'),
});
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const uint = x => Number.isSafeInteger(x) && x >= 0;
const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
function date(x) {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x)) throw Error('PORTFOLIO_DATE');
  const n = Date.parse(x);
  if (!Number.isSafeInteger(n) || new Date(n).toISOString() !== x) throw Error('PORTFOLIO_DATE');
  return n;
}
function observation(x, spec) {
  if (x == null) return Object.freeze({ status: 'NOT_PROVEN', value: null });
  if (!obj(x) || x.source !== spec.source || !digest(x.scopeDigest) || !digest(x.methodDigest) ||
      !Array.isArray(x.evidenceDigests) || x.evidenceDigests.length < 1 || x.evidenceDigests.length > 16 ||
      !x.evidenceDigests.every(digest) || new Set(x.evidenceDigests).size !== x.evidenceDigests.length) throw Error('PORTFOLIO_EVIDENCE');
  const start = date(x.windowStart), end = date(x.windowEnd), observed = date(x.observedAt);
  if (end <= start || observed < end || observed > Date.now()) throw Error('PORTFOLIO_WINDOW');
  const business = spec.group === 'BA', monetary = ['money','net','moneyRatio'].includes(spec.kind);
  if (business && (!digest(x.processingBasisDigest) || !digest(x.attributionDigest))) throw Error('PORTFOLIO_BASIS');
  if (monetary && !['EUR','USD'].includes(x.currency)) throw Error('PORTFOLIO_CURRENCY');
  let value, quantities;
  if (spec.kind === 'ratio' || spec.kind === 'moneyRatio') {
    if (!uint(x.numerator) || !uint(x.denominator) || (spec.kind === 'ratio' && x.numerator > x.denominator)) throw Error('PORTFOLIO_RATIO');
    value = x.denominator === 0 ? null : x.numerator / x.denominator;
    quantities = { numerator: x.numerator, denominator: x.denominator };
  } else if (spec.kind === 'net') {
    if (!uint(x.grossMinor) || !uint(x.refundMinor)) throw Error('PORTFOLIO_MONEY');
    value = x.grossMinor - x.refundMinor;
    quantities = { grossMinor: x.grossMinor, refundMinor: x.refundMinor };
  } else {
    if (!uint(x.value)) throw Error('PORTFOLIO_VALUE');
    value = x.value;
    quantities = { value: x.value };
  }
  return Object.freeze({ status: value === null ? 'NOT_PROVEN' : 'REVIEW_REQUIRED', value,
    unit: spec.unit, source: spec.source, scopeDigest: x.scopeDigest, methodDigest: x.methodDigest,
    windowStart: x.windowStart, windowEnd: x.windowEnd, observedAt: x.observedAt, evidenceDigests: Object.freeze([...x.evidenceDigests]),
    quantities: Object.freeze(quantities), ...(business ? { processingBasisDigest: x.processingBasisDigest, attributionDigest: x.attributionDigest } : {}),
    ...(monetary ? { currency: x.currency } : {}) });
}
function comparison(current, baseline) {
  const keys = ['source','scopeDigest','methodDigest','unit','currency','processingBasisDigest','attributionDigest'];
  if (current.value === null || baseline.value === null || !keys.every(k => current[k] === baseline[k]) ||
      date(baseline.windowEnd) > date(current.windowStart) ||
      date(baseline.windowEnd)-date(baseline.windowStart) !== date(current.windowEnd)-date(current.windowStart)) return { status: 'NOT_PROVEN', delta: null, relative: null };
  const delta = current.value - baseline.value;
  return { status: 'REVIEW_REQUIRED', delta, relative: baseline.value > 0 ? delta / baseline.value : null };
}
export function createChatPortfolioAnalytics(input) {
  if (!obj(input) || !obj(input.current) || (input.baseline != null && !obj(input.baseline))) throw Error('PORTFOLIO_INPUT');
  for (const map of [input.current, input.baseline || {}]) if (Object.keys(map).some(k => !Object.hasOwn(PORTFOLIO_METRICS,k))) throw Error('PORTFOLIO_UNKNOWN_METRIC');
  const caids = {}, businessAnalytics = {}, businessIntelligence = {};
  for (const [id,spec] of Object.entries(PORTFOLIO_METRICS)) {
    const current = observation(Object.hasOwn(input.current,id) ? input.current[id] : null,spec);
    const baseline = observation(input.baseline && Object.hasOwn(input.baseline,id) ? input.baseline[id] : null,spec);
    (spec.group === 'CAIDS' ? caids : businessAnalytics)[id] = current;
    businessIntelligence[id] = Object.freeze(comparison(current,baseline));
  }
  const coverage = rows => Object.values(rows).filter(x => x.value !== null).length;
  return Object.freeze({ schemaVersion: PORTFOLIO_SCHEMA, evidenceTrust: 'CALLER_SUPPLIED_NOT_INDEPENDENTLY_VERIFIED',
    caids: Object.freeze(caids), businessAnalytics: Object.freeze(businessAnalytics), businessIntelligence: Object.freeze(businessIntelligence),
    coverage: Object.freeze({ caids: coverage(caids), caidsTotal: Object.keys(caids).length,
      businessAnalytics: coverage(businessAnalytics), businessAnalyticsTotal: Object.keys(businessAnalytics).length,
      comparable: Object.values(businessIntelligence).filter(x => x.delta !== null).length }),
    authorityGranted: false, productionEligible: false, decisionEligible: false, commercialEligible: false, publishable: false });
}
