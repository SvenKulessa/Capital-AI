import test from 'node:test';
import assert from 'node:assert/strict';
import {projectPrComparison} from './chat-pr-delta.mjs';
const repository='SvenKulessa/Capital-AI', sha=c=>c.repeat(40);
const conversationId='fixture-conversation',ownerScope='a'.repeat(64);
const t0='2026-01-01T00:00:00.000Z',t1='2026-01-01T00:01:00.000Z';
const row=(number,extra={})=>({number,url:`https://github.com/${repository}/pull/${number}`,headSha:sha('a'),draft:true,state:'open',ci:'PASS',...extra});
const did='d'.repeat(64), priorId='e'.repeat(64);
const meta=(runOrdinal,observedAt)=>({verified:true,repository,conversationId,ownerScope,runOrdinal,observedAt,deliveryId:runOrdinal===0?null:did,mainSha:sha('b')});
const terminal=(number,state)=>({verified:true,repository,number,state,headSha:sha('a'),observedAt:t1,merged:state==='merged',mergeSha:state==='merged'?sha('c'):null});
const source=(before=[row(1)],after=[row(1)],resolutions=[])=>({verified:true,complete:true,rows:after,before:{...meta(0,t0),complete:true,rows:before},after:meta(5,t1),resolutions});
const scope={conversationId,ownerScope,finishedAt:t1,deliveryId:did,previous:null};
const project=s=>projectPrComparison(s,repository,5,scope);
test('complete two-snapshot comparison preserves all categories',()=>{const r=project(source([row(1),row(2),row(3),row(4)],[row(1),row(4,{draft:false,ci:'WAIT'}),row(5)],[terminal(2,'merged'),terminal(3,'closed')]));assert.equal(r.status,'VERIFIED');assert.deepEqual(r.counts,{openBefore:4,openAfter:3,netOpen:-1,added:1,merged:1,closedUnmerged:1,missingUnresolved:0,changed:1,unchanged:1});assert.deepEqual(r.changes.find(x=>x.number===4).changedFields,['draft','ci']);assert.equal(r.authorityGranted,false);});
test('missing PR is not assumed merged or closed',()=>{const r=project(source([row(1)],[]));assert.equal(r.status,'NOT_PROVEN');assert.equal(r.counts.merged,0);assert.equal(r.counts.closedUnmerged,0);assert.equal(r.counts.missingUnresolved,1);assert.equal(r.changes[0].kind,'MISSING_NOT_PROVEN');});
test('old resolver inventory without baseline cannot fabricate delta',()=>{assert.equal(project({verified:true,complete:true,rows:[]}).counts,null);});
test('incomplete pagination at either endpoint suppresses delta',()=>{for(const s of [{...source(),complete:false},{...source(),before:{...source().before,complete:false}}])assert.equal(project(s).counts,null);});
test('wrong ordinal, wrong repository and backwards timestamp rejected',()=>{for(const after of [{...meta(6,t1)},{...meta(5,t1),repository:'elsewhere/repo'},{...meta(5,'2025-01-01T00:00:00.000Z')}])assert.equal(project({...source(),after}).reason,'SNAPSHOT_BINDING');});
test('same five-run baseline is required for subsequent interval',()=>{const s=source();s.before.runOrdinal=5;s.before.deliveryId=priorId;s.after.runOrdinal=10;const bound={...scope,previous:{runOrdinal:5,deliveryId:priorId,finishedAt:t0}};assert.equal(projectPrComparison(s,repository,10,bound).status,'VERIFIED');s.before.runOrdinal=0;assert.equal(projectPrComparison(s,repository,10,bound).status,'NOT_PROVEN');});
test('invalid interval and unsafe run count denied',()=>{for(const n of [0,4,7,NaN,Number.MAX_SAFE_INTEGER+1])assert.equal(projectPrComparison(source(),repository,n,scope).reason,'INVALID_INTERVAL');});
test('duplicate PR, wrong link, malformed head or terminal in open inventory rejected',()=>{for(const invalid of [[row(1),row(1)],[row(1,{url:'https://example.com'})],[row(1,{headSha:'bad'})],[row(1,{state:'merged'})]])assert.equal(project(source(invalid,[])).reason,'SNAPSHOT_ROWS');});
test('terminal status must be separately authenticated and consistent',()=>{for(const x of [{...terminal(1,'merged'),verified:false},{...terminal(1,'merged'),mergeSha:null},{...terminal(1,'closed'),merged:true},{...terminal(1,'closed'),repository:'other/repo'}])assert.equal(project(source([row(1)],[],[x])).reason,'TERMINAL_EVIDENCE');});
test('terminal evidence outside interval or for still-open PR rejected',()=>{assert.equal(project(source([row(1)],[],[{...terminal(1,'merged'),observedAt:'2026-01-02T00:00:00.000Z'}])).reason,'TERMINAL_EVIDENCE');assert.equal(project(source([row(1)],[row(1)],[terminal(1,'merged')])).reason,'TERMINAL_EVIDENCE');});
test('malformed dates rejected, no control characters passed into rows',()=>{assert.equal(project({...source(),after:meta(5,'2026-02-31T00:00:00.000Z')}).reason,'SNAPSHOT_BINDING');assert.equal(project(source([row(1,{ci:'bad\nvalue'})],[])).reason,'SNAPSHOT_ROWS');});
test('unchanged count and closed or merged state not inferred from net count',()=>{const r=project(source([],[]));assert.equal(r.status,'VERIFIED');assert.equal(r.counts.netOpen,0);assert.equal(r.counts.merged,0);assert.deepEqual(r.changes,[]);});
test('cross-conversation/owner and after-completion snapshot rejected',()=>{for(const after of [{...meta(5,t1),conversationId:'other'},{...meta(5,t1),ownerScope:'c'.repeat(64)},meta(5,'2026-01-01T00:02:00.000Z')])assert.equal(project({...source(),after}).reason,'SNAPSHOT_BINDING');assert.equal(projectPrComparison(source(),repository,5,null).reason,'SNAPSHOT_SCOPE');});

test('current and prior delivery identities and previous completion are mandatory',()=>{
 const s=source();s.after.deliveryId=priorId;assert.equal(project(s).reason,'SNAPSHOT_BINDING');
 const later=source();later.before.runOrdinal=5;later.before.deliveryId=priorId;later.after.runOrdinal=10;
 assert.equal(projectPrComparison(later,repository,10,scope).reason,'PREVIOUS_COMPLETION_UNVERIFIED');
 const bound={...scope,previous:{runOrdinal:5,deliveryId:priorId,finishedAt:t0}};
 later.before.deliveryId=did;assert.equal(projectPrComparison(later,repository,10,bound).reason,'SNAPSHOT_BINDING');
 later.before.deliveryId=priorId;later.before.observedAt=t1;assert.equal(projectPrComparison(later,repository,10,bound).reason,'SNAPSHOT_WINDOW');
});
test('bidi controls and invalid current inventory cannot be projected',()=>{
 assert.equal(project(source([], [row(1,{ci:'PASS\u202eFAIL'})])).reason,'SNAPSHOT_ROWS');
});
