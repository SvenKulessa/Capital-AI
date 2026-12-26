import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const manifest=JSON.parse(readFileSync(new URL('./contracts.json',import.meta.url),'utf8'));
// Synthetic reference predicates only. Never imported by production.
const cases={
 AUTO:[x=>x.authorized===true&&x.work===true&&x.stop===false&&x.trigger===true,{authorized:true,work:true,stop:false,trigger:true},{stop:true},{work:false},{trigger:false}],
 IDENT:[x=>x.project==='fixture'&&x.subset===true&&x.expiry>100&&x.revoked===false&&x.actor!=='DOT',{project:'fixture',subset:true,expiry:101,revoked:false,actor:'fixture-agent'},{project:'other'},{expiry:100},{revoked:true},{actor:'DOT'},{subset:false}],
 MERGE:[x=>x.expected===x.actual&&x.lease===true&&x.hold===false&&x.checks===true&&x.method==='squash',{expected:'a',actual:'a',lease:true,hold:false,checks:true,method:'squash'},{actual:'b'},{lease:false},{hold:true},{checks:false}],
 HOLD:[x=>x.ownerRelease===true&&x.scopeMatch===true,{ownerRelease:true,scopeMatch:true},{ownerRelease:false,age:999,ci:true},{scopeMatch:false}],
 DOM:[x=>x.registry===true&&x.authorized===true&&x.domain!=='MUSE',{registry:true,authorized:true,domain:'TRUST'},{domain:'MUSE'},{authorized:false},{registry:false}],
 TRANSPORT:[x=>x.ack===true&&x.duplicate===false&&x.lease===true,{ack:true,duplicate:false,lease:true},{ack:false},{duplicate:true},{lease:false}],
 PROD:[x=>x.tenant===x.expectedTenant&&x.payload===x.approvedPayload&&x.authorized===true&&x.preflight===true,{tenant:'a',expectedTenant:'a',payload:'p',approvedPayload:'p',authorized:true,preflight:true},{tenant:'b'},{payload:'q'},{authorized:false}],
 COM:[x=>x.catalog===true&&x.rights===true&&x.expiry>100&&x.receipt===true,{catalog:true,rights:true,expiry:101,receipt:true},{expiry:100},{receipt:false},{rights:false}],
 FIN:[x=>Number.isSafeInteger(x.price)&&x.price>=0&&Number.isSafeInteger(x.budget)&&x.budget>=0&&x.reserved+x.price<=x.budget&&x.authorized===true&&x.atomic===true,{price:0,budget:0,reserved:0,authorized:true,atomic:true},{price:1},{price:null},{atomic:false},{authorized:false}],
 EVID:[x=>x.head===x.tested&&typeof x.source==='string'&&x.source.length>0&&x.effectKnown===true,{head:'a',tested:'a',source:'fixture',effectKnown:true},{tested:'b'},{source:''},{effectKnown:false}]
};
test('draft remains inactive and preserves holds',()=>{
 assert.equal(manifest.activation,false);
 assert.equal(manifest.status,'DRAFT_NOT_EFFECTIVE');
 assert.equal(manifest.authority,'AGENTS.md');
 assert.equal(manifest.additionalBudgetEur,0);
 assert.deepEqual(manifest.preservedHolds,['PR913','DRIVE_UPLOAD','HOLD_SYNC_BOUNDARY']);
 assert.deepEqual(Object.keys(manifest.contracts).sort(),Object.keys(cases).sort());
});
for(const [id,[predicate,positive,...negative]] of Object.entries(cases)){
 test(id+' contract structure and synthetic positive',()=>{
  const c=manifest.contracts[id];
  assert.ok(c.fields.length>0);
  assert.equal(new Set(c.fields).size,c.fields.length);
  assert.ok(c.normativeTarget&&c.negativeAcceptance);
  assert.equal(predicate(positive),true);
 });
 for(const [i,delta] of negative.entries())test(id+' synthetic denial '+(i+1),()=>assert.equal(predicate({...positive,...delta}),false));
}

 // In-memory serialized fixture, not a durable or distributed lock.
 class FixtureLedger {
   constructor(limit){this.limit=limit;this.rows=new Map();this.tail=Promise.resolve();}
   reserve(id,amount,month){
     const op=this.tail.then(()=>{
       if(!Number.isSafeInteger(amount)||amount<0)return 'DENY';
       const old=this.rows.get(id);
       if(old)return old.amount===amount&&old.month===month?'REPLAY':'DENY';
       const used=[...this.rows.values()].reduce((s,r)=>s+(r.actual??r.amount),0);
       if(used+amount>this.limit)return 'DENY';
       this.rows.set(id,{amount,month});return 'RESERVED';
     });
     this.tail=op.then(()=>{});return op;
   }
   settle(id,receipt,actual){
     const row=this.rows.get(id);
     if(!row||!receipt||!Number.isSafeInteger(actual)||actual<0||actual>row.amount)return 'DENY';
     if(row.receipt)return row.receipt===receipt&&row.actual===actual?'REPLAY':'DENY';
     if([...this.rows.values()].some(r=>r.receipt===receipt))return 'DENY';
     Object.assign(row,{receipt,actual});return 'SETTLED';
   }
 }
 test('FIN concurrent reservations cannot exceed synthetic limit',async()=>{
   const l=new FixtureLedger(4);
   const results=await Promise.all(Array.from({length:6},(_,i)=>l.reserve('r'+i,1,'m1')));
   assert.equal(results.filter(x=>x==='RESERVED').length,4);
   assert.equal(l.rows.size,4);
 });
 test('FIN same id replay and changed request',async()=>{
   const l=new FixtureLedger(4);
   const results=await Promise.all(Array.from({length:6},()=>l.reserve('same',1,'m1')));
   assert.equal(results.filter(x=>x==='RESERVED').length,1);
   assert.equal(results.filter(x=>x==='REPLAY').length,5);
   assert.equal(l.rows.size,1);
   assert.equal(await l.reserve('same',2,'m1'),'DENY');
 });
 test('FIN lost response, month rollover, late settlement and duplicate receipt',async()=>{
   const l=new FixtureLedger(4);
   assert.equal(await l.reserve('a',4,'m1'),'RESERVED');
   assert.equal(await l.reserve('a',4,'m1'),'REPLAY');
   assert.equal(await l.reserve('b',1,'m2'),'DENY');
   assert.equal(l.settle('a','receipt-a',3),'SETTLED');
   assert.equal(l.settle('a','receipt-a',3),'REPLAY');
   assert.equal(await l.reserve('b',1,'m2'),'RESERVED');
   assert.equal(l.settle('b','receipt-a',1),'DENY');
   assert.equal(l.settle('b','receipt-b',2),'DENY');
   assert.equal(l.settle('b','receipt-b',1),'SETTLED');
 });
 test('TRANSPORT lost ACK requires readback before retry',()=>{
   const effects=new Map();
   const apply=(key,payload)=>{if(effects.has(key))return effects.get(key)===payload?'REPLAY':'DENY';effects.set(key,payload);return 'APPLIED';};
   assert.equal(apply('claim-1','fixture'),'APPLIED');
   assert.equal(effects.get('claim-1'),'fixture');
   assert.equal(apply('claim-1','fixture'),'REPLAY');
   assert.equal(apply('claim-1','changed'),'DENY');
   assert.equal(effects.size,1);
 });
 test('AUTO weights sum to 100 and stop wins over score',()=>{
   assert.equal(Object.values(manifest.autopilotWeights).reduce((a,b)=>a+b,0),100);
   assert.equal(cases.AUTO[0]({...cases.AUTO[1],stop:true,score:100}),false);
 });

test('MERGE synthetic authority paths remain distinct',()=>{
 const allowed=x=>x.exclusive===true&&x.shaMatch===true&&!x.hold&&
 (x.path==='agentic'?x.actor==='SUNNY'&&x.runtimeVerified===true:
 ['TRUST','SUNNY'].includes(x.actor)&&(x.path==='direct'||(x.path==='native'&&x.explicit===true)));
 const a={exclusive:true,shaMatch:true,hold:false,actor:'TRUST',path:'direct'};
 assert.equal(allowed(a),true);
 assert.equal(allowed({...a,path:'agentic',runtimeVerified:true}),false);
 assert.equal(allowed({...a,path:'agentic',actor:'SUNNY',runtimeVerified:true}),true);
 assert.equal(allowed({...a,path:'native'}),false);
 assert.equal(allowed({...a,path:'native',explicit:true}),true);
 assert.equal(allowed({...a,hold:true}),false);
});
test('HOLD technical remediation is bounded and disabled architecture read only',()=>{
 const allowed=x=>x.kind==='disabled'?x.operation==='read':
 x.kind==='technical'&&x.authorized===true&&x.attempts<2&&x.distinct===true;
 const a={kind:'technical',authorized:true,attempts:1,distinct:true};
 assert.equal(allowed(a),true);
 assert.equal(allowed({...a,attempts:2}),false);
 assert.equal(allowed({...a,distinct:false}),false);
 assert.equal(allowed({kind:'disabled',operation:'write'}),false);
 assert.equal(allowed({kind:'disabled',operation:'read'}),true);
});
test('PROD synthetic risk classes do not inherit merge authorization',()=>{
 const allowed=x=>x.catalog===true&&x.scope===true&&
 (x.r===0?x.read===true:x.r===1?x.authorized===true:
 x.r===2?x.authorized===true&&x.rollback===true:
 x.r===3?x.trustAdmission===true:x.r===4?x.owner===true:false);
 const a={catalog:true,scope:true,merged:true};
 for(const r of [1,2,3,4])assert.equal(allowed({...a,r}),false);
 assert.equal(allowed({...a,r:0,read:true}),true);
 assert.equal(allowed({...a,r:2,authorized:true,rollback:true}),true);
 assert.equal(allowed({...a,r:3,trustAdmission:true}),true);
 assert.equal(allowed({...a,r:4,owner:true}),true);
 assert.equal(allowed({...a,r:4,owner:true,catalog:false}),false);
});
test('COM publication and actual revenue are separate synthetic decisions',()=>{
 const publish=x=>x.catalog&&x.rights&&x.valid&&x.channel&&(!x.ownerOnly||x.owner===true);
 const revenue=x=>x.providerReceipt===true;
 const a={catalog:true,rights:true,valid:true,channel:true};
 assert.equal(publish(a),true);
 assert.equal(publish({...a,ownerOnly:true}),false);
 assert.equal(publish({...a,valid:false}),false);
 assert.equal(revenue({analytics:true}),false);
 assert.equal(revenue({providerReceipt:true}),true);
});
test('EVID CI pass alone cannot prove runtime effect',()=>{
 const status=x=>x.head===x.tested&&x.source&&x.runtime===x.head&&x.effectKnown===true?'PASS':'NOT_PROVEN';
 const a={head:'a',tested:'a',source:'fixture',ci:true};
 assert.equal(status(a),'NOT_PROVEN');
 assert.equal(status({...a,runtime:'b',effectKnown:true}),'NOT_PROVEN');
 assert.equal(status({...a,runtime:'a',effectKnown:true}),'PASS');
});

 // Declarative fixture evaluator: facts are synthetic inputs, not verified provider claims.
 function evaluateDraft(id,facts){
   const rule=manifest.contracts[id]?.syntheticReference;
   if(manifest.activation!==false||manifest.status!=='DRAFT_NOT_EFFECTIVE'||rule?.operator!=='allTrue'||!Array.isArray(rule.requiredFacts)||rule.requiredFacts.length===0)return 'DENY';
   return rule.requiredFacts.every(key=>Object.hasOwn(facts,key)&&facts[key]===true)?'FIXTURE_PASS':'DENY';
 }
 for(const [id,contract] of Object.entries(manifest.contracts)){
   const keys=contract.syntheticReference.requiredFacts;
   test(id+' declarative fixture accepts complete facts',()=>{
     assert.equal(new Set(keys).size,keys.length);
     assert.equal(evaluateDraft(id,Object.fromEntries(keys.map(k=>[k,true]))),'FIXTURE_PASS');
   });
   for(const key of keys)test(id+' declarative denial '+key,()=>{
     const facts=Object.fromEntries(keys.map(k=>[k,true]));
     assert.equal(evaluateDraft(id,{...facts,[key]:false}),'DENY');
     delete facts[key];
     assert.equal(evaluateDraft(id,facts),'DENY');
     assert.equal(evaluateDraft(id,{...facts,[key]:'true'}),'DENY');
   });
 }
 test('unknown declarative contract fails closed',()=>assert.equal(evaluateDraft('UNKNOWN',{}),'DENY'));
