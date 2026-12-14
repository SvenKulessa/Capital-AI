// Private host projection: no authorization, persistence or provider calls.
import {isRuntimeChatTimingReceipt} from './chat-timing.mjs';
export const CHAT_OPERATION_MODES=Object.freeze(["ACTIVE_CONSERVATIVE","READ_ONLY","PLAN_ONLY","READ_ONLY_SHADOW"]);
export const CHAT_OPERATION_STRATEGIES=Object.freeze(["STANDARD","SHORTEST_PATH_EXECUTION_FIRST","AUTONOMOUS_EXECUTION_FIRST"]);
export const CHAT_OPERATION_ORIGINS=Object.freeze(["OWN_GITHUB_APP","CHATGPT_DEVELOPMENT","OWNER_MANUAL","GITHUB_AUTOMATION","OTHER_VERIFIED","NOT_PROVEN"]);
const receipts=new WeakSet(),id=x=>typeof x==='string'&&/^[A-Za-z0-9._:/-]{1,128}$/.test(x),digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
// The authenticated host must bind identity and choose effective mode before creating this recorder.
export function createChatOperationRecorder({conversationId,runId,repository,domain,policySha,threadId,requestedMode,effectiveMode,strategy='STANDARD'}={}){
 if(![conversationId,runId,repository,domain,threadId].every(id)||!/^[a-f0-9]{40}$/.test(policySha??'')||!CHAT_OPERATION_MODES.includes(requestedMode)||!CHAT_OPERATION_MODES.includes(effectiveMode)||!CHAT_OPERATION_STRATEGIES.includes(strategy))throw Error('CHAT_OPERATION_INVALID');
 if(requestedMode!=='ACTIVE_CONSERVATIVE'&&effectiveMode==='ACTIVE_CONSERVATIVE')throw Error('CHAT_OPERATION_ESCALATION');
 const events=new Map();let closed=false;
 return Object.freeze({
  // Only a trusted host adapter may supply provider-verified provenance; a digest alone authenticates nothing.
  record({eventDigest,origin='NOT_PROVEN',provenanceDigest=null,outcome}={}){
   if(closed||!digest(eventDigest)||!CHAT_OPERATION_ORIGINS.includes(origin)||!['VERIFIED','WAIT','BLOCKED','NOT_PROVEN','DENIED','FAILED','CANCELLED'].includes(outcome))throw Error('CHAT_OPERATION_EVENT_INVALID');
   if(origin==='NOT_PROVEN'?provenanceDigest!==null:!digest(provenanceDigest))throw Error('CHAT_OPERATION_PROVENANCE');
   const v={origin,provenanceDigest,outcome},prev=events.get(eventDigest);
   if(prev){if(JSON.stringify(prev)!==JSON.stringify(v))throw Error('CHAT_OPERATION_EVENT_CONFLICT');return false;}
   if(events.size>=10000)throw Error('CHAT_OPERATION_BOUND');events.set(eventDigest,v);return true;
  },
  finish(timingReceipt){
   if(closed||!isRuntimeChatTimingReceipt(timingReceipt)||timingReceipt.thread_id!==threadId||timingReceipt.chat_finished_at===null)throw Error('CHAT_OPERATION_TIMING');
   closed=true;const counts=Object.fromEntries(CHAT_OPERATION_ORIGINS.map(x=>[x,0])),outcomes={};
   for(const e of events.values()){counts[e.origin]++;outcomes[e.outcome]=(outcomes[e.outcome]??0)+1;}
   const r=Object.freeze({schema:'CAPITAL_AI_CHAT_OPERATION@1',conversationId,runId,repository,domain,policySha,threadId,requestedMode,effectiveMode,strategy,originCounts:Object.freeze(counts),outcomes:Object.freeze(outcomes),timingReceipt,authorityGranted:false});receipts.add(r);return r;
  }
 });
}
export function isRuntimeChatOperationReceipt(v){return !!v&&typeof v==='object'&&receipts.has(v);}
