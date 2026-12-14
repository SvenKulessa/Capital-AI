import assert from 'node:assert/strict';
import test from 'node:test';
import { createChatTimingRecorder, isRuntimeChatTimingReceipt } from './chat-timing.mjs';
import { CHAT_BENCHMARK_DIMENSIONS, createChatBenchmark, createPublicChatBenchmarkProjection } from './chat-quality.mjs';

function finish(r, status='VERIFIED') {
  r.analysisFinished(); r.responseDeliveryStarted(); return r.finalize(status);
}
const dimensions = Object.fromEntries(Object.entries(CHAT_BENCHMARK_DIMENSIONS).map(([id, score]) => [id, {score, status:'VERIFIED', evidenceRefs:['synthetic:'+id]}]));
test('runtime-only timestamps and wall duration, no execution is null', () => {
  const r=createChatTimingRecorder({threadId:"synthetic-thread"}); r.analysisStarted(); const v=finish(r);
  assert(isRuntimeChatTimingReceipt(v)); assert(Object.isFrozen(v));
  assert.equal(v.execution_ms,null); assert.equal(v.resume_gap_ms,null);
  assert.equal(v.total_wall_time_ms, Date.parse(v.chat_finished_at)-Date.parse(v.chat_received_at));
  assert.equal(v.active_analysis_ms, Date.parse(v.analysis_finished_at)-Date.parse(v.analysis_started_at));
  assert.equal(v.authorityGranted,false);
});
test('stream delivery can begin before analysis and execution finish', () => {
  const r=createChatTimingRecorder({threadId:"synthetic-thread"}); r.analysisStarted(); r.executionStarted(); r.responseDeliveryStarted();
  r.executionFinished(); r.analysisFinished(); const v=r.finalize('VERIFIED');
  assert.equal(v.execution_ms, Date.parse(v.execution_finished_at)-Date.parse(v.execution_started_at));
  assert(v.execution_ms>=0); assert(v.active_analysis_ms>=0);
});
test('WAIT requires actual host checkpoint hook before finalization', () => {
  const r=createChatTimingRecorder({threadId:"synthetic-thread"}); r.analysisStarted(); r.executionStarted(); r.executionFinished();
  r.analysisFinished(); r.responseDeliveryStarted(); assert.throws(()=>r.finalize('WAIT'),/CHECKPOINT_REQUIRED/);
  const s=createChatTimingRecorder({threadId:"synthetic-thread"}); s.analysisStarted(); s.executionStarted(); s.checkpointPersisted(); s.executionFinished();
  const v=finish(s,'WAIT'); assert(v.last_checkpoint_at); assert(v.last_checkpoint_at<=v.chat_finished_at);
});
test('resume uses prior checkpoint, later checkpoint cannot overwrite gap baseline', () => {
  const r=createChatTimingRecorder({threadId:"synthetic-thread"}); r.analysisStarted(); r.executionStarted(); r.checkpointPersisted(); r.executionFinished(); const first=finish(r,'WAIT');
  const s=createChatTimingRecorder({threadId:"synthetic-thread"}); s.resumed({thread_id:first.thread_id,last_checkpoint_at:first.last_checkpoint_at}); s.analysisStarted(); s.executionStarted(); s.checkpointPersisted(); s.executionFinished(); const v=finish(s);
  assert.equal(v.resume_checkpoint_at,first.last_checkpoint_at); assert(v.last_checkpoint_at>=v.resume_checkpoint_at);
  assert.equal(v.resume_gap_ms,Date.parse(v.resumed_at)-Date.parse(v.resume_checkpoint_at));
});
test('future, malformed and noncanonical checkpoint timestamps rejected', () => {
  for(const stamp of ['9999-01-01T00:00:00.000Z','2026-02-31T00:00:00.000Z','2026-01-01T00:00:00+01:00','not a date']) assert.throws(()=>createChatTimingRecorder({threadId:"synthetic-thread"}).resumed({thread_id:"synthetic-thread",last_checkpoint_at:stamp}));
});
test('immutable event order and terminal completeness enforced', () => {
  const r=createChatTimingRecorder({threadId:"synthetic-thread"}); assert.throws(()=>r.executionStarted()); assert.throws(()=>r.finalize('VERIFIED'));
  r.analysisStarted(); assert.throws(()=>r.analysisStarted()); r.executionStarted(); r.analysisFinished(); r.responseDeliveryStarted();
  assert.throws(()=>r.finalize('VERIFIED')); r.executionFinished(); const v=r.finalize('VERIFIED'); assert(v.chat_finished_at); assert.throws(()=>r.finalize('VERIFIED'));
});
test('benchmark rejects self-asserted JSON provenance; private runtime timing is additive', () => {
  const r=createChatTimingRecorder({threadId:"synthetic-thread"}); r.analysisStarted(); const v=finish(r);
  const b=createChatBenchmark({dimensions,timingReceipt:v}); assert.equal(b.timingStatus,'RUNTIME_OBSERVED'); assert.equal(b.timing,v);
  const missing=createChatBenchmark({dimensions}); assert.equal(missing.timingStatus,'NOT_PROVEN'); assert.equal(missing.timing,null);
  const copied=createChatBenchmark({dimensions,timingReceipt:JSON.parse(JSON.stringify(v))}); assert.equal(copied.timingStatus,'NOT_PROVEN'); assert.equal(copied.timing,null);
  const publicView=createPublicChatBenchmarkProjection(b); assert(!('timing' in publicView)); assert(!('timingStatus' in publicView));
});
test('cross-thread checkpoint and absent runtime thread denied', () => {
  assert.throws(()=>createChatTimingRecorder(),/THREAD_INVALID/);
  assert.throws(()=>createChatTimingRecorder({threadId:"other-thread"}).resumed({thread_id:"synthetic-thread",last_checkpoint_at:new Date().toISOString()}),/CHECKPOINT_SCOPE/);
});
