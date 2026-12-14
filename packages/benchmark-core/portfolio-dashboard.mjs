import { createChatPortfolioAnalytics, PORTFOLIO_METRICS } from './chat-portfolio.mjs';

export const MAX_PORTFOLIO_IMPORT_BYTES = 262144;

// Offline, allowlisted display projection: never authenticates imported evidence.
export function projectPortfolioDashboard(input = { current: {} }) {
  const projection = createChatPortfolioAnalytics(input);
  const rows = Object.entries(PORTFOLIO_METRICS).map(([id, spec]) => {
    const row = (spec.group === 'CAIDS' ? projection.caids : projection.businessAnalytics)[id];
    const comparison = projection.businessIntelligence[id];
    return Object.freeze({ id, group: spec.group, unit: spec.unit,
      value: row.value, status: row.status, currency: row.currency ?? null,
      windowStart: row.windowStart ?? null, windowEnd: row.windowEnd ?? null,
      delta: comparison.delta, relative: comparison.relative,
      comparisonStatus: comparison.status });
  });
  return Object.freeze({ rows: Object.freeze(rows), coverage: projection.coverage,
    timingStatus: 'NOT_PROVEN', evidenceTrust: projection.evidenceTrust,
    productionEligible: false, decisionEligible: false, publishable: false });
}
export function parsePortfolioDashboard(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).byteLength > MAX_PORTFOLIO_IMPORT_BYTES) throw Error('PORTFOLIO_IMPORT_SIZE');
  const input = JSON.parse(text);
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(k => !['current', 'baseline'].includes(k))) throw Error('PORTFOLIO_IMPORT_SHAPE');
  return projectPortfolioDashboard(input);
}
