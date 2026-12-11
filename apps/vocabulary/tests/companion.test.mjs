import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompanion,execute} from '../../../shared/vocabulary-companion/gateway.mjs';
import {interpret,validate} from '../../../shared/vocabulary-companion/interpreter.mjs';
import {due,nextLeitnerReview} from '../../../shared/vocabulary-companion/core.mjs';
import {verifyPurchase,endpoint} from '../../../supabase/functions/vocabulary-license/verify.mjs';

const uid=crypto.randomUUID(),session={userId:uid,emailVerified:true};
const args={session,body:{},env:{},rpc:async op=>op==='active'?true:null};
const token='Bearer vc_'+'1'.repeat(64);
const sample={simple_de:'Der Preis steigt.',terms:[{term:'price',explanation:'Preis – so viel kostet die Ware.'}],flashcard_front:'price',flashcard_back:'Preis'};
const license='DEMO-LICENSE-ONLY';
const order={seller_id:'seller',product_id:'word',sale_id:'sale',email:'a@example.org',license_key:license,
  price:199,currency:'eur',quantity:1,refunded:false,chargebacked:false,disputed:false};
const verify=patch=>verifyPurchase(license,'word','seller',order.email,async(url,o)=>{
  assert.equal(o.body.get('increment_uses_count'),'false');
  assert.equal(o.redirect,'error');
  return Response.json({success:true,purchase:{...order,...patch}});
});
test('licensed SKU and minimal receipt',async()=>assert.deepEqual(await verify({}),{sale:'sale'}));
for(const [field,value] of Object.entries({test:true,refunded:true,disputed:true,chargebacked:true,price:0,quantity:2,
  license_key:'another',email:'other',product_id:'portal',seller_id:'wrong',sale_id:''})){
  test('deny Gumroad '+field,async()=>assert.equal(await verify({[field]:value}),null));
}
test('no unsigned webhook grants',async()=>{
  assert.equal((await endpoint(new Request('https://example.org',{method:'POST'}),()=>undefined)).status,403);
});
test('account identity derived from session only',async()=>{
  const result=await execute({...args,action:'add',body:{front:'fee',back:'Gebühr',actor:'another',box:5},rpc:async(op,who,arg)=>{
    assert.equal(who,uid);return op==='active'?true:arg;
  }});
  assert.deepEqual(result.card,{front:'fee',back:'Gebühr',deck:'Meine Karten'});
});
test('reject unknown or unconfirmed users',async()=>{
  for(const s of [null,{...session,emailVerified:false}])await assert.rejects(execute({...args,session:s,action:'issue'}),{http:401});
});
test('session not used as fallback for bad key',async()=>{
  await assert.rejects(execute({...args,token:'invalid',action:'list'}),{http:401});
});
test('gpt cannot spend quota, review, issue or modify credentials',async()=>{
  for (const action of ['review','issue','interpret','activate','forget','connect','revoke']) {
    await assert.rejects(execute({...args,action,token,rpc:async()=>({scope:'gpt',uid})}),{http:403});
  }
});
test('stale reviews fail, no hidden write',async()=>{
  await assert.rejects(execute({...args,action:'review',body:{id:uid,rev:1,correct:true},rpc:async op=>{
    if(op==='active')return true;
    assert.equal(op,'get');return {rev:2};
  }}),{http:409});
});
test('expired purchase requires recheck before any card access',async()=>{
  await assert.rejects(execute({...args,action:'list',rpc:async op=>{
    if(op==='active')return null;
    assert.equal(op,'check');return {license,email:order.email,sale:'other'};
  },check:async()=>({sale:'sale'})}),{http:403});
});
test('BYOK off and consent missing block before inference',async()=>{
  await assert.rejects(execute({...args,action:'interpret'}),{http:503});
  await assert.rejects(execute({...args,env:{VOCABULARY_INTERPRETER:'true'},action:'interpret',body:{text:'price'}}),{http:400});
});
test('JSON contract, original excerpts and no extraneous properties',()=>{
  assert.equal(validate(sample,'The price rises.'),sample);
  for(const patch of [{extra:1},{simple_de:''},{terms:[...sample.terms,...sample.terms]},{terms:[{term:'fee',explanation:'Gebühr'}]},{terms:[{}]}]){
    assert.throws(()=>validate({...sample,...patch},'price'));
  }
});
test('provider has no tools and key stays outside prompt',async()=>{
  const data=await interpret('price','opaque-test-key',async(url,request)=>{
    assert.equal(url,'https://api.openai.com/v1/chat/completions');
    assert.ok(!request.body.includes('opaque-test-key'));
    const body=JSON.parse(request.body);
    assert.equal(body.response_format.json_schema.strict,true);
    assert.equal(body.tools,undefined);assert.equal(body.store,false);
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(sample)}}]});
  });
  assert.deepEqual(data,sample);
});
test('early review never accelerates a correct answer',()=>{
  const first=nextLeitnerReview(null,true,5);
  assert.equal(first.nextReviewAt,172800005);
  assert.equal(nextLeitnerReview(first,true,20).box,2);
  assert.deepEqual(due([{...first,deck:'a'}],'b',first.nextReviewAt),[]);
});
test('feature is closed by default',async()=>{
  assert.equal(await createCompanion({env:{}})({}, {},new URL('https://example.org/vocabulary/bubble')),false);
});
test('cookie writes require same origin',async()=>{
  const handle=createCompanion({env:{VOCABULARY_COMPANION:'true'},auth:{sameOrigin:()=>false}});
  let status;
  await handle({method:'POST',headers:{'content-type':'application/json'}},{setHeader(){}},new URL('https://example.org/api/vocabulary/v1/add'),(_,s)=>status=s);
  assert.equal(status,403);
});
test('account switch cannot attach prior text to the next user',async()=>{
  const handle=createCompanion({env:{VOCABULARY_COMPANION:'true'},auth:{sameOrigin:()=>true,verify:()=>session}});
  let status;
  await handle({method:'POST',headers:{'content-type':'application/json','x-vocabulary-account':'stale'}},
    {setHeader(){}},new URL('https://example.org/api/vocabulary/v1/add'),(_,s)=>status=s);
  assert.equal(status,409);
});
test('checkout is restricted to configured product links outside the embed',async()=>{
  for (const [part,link,shown] of [
    ['', 'https://shop.gumroad.com/l/vocab',true],
    ['/embed','https://shop.gumroad.com/l/vocab',false],
    ['', 'https://shop.gumroad.com.example.org/l/vocab',false],
    ['', 'https://shop.gumroad.com/l/vocab?x=1',false]
  ]){
    const env={VOCABULARY_COMPANION:'true',VOCABULARY_CHECKOUT_URL:link};
    let html='';
    await createCompanion({env})({method:'GET'},{setHeader(){},removeHeader(){},end(s){html=s;}},
      new URL('https://example.org/vocabulary/bubble'+part));
    assert.equal(html.includes(' checkout='),shown);
  }
});
