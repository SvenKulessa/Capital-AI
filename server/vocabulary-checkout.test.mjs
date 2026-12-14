import test from 'node:test';
import assert from 'node:assert/strict';
import { createVocabularyCheckout, verifyLearningPurchasedLineItems } from './vocabulary-checkout.mjs';

function request({ method='GET', headers={}, body=null }={}) {
  return {
    method,
    headers,
    on(event, handler) {
      if (event === 'data' && body != null) queueMicrotask(() => handler(Buffer.from(body)));
      if (event === 'end') queueMicrotask(handler);
      return this;
    },
    destroy() {},
    [Symbol.asyncIterator]: async function* () {
      if (body != null) yield Buffer.from(body);
    },
  };
}

function response() {
  return {
    status:null,
    payload:null,
    headers:new Map(),
    setHeader(k,v){ this.headers.set(String(k).toLowerCase(),String(v)); },
    getHeader(k){ return this.headers.get(String(k).toLowerCase()); },
    writeHead(status, headers={}){ this.status=status; for (const [k,v] of Object.entries(headers)) this.headers.set(String(k).toLowerCase(),String(v)); },
    end(payload){ this.payload=payload; },
  };
}

function json(res,status,body){ res.status=status; res.payload=body; }

const env={
  STRIPE_SECRET_KEY:'sk_test_abcdefghijklmnopqrstuvwxyz0123456789',
  SUPABASE_URL:'https://project.supabase.co',
  SUPABASE_SECRET_KEY:'sb_secret_abcdefghijklmnopqrstuvwxyz0123456789',
  STRIPE_VOCABULARY_PRICE_ID:'price_1UMiuIPKr4joNbEclpn8AwFW',
  STRIPE_VOCABULARY_PRODUCT_ID:'prod_VNTsrtlf2ZL8ja',
  PUBLIC_BASE_URL:'https://capital-ai.online',
};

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

function checkoutLineItems({ sku = 'learning-portal', id, product } = {}) {
  const legacy = sku === 'market-vocabulary';
  const value = legacy ? 1900 : 2500;
  return {
    has_more: false,
    data: [{
      quantity: 1, amount_subtotal: value,
      price: {
        id: id || (legacy ? 'price_1UMiuIPKr4joNbEclpn8AwFW' : 'price_test_learning_fixture'),
        product: product || (legacy ? 'prod_VNTsrtlf2ZL8ja' : 'prod_test_learning_fixture'),
        currency: 'eur', unit_amount: value, recurring: null,
      },
    }],
  };
}

function auth(userId='11111111-1111-4111-8111-111111111111') {
  return {
    sameOrigin:()=>true,
    verify:async()=>({userId}),
  };
}

test('free quiz is consumed server-side exactly once', async () => {
  let used=false;
  const fetchImpl=async(url,options={})=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/capital_ai_get_vocabulary_access')){
      return new Response(JSON.stringify({quizUsed:used,quantProEntitled:false}),{status:200,headers:{'content-type':'application/json'}});
    }
    if(path.endsWith('/capital_ai_consume_vocabulary_quiz')){
      if(used) return new Response(JSON.stringify({consumed:false,quizUsed:true}),{status:200,headers:{'content-type':'application/json'}});
      used=true;
      return new Response(JSON.stringify({consumed:true,quizUsed:true,quizConsumedAt:'2026-10-04T07:35:00Z'}),{status:200,headers:{'content-type':'application/json'}});
    }
    throw new Error('unexpected request '+url);
  };
  const checkout=createVocabularyCheckout({env,fetchImpl,auth:auth()});

  const first=response();
  await checkout.handle(
    request({method:'POST',headers:{origin:'https://capital-ai.online'}}),
    first,
    new URL('https://capital-ai.online/api/learning/vocabulary/quiz/consume'),
    json,
  );
  assert.equal(first.status,200);
  assert.equal(first.payload.allowed,true);

  const second=response();
  await checkout.handle(
    request({method:'POST',headers:{origin:'https://capital-ai.online'}}),
    second,
    new URL('https://capital-ai.online/api/learning/vocabulary/quiz/consume'),
    json,
  );
  assert.equal(second.status,409);
  assert.equal(second.payload.error,'quiz_already_used');
});

test('Quant/Pro endpoint is fail-closed without persistent entitlement', async () => {
  const fetchImpl=async(url)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/capital_ai_get_vocabulary_access')){
      return new Response(JSON.stringify({quizUsed:false,quantProEntitled:false}),{status:200,headers:{'content-type':'application/json'}});
    }
    throw new Error('unexpected request '+url);
  };
  const checkout=createVocabularyCheckout({env,fetchImpl,auth:auth()});
  const res=response();
  await checkout.handle(
    request(),
    res,
    new URL('https://capital-ai.online/api/learning/vocabulary/quant-pro'),
    json,
  );
  assert.equal(res.status,403);
  assert.equal(res.payload.error,'vocabulary_entitlement_required');
});

test('paid user receives server-only Quant/Pro terms', async () => {
  const fetchImpl=async(url)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/capital_ai_get_vocabulary_access')){
      return new Response(JSON.stringify({quizUsed:true,quantProEntitled:true}),{status:200,headers:{'content-type':'application/json'}});
    }
    if(path.endsWith('/capital_ai_get_quant_pro_vocabulary')){
      return new Response(JSON.stringify([{
        id:'server-only-test',
        level:'Quant / Pro',
        term:'Server-only test term',
        thesaurus:['A','B','C'],
      }]),{status:200,headers:{'content-type':'application/json'}});
    }
    throw new Error('unexpected request '+url);
  };
  const checkout=createVocabularyCheckout({env,fetchImpl,auth:auth()});
  const res=response();
  await checkout.handle(
    request(),
    res,
    new URL('https://capital-ai.online/api/learning/vocabulary/quant-pro'),
    json,
  );
  assert.equal(res.status,200);
  assert.ok(res.payload.count > 0);
  assert.equal(res.payload.terms.every(term=>term.level==='Quant / Pro'),true);
});

test('validated paid Stripe session is persisted as entitlement', async () => {
  const userId='11111111-1111-4111-8111-111111111111';
  let granted=false;
  const fetchImpl=async(url,options={})=>{
    const parsed=new URL(url);
    if(parsed.origin==='https://api.stripe.com'){
      if (parsed.pathname.endsWith('/line_items')) return Response.json(checkoutLineItems({sku:'market-vocabulary'}));
      return new Response(JSON.stringify(withCharge({
        id:'cs_test_paid_123',
        mode:'payment', status:'complete', amount_subtotal:1900,
        payment_status:'paid',
        metadata:{sku:'market-vocabulary',user_id:userId},
        client_reference_id:userId,
        currency:'eur',
        amount_total:1900,
        customer:'cus_123',
        payment_intent:'pi_123',
      })),{status:200,headers:{'content-type':'application/json'}});
    }
    if(parsed.pathname.endsWith('/capital_ai_grant_vocabulary_entitlement')){
      granted=true;
      return new Response(JSON.stringify({quantProEntitled:true}),{status:200,headers:{'content-type':'application/json'}});
    }
    if(parsed.pathname.endsWith('/capital_ai_get_vocabulary_access')){
      return new Response(JSON.stringify({quizUsed:false,quantProEntitled:granted,entitlementSource:granted?'stripe_checkout':null}),{status:200,headers:{'content-type':'application/json'}});
    }
    throw new Error('unexpected request '+url);
  };
  const checkout=createVocabularyCheckout({env,fetchImpl,auth:auth(userId)});
  const res=response();
  await checkout.handle(
    request(),
    res,
    new URL('https://capital-ai.online/api/billing/vocabulary/entitlement?session_id=cs_test_paid_123'),
    json,
  );
  assert.equal(res.status,200);
  assert.equal(granted,true);
  assert.equal(res.payload.entitled,true);
  assert.equal(res.payload.entitlementSource,'stripe_checkout');
});


test('badge download is entitlement-gated and includes attachment metadata', async () => {
  const fetchImpl=async(url)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/capital_ai_get_vocabulary_access')){
      return new Response(JSON.stringify({quizUsed:true,quantProEntitled:true}),{status:200,headers:{'content-type':'application/json'}});
    }
    throw new Error('unexpected request '+url);
  };
  const checkout=createVocabularyCheckout({env,fetchImpl,auth:auth()});

  const badge=response();
  await checkout.handle(request(), badge, new URL('https://capital-ai.online/api/billing/vocabulary/badge'), json);
  assert.equal(badge.status,200);
  assert.match(badge.headers.get('content-disposition'), /capital-ai-market-vocabulary-badge\.svg/);
  assert.match(String(badge.payload), /CAPITAL-AI-PRODUCT/);

  const license=response();
  await checkout.handle(request(), license, new URL('https://capital-ai.online/api/billing/vocabulary/badge-license'), json);
  assert.equal(license.status,200);
  assert.match(license.headers.get('content-disposition'), /CAPITAL-AI-VOCABULARY-BADGE-LICENSE\.md/);
  assert.match(String(license.payload), /LicenseRef-CAPITAL-AI-VOCABULARY-BADGE-CUSTOMER-1\.0/);
});

test('badge download is denied without Vocabulary entitlement', async () => {
  const fetchImpl=async(url)=>{
    const path=new URL(url).pathname;
    if(path.endsWith('/capital_ai_get_vocabulary_access')){
      return new Response(JSON.stringify({quizUsed:false,quantProEntitled:false}),{status:200,headers:{'content-type':'application/json'}});
    }
    throw new Error('unexpected request '+url);
  };
  const checkout=createVocabularyCheckout({env,fetchImpl,auth:auth()});
  const res=response();
  await checkout.handle(request(), res, new URL('https://capital-ai.online/api/billing/vocabulary/badge'), json);
  assert.equal(res.status,403);
  assert.equal(res.payload.error,'vocabulary_entitlement_required');
});


test('private notes legacy defaults off and works without a revision column or v2 RPC', async () => {
  const a='11111111-1111-4111-8111-111111111111';
  const b='22222222-2222-4222-8222-222222222222';
  for (const flag of [undefined,'','false','TRUE','1']) {
    const stored=new Map();
    const calls=[];
    const fetchImpl=async(url,options)=>{
      const path=new URL(url).pathname;
      assert.ok(path.endsWith('/rpc/capital_ai_private_notes'),'v2 RPC must never be called');
      const args=JSON.parse(options.body);
      calls.push(args);
      if(args._action==='PUT') stored.set(args._user_id,args._notes);
      return Response.json(stored.get(args._user_id)??'');
    };
    async function call(userId,method='GET',body) {
      const checkout=createVocabularyCheckout({
        env:{...env,CAPITAL_AI_PRIVATE_NOTES_OCC_V2_ENABLED:flag},fetchImpl,auth:auth(userId),
      });
      const res=response();
      await checkout.handle(request({method,body:body&&JSON.stringify(body)}),res,
        new URL('https://capital-ai.online/api/profile/notes'),json);
      return res;
    }
    assert.deepEqual((await call(a)).payload,{notes:'',userId:a});
    const saved=await call(a,'PUT',{expectedUserId:a,notes:'Legacy text'});
    assert.equal(saved.status,200);
    assert.deepEqual(saved.payload,{notes:'Legacy text',userId:a});
    assert.deepEqual((await call(a)).payload,{notes:'Legacy text',userId:a});
    assert.deepEqual((await call(b)).payload,{notes:'',userId:b});
    const before=calls.length;
    assert.equal((await call(b,'PUT',{expectedUserId:a,notes:'cross-user'})).status,409);
    assert.equal((await call(a,'PUT',{expectedUserId:a,expectedRevision:'1',notes:'downgrade'})).status,409);
    assert.equal(calls.length,before);
    assert.equal(stored.get(a),'Legacy text');
    assert.equal(stored.has(b),false);
    assert.ok(calls.every(item=>['GET','PUT'].includes(item._action)));
    assert.ok(calls.every(item=>[a,b].includes(item._user_id)));
  }
});

test('private notes explicit v2 flag fails closed if migration / v2 RPC is absent', async()=>{
  const userId='11111111-1111-4111-8111-111111111111';
  const calls=[];
  const fetchImpl=async(url)=>{
    const path=new URL(url).pathname;
    calls.push(path);
    assert.ok(path.endsWith('/rpc/capital_ai_private_notes_v2'));
    return Response.json({message:'RPC absent'},{status:404});
  };
  const checkout=createVocabularyCheckout({env:occEnv,fetchImpl,auth:auth(userId)});
  const get=response();
  await checkout.handle(request(),get,new URL('https://capital-ai.online/api/profile/notes'),json);
  assert.equal(get.status,503);
  const put=response();
  await checkout.handle(request({method:'PUT',body:JSON.stringify({
    expectedUserId:userId,expectedRevision:'0',notes:'no write',
  })}),put,new URL('https://capital-ai.online/api/profile/notes'),json);
  assert.equal(put.status,503);
  assert.equal(calls.length,2);
});

test('migrated legacy notes PUT reports read-only lock; no silent OCC fallback', async()=> {
  const userId='11111111-1111-4111-8111-111111111111';
  const calls=[];
  const checkout=createVocabularyCheckout({
    env,auth:auth(userId),
    fetchImpl:async(url,options)=>{
      const path=new URL(url).pathname;
      assert.ok(path.endsWith('/rpc/capital_ai_private_notes'));
      const input=JSON.parse(options.body);
      calls.push(input);
      if(input._action==='GET') return Response.json('Existing notes');
      return Response.json({code:'P0001',message:'notes_revision_required'}, {status:400});
    },
  });
  const url=new URL('https://capital-ai.online/api/profile/notes');
  const before=response();
  await checkout.handle(request(),before,url,json);
  assert.equal(before.status,200);
  assert.deepEqual(before.payload,{notes:'Existing notes',userId});
  const blocked=response();
  await checkout.handle(request({method:'PUT',body:JSON.stringify({
    expectedUserId:userId,notes:'Unsent draft',
  })}),blocked,url,json);
  assert.equal(blocked.status,409);
  assert.deepEqual(blocked.payload,{error:'notes_write_locked'});
  assert.equal(calls.length,2);
  assert.deepEqual(calls.map(item=>item._action),['GET','PUT']);
  assert.ok(calls.every(item=>item._user_id===userId));
});

test('legacy errors cannot be mislabeled as migrated read-only lock', async()=> {
  const userId='11111111-1111-4111-8111-111111111111';
  for(const payload of [
    {code:'P0001',message:'other_error'},
    {code:'42501',message:'notes_revision_required'},
    {code:'P0001',message:'notes_revision_required_extra'},
    null,
  ]) {
    const checkout=createVocabularyCheckout({
      env,auth:auth(userId),fetchImpl:async()=>Response.json(payload,{status:400}),
    });
    const responseState=response();
    await checkout.handle(request({method:'PUT',body:JSON.stringify({
      expectedUserId:userId,notes:'unsent',
    })}),responseState,new URL('https://capital-ai.online/api/profile/notes'),json);
    assert.equal(responseState.status,503);
    assert.deepEqual(responseState.payload,{error:'notes_unavailable'});
  }
});


test('legacy lock decoding rejects oversized, malformed and wrong-status provider errors', async()=> {
  const userId='11111111-1111-4111-8111-111111111111';
  for (const [status, body] of [
    [400, 'x'.repeat(5000)],
    [400, '{"code":"P0001","message":"notes_revision_required"'],
    [500, JSON.stringify({code:'P0001',message:'notes_revision_required'})],
    [409, JSON.stringify({code:'P0001',message:'notes_revision_required'})],
  ]) {
    let calls=0;
    const checkout=createVocabularyCheckout({
      env,auth:auth(userId),
      fetchImpl:async()=>{ calls++;return new Response(body,{status}); },
    });
    const result=response();
    await checkout.handle(request({method:'PUT',body:JSON.stringify({
      expectedUserId:userId,notes:'unsent draft',
    })}),result,new URL('https://capital-ai.online/api/profile/notes'),json);
    assert.equal(result.status,503);
    assert.deepEqual(result.payload,{error:'notes_unavailable'});
    assert.equal(calls,1);
  }
  const checkout=createVocabularyCheckout({
    env,auth:auth(userId),
    fetchImpl:async()=>Response.json({code:'P0001',message:'notes_revision_required'},{status:400}),
  });
  const get=response();
  await checkout.handle(request(),get,new URL('https://capital-ai.online/api/profile/notes'),json);
  assert.equal(get.status,503,'read-only lock must only classify legacy PUT');
});

test('private notes legacy PUT rejects unconfirmed RPC echoes, without retry',async()=>{
  const userId='11111111-1111-4111-8111-111111111111';
  let calls=0;
  const checkout=createVocabularyCheckout({env,auth:auth(userId),fetchImpl:async()=>{
    calls++;
    return Response.json('unexpected echo');
  }});
  const res=response();
  await checkout.handle(request({method:'PUT',body:JSON.stringify({expectedUserId:userId,notes:'new'})}),
    res,new URL('https://capital-ai.online/api/profile/notes'),json);
  assert.equal(res.status,503);
  assert.equal(calls,1);
});

const occEnv={...env,CAPITAL_AI_PRIVATE_NOTES_OCC_V2_ENABLED:'true'};

test('private notes OCC v2: initial revision, stale CAS and explicit merge', async () => {
  const saved = new Map();
  const calls = [];
  const fetchImpl = async (url, options) => {
    assert.ok(String(url).endsWith('/rpc/capital_ai_private_notes_v2'));
    const args = JSON.parse(options.body);
    calls.push(args);
    const current = saved.get(args._user_id) ?? { notes: '', revision: '0' };
    if (args._action === 'GET') return Response.json({ status:'ok', ...current });
    if (current.revision !== args._expected_revision) {
      return Response.json({ status:'conflict', ...current });
    }
    const next = { notes:args._notes, revision:(BigInt(current.revision)+1n).toString() };
    saved.set(args._user_id,next);
    return Response.json({ status:'saved', ...next });
  };
  async function call(userId,method='GET',body) {
    const checkout=createVocabularyCheckout({env:occEnv,fetchImpl,auth:auth(userId)});
    const res=response();
    await checkout.handle(request({method,body:body&&JSON.stringify(body)}),res,
      new URL('https://capital-ai.online/api/profile/notes'),json);
    return res;
  }
  const a='11111111-1111-4111-8111-111111111111';
  const b='22222222-2222-4222-8222-222222222222';
  const initial=await call(a);
  assert.equal(initial.status,200);
  assert.deepEqual(initial.payload,{notes:'',userId:a,revision:'0'});
  assert.equal(initial.headers.get('cache-control'),'private, no-store');
  const first=await call(a,'PUT',{expectedUserId:a,expectedRevision:'0',notes:'Alice'});
  assert.equal(first.status,200);
  assert.equal(first.payload.revision,'1');
  const stale=await call(a,'PUT',{expectedUserId:a,expectedRevision:'0',notes:'Lost update'});
  assert.equal(stale.status,409);
  assert.deepEqual(stale.payload,{error:'notes_revision_conflict',userId:a,
    currentNotes:'Alice',currentRevision:'1'});
  assert.equal(saved.get(a).notes,'Alice');
  const merged=await call(a,'PUT',{expectedUserId:a,expectedRevision:'1',notes:'Merged'});
  assert.equal(merged.status,200);
  assert.equal(merged.payload.revision,'2');
  assert.equal((await call(b)).payload.notes,'');
  assert.equal((await call(b,'PUT',{expectedUserId:a,expectedRevision:'0',notes:'Forbidden'})).status,409);
  assert.equal(saved.has(b),false);
  assert.equal(calls.every(call=>call._user_id===a||call._user_id===b),true);
});

test('private notes OCC v2: missing and invalid revision fail before RPC', async () => {
  let calls=0;
  const fetchImpl=async()=>{calls++;return Response.json({ status:'ok',notes:'',revision:'0' });};
  async function call(overrides={},method='PUT',body={}) {
    const checkout=createVocabularyCheckout({env:occEnv,fetchImpl,auth:{...auth(),...overrides}});
    const res=response();
    await checkout.handle(request({method,body:JSON.stringify({
      notes:'test',expectedUserId:'11111111-1111-4111-8111-111111111111',...body,
    })}),res,new URL('https://capital-ai.online/api/profile/notes'),json);
    return res;
  }
  assert.equal((await call({verify:async()=>null},'GET')).status,401);
  assert.equal((await call({sameOrigin:()=>false})).status,403);
  assert.equal((await call({},'POST')).status,405);
  const missing=await call();
  assert.equal(missing.status,428);
  assert.equal(missing.payload.error,'revision_required');
  for(const invalid of [null,-1,0,1,'01','-1','abc','9223372036854775807','9223372036854775808']) {
    const bad=await call({},'PUT',{expectedRevision:invalid});
    assert.equal(bad.status,400);
    assert.equal(bad.payload.error,'invalid_revision');
  }
  assert.equal((await call({},'PUT',{notes:123,expectedRevision:'0'})).status,400);
  assert.equal((await call({},'PUT',{notes:'x'.repeat(10001),expectedRevision:'0'})).status,400);
  assert.equal(calls,0);
  const unavailable=await call({},'GET');
  assert.equal(unavailable.status,200);
  assert.equal(calls,1);
});

test('private notes OCC v2: malformed/unconfirmed RPC fails closed', async () => {
  const userId='11111111-1111-4111-8111-111111111111';
  for(const result of [
    'legacy',null,{status:'saved',notes:'Text',revision:'0'},
    {status:'saved',notes:'wrong',revision:'1'},
    {status:'unexpected',notes:'Text',revision:'1'},
  ]) {
    const checkout=createVocabularyCheckout({env:occEnv,
      fetchImpl:async()=>Response.json(result),auth:auth(userId)});
    const res=response();
    await checkout.handle(request({method:'PUT',
      body:JSON.stringify({expectedUserId:userId,expectedRevision:'0',notes:'Text'})}),
      res,new URL('https://capital-ai.online/api/profile/notes'),json);
    assert.equal(res.status,503);
    assert.equal(res.payload.error,'notes_unavailable');
  }
});

test('learning word storage is idempotent, removable and scoped to verified users',async()=>{
 const stores=new Map();const calls=[];
 const fetchImpl=async(url,options)=>{
  assert.ok(new URL(url).pathname.endsWith('/capital_ai_learning_favorites'));
  const body=JSON.parse(options.body);calls.push(body);
  const ids=stores.get(body._user_id)??new Set();
  if(body._action==='POST')ids.add(body._term_id);
  if(body._action==='DELETE')ids.delete(body._term_id);
  stores.set(body._user_id,ids);
  return Response.json([...ids]);
 };
 async function call(user,method,id='frontend-sentiment_score'){
  const checkout=createVocabularyCheckout({env,fetchImpl,auth:auth(user)}),res=response();
  await checkout.handle(request({method}),res,new URL(`https://capital-ai.online/api/learning/favorites?id=${id}&userId=untrusted-caller`),json);
  return res;
 }
 assert.equal((await call('alice','POST')).status,200);
 assert.deepEqual((await call('alice','POST')).payload.favorites,['frontend-sentiment_score']);
 assert.deepEqual((await call('bob','GET')).payload.favorites,[]);
 assert.deepEqual((await call('alice','GET')).payload.favorites,['frontend-sentiment_score']);
 assert.deepEqual((await call('alice','DELETE')).payload.favorites,[]);
 assert.ok(calls.every(body=>['alice','bob'].includes(body._user_id)));
 assert.equal((await call('alice','POST','bad%3Cscript%3E')).status,400);
});

test('learning mutations reject other origins and anonymous access before storage',async()=>{
 let io=0;
 for(const [boundary,expected] of [[{sameOrigin:()=>false,verify:async()=>({userId:'alice'})},403],[{sameOrigin:()=>true,verify:async()=>null},401]]){
  const checkout=createVocabularyCheckout({env,auth:boundary,fetchImpl:async()=>{io++;throw Error('unexpected storage');}}),res=response();
  await checkout.handle(request({method:'POST'}),res,new URL('https://capital-ai.online/api/learning/favorites?id=orderbuch'),json);
  assert.equal(res.status,expected);
 }
 assert.equal(io,0);
});

test('purchase evidence requires a verified live learning payment belonging to the signed-in user', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const base = { id: 'cs_live_learning_123', livemode: true, mode: 'payment', status: 'complete',
    payment_status: 'paid', metadata: { sku: 'learning-portal', user_id: userId }, client_reference_id: userId,
    currency: 'eur', amount_subtotal: 2500, amount_total: 2000, total_details: { amount_discount: 500 } };
  for (const [patch, expected] of [[{}, true], [{livemode:false}, false], [{status:'open'}, false],
    [{payment_status:'unpaid'}, false], [{client_reference_id:'another-user'}, false], [{amount_total:2400}, false]]) {
    let grants = 0;
    const checkout = createVocabularyCheckout({ env, auth: auth(userId), fetchImpl: async url => {
      if (new URL(url).origin === 'https://api.stripe.com') return Response.json(new URL(url).pathname.endsWith('/line_items') ? checkoutLineItems() : withCharge({...base, ...patch}));
      if (String(url).includes('capital_ai_grant_vocabulary_entitlement')) { grants++; return Response.json({}); }
      return Response.json({quantProEntitled: true});
    }});
    const res = response();
    await checkout.handle(request(), res, new URL('https://capital-ai.online/api/billing/vocabulary/entitlement?session_id=cs_live_learning_123'), json);
    assert.equal(res.status, 200);
    assert.equal(Boolean(res.payload.purchase), expected);
    if (expected) {
      assert.equal(grants, 1);assert.equal(res.payload.purchase.value, 20);
      assert.equal(res.payload.purchase.currency, 'EUR');
      assert.match(res.payload.purchase.transactionId, /^[a-f0-9]{64}$/);
      assert.doesNotMatch(JSON.stringify(res.payload.purchase), /cs_live|11111111/);
    }
  }
});

test('verified Stripe line-item price and product identity is required before granting', async () => {
  const valid = checkoutLineItems({ id: 'price_test_learning_q1', product: 'prod_test_learning_q1' });
  const options = {
    sku: 'learning-portal', learningPriceId: 'price_test_learning_q1',
    learningProductId: 'prod_test_learning_q1',
  };
  assert.equal(verifyLearningPurchasedLineItems(valid, options), true);
  for (const invalid of [
    { ...valid, has_more: true },
    { ...valid, data: [] },
    { ...valid, data: [valid.data[0], valid.data[0]] },
    { ...valid, data: [{ ...valid.data[0], quantity: 2 }] },
    { ...valid, data: [{ ...valid.data[0], amount_subtotal: 1900 }] },
    { ...valid, data: [{ ...valid.data[0], price: { ...valid.data[0].price, id: 'price_wrong' } }] },
    { ...valid, data: [{ ...valid.data[0], price: { ...valid.data[0].price, product: 'prod_wrong' } }] },
    { ...valid, data: [{ ...valid.data[0], price: { ...valid.data[0].price, currency: 'usd' } }] },
    { ...valid, data: [{ ...valid.data[0], price: { ...valid.data[0].price, recurring: {interval:'month'} } }] },
  ]) assert.equal(verifyLearningPurchasedLineItems(invalid, options), false);
  assert.equal(verifyLearningPurchasedLineItems(valid, { ...options, sku: 'market-vocabulary' }), false);
  assert.equal(verifyLearningPurchasedLineItems(checkoutLineItems({sku:'market-vocabulary'}), {sku:'market-vocabulary'}), true);
});

test('live and test fixture receipts grant only their configured 25 EUR or legacy 19 EUR Stripe price', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const cases = [
    { sku:'learning-portal', live:true, approved:true },
    { sku:'learning-portal', live:false, approved:true },
    { sku:'learning-portal', live:true, approved:false, wrong:'price' },
    { sku:'learning-portal', live:true, approved:false, wrong:'product' },
    { sku:'market-vocabulary', live:true, approved:true },
    { sku:'market-vocabulary', live:false, approved:false, wrong:'price' },
  ];
  for (const fixture of cases) {
    const legacy = fixture.sku === 'market-vocabulary';
    const amount = legacy ? 1900 : 2500;
    const price = legacy ? 'price_1UMiuIPKr4joNbEclpn8AwFW' : 'price_test_learning_q1';
    const product = legacy ? 'prod_VNTsrtlf2ZL8ja' : 'prod_test_learning_q1';
    const items = checkoutLineItems({
      sku: fixture.sku, id: fixture.wrong === 'price' ? 'price_wrong' : price,
      product: fixture.wrong === 'product' ? 'prod_wrong' : product,
    });
    let grants = 0;
    const handler = createVocabularyCheckout({
      env: { ...env, STRIPE_LEARNING_PORTAL_PRICE_ID:'price_test_learning_q1', STRIPE_LEARNING_PORTAL_PRODUCT_ID:'prod_test_learning_q1' },
      auth: auth(userId),
      fetchImpl: async url => {
        const path = new URL(url).pathname;
        if (path.endsWith('/line_items')) return Response.json(items);
        if (path.includes('/checkout/sessions/')) return Response.json(withCharge({
          id:'cs_test_q1', status:'complete', mode:'payment', livemode:fixture.live,
          metadata:{sku:fixture.sku,user_id:userId}, client_reference_id:userId,
          payment_status:'paid', amount_subtotal:amount, amount_total:amount,
          currency:'eur',
        }));
        if (path.endsWith('/capital_ai_grant_vocabulary_entitlement')) {
          grants++; return Response.json({quantProEntitled:true});
        }
        if (path.endsWith('/capital_ai_get_vocabulary_access')) {
          return Response.json({quantProEntitled:grants > 0, entitlementSource:grants ? 'stripe_checkout' : null});
        }
        throw Error('unexpected provider route');
      },
    });
    const res = response();
    await handler.handle(request(), res, new URL('https://capital-ai.online/api/billing/vocabulary/entitlement?session_id=cs_test_q1'), json);
    assert.equal(res.status, 200);
    assert.equal(grants, Number(fixture.approved));
    assert.equal(res.payload.entitled, fixture.approved);
    assert.equal(Boolean(res.payload.purchase), fixture.approved && fixture.live && !legacy);
  }
});


test('production Learning fulfillment requires complete persistent catalog identity but preserves Legacy', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  for (const fixture of [
    { production:true, price:'', product:'', blocked:true },
    { production:true, price:'price_test_learning_fixture', product:'', blocked:true },
    { production:true, price:'', product:'prod_test_learning_fixture', blocked:true },
    { production:true, price:'price_test_learning_fixture', product:'prod_test_learning_fixture', blocked:false },
    { production:false, price:'', product:'', blocked:false },
    { production:true, price:'', product:'', legacy:true, blocked:false },
  ]) {
    const sku = fixture.legacy ? 'market-vocabulary' : 'learning-portal';
    const amount = fixture.legacy ? 1900 : 2500;
    let grants = 0, lineReads = 0;
    const handler = createVocabularyCheckout({
      env: { ...env, NODE_ENV: fixture.production ? 'production' : 'test',
        STRIPE_LEARNING_PORTAL_PRICE_ID: fixture.price, STRIPE_LEARNING_PORTAL_PRODUCT_ID: fixture.product },
      auth: auth(userId),
      fetchImpl: async url => {
        const path = new URL(url).pathname;
        if (path.endsWith('/line_items')) { lineReads++; return Response.json(checkoutLineItems({sku})); }
        if (path.includes('/checkout/sessions/')) return Response.json(withCharge({
          id:'cs_test_catalog_guard', status:'complete', mode:'payment', livemode:false,
          metadata:{sku,user_id:userId}, client_reference_id:userId,
          payment_status:'paid', amount_subtotal:amount, amount_total:amount, currency:'eur',
        }));
        if (path.endsWith('/capital_ai_grant_vocabulary_entitlement')) {
          grants++; return Response.json({quantProEntitled:true});
        }
        if (path.endsWith('/capital_ai_get_vocabulary_access'))
          return Response.json({quantProEntitled:grants > 0});
        throw Error('unexpected provider route');
      },
    });
    const res = response();
    await handler.handle(request(), res, new URL('https://capital-ai.online/api/billing/vocabulary/entitlement?session_id=cs_test_catalog_guard'), json);
    assert.equal(res.status, fixture.blocked ? 503 : 200);
    assert.equal(grants, fixture.blocked ? 0 : 1);
    assert.equal(lineReads, fixture.blocked ? 0 : 1);
    if (fixture.blocked) assert.equal(res.payload.error, 'vocabulary_entitlement_unavailable');
    else assert.equal(res.payload.entitled, true);
  }
});

test('paid Learning and Legacy grants reject refunded, disputed and unbound charges; replay rechecks provider', async () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  for (const sku of ['learning-portal','market-vocabulary']) {
    const amount = sku === 'learning-portal' ? 2500 : 1900;
    const good = () => withCharge({id:'cs_test_refund_fixture', mode:'payment',status:'complete',
      livemode:false,metadata:{sku,user_id:userId},client_reference_id:userId,currency:'eur',
      amount_subtotal:amount,amount_total:amount,payment_status:'paid'});
    let session = good(), grants = 0, lastGrant;
    const handler = createVocabularyCheckout({env,auth:auth(userId),fetchImpl:async(url,options)=>{
      const parsed = new URL(url);
      if (parsed.pathname.endsWith('/line_items')) return Response.json(checkoutLineItems({sku}));
      if (parsed.pathname.includes('/checkout/sessions/')) {
        assert.equal(parsed.searchParams.get('expand[]'),'payment_intent.latest_charge');
        return Response.json(session);
      }
      if (parsed.pathname.endsWith('/capital_ai_grant_vocabulary_entitlement')) {
        grants++;lastGrant=JSON.parse(options.body);return Response.json({quantProEntitled:true});
      }
      if (parsed.pathname.endsWith('/capital_ai_get_vocabulary_access')) return Response.json({quantProEntitled:false});
      throw Error('unexpected route');
    }});
    const invoke=async()=>{const res=response();await handler.handle(request(),res,
      new URL('https://capital-ai.online/api/billing/vocabulary/entitlement?session_id=cs_test_refund_fixture'),json);
      assert.equal(res.status,200);return res.payload;};
    assert.equal((await invoke()).sessionId,session.id);
    assert.equal(grants,1);assert.equal(lastGrant._stripe_payment_intent_id,'pi_fixture');
    for (const mutate of [
      s=>{s.payment_intent.latest_charge.refunded=true;s.payment_intent.latest_charge.amount_refunded=amount;},
      s=>{s.payment_intent.latest_charge.amount_refunded=1;},
      s=>{s.payment_intent.latest_charge.disputed=true;},
      s=>{s.payment_intent.latest_charge.payment_intent='pi_other';},
      s=>{s.payment_intent.latest_charge.livemode=true;},
      s=>{s.payment_intent.latest_charge.amount_captured=amount-1;},
      s=>{delete s.payment_intent.latest_charge.amount_refunded;},
      s=>{s.payment_intent=null;},
      s=>{s.payment_intent='pi_unexpanded';},
      s=>{s.id='cs_other';},
    ]) {
      session=good();mutate(session);
      const result=await invoke();assert.equal(result.sessionId,null);assert.equal(result.purchase,null);assert.equal(grants,1);
    }
  }
});

// CAP-124: synthetic provider fixtures; no real checkout or storage calls.
const zeroUser = '11111111-1111-4111-8111-111111111111';
const zeroSession = {id:'cs_live_zero_fixture', mode:'payment', status:'complete', livemode:true,
  metadata:{sku:'learning-portal',user_id:zeroUser}, client_reference_id:zeroUser,
  currency:'eur', amount_subtotal:2500, amount_total:0, total_details:{amount_discount:2500},
  payment_status:'paid', payment_intent:null};
async function zeroCheckout({patch={}, items=checkoutLineItems(), envPatch={}, authenticated=true}={}) {
  const session={...zeroSession,...patch};
  const grants=[]; let reads=0;
  const handler=createVocabularyCheckout({env:{...env,NODE_ENV:'production',
    STRIPE_SECRET_KEY:'sk_live_synthetic_fixture_not_a_real_key',
    STRIPE_LEARNING_PORTAL_PRICE_ID:'price_test_learning_fixture',
    STRIPE_LEARNING_PORTAL_PRODUCT_ID:'prod_test_learning_fixture',...envPatch},
    auth:authenticated?auth(zeroUser):{sameOrigin:()=>true,verify:async()=>null},
    fetchImpl:async(url,options={})=>{
      const p=new URL(url); reads++;
      if(p.origin==='https://api.stripe.com'){
        assert.equal(options.method,'GET');
        if(p.pathname.endsWith('/line_items')) return Response.json(items);
        assert.equal(p.searchParams.get('expand[]'),'payment_intent.latest_charge');
        return Response.json(session);
      }
      assert.equal(p.origin,env.SUPABASE_URL);
      if(p.pathname.endsWith('/capital_ai_grant_vocabulary_entitlement')){
        grants.push(JSON.parse(options.body)); return Response.json({});
      }
      if(p.pathname.endsWith('/capital_ai_get_vocabulary_access')) return Response.json({quantProEntitled:grants.length>0});
      assert.fail('Unexpected fixture route');
    }});
  const res=response(); await handler.handle(request(),res,
    new URL('https://capital-ai.online/api/billing/vocabulary/entitlement?session_id=cs_live_zero_fixture'),json);
  return {res,grants,reads};
}
for(const status of ['paid','no_payment_required']) test(`CAP-124 zero amount ${status} grants exact Learning SKU without payment intent`,async()=>{
  const {res,grants}=await zeroCheckout({patch:{payment_status:status}});
  assert.equal(res.status,200); assert.equal(grants.length,1);
  assert.equal(grants[0]._user_id,zeroUser);
  assert.equal(grants[0]._stripe_checkout_session_id,zeroSession.id);
  assert.equal(grants[0]._stripe_payment_intent_id,null);
  assert.equal(res.payload.entitled,true); assert.equal(res.payload.purchase.value,0);
  assert.equal(res.payload.purchase.currency,'EUR');
});
for(const [name,patch] of [
  ['unpaid',{payment_status:'unpaid'}],['wrong discount',{total_details:{amount_discount:2499}}],
  ['missing discount',{total_details:null}],['wrong subtotal',{amount_subtotal:1900}],
  ['nonzero total without charge',{amount_total:1,total_details:{amount_discount:2499}}],
  ['present intent',{payment_intent:'pi_unexpanded'}],['expanded intent',{payment_intent:{id:'pi_fixture'}}],
  ['foreign reference',{client_reference_id:'another-user'}],
  ['foreign metadata',{metadata:{sku:'learning-portal',user_id:'another-user'}}],
  ['legacy zero',{metadata:{sku:'market-vocabulary',user_id:zeroUser}}],
  ['foreign sku',{metadata:{sku:'another-product',user_id:zeroUser}}],
  ['open session',{status:'open'}],['subscription',{mode:'subscription'}],
  ['foreign currency',{currency:'usd'}],['foreign session',{id:'cs_other'}],
]) test(`CAP-124 deny ${name}`,async()=>{
  const {res,grants}=await zeroCheckout({patch}); assert.equal(res.status,200);
  assert.equal(grants.length,0); assert.equal(res.payload.purchase,null); assert.equal(res.payload.entitled,false);
});
for(const [name,items] of [
  ['wrong price',checkoutLineItems({id:'price_wrong'})],['wrong product',checkoutLineItems({product:'prod_wrong'})],
  ['duplicate items',{has_more:false,data:[...checkoutLineItems().data,...checkoutLineItems().data]}],
  ['pagination',{...checkoutLineItems(),has_more:true}],
]) test(`CAP-124 deny ${name}`,async()=>{
  const {res,grants}=await zeroCheckout({items}); assert.equal(res.status,200);assert.equal(grants.length,0);
  assert.equal(res.payload.purchase,null);
});
test('CAP-124 anonymous cannot call provider or grant',async()=>{
  const {res,grants,reads}=await zeroCheckout({authenticated:false});assert.equal(res.status,401);assert.equal(grants.length,0);assert.equal(reads,0);
});
test('CAP-124 missing catalog fails before grant',async()=>{
  const {res,grants}=await zeroCheckout({envPatch:{STRIPE_LEARNING_PORTAL_PRODUCT_ID:''}});assert.equal(res.status,503);assert.equal(grants.length,0);
});
test('CAP-124 test-mode zero checkout never produces live purchase evidence',async()=>{
  const {res,grants}=await zeroCheckout({patch:{livemode:false},envPatch:{STRIPE_SECRET_KEY:env.STRIPE_SECRET_KEY}});
  assert.equal(res.status,200);assert.equal(grants.length,1);assert.equal(res.payload.purchase,null);
});
