// Synthetic compatibility hypothesis only. Never imported by runtime.
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyLearningPurchasedLineItems, verifyLearningUnreversedPayment } from '../server/vocabulary-checkout.mjs';

const user='00000000-0000-4000-8000-000000000001';
const sessionId='cs_test_historical_fixture';
const catalog={learningPriceId:'price_test_fixture',learningProductId:'prod_test_fixture'};
const session={id:sessionId,livemode:false,mode:'payment',status:'complete',
  payment_status:'paid',currency:'eur',amount_subtotal:2500,amount_total:0,
  total_details:{amount_discount:2500,amount_tax:0,amount_shipping:0},
  payment_intent:null,client_reference_id:user,metadata:{sku:'learning-portal',user_id:user}};
const items={has_more:false,data:[{quantity:1,amount_subtotal:2500,
  price:{id:catalog.learningPriceId,product:catalog.learningProductId,currency:'eur',unit_amount:2500,recurring:null}}]};
const evidence={accountVerified:true,promotionAuthorized:true,historicalScopeVerified:true,
  recordedSessionId:sessionId,recordedUserId:user,expectedLivemode:false,...catalog};

// This test-local candidate produces a classification, never an entitlement.
// Evidence booleans stand for independently verified inputs, not caller claims.
function classify(s,lines,e){
  if(e?.accountVerified!==true||e?.promotionAuthorized!==true||e?.historicalScopeVerified!==true||
    typeof e.expectedLivemode!=='boolean'||s?.livemode!==e.expectedLivemode||
    !/^cs_[A-Za-z0-9_]{1,250}$/.test(s?.id??'')||s.id!==e.recordedSessionId||
    typeof e.recordedUserId!=='string'||!e.recordedUserId||
    s.client_reference_id!==e.recordedUserId||s.metadata?.user_id!==e.recordedUserId||
    s.metadata?.sku!=='learning-portal'||s.mode!=='payment'||s.status!=='complete'||
    !['paid','no_payment_required'].includes(s.payment_status)||s.currency!=='eur'||
    s.amount_subtotal!==2500||s.amount_total!==0||s.total_details?.amount_discount!==2500||
    s.total_details?.amount_tax!==0||s.total_details?.amount_shipping!==0||
    s.payment_intent!==null||
    !/^price_[A-Za-z0-9_]+$/.test(e.learningPriceId??'')||
    !/^prod_[A-Za-z0-9_]+$/.test(e.learningProductId??'')||
    !verifyLearningPurchasedLineItems(lines,{sku:'learning-portal',learningPriceId:e.learningPriceId,learningProductId:e.learningProductId}))
      return 'NOT_PROVEN';
  return 'HISTORICAL_NO_COST_CANDIDATE';
}

test('existing payment predicate accepts only the configured fully discounted zero-total shape for both supported statuses',()=>{
  for (const payment_status of ['paid','no_payment_required']) {
    const zero={...session,payment_status};
    assert.equal(verifyLearningUnreversedPayment(zero),true);
    assert.equal(verifyLearningUnreversedPayment({...zero,amount_subtotal:1900}),false);
    assert.equal(verifyLearningUnreversedPayment({...zero,total_details:{amount_discount:2499}}),false);
    assert.equal(verifyLearningUnreversedPayment({...zero,total_details:{}}),false);
    assert.equal(verifyLearningUnreversedPayment({...zero,payment_intent:{id:'pi_fixture_unexpected'}}),false);
  }
  assert.equal(verifyLearningUnreversedPayment({...session,payment_status:'unpaid'}),false);
});
// A payment predicate match alone is neither promotion authorization nor an entitlement grant.

for(const status of ['paid','no_payment_required']){
  test('historical classification only: '+status,()=>{
    assert.equal(classify({...session,payment_status:status},items,evidence),'HISTORICAL_NO_COST_CANDIDATE');
  });
}
const scenarios=[
  ['positive amount',{amount_total:1}],
  ['partial discount',{total_details:{...session.total_details,amount_discount:2499}}],
  ['missing discount',{total_details:{amount_tax:0,amount_shipping:0}}],
  ['nonzero tax',{total_details:{...session.total_details,amount_tax:1}}],
  ['nonzero shipping',{total_details:{...session.total_details,amount_shipping:1}}],
  ['wrong subtotal',{amount_subtotal:1900}],
  ['unpaid',{payment_status:'unpaid'}],
  ['open',{status:'open'}],
  ['wrong currency',{currency:'usd'}],
  ['subscription',{mode:'subscription'}],
  ['intent present',{payment_intent:'pi_test_fixture'}],
  ['intent not returned',{payment_intent:undefined}],
  ['cross-mode',{livemode:true}],
  ['other session',{id:'cs_test_other'}],
  ['other user',{client_reference_id:'other'}],
  ['other metadata user',{metadata:{...session.metadata,user_id:'other'}}],
  ['other SKU',{metadata:{...session.metadata,sku:'market-vocabulary'}}],
];
for(const [name,patch] of scenarios){
  test('reject historical classification: '+name,()=>assert.equal(classify({...session,...patch},items,evidence),'NOT_PROVEN'));
}
for(const [name,patch] of [
  ['account unknown',{accountVerified:false}],
  ['promotion unknown',{promotionAuthorized:false}],
  ['historical scope unknown',{historicalScopeVerified:false}],
  ['missing price',{learningPriceId:''}],
  ['missing product',{learningProductId:''}],
  ['wrong price',{learningPriceId:'price_other'}],
  ['wrong product',{learningProductId:'prod_other'}],
  ['missing recorded session',{recordedSessionId:null}],
  ['missing recorded user',{recordedUserId:null}],
]){
  test('reject evidence: '+name,()=>assert.equal(classify(session,items,{...evidence,...patch}),'NOT_PROVEN'));
}
for(const [name,lines] of [
  ['incomplete pagination',{...items,has_more:true}],
  ['duplicate items',{...items,data:[...items.data,...items.data]}],
  ['wrong quantity',{...items,data:[{...items.data[0],quantity:2}]}],
  ['wrong price amount',{...items,data:[{...items.data[0],price:{...items.data[0].price,unit_amount:0}}]}],
  ['recurring price',{...items,data:[{...items.data[0],price:{...items.data[0].price,recurring:{interval:'month'}}}]}],
]){
  test('reject catalog: '+name,()=>assert.equal(classify(session,lines,evidence),'NOT_PROVEN'));
}
