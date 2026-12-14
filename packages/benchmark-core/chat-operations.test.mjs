import test from 'node:test';import assert from 'node:assert/strict';
import {createChatOperationRecorder,isRuntimeChatOperationReceipt} from './chat-operations.mjs';
import {createChatTimingRecorder} from './chat-timing.mjs';
const input={conversationId:'conv',runId:'run',repository:'SvenKulessa/Capital-AI',domain:'TRUST',policySha:'a'.repeat(40),threadId:'thread',requestedMode:'READ_ONLY',effectiveMode:'READ_ONLY'};
test('mode cannot broaden read-only scope',()=>assert.throws(()=>createChatOperationRecorder({...input,effectiveMode:'ACTIVE_CONSERVATIVE'}),/ESCALATION/));
test('private operation receipt deduplicates events, rejects unverifiable origins and binds real host timing',()=>{
 const r=createChatOperationRecorder(input);const event={eventDigest:'b'.repeat(64),outcome:'VERIFIED'};
 assert.throws(()=>r.record({...event,origin:'OWN_GITHUB_APP'}),/PROVENANCE/);
 assert.equal(r.record(event),true);assert.equal(r.record(event),false);
 assert.throws(()=>r.record({...event,outcome:'FAILED'}),/CONFLICT/);
 assert.throws(()=>r.finish({thread_id:'thread',chat_finished_at:new Date().toISOString()}),/TIMING/);
 const t=createChatTimingRecorder({threadId:'thread'});t.analysisStarted();t.analysisFinished();t.responseDeliveryStarted();const receipt=r.finish(t.finalize('VERIFIED'));
 assert.equal(receipt.originCounts.NOT_PROVEN,1);assert.equal(receipt.originCounts.OWN_GITHUB_APP,0);assert.equal(receipt.authorityGranted,false);assert.equal(isRuntimeChatOperationReceipt(receipt),true);assert.equal(isRuntimeChatOperationReceipt({...receipt}),false);
});
