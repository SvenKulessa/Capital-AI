import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateLifecycle as evaluate} from './adaptive-product-lifecycle.mjs';
test('missing evidence stays unknown',()=>{const r=evaluate();assert.equal(r.breakEvenUnits,null);assert.equal(r.recommendation,'HOLD');});
test('unit economics and delta',()=>{const r=evaluate({economics:{price:10,variableCost:4,fixedCost:60,cac:5,ltv:20},previous:{contributionMargin:5}});assert.equal(r.breakEvenUnits,10);assert.equal(r.ltvCac,4);assert.equal(r.marginDelta,1);});
test('zero denominators and invalid values',()=>{assert.equal(evaluate({economics:{price:0,variableCost:0,fixedCost:10,cac:0,ltv:1}}).breakEvenUnits,null);assert.equal(evaluate({economics:{price:NaN}}).contributionMargin,null);});
test('register references never authorize launch',()=>{const r=evaluate({market:{registers:{DPMA:{reference:'a'},EUIPO:{reference:'b'},WIPO:{reference:'c'}},niceClasses:[9,35,41,42]}});assert.equal(r.trademarkReferencesRecorded,true);assert.equal(r.legalClearance,false);assert.equal(r.publicationAllowed,false);});
