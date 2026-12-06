import { performance } from 'node:perf_hooks';

export const CHAT_TIMESTAMP_CONTRACT = 'CAPITAL_AI_CHAT_TIMESTAMP@1';
const receipts = new WeakSet();
const statuses = new Set(['VERIFIED', 'WAIT', 'BLOCKED', 'NOT_PROVEN', 'REVIEW_REQUIRED', 'DENIED', 'FAILED', 'CANCELLED']);
const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
function parse(value) {
  if (typeof value !== 'string' || !utc.test(value)) throw Error('CHAT_TIMESTAMP_INVALID');
  const ms = Date.parse(value);
  if (!Number.isSafeInteger(ms) || new Date(ms).toISOString() !== value) throw Error('CHAT_TIMESTAMP_INVALID');
  return ms;
}
const delta = (end, start) => end === null || start === null ? null : parse(end) - parse(start);

// Trusted runtime hooks only: a recorder created by a model after a chat started
// cannot retroactively measure that chat. Checkpoint readback must be verified by
// the host before resumed(); this contract does not authenticate persisted data.
export function createChatTimingRecorder({threadId} = {}) {
  if (typeof threadId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(threadId)) throw Error('CHAT_THREAD_INVALID');
  const wall = Date.now(), mono = performance.now();
  let lastWall = wall, lastMono = mono, closed = false, persisted = false;
  const state = {
    chat_received_at: new Date(wall).toISOString(), analysis_started_at: null,
    execution_started_at: null, last_checkpoint_at: null, resumed_at: null,
    resume_checkpoint_at: null, analysis_finished_at: null, execution_finished_at: null,
    response_delivery_started_at: null, chat_finished_at: null,
  };
  function stamp() {
    if (closed) throw Error('CHAT_TIMESTAMP_CLOSED');
    const w = Date.now(), m = performance.now();
    if (w < lastWall || m < lastMono || Math.abs((w-wall)-(m-mono)) > 1000) throw Error('CHAT_CLOCK_DISCONTINUITY');
    lastWall = w; lastMono = m;
    return new Date(w).toISOString();
  }
  function once(key) {
    if (state[key] !== null) throw Error('CHAT_TIMESTAMP_IMMUTABLE');
    state[key] = stamp();
  }
  function requireEvent(key) {
    if (state[key] === null) throw Error('CHAT_TIMESTAMP_ORDER');
  }
  return Object.freeze({
    analysisStarted() { once('analysis_started_at'); },
    executionStarted() { requireEvent('analysis_started_at'); once('execution_started_at'); },
    checkpointPersisted() { requireEvent('execution_started_at'); if (state.execution_finished_at !== null) throw Error('CHAT_TIMESTAMP_ORDER'); state.last_checkpoint_at = stamp(); persisted = true; return Object.freeze({thread_id: threadId, last_checkpoint_at: state.last_checkpoint_at}); },
    resumed(previousCheckpoint = null) {
      if (state.analysis_started_at !== null || state.resumed_at !== null) throw Error('CHAT_TIMESTAMP_ORDER');
      if (previousCheckpoint !== null && (typeof previousCheckpoint !== 'object' || previousCheckpoint.thread_id !== threadId || typeof previousCheckpoint.last_checkpoint_at !== 'string')) throw Error('CHAT_CHECKPOINT_SCOPE');
      const previousCheckpointAt = previousCheckpoint?.last_checkpoint_at ?? null;
      const at = stamp();
      if (previousCheckpointAt !== null && parse(previousCheckpointAt) > parse(at)) throw Error('CHAT_CHECKPOINT_FUTURE');
      state.resumed_at = at;
      state.last_checkpoint_at = previousCheckpointAt;
      state.resume_checkpoint_at = previousCheckpointAt;
    },
    analysisFinished() { requireEvent('analysis_started_at'); once('analysis_finished_at'); },
    executionFinished() { requireEvent('execution_started_at'); once('execution_finished_at'); },
    responseDeliveryStarted() { requireEvent('analysis_started_at'); once('response_delivery_started_at'); },
    finalize(status) {
      if (!statuses.has(status)) throw Error('CHAT_TIMESTAMP_STATUS');
      requireEvent('analysis_finished_at'); requireEvent('response_delivery_started_at');
      if ((state.execution_started_at === null) !== (state.execution_finished_at === null)) throw Error('CHAT_TIMESTAMP_ORDER');
      if (status === 'WAIT' && !persisted) throw Error('CHAT_WAIT_CHECKPOINT_REQUIRED');
      once('chat_finished_at'); closed = true;
      const receipt = Object.freeze({
        schemaVersion: CHAT_TIMESTAMP_CONTRACT, clock: 'UTC', format: 'RFC3339',
        source: 'server_monotonic_and_wall_clock', thread_id: threadId, status, ...state,
        resume_gap_ms: delta(state.resumed_at, state.resume_checkpoint_at),
        total_wall_time_ms: delta(state.chat_finished_at, state.chat_received_at),
        active_analysis_ms: delta(state.analysis_finished_at, state.analysis_started_at),
        execution_ms: delta(state.execution_finished_at, state.execution_started_at),
        authorityGranted: false,
      });
      receipts.add(receipt);
      return receipt;
    },
  });
}

// A plain JSON object, including a structurally valid imported receipt, cannot
// self-assert runtime origin. Cross-process provenance needs a trusted adapter.
export function isRuntimeChatTimingReceipt(value) {
  return value !== null && typeof value === 'object' && receipts.has(value);
}
