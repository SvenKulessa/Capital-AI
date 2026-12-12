import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createHmac} from 'node:crypto';
import {createEnterpriseTrial,ENTERPRISE_TRIAL_CAMPAIGN} from './enterprise-trial.mjs';
import {createVocabularyCheckout,verifyLearningWebhookSignature} from './vocabulary-checkout.mjs';
import {createSubscriptionCheckout} from './subscription-checkout.mjs';
const userId='00000000-0000-4000-8000-000000000001';
const env={STRIPE_SECRET_KEY:'sk_test_fixture',SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_fixture_abcdefghijklmnopqrstuvwxyz',STRIPE_LEARNING_WEBHOOK_SECRET:'whsec_fixture_abcdefghijklmnopqrstuvwxyz',PUBLIC_BASE_URL:'https://capital-ai.online'};
const auth={verify:async()=>({userId}),sameOrigin:req=>req.headers.origin==='https://capital-ai.online'};
function request(body={},headers={}) {const stream=new EventEmitter();stream.method='POST';stream.headers={origin:'https://capital-ai.online',...headers};stream.destroy=()=>{};setImmediate(()=>{stream.emit('data',Buffer.from(typeof body==='string'?body:JSON.stringify(body)));stream.emit('end');});return stream;}
const res=()=>({setHeader(){}});const json=(response,status,payload)=>{response.status=status;response.payload=payload;};
const endpoint=path=>new URL(path,'https://capital-ai.online');
function withCharge(session) {
  const livemode = session.livemode ?? false;
  const id = session.payment_intent || 'pi_fixture';
  const amount = session.amount_total;
  return {...session, livemode, payment_intent: amount === 0 ? null : {
    id, status:'succeeded', livemode, currency:'eur', amount_received:amount,
    latest_charge:{id:'ch_fixture',payment_intent:id,livemode,currency:'eur',amount,
      amount_captured:amount,paid:true,captured:true,refunded:false,amount_refunded:0,disputed:false},
  }};
}

const learningPurchasedItem = () => ({
 has_more:false,
 data:[{quantity:1,amount_subtotal:2500,price:{id:'price_test_learning_fixture',product:'prod_test_learning_fixture',currency:'eur',unit_amount:2500,recurring:null}}],
});
test('Learning Portal checkout binds 25 EUR once, not the legacy 19 EUR price',async()=>{
 let form;const handler=createVocabularyCheckout({env,auth,fetchImpl:async(url,options)=>{
  if(new URL(url).pathname.endsWith('capital_ai_get_vocabulary_access')) return Response.json({quantProEntitled:false});
  assert.equal(String(url),'https://api.stripe.com/v1/checkout/sessions');form=new URLSearchParams(options.body);return Response.json({id:'cs_fixture',url:'https://checkout.stripe.com/c/pay/fixture'});
 }});const response=res();await handler.handle(request({withdrawalWaived:true}),response,endpoint('/api/billing/vocabulary/checkout'),json);
 assert.equal(response.status,200);assert.equal(form.get('mode'),'payment');assert.equal(form.get('allow_promotion_codes'),'true');assert.equal(form.has('payment_method_types[0]'),false);assert.equal(form.get('line_items[0][price_data][unit_amount]'),'2500');assert.equal(form.get('line_items[0][price_data][product_data][name]'),'Learning Portal');assert.equal(form.get('metadata[sku]'),'learning-portal');assert.equal(form.get('metadata[user_id]'),userId);assert.equal(form.has('line_items[0][price]'),false);
});
test('configured wrong learning price is rejected before checkout creation',async()=>{
 let created=false;const handler=createVocabularyCheckout({env:{...env,STRIPE_LEARNING_PORTAL_PRICE_ID:'price_wrong',STRIPE_LEARNING_PORTAL_PRODUCT_ID:'prod_learning'},auth,fetchImpl:async(url)=>{
  const path=new URL(url).pathname;if(path.endsWith('capital_ai_get_vocabulary_access'))return Response.json({quantProEntitled:false});if(path.startsWith('/v1/prices/'))return Response.json({active:true,unit_amount:1900,currency:'eur',product:'prod_learning'});created=true;throw new Error('unexpected');
 }});const response=res();await handler.handle(request({withdrawalWaived:true}),response,endpoint('/api/billing/vocabulary/checkout'),json);assert.equal(response.status,503);assert.equal(created,false);
});
test('production refuses missing or partial persistent EUR 25 Price/Product settings before Stripe writes',async()=>{
 for(const config of [{},{STRIPE_LEARNING_PORTAL_PRICE_ID:'price_partial'},{STRIPE_LEARNING_PORTAL_PRODUCT_ID:'prod_partial'}]) {
  let calledStripe=false;
  const handler=createVocabularyCheckout({env:{...env,NODE_ENV:'production',...config},auth,fetchImpl:async(url)=>{
   if(new URL(url).pathname.endsWith('capital_ai_get_vocabulary_access'))return Response.json({quantProEntitled:false});
   calledStripe=true;throw new Error('production must reject unconfigured persistent identity');
  }});
  const response=res();
  await handler.handle(request({withdrawalWaived:true}),response,endpoint('/api/billing/vocabulary/checkout'),json);
  assert.equal(response.status,503);
  assert.equal(response.payload.error,'learning_price_not_configured');
  assert.equal(calledStripe,false);
 }
});
test('production Checkout with verified current Stripe price uses persistent ID, not an inline price',async()=>{
 let form;
 const handler=createVocabularyCheckout({env:{...env,NODE_ENV:'production',STRIPE_LEARNING_PORTAL_PRICE_ID:'price_test_learning',STRIPE_LEARNING_PORTAL_PRODUCT_ID:'prod_test_learning'},auth,fetchImpl:async(url,options)=>{
  const path=new URL(url).pathname;
  if(path.endsWith('capital_ai_get_vocabulary_access'))return Response.json({quantProEntitled:false});
  if(path==='/v1/prices/price_test_learning')return Response.json({active:true,currency:'eur',unit_amount:2500,recurring:null,product:'prod_test_learning'});
  if(path==='/v1/checkout/sessions'){form=new URLSearchParams(options.body);return Response.json({id:'cs_test_learning',url:'https://checkout.stripe.com/c/pay/fixture'});}
  throw new Error('unexpected Stripe route '+path);
 }});
 const response=res();
 await handler.handle(request({withdrawalWaived:true}),response,endpoint('/api/billing/vocabulary/checkout'),json);
 assert.equal(response.status,200);
 assert.equal(form.get('line_items[0][price]'),'price_test_learning');
 assert.equal(form.has('line_items[0][price_data][unit_amount]'),false);
});
test('Enterprise promotion is exactly three days, account bound, includes no invoice discount',async()=>{
 let form;const handler=createSubscriptionCheckout({env,auth,fetchImpl:async(url,options)=>{
  if(new URL(url).pathname.endsWith('capital_ai_enterprise_trial'))return Response.json(JSON.parse(options.body)._action==='reserve'?{reserved:true}:{attached:true});
  form=new URLSearchParams(options.body);return Response.json({livemode:false,id:'cs_trial_fixture',url:'https://checkout.stripe.com/c/pay/fixture'});
 }});const response=res();await handler.handle(request({tier:'enterprise',cycle:'monthly',promotion:'ENTERPRISE3'}),response,endpoint('/api/billing/subscriptions/checkout'),json);
 assert.equal(response.status,200);assert.equal(form.get('subscription_data[trial_period_days]'),'3');assert.equal(form.get('metadata[campaign]'),ENTERPRISE_TRIAL_CAMPAIGN);assert.equal(form.get('metadata[user_id]'),userId);assert.equal(form.has('discounts[0][coupon]'),false);assert.equal(form.has('allow_promotion_codes'),false);assert.match(form.get('success_url'),/enterprise_trial_session/);
});
test('repeat trial and applying trial to Pro never create a Stripe session',async()=>{
 let calls=0;const handler=createSubscriptionCheckout({env,auth,fetchImpl:async(url)=>{assert.ok(new URL(url).pathname.endsWith('capital_ai_enterprise_trial'));calls++;return Response.json({reserved:false});}});
 const repeat=res();await handler.handle(request({tier:'enterprise',cycle:'monthly',promotion:'ENTERPRISE3'}),repeat,endpoint('/api/billing/subscriptions/checkout'),json);assert.equal(repeat.status,409);
 const wrong=res();await handler.handle(request({tier:'pro',cycle:'monthly',promotion:'ENTERPRISE3'}),wrong,endpoint('/api/billing/subscriptions/checkout'),json);assert.equal(wrong.status,400);assert.equal(calls,2);
});
test('uncertain session creation or failed attachment never releases a payable trial reservation',async()=>{
 for(const failAttach of [false,true]) {
  const actions=[];const handler=createSubscriptionCheckout({env,auth,fetchImpl:async(url,options)=>{
   if(new URL(url).pathname.endsWith('capital_ai_enterprise_trial')) {
    const action=JSON.parse(options.body)._action;actions.push(action);return Response.json(action==='reserve'?{reserved:true}:{attached:false});
   }
   if(!failAttach) throw new Error('transport timeout after possible Stripe creation');
   return Response.json({livemode:false,id:'cs_trial_fixture',url:'https://checkout.stripe.com/c/pay/fixture'});
  }});
  const response=res();await handler.handle(request({tier:'enterprise',cycle:'monthly',promotion:'ENTERPRISE3'}),response,endpoint('/api/billing/subscriptions/checkout'),json);
  assert.equal(response.status,502);assert.equal(actions.includes('release'),false);
 }
});
test('activation requires matching identity, Enterprise price and exactly 72 hours',async()=>{
 const start=Math.floor(Date.now()/1000);let activated=0;let price='price_1UMA51PKr4joNbEcbtWNCcCc';
 const campaign=createEnterpriseTrial({env,fetchImpl:async(url,options)=>{
  const path=new URL(url).pathname;
  if(path.includes('/checkout/sessions/'))return Response.json({id:'cs_trial_fixture',status:'complete',mode:'subscription',subscription:'sub_fixture',client_reference_id:userId,metadata:{user_id:userId,campaign:ENTERPRISE_TRIAL_CAMPAIGN}});
  if(path.includes('/subscriptions/'))return Response.json({status:'trialing',trial_start:start,trial_end:start+3*86400,metadata:{user_id:userId,campaign:ENTERPRISE_TRIAL_CAMPAIGN},items:{data:[{price:{id:price}}]}});
  activated++;assert.equal(JSON.parse(options.body)._user_id,userId);return Response.json({activated:true});
 }});
 assert.equal(await campaign.activate('00000000-0000-4000-8000-000000000002','cs_trial_fixture'),false);
 price='price_other';assert.equal(await campaign.activate(userId,'cs_trial_fixture'),false);
 price='price_1UMA51PKr4joNbEcbtWNCcCc';assert.equal(await campaign.activate(userId,'cs_trial_fixture'),true);assert.equal(activated,1);
});
test('webhook signatures enforce freshness and accept rotated matching signatures',()=>{
 const timestamp=Math.floor(Date.now()/1000);const body='{"type":"test"}';const secret=env.STRIPE_LEARNING_WEBHOOK_SECRET;
 const sig=createHmac('sha256',secret).update(`${timestamp}.${body}`).digest('hex');
 assert.equal(verifyLearningWebhookSignature(body,`t=${timestamp},v1=${sig}`,secret),true);
 assert.equal(verifyLearningWebhookSignature(body,`t=${timestamp},v1=${'0'.repeat(64)},v1=${sig}`,secret),true);
 assert.equal(verifyLearningWebhookSignature(body+'x',`t=${timestamp},v1=${sig}`,secret),false);
 assert.equal(verifyLearningWebhookSignature(body,`t=${timestamp},v1=${sig}`,secret,(timestamp+301)*1000),false);
});
test('signed paid webhook fulfills Learning Portal without a return-page visit; forged webhook never grants',async()=>{
 let grants=0;const session={id:'cs_learning_fixture',mode:'payment',status:'complete',client_reference_id:userId,metadata:{sku:'learning-portal',user_id:userId},payment_status:'paid',currency:'eur',amount_subtotal:2500,amount_total:2500,customer:'cus_fixture',payment_intent:'pi_fixture'};
 const body=JSON.stringify({type:'checkout.session.completed',data:{object:session}});const timestamp=Math.floor(Date.now()/1000);const signature=createHmac('sha256',env.STRIPE_LEARNING_WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');
 const handler=createVocabularyCheckout({env,auth,fetchImpl:async(url)=>{const path=new URL(url).pathname;if(path.endsWith('/line_items'))return Response.json(learningPurchasedItem());if(path.includes('/checkout/sessions/'))return Response.json(withCharge(session));assert.ok(path.endsWith('capital_ai_grant_vocabulary_entitlement'));grants++;return Response.json({quantProEntitled:true});}});
 const valid=res();await handler.handle(request(body,{'stripe-signature':`t=${timestamp},v1=${signature}`}),valid,endpoint('/api/billing/learning/webhook'),json);assert.equal(valid.status,200);assert.equal(grants,1);
 const invalid=res();await handler.handle(request(body,{'stripe-signature':'t=0,v1=0000'}),invalid,endpoint('/api/billing/learning/webhook'),json);assert.equal(invalid.status,400);assert.equal(grants,1);
});

test('annual trial is rejected before reservation or Stripe',async()=>{
 const handler=createSubscriptionCheckout({env,auth,fetchImpl:async()=>{throw new Error('must not call');}});
 const response=res();await handler.handle(request({tier:'enterprise',cycle:'annual',promotion:'ENTERPRISE3'}),response,endpoint('/api/billing/subscriptions/checkout'),json);
 assert.equal(response.status,400);
});
test('reserved trial resumes only the original open monthly checkout of the same user',async()=>{
 for(const override of [{},{status:'complete'},{status:'expired'},{client_reference_id:'other'},{livemode:true},{url:'https://checkout.stripe.com.evil.test/pay'},{metadata:{user_id:userId,campaign:ENTERPRISE_TRIAL_CAMPAIGN,billing_cycle:'annual'}},{line_items:{data:[{price:{id:'price_other'}}]}}]) {
  let creates=0;
  const handler=createSubscriptionCheckout({env,auth,fetchImpl:async(url,options)=>{
   if(new URL(url).pathname.endsWith('capital_ai_enterprise_trial'))return Response.json(JSON.parse(options.body)._action==='reserve'?{reserved:false}:{sessionId:'cs_trial_fixture'});
   if(options.method==='POST') {creates++;throw new Error('must not create another session');}
   return Response.json({id:'cs_trial_fixture',status:'open',mode:'subscription',livemode:false,url:'https://checkout.stripe.com/c/pay/fixture',client_reference_id:userId,metadata:{user_id:userId,campaign:ENTERPRISE_TRIAL_CAMPAIGN,billing_cycle:'monthly'},line_items:{data:[{price:{id:'price_1UMA51PKr4joNbEcbtWNCcCc'}}]},...override});
  }});
  const response=res();await handler.handle(request({tier:'enterprise',cycle:'monthly',promotion:'ENTERPRISE3'}),response,endpoint('/api/billing/subscriptions/checkout'),json);
  assert.equal(response.status,Object.keys(override).length?409:200);assert.equal(creates,0);
 }
});
test('discounted Learning Portal fulfillment verifies original price, discount arithmetic and completed payment',async()=>{
 for(const fixture of [
  {total:1500,discount:1000,payment:'paid',status:'complete',subtotal:2500,allowed:true},
  {total:0,discount:2500,payment:'no_payment_required',status:'complete',subtotal:2500,allowed:true},
  {total:1500,discount:0,payment:'paid',status:'complete',subtotal:2500,allowed:false},
  {total:0,discount:2500,payment:'unpaid',status:'complete',subtotal:2500,allowed:false},
  {total:0,discount:2500,payment:'no_payment_required',status:'open',subtotal:2500,allowed:false},
  {total:1500,discount:400,payment:'paid',status:'complete',subtotal:1900,allowed:false},
 ]) {
  let grants=0;const session={id:'cs_discount_fixture',mode:'payment',status:fixture.status,client_reference_id:userId,
   metadata:{sku:'learning-portal',user_id:userId},currency:'eur',payment_status:fixture.payment,
   amount_subtotal:fixture.subtotal,amount_total:fixture.total,total_details:{amount_discount:fixture.discount}};
  const handler=createVocabularyCheckout({env,auth,fetchImpl:async(url)=>{
   const path=new URL(url).pathname;if(path.endsWith('/line_items'))return Response.json(learningPurchasedItem());if(path.includes('/checkout/sessions/'))return Response.json(withCharge(session));
   if(path.endsWith('capital_ai_grant_vocabulary_entitlement')){grants++;return Response.json({});}
   return Response.json({quantProEntitled:grants>0});
  }});
  const req=request();req.method='GET';const response=res();
  await handler.handle(req,response,endpoint('/api/billing/vocabulary/entitlement?session_id=cs_discount_fixture'),json);
  assert.equal(response.status,200);assert.equal(grants>0,fixture.allowed);
 }
});

test('signed Learning checkout replay after refund or dispute cannot grant again',async()=>{
  let grants=0;
  const session={id:'cs_refund_webhook',mode:'payment',status:'complete',client_reference_id:userId,
    metadata:{sku:'learning-portal',user_id:userId},payment_status:'paid',currency:'eur',amount_subtotal:2500,amount_total:2500};
  let provider=withCharge(session), unavailable=false;
  const handler=createVocabularyCheckout({env,auth,fetchImpl:async(url)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/line_items'))return Response.json(learningPurchasedItem());
    if(path.includes('/checkout/sessions/')){
      if(unavailable)throw Error('provider unavailable');
      return Response.json(provider);
    }
    assert.ok(path.endsWith('capital_ai_grant_vocabulary_entitlement'));
    grants++;return Response.json({quantProEntitled:true});
  }});
  const replay=async(type)=>{
    const body=JSON.stringify({type,data:{object:session}});
    const timestamp=Math.floor(Date.now()/1000);
    const signature=createHmac('sha256',env.STRIPE_LEARNING_WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');
    const response=res();
    await handler.handle(request(body,{'stripe-signature':`t=${timestamp},v1=${signature}`}),response,endpoint('/api/billing/learning/webhook'),json);
    return response.status;
  };
  assert.equal(await replay('checkout.session.completed'),200);assert.equal(grants,1);
  provider.payment_intent.latest_charge.refunded=true;provider.payment_intent.latest_charge.amount_refunded=2500;
  assert.equal(await replay('checkout.session.async_payment_succeeded'),200);assert.equal(grants,1);
  provider=withCharge(session);provider.payment_intent.latest_charge.disputed=true;
  assert.equal(await replay('checkout.session.completed'),200);assert.equal(grants,1);
  unavailable=true;assert.equal(await replay('checkout.session.completed'),503);assert.equal(grants,1);
});

test('Learning reversal is default-off, provider-bound, retryable and partial-refund safe',async()=>{
 const session={id:'cs_revoke_fixture',mode:'payment',status:'complete',livemode:false,client_reference_id:userId,
   metadata:{sku:'learning-portal',user_id:userId},currency:'eur',amount_total:2500,payment_intent:'pi_revoke_fixture'};
 const baseCharge={id:'ch_revoke_fixture',livemode:false,payment_intent:'pi_revoke_fixture',currency:'eur',paid:true,captured:true,amount:2500,refunded:true,amount_refunded:2500};
 for(const fixture of [
   {enabled:false,status:200,calls:0},{enabled:false,dispute:true,status:200,calls:0},{status:200,calls:1},{partial:true,status:200,calls:0},
   {dispute:true,status:200,calls:1},{foreign:true,status:200,calls:0},
   {mismatch:true,status:503,calls:0},{unconfirmed:true,status:503,calls:1},
   {wrongMode:true,status:503,calls:0},
 ]){
   let calls=0;
   const handler=createVocabularyCheckout({env:{...env,CAPITAL_AI_LEARNING_REVOCATION_ENABLED:fixture.enabled===false?'false':'true'},auth,fetchImpl:async(url,options)=>{
     assert.notEqual(fixture.enabled,false,'disabled reversal must not call any provider');
     const parsed=new URL(url);
     if(parsed.pathname.includes('/charges/'))return Response.json({...baseCharge,...(fixture.partial?{refunded:false,amount_refunded:100}:{}),...(fixture.dispute?{refunded:false,amount_refunded:0}:{}),...(fixture.mismatch?{id:'ch_other'}:{})});
     if(parsed.pathname.endsWith('/line_items'))return Response.json(learningPurchasedItem());
     if(parsed.pathname.endsWith('/checkout/sessions'))return Response.json({has_more:false,data:[{...session,metadata:{...session.metadata,sku:fixture.foreign?'other-product':'learning-portal'}}]});
     assert.ok(parsed.pathname.endsWith('capital_ai_revoke_learning_entitlement'));calls++;
     assert.deepEqual(JSON.parse(options.body),{_user_id:userId,_session_id:session.id,_payment_intent_id:session.payment_intent,_reason:fixture.dispute?'disputed':'refunded'});
     return Response.json(fixture.unconfirmed?{}:{lifecycleVersion:1,revoked:true});
   }});
   const body=JSON.stringify({type:fixture.dispute?'charge.dispute.created':'charge.refunded',livemode:fixture.wrongMode===true,data:{object:fixture.dispute?{charge:baseCharge.id}:{id:baseCharge.id}}});
   const timestamp=Math.floor(Date.now()/1000);
   const signature=createHmac('sha256',env.STRIPE_LEARNING_WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');
   const response=res();await handler.handle(request(body,{'stripe-signature':`t=${timestamp},v1=${signature}`}),response,endpoint('/api/billing/learning/webhook'),json);
   assert.equal(response.status,fixture.status);assert.equal(calls,fixture.calls);
   if(fixture.enabled===false)assert.deepEqual(response.payload,{received:true,ignored:true});
 }
});

test('unset Learning reversal flag preserves ignored signed reversal events without provider access',async()=>{
 const handler=createVocabularyCheckout({env,auth,fetchImpl:async()=>{throw Error('disabled reversal provider access');}});
 for(const type of ['charge.refunded','charge.dispute.created']){
  const body=JSON.stringify({type,livemode:false,data:{object:{id:'ch_test_fixture',charge:'ch_test_fixture'}}});
  const timestamp=Math.floor(Date.now()/1000);
  const signature=createHmac('sha256',env.STRIPE_LEARNING_WEBHOOK_SECRET).update(`${timestamp}.${body}`).digest('hex');
  const response=res();await handler.handle(request(body,{'stripe-signature':`t=${timestamp},v1=${signature}`}),response,endpoint('/api/billing/learning/webhook'),json);
  assert.equal(response.status,200);assert.deepEqual(response.payload,{received:true,ignored:true});
 }
});
