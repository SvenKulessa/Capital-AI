import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateLifecycle as evaluate} from './adaptive-product-lifecycle.mjs';
test('missing evidence stays unknown',()=>{const r=evaluate();assert.equal(r.breakEvenUnits,null);assert.equal(r.recommendation,'HOLD');});
test('unit economics and delta',()=>{const r=evaluate({economics:{price:10,variableCost:4,fixedCost:60,cac:5,ltv:20},previous:{contributionMargin:5}});assert.equal(r.breakEvenUnits,10);assert.equal(r.ltvCac,4);assert.equal(r.marginDelta,1);});
test('zero denominators and invalid values',()=>{assert.equal(evaluate({economics:{price:0,variableCost:0,fixedCost:10,cac:0,ltv:1}}).breakEvenUnits,null);assert.equal(evaluate({economics:{price:NaN}}).contributionMargin,null);});
test('register references never authorize launch',()=>{const r=evaluate({market:{registers:{DPMA:{reference:'a'},EUIPO:{reference:'b'},WIPO:{reference:'c'}},niceClasses:[9,35,41,42]}});assert.equal(r.trademarkReferencesRecorded,true);assert.equal(r.legalClearance,false);assert.equal(r.publicationAllowed,false);});

import {readFileSync} from 'node:fs';
import {z} from 'zod';
const readContract = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const intelligence = readContract('../../contracts/product/INTELLIGENCE_CENTER_PRODUCT@1.json');
const intelligenceSchema = readContract('../../contracts/product/INTELLIGENCE_CENTER_PRODUCT@1.schema.json');
const parseIntelligence = z.fromJSONSchema(intelligenceSchema);
test('intelligence product contract is closed, versioned and non-authorizing', () => {
  assert.equal(intelligenceSchema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual(parseIntelligence.parse(intelligence), intelligence);
  assert.equal(intelligence.lifecycle, readContract('../../contracts/growth/ADAPTIVE_PRODUCT_LIFECYCLE@1.json').schema);
  const registry = readContract('../../.agents/skills/registry.json');
  assert.equal(registry.promptContracts.presentation.schema, intelligence.branding.profile);
  assert.deepEqual(registry.promptContracts.presentation.signature, ['cyan','violet','gold','pink','rose','blue','green']);
  assert.equal(Object.keys(registry.promptContracts.presentation.palette).length, 7);
  assert.deepEqual(intelligence.activation, {publication:false,billing:false,deployment:false});
  assert.equal(intelligence.editions.commercial.initialMode, 'READ_ONLY');
  assert.equal(intelligence.delivery.permissionExpansion, false);
});
function rejectIntelligence(label, mutate) {
  test('intelligence contract rejects '+label, () => {
    const value = structuredClone(intelligence);
    mutate(value);
    assert.equal(parseIntelligence.safeParse(value).success, false);
  });
}
rejectIntelligence('unknown root property', x => {x.permission = 'ALLOW';});
rejectIntelligence('unknown nested property', x => {x.editions.commercial.merge = true;});
rejectIntelligence('missing edition', x => {delete x.editions.commercial;});
rejectIntelligence('unknown version', x => {x.version = '2.0.0';});
rejectIntelligence('permission escalation', x => {x.delivery.permissionExpansion = true;});
rejectIntelligence('commercial write', x => {x.editions.commercial.initialMode = 'WRITE';});
rejectIntelligence('tenant bypass', x => {x.editions.commercial.tenantIsolation = 'OPTIONAL';});
rejectIntelligence('autopilot activation', x => {x.editions.commercial.autopilot = 'ACTIVE';});
rejectIntelligence('publication', x => {x.activation.publication = true;});
rejectIntelligence('billing', x => {x.activation.billing = true;});
rejectIntelligence('deployment', x => {x.activation.deployment = true;});
rejectIntelligence('additional budget', x => {x.delivery.additionalBudgetEUR = 1;});
rejectIntelligence('local implementation', x => {x.delivery.mode = 'LOCAL_ONLY';});
rejectIntelligence('second orchestration', x => {x.delivery.existingOrchestration = false;});
rejectIntelligence('unverified customer promotion', x => {x.commercialEvidence.customerValidation = 'VERIFIED';});
rejectIntelligence('unverified payment promotion', x => {x.commercialEvidence.paymentValidation = 'VERIFIED';});
rejectIntelligence('unverified rights promotion', x => {x.commercialEvidence.rights = 'VERIFIED';});
rejectIntelligence('extra skill', x => {x.skills.push('admin');});
rejectIntelligence('missing skill', x => {x.skills.pop();});
rejectIntelligence('missing nested field', x => {delete x.activation.billing;});
rejectIntelligence('wrong scalar type', x => {x.delivery.additionalBudgetEUR = '0';});
rejectIntelligence('prototype key in JSON input', x => {Object.defineProperty(x,'__proto__',{value:{admin:true},enumerable:true});});

import {evaluateCommercialProduct} from './adaptive-product-lifecycle.mjs';
const commercial = readContract('../../contracts/product/CAI_ACT_COMMERCIAL_PRODUCT@1.json');
test('CAI-ACT and Analytics HUB reuse the existing lifecycle and preserve launch HOLD',()=>{
  assert.ok(commercial.extends.includes(readContract('../../contracts/growth/ADAPTIVE_PRODUCT_LIFECYCLE@1.json').schema));
  for(const id of ['CAI_ACT','ANALYTICS_HUB']){
    const r=evaluateCommercialProduct(id,{economics:{price:10,variableCost:4,fixedCost:60,cac:5,ltv:20}});
    assert.equal(r.breakEvenUnits,10);assert.equal(r.productId,id);assert.equal(r.customerMode,'READ_ONLY');
    assert.equal(r.recommendation,'HOLD');assert.equal(r.authorityGranted,false);assert.equal(r.publicationAllowed,false);
    assert.equal(r.gates.length,12);assert.ok(r.gates.every(g=>g.status==='NOT_PROVEN'));
  }
});
test('commercial evidence cannot self-authorize, even with fabricated PASS',()=>{
  const r=evaluateCommercialProduct('ANALYTICS_HUB',{gates:commercial.gates.map(id=>({id,status:'PASS'})),authorityGranted:true,publicationAllowed:true});
  assert.equal(r.authorityGranted,false);assert.equal(r.publicationAllowed,false);assert.ok(r.gates.every(g=>g.status==='NOT_PROVEN'));
});
test('unknown and prototype product keys fail closed',()=>{
  for(const id of ['__proto__','constructor','toString','UNKNOWN',null,{}]){const r=evaluateCommercialProduct(id);assert.equal(r.productStatus,'UNKNOWN_PRODUCT');assert.equal(r.authorityGranted,false);assert.equal(r.recommendation,'HOLD');}
});
test('commercial roadmap and delivery are non-activating',()=>{
  assert.deepEqual(commercial.activation,{publication:false,billing:false,deployment:false});
  for(const k of ['tradeExecution','pluginCheckout','pluginAdvertising','telemetry','newInfrastructure','permissionExpansion'])assert.equal(commercial.delivery[k],false);
  assert.equal(commercial.delivery.additionalBudgetEUR,0);assert.equal(commercial.delivery.catalogRefresh,'MANUAL_ONLY');
  assert.equal(commercial.roadmap.at(-1).version,'1.0.0');assert.ok(commercial.roadmap.every(r=>r.status==='NOT_PROVEN'));
});

test('CAI-ACT freemium price hypotheses and external channels cannot activate billing',()=>{
 const x=commercial.freemium;
 assert.equal(x.priceStatus,'HYPOTHESIS_NOT_FOR_SALE');
 assert.deepEqual([x.tiers.PROFESSIONAL.monthlyCents,x.tiers.BUSINESS.monthlyCents],[1990,3990]);
 assert.equal(x.tiers.OWNER.privateOnly,true);assert.equal(x.tiers.OWNER.monthlyCents,0);
 assert.equal(x.stripe.liveActivation,false);assert.equal(x.stripe.priceIds,'NOT_CONFIGURED');assert.equal(x.marketplace.digitalCheckout,false);assert.equal(x.marketplace.upselling,false);
 assert.equal(x.publicationAllowed,false);assert.ok(x.channels.some(c=>c.id==='gumroad'&&c.mode.includes('UNCHANGED')));
 assert.equal(evaluateCommercialProduct('CAI_ACT',{freemium:x}).authorityGranted,false);
});

import {evaluateCaiActReleaseReadiness} from './adaptive-product-lifecycle.mjs';
test('CAI-ACT release checklist is fail closed and covers all commercial release gates',()=>{
 const r=evaluateCaiActReleaseReadiness({authorityGranted:true,publicationAllowed:true,gates:commercial.freemium.releaseGates.map(id=>({id,status:'PASS'}))});
 assert.equal(r.state,'HOLD');
 for(const k of ['authorityGranted','publicationAllowed','billingAllowed','productionMigrationAllowed'])assert.equal(r[k],false);
 assert.equal(r.additionalBudgetEUR,0);
 assert.equal(new Set(r.gates.map(g=>g.id)).size,r.gates.length);
 for(const id of commercial.freemium.releaseGates)assert.ok(r.gates.some(g=>g.id===id));
 for(const id of ['stripe-sandbox-provider','production-entitlement-authority','checkout-provider-readback','customer-portal-provider-readback','customer-onboarding-end-to-end'])assert.ok(r.gates.some(g=>g.id===id));
 assert.ok(r.gates.every(g=>g.status!=='PASS'));
 assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.gates)&&r.gates.every(Object.isFrozen));
});
