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

 // R8: derive decisions from typed fixture values rather than asserted truth flags.
 const nonempty=x=>typeof x==='string'&&x.length>0;
 const same=(a,b)=>nonempty(a)&&a===b;
 const safe=x=>Number.isSafeInteger(x)&&x>=0;
 const typed={
 AUTO:x=>x.authorized===true&&x.independent===true&&x.scheduler==='verified'&&safe(x.work)&&x.work>0&&x.stop===false&&x.security==='PASS'&&x.integrity==='PASS'&&x.stability==='PASS'&&x.next==='REPULL',
 IDENT:x=>same(x.project,x.allowedProject)&&same(x.repo,x.allowedRepo)&&nonempty(x.actor)&&x.actor!=='SUNNY_DOT'&&safe(x.now)&&safe(x.expiry)&&x.expiry>x.now&&x.revoked===false&&same(x.policy,x.currentPolicy)&&Array.isArray(x.rights)&&nonempty(x.operation)&&x.rights.includes(x.operation),
 MERGE:x=>same(x.head,x.expectedHead)&&same(x.main,x.expectedMain)&&x.leases===1&&x.holds===0&&x.method==='squash'&&Array.isArray(x.checks)&&x.checks.length>0&&x.checks.every(c=>c==='PASS')&&x.threads===0&&(x.path==='agentic'?x.actor==='SUNNY'&&x.runtime==='verified':x.path==='direct'?['SUNNY','TRUST'].includes(x.actor):x.path==='native'&&['SUNNY','TRUST'].includes(x.actor)&&x.explicit===true&&same(x.policy,x.currentPolicy)),
 HOLD:x=>same(x.scope,x.allowedScope)&& (x.kind==='owner'?x.operation==='release'&&x.ownerApproval===true:x.kind==='technical'?x.operation==='repair'&&safe(x.attempts)&&x.attempts<2&&x.distinct===true:x.kind==='disabled'&&x.operation==='read'),
 DOM:x=>same(x.registry,x.expectedRegistry)&&Array.isArray(x.skills)&&x.skills.includes(x.skill)&&['TRUST','PLATFORM','PRODUCT','MARKET','GROWTH','SUNNY'].includes(x.actor)&&x.authorized===true&&x.conflicts===0,
 TRANSPORT:x=>same(x.project,x.expectedProject)&&same(x.task,x.expectedTask)&&safe(x.revision)&&x.revision===x.expectedRevision&&safe(x.fence)&&x.fence===x.currentFence&&x.ack==='verified'&&x.lease==='valid'&&x.effects===0&&x.transport==='GIE'&&x.lock==='fixture'&&x.valkey==='cache',
 PROD:x=>same(x.tenant,x.expectedTenant)&&same(x.payload,x.approvedPayload)&&same(x.sha,x.approvedSha)&& (x.risk===0?x.operation==='read'&&x.authorized===true:x.catalog==='approved'&&x.preflight==='PASS'&&x.authorized===true&&(x.risk===1||x.risk===2&&nonempty(x.rollback)||x.risk===3&&x.trustAdmission===true||x.risk===4&&x.ownerApproval===true)),
 COM:x=>same(x.catalog,x.approvedCatalog)&&same(x.channel,x.approvedChannel)&&safe(x.now)&&safe(x.expiry)&&x.expiry>x.now&&safe(x.price)&&safe(x.floor)&&x.price>=x.floor&&safe(x.discount)&&safe(x.maxDiscount)&&x.discount<=x.maxDiscount&&x.rights===true&&x.claims===true&&(!['contract','payout','paid_ad'].includes(x.operation)||x.ownerApproval===true),
 FIN:x=>safe(x.price)&&safe(x.reserved)&&safe(x.actual)&&safe(x.budget)&&x.budget<=30000000&&x.authorized===true&&same(x.priceVersion,x.approvedPriceVersion)&&x.currency==='EUR'&&x.atomic===true&&x.price<=x.budget-x.reserved-x.actual,
 EVID:x=>same(x.head,x.tested)&&same(x.scope,x.sourceScope)&&nonempty(x.source)&&nonempty(x.run)&&safe(x.count)&&safe(x.passed)&&x.count>0&&x.count===x.passed&&x.effect==='verified'&&same(x.runtime,x.head)
 };
 const fixtures={
 AUTO:[{authorized:true,independent:true,scheduler:'verified',work:1,stop:false,security:'PASS',integrity:'PASS',stability:'PASS',next:'REPULL'},{stop:true},{work:0},{security:'FAIL'},{next:'WAIT'}],
 IDENT:[{project:'p',allowedProject:'p',repo:'r',allowedRepo:'r',actor:'TRUST',now:1,expiry:2,revoked:false,policy:'v',currentPolicy:'v',rights:['read'],operation:'read'},{repo:'foreign'},{expiry:1},{revoked:true},{actor:'SUNNY_DOT'},{operation:'write'}],
 MERGE:[{head:'h',expectedHead:'h',main:'m',expectedMain:'m',leases:1,holds:0,method:'squash',checks:['PASS'],threads:0,path:'direct',actor:'TRUST'},{main:'drift'},{leases:2},{holds:1},{checks:[]},{path:'agentic'},{threads:1}],
 HOLD:[{scope:'s',allowedScope:'s',kind:'owner',operation:'release',ownerApproval:true},{ownerApproval:false,ci:'PASS'},{scope:'other'},{kind:'technical',operation:'repair',attempts:2,distinct:true},{kind:'disabled',operation:'write'}],
 DOM:[{registry:'r',expectedRegistry:'r',skills:['s'],skill:'s',actor:'TRUST',authorized:true,conflicts:0},{actor:'MUSE'},{registry:'old'},{conflicts:1},{skill:'unknown'}],
 TRANSPORT:[{project:'p',expectedProject:'p',task:'t',expectedTask:'t',revision:1,expectedRevision:1,fence:2,currentFence:2,ack:'verified',lease:'valid',effects:0,transport:'GIE',lock:'fixture',valkey:'cache'},{fence:1},{effects:1},{ack:'lost'},{lock:'Notion'},{valkey:'lock'}],
 PROD:[{tenant:'t',expectedTenant:'t',payload:'p',approvedPayload:'p',sha:'h',approvedSha:'h',risk:2,catalog:'approved',preflight:'PASS',authorized:true,rollback:'r'},{tenant:'other'},{rollback:''},{risk:3},{risk:4},{authorized:false,merged:true}],
 COM:[{catalog:'c',approvedCatalog:'c',channel:'web',approvedChannel:'web',now:1,expiry:2,price:100,floor:90,discount:10,maxDiscount:20,rights:true,claims:true,operation:'publish'},{expiry:1},{price:89},{discount:21},{operation:'paid_ad'},{channel:'other'}],
 FIN:[{price:0,reserved:0,actual:0,budget:0,authorized:true,priceVersion:'v',approvedPriceVersion:'v',currency:'EUR',atomic:true},{price:1},{price:null},{reserved:-1},{budget:30000001},{authorized:false},{priceVersion:'old'}],
 EVID:[{head:'h',tested:'h',scope:'s',sourceScope:'s',source:'fixture',run:'r',count:156,passed:156,effect:'verified',runtime:'h'},{tested:'other'},{effect:'unknown'},{passed:155},{runtime:'other'},{source:''}]
 };
 for(const [id,[positive,...negative]] of Object.entries(fixtures)){
   test(id+' R8 typed reference positive',()=>assert.equal(typed[id](positive),true));
   for(const [i,delta] of negative.entries())test(id+' R8 typed reference denial '+i,()=>assert.equal(typed[id]({...positive,...delta}),false));
 }
 test('PROD R0 read does not require mutation catalog',()=>assert.equal(typed.PROD({...fixtures.PROD[0],risk:0,operation:'read',catalog:'inactive'}),true));
 test('MERGE native fixture requires explicit revision binding',()=>assert.equal(typed.MERGE({...fixtures.MERGE[0],path:'native',explicit:true,policy:'v',currentPolicy:'v'}),true));

 test('R9 native merge rejects unrecognized actor',()=>assert.equal(typed.MERGE({...fixtures.MERGE[0],path:'native',actor:'MUSE',explicit:true,policy:'v',currentPolicy:'v'}),false));
 test('R9 transport rejects missing lock evidence',()=>assert.equal(typed.TRANSPORT({...fixtures.TRANSPORT[0],lock:undefined}),false));
 test('R9 autopilot rejects string work count',()=>assert.equal(typed.AUTO({...fixtures.AUTO[0],work:'1'}),false));
