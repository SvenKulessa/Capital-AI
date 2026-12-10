import { calculateUnitEconomics } from './unit-economics-readmodel.mjs';
import { selectSkillPlan } from '../scripts/skill-routing.mjs';

// Offline, server-side only. Readers must be bound to the existing authenticated host.
// No endpoint, provider activation, persistence, or commercial authorization.
const missing = '[BITTE ERGÄNZEN: konkretes Ziel/Vorjahreswert]';
const id = /^[a-zA-Z0-9_-]{1,64}$/;
const sha = /^[a-f0-9]{64}$/;
const fail = () => { throw Error('KPI_REPORT_UNAVAILABLE'); };
const exact = (x, keys) => x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x,k));
const number = x => Number.isSafeInteger(x) && x >= 0;
const eur = x => (x/100).toFixed(2).replace('.', ',') + ' EUR';
const pct = x => (100*x).toFixed(2).replace('.', ',') + ' %';

export function createKpiToRoiTranslator({resolveTenant, readSnapshot} = {}) {
  if (typeof resolveTenant !== 'function' || typeof readSnapshot !== 'function') fail();
  return Object.freeze({async report({principal, product, periodStart, periodEnd} = {}) {
    try {
      const tenant = await resolveTenant(principal);
      if (typeof tenant !== 'string' || !id.test(tenant) || typeof product !== 'string' || !id.test(product)) fail();
      const scoped = await readSnapshot({tenant, product, periodStart, periodEnd});
      if (!exact(scoped,['tenant','snapshot','evidenceSha256']) || scoped.tenant !== tenant ||
          typeof scoped.evidenceSha256 !== 'string' || !sha.test(scoped.evidenceSha256)) fail();
      const s = scoped.snapshot;
      if (s?.product !== product || s.periodStart !== periodStart || s.periodEnd !== periodEnd) fail();
      const model = calculateUnitEconomics(s);
      const indicators = model.indicators;
      const available = k => indicators[k].status === 'COMPUTED_FROM_SUPPLIED_INPUT' && indicators[k].value !== null;
      const revenue = s.financial.recognizedNetRevenueMinor;
      const db = available('dbIIIminor') ? indicators.dbIIIminor.value : null;
      const cost = db === null ? null : revenue - db;
      const roi = cost !== null && number(cost) && cost > 0 ? db / cost : null;
      const report = [
        'Executive Summary',
        'Die Monatsauswertung basiert auf bereitgestellten, nicht unabhängig bestätigten Aggregaten. ' +
          (db === null ? 'Ein vollständiges wirtschaftliches Ergebnis ist noch nicht belegbar.' :
          'Der rechnerische Deckungsbeitrag III beträgt ' + eur(db) + '.') +
          ' Eine kausale Umsatzwirkung ist nicht nachgewiesen.',
        'Top 3 Wins & Business-Impact',
        '- ' + (available('leadToPaid') ? pct(indicators.leadToPaid.value) + ' Lead-to-Paid-Quote: Orientierung für die Vertriebspipeline.' : 'Lead-to-Paid: ' + missing),
        '- ' + (db !== null ? eur(db) + ' Deckungsbeitrag III: Ergebnis nach erfassten Kosten.' : 'Deckungsbeitrag: ' + missing),
        '- ' + (roi !== null ? pct(roi) + ' rechnerischer ROI auf erfasste Kosten; keine kausale Attribution.' : 'ROI: ' + missing),
        'Engpässe & Gegenmaßnahmen',
        'Vergleichswerte fehlen: ' + missing + '. Kostenabdeckung und Attribution vor externen Aussagen prüfen.',
        'Fokus & Nächste Schritte',
        '- Agentur: Quellen und Kostenabdeckung prüfen.',
        '- Kunde: Geschäftsziele und Vergleichswerte ergänzen.',
        '- Agentur und Kunde: Attribution und nächste Maßnahmen gemeinsam abstimmen.'
      ].join('\n');
      if (report.trim().split(/\s+/u).length > 400) fail();
      const routing = selectSkillPlan('kpi to roi translator unit economics attribution', {domain:'MARKET'});
      return Object.freeze({report, roi, evidenceSha256:scoped.evidenceSha256,
        qualification:model.qualification, routing, publicPublishAllowed:false,
        commercialActivation:false, permissionExpansion:false, providerCallsByTranslator:0});
    } catch { fail(); }
  }});
}
