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
const utc = x => typeof x === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().replace('.000Z','Z') === x;
const scope = (x, tenant, product, start, end) => x?.tenant === tenant && x.product === product && x.periodStart === start && x.periodEnd === end;
// Model values are safe integer EUR cents. Avoid a floating-point division
// before formatting: even safe integers can round to an adjacent cent.
const eur = x => {
  const cents = BigInt(x);
  const magnitude = cents < 0n ? -cents : cents;
  return (cents < 0n ? '-' : '') + (magnitude / 100n) + ',' +
    String(magnitude % 100n).padStart(2, '0') + ' EUR';
};
const pct = x => (100*x).toFixed(2).replace('.', ',') + ' %';

export function createKpiToRoiTranslator({resolveTenant, readSnapshot, readFunnelEvidence} = {}) {
  if (typeof resolveTenant !== 'function' || typeof readSnapshot !== 'function' || typeof readFunnelEvidence !== 'function') fail();
  return Object.freeze({async report(request = {}) {
    try {
      if (!exact(request,['principal','product','periodStart','periodEnd'])) fail();
      const {principal, product, periodStart, periodEnd} = request;
      const tenant = await resolveTenant(principal);
      if (typeof tenant !== 'string' || !id.test(tenant) || typeof product !== 'string' || !id.test(product) || !utc(periodStart) || !utc(periodEnd) || periodStart >= periodEnd) fail();
      const scoped = await readSnapshot({tenant, product, periodStart, periodEnd});
      if (!exact(scoped,['tenant','snapshot','evidenceSha256']) || scoped.tenant !== tenant ||
          typeof scoped.evidenceSha256 !== 'string' || !sha.test(scoped.evidenceSha256)) fail();
      const s = scoped.snapshot;
      if (s?.product !== product || s.periodStart !== periodStart || s.periodEnd !== periodEnd) fail();
      const model = calculateUnitEconomics(s);
      const indicators = model.indicators;
      // Independent, already consent-reviewed aggregate supplied by existing CRM/analytics host readers.
      // No raw CSV/text enters the prompt or skill router. Missing evidence is not a measured zero.
      const funnel = await readFunnelEvidence({tenant, product, periodStart, periodEnd});
      if (funnel !== null && (!exact(funnel,['tenant','product','periodStart','periodEnd','source','evidenceSha256','consent','qualifiedLeads','paidCustomers','attributionModel']) ||
          !scope(funnel,tenant,product,periodStart,periodEnd) || funnel.source !== 'CRM_PAYMENT_JOIN' ||
          !sha.test(funnel.evidenceSha256) || funnel.consent !== 'RECORDED' ||
          !number(funnel.qualifiedLeads) || !number(funnel.paidCustomers) || funnel.paidCustomers > funnel.qualifiedLeads ||
          !['FIRST_TOUCH','LAST_TOUCH','MULTI_TOUCH','UNATTRIBUTED'].includes(funnel.attributionModel) ||
          funnel.qualifiedLeads !== s.funnel.qualifiedLeads || funnel.paidCustomers !== s.funnel.newPaidCustomers)) fail();
      const available = k => indicators[k].status === 'COMPUTED_FROM_SUPPLIED_INPUT' && indicators[k].value !== null;
      const revenue = s.financial.recognizedNetRevenueMinor;
      const db = available('dbIIIminor') ? indicators.dbIIIminor.value : null;
      const cost = db === null ? null : revenue - db;
      const leadRate = funnel !== null && available('leadToPaid') ? indicators.leadToPaid.value : null;
      const roi = cost !== null && number(cost) && cost > 0 ? db / cost : null;
      const report = [
        'Executive Summary',
        'Die Monatsauswertung basiert auf '+(s.provenanceKind === 'SYNTHETIC' ? 'synthetischen Testdaten' : 'bereitgestellten, nicht unabhängig bestätigten Aggregaten')+'. ' +
          (db === null ? 'Ein vollständiges wirtschaftliches Ergebnis ist noch nicht belegbar.' :
          'Der rechnerische Deckungsbeitrag III beträgt ' + eur(db) + '.') +
          ' Eine kausale Umsatzwirkung ist nicht nachgewiesen.',
        'Drei Kennzahlen & Business-Impact',
        '- ' + (leadRate !== null ? pct(leadRate) + ' Lead-to-Paid-Quote: Orientierung für die Vertriebspipeline.' : 'Lead-to-Paid: ' + missing),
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
        qualification:model.qualification, provenanceKind:s.provenanceKind, funnelEvidenceSha256:funnel?.evidenceSha256 ?? null, attribution:'NO_CAUSAL_CLAIM', routing, publicPublishAllowed:false,
        commercialActivation:false, permissionExpansion:false, providerCallsByTranslator:0});
    } catch { fail(); }
  }});
}
