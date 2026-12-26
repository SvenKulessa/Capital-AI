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
