import { readFileSync } from 'node:fs';
const commercialProduct = JSON.parse(readFileSync(new URL('../../contracts/product/CAI_ACT_COMMERCIAL_PRODUCT@1.json', import.meta.url), 'utf8'));
// Offline advisory calculation; source references do not authenticate evidence.
export function evaluateLifecycle(input = {}) {
  const {market, economics, previous} = input;
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const valid = economics && ['price','variableCost','fixedCost','cac','ltv'].every(k=>finite(economics[k]) && economics[k]>=0);
  const margin = valid ? economics.price-economics.variableCost : null;
  const breakEven = margin>0 ? Math.ceil(economics.fixedCost/margin) : null;
  const ratio = valid && economics.cac>0 ? economics.ltv/economics.cac : null;
  const recorded = ['DPMA','EUIPO','WIPO'].every(k=>typeof market?.registers?.[k]?.reference==='string' && market.registers[k].reference.trim().length>0);
  const classes = Array.isArray(market?.niceClasses) && [9,35,41,42].every(k=>market.niceClasses.includes(k));
  return {schema:'PRODUCT_LIFECYCLE_RECEIPT@1',evidenceStatus:'NOT_PROVEN',trademarkReferencesRecorded:recorded&&classes,legalClearance:false,contributionMargin:margin,breakEvenUnits:Number.isFinite(breakEven)?breakEven:null,ltvCac:Number.isFinite(ratio)?ratio:null,previousMargin:finite(previous?.contributionMargin)?previous.contributionMargin:null,marginDelta:finite(previous?.contributionMargin)&&finite(margin)&&finite(margin-previous.contributionMargin)?margin-previous.contributionMargin:null,recommendation:'HOLD',automaticChanges:false,publicationAllowed:false};
}

// Product-specific projection of the existing evaluator. Caller evidence is not authenticated.
export function evaluateCommercialProduct(productId, input = {}) {
  const receipt = evaluateLifecycle(input);
  if (typeof productId !== 'string' || !Object.hasOwn(commercialProduct.products, productId)) {
    return { ...receipt, productId: null, productStatus: 'UNKNOWN_PRODUCT', gates: [], nextRelease: null, authorityGranted: false };
  }
  return { ...receipt, productId, productStatus: 'NOT_PROVEN',
    modules: [...commercialProduct.products[productId].modules],
    gates: commercialProduct.gates.map(id => ({ id, status: 'NOT_PROVEN' })),
    nextRelease: commercialProduct.roadmap[0].version,
    customerMode: 'READ_ONLY', authorityGranted: false };
}

// Advisory release checklist: merged candidates are not production admissions.
// No caller-supplied evidence, provider calls, or activation side effects.
export function evaluateCaiActReleaseReadiness() {
  const x = commercialProduct.freemium;
  const gates = [
    ['verified-user-isolation','CANDIDATE_ONLY'],
    ['owner-exemption','CANDIDATE_ONLY'],
    ['product-specific-price-binding',x.stripe.priceIds === 'NOT_CONFIGURED' ? 'BLOCKED' : 'NOT_PROVEN'],
    ['stripe-sandbox-webhook-replay-refund','CANDIDATE_ONLY'],
    ['marketplace-review','HOLD'],
    ['consumer-legal-tax-review','NOT_PROVEN'],
    ['market-price-validation','NOT_PROVEN'],
    ['stripe-sandbox-provider','NOT_PROVEN'],
    ['production-entitlement-authority','HOLD'],
    ['checkout-provider-readback','NOT_PROVEN'],
    ['customer-portal-provider-readback','NOT_PROVEN'],
    ['customer-onboarding-end-to-end','NOT_PROVEN']
  ].map(([id,status])=>Object.freeze({id,status}));
  return Object.freeze({schema:'CAI_ACT_RELEASE_READINESS@1',productId:'CAI_ACT',state:'HOLD',evidenceStatus:'NOT_PROVEN',gates:Object.freeze(gates),authorityGranted:false,publicationAllowed:false,billingAllowed:false,productionMigrationAllowed:false,additionalBudgetEUR:0});
}
