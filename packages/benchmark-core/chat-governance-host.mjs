// Existing authenticated host adapter only. No database/file creation, provider
// calls, model-derived identity, new counter, scheduler or production activation.
import { createHash } from 'node:crypto';
import { isRuntimeChatOperationReceipt } from './chat-operations.mjs';
import { learningCadence, createVocabularyFlashcard } from './chat-learning.mjs';
import { projectPrComparison, projectPrInventory } from './chat-pr-delta.mjs';

// Explicit development schema candidate for the existing authorized private
// SQLite checkpoint/benchmark connection; never auto-install at import/startup.
// Host must reconcile full conversation history before claiming completeness.
export const CHAT_COMPLETION_INDEX_SQL = `CREATE TABLE IF NOT EXISTS chat_completion_receipts_v1 (
  owner_scope TEXT NOT NULL, repository TEXT NOT NULL, conversation_id TEXT NOT NULL,
  run_id TEXT NOT NULL, receipt_digest TEXT NOT NULL, ordinal INTEGER NOT NULL CHECK(ordinal>0),
  finished_at TEXT NOT NULL, delivery_id TEXT NOT NULL UNIQUE,
  acknowledged INTEGER NOT NULL DEFAULT 0 CHECK(acknowledged IN (0,1)),
  PRIMARY KEY(owner_scope,repository,conversation_id,run_id),
  UNIQUE(owner_scope,repository,conversation_id,ordinal)
) STRICT;`;
const intervals = Object.freeze({ VOCABULARY:3, PR_OVERVIEW:5, ARCHITECTURE:7 });
const palette = Object.freeze({VOCABULARY:'#67E8F9',PR_OVERVIEW:'#F9BF21',ARCHITECTURE:'#B794F4'});
const id = x => typeof x === 'string' && /^[A-Za-z0-9._:/-]{1,128}$/.test(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const unknown = reason => Object.freeze({status:'NOT_PROVEN',reason,completedRuns:null,due:[],countdown:null,authorityGranted:false});
function projection(count) {
  const cadence = learningCadence(count);
  if (cadence.status !== 'PROJECTED') return unknown('INVALID_LEDGER_COUNT');
  return Object.freeze({status:'PROJECTED',completedRuns:count,due:cadence.due,
    countdown:Object.freeze(Object.fromEntries(Object.entries(intervals).map(([k,n])=>[k,n-count%n]))),authorityGranted:false});
}
function envelope(row) {
  return Object.freeze({deliveryId:row.delivery_id,runOrdinal:row.ordinal,
    due:learningCadence(row.ordinal).due,acknowledged:row.acknowledged===1,authorityGranted:false});
}
function transaction(db, fn, readOnly=false) {
  db.exec(readOnly?'BEGIN':'BEGIN IMMEDIATE');
  try { const result=fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}

// authenticate is an existing trusted host callback, not a client assertion.
// It independently authenticates the opaque session/context, verifies actor and
// conversation/run bindings, history coverage and effect-specific permission.
// WeakSet provenance alone does not establish a real ChatGPT event. The host
// MUST verify the actual completion lifecycle when asked to authorize a write.
export function createChatGovernanceHost({db, authenticate, verifyDelivery, resolveContent}={}) {
  if (!db || typeof db.prepare!=='function' || typeof db.exec!=='function' || typeof authenticate!=='function') throw Error('CHAT_HOST_REQUIRED');
  function scope(context,effect,receipt=null) {
    const s=authenticate(context,{effect,receipt});
    if (!s || s.authorized!==true || !digest(s.ownerScope) || !id(s.repository) || !id(s.conversationId)) throw Error('CHAT_SCOPE_DENIED');
    if (receipt && (s.repository!==receipt.repository || s.conversationId!==receipt.conversationId || s.runId!==receipt.runId || s.threadId!==receipt.threadId || s.policySha!==receipt.policySha || s.domain!==receipt.domain || !id(s.runId) || !id(s.threadId) || !sha(s.policySha) || s.completionVerified!==true)) throw Error('CHAT_COMPLETION_SCOPE');
    return s;
  }
  const key=s=>[s.ownerScope,s.repository,s.conversationId];
  const where='owner_scope=? AND repository=? AND conversation_id=?';
  function count(s) {
    const v=db.prepare(`SELECT COUNT(*) AS n, COALESCE(MAX(ordinal),0) AS max FROM chat_completion_receipts_v1 WHERE ${where}`).get(...key(s));
    if (!Number.isSafeInteger(v.n)||v.n!==v.max) throw Error('CHAT_LEDGER_INTEGRITY');
    return v.n;
  }
  function byDelivery(s,deliveryId) {
    if (!digest(deliveryId)) throw Error('CHAT_DELIVERY_ID');
    const row=db.prepare(`SELECT * FROM chat_completion_receipts_v1 WHERE ${where} AND delivery_id=?`).get(...key(s),deliveryId);
    if (!row) throw Error('CHAT_DELIVERY_SCOPE');
    return row;
  }
  function state(s) {
    if (s.historyComplete!==true) return unknown('HISTORY_COVERAGE_UNVERIFIED');
    return projection(count(s));
  }
  return Object.freeze({
    // Called after the real host finalizes the existing operation recorder.
    // The host may retry with the same receipt, never mint a replacement run.
    complete(context,receipt) {
      if (!isRuntimeChatOperationReceipt(receipt)) return unknown('AUTHENTICATED_COMPLETION_REQUIRED');
      const s=scope(context,'COMPLETION_WRITE',receipt);
      if (s.historyComplete!==true) return unknown('HISTORY_COVERAGE_UNVERIFIED');
      // Conservative acceptance: only VERIFIED completed runs count. WAIT or
      // blocked/failed results remain separate operation evidence.
      if (receipt.timingReceipt.status!=='VERIFIED') return Object.freeze({...state(s),recorded:false,reason:'RUN_NOT_VERIFIED'});
      const receiptDigest=hash(receipt);
      return transaction(db,()=>{
        const existing=db.prepare(`SELECT * FROM chat_completion_receipts_v1 WHERE ${where} AND run_id=?`).get(...key(s),receipt.runId);
        if(existing){
          if(existing.receipt_digest!==receiptDigest)throw Error('CHAT_RUN_REPLAY_CONFLICT');
          return Object.freeze({...state(s),recorded:false,replay:true,delivery:envelope(existing)});
        }
        const ordinal=count(s)+1;
        if(!Number.isSafeInteger(ordinal))throw Error('CHAT_LEDGER_BOUND');
        const deliveryId=hash([s.ownerScope,s.repository,s.conversationId,receipt.runId]);
        db.prepare(`INSERT INTO chat_completion_receipts_v1 (owner_scope,repository,conversation_id,run_id,receipt_digest,ordinal,finished_at,delivery_id) VALUES(?,?,?,?,?,?,?,?)`).run(...key(s),receipt.runId,receiptDigest,ordinal,receipt.timingReceipt.chat_finished_at,deliveryId);
        return Object.freeze({...projection(ordinal),recorded:true,replay:false,delivery:envelope({delivery_id:deliveryId,ordinal,acknowledged:0})});
      });
    },
    // No write, no new count. Pending envelopes survive process exit; stable
    // delivery IDs must be deduplicated by the existing response renderer.
    read(context) {
      const s=scope(context,'READ');
      if(s.historyComplete!==true)return unknown('HISTORY_COVERAGE_UNVERIFIED');
      return transaction(db,()=>{
        const rows=db.prepare(`SELECT delivery_id,ordinal,acknowledged FROM chat_completion_receipts_v1 WHERE ${where} AND acknowledged=0 AND (ordinal%3=0 OR ordinal%5=0 OR ordinal%7=0) ORDER BY ordinal LIMIT 101`).all(...key(s));
        return Object.freeze({...state(s),pending:Object.freeze(rows.slice(0,100).map(envelope)),pendingTruncated:rows.length>100});
      },true);
    },
    // Rendering uses the original due ordinal, never increments the count.
    // resolveContent is a trusted existing glossary/architecture/GitHub source
    // adapter; it must verify the source and stabilize content per delivery ID.
    async render(context,deliveryId) {
      const s=scope(context,'READ');
      if(s.historyComplete!==true)return unknown('HISTORY_COVERAGE_UNVERIFIED');
      const row=byDelivery(s,deliveryId), delivery=envelope(row);
      if(row.acknowledged===1)return Object.freeze({...delivery,items:[],status:'ACKNOWLEDGED'});
      // Resolve the previous fifth ordinal from the SAME scoped ledger, never
      // from model-supplied run numbers or a newly created counter.
      let previous=null;
      if(delivery.due.includes('PR_OVERVIEW')&&row.ordinal>5){
        const prior=db.prepare(`SELECT ordinal,delivery_id,finished_at FROM chat_completion_receipts_v1 WHERE ${where} AND ordinal=?`).get(...key(s),row.ordinal-5);
        if(prior)previous=Object.freeze({runOrdinal:prior.ordinal,deliveryId:prior.delivery_id,finishedAt:prior.finished_at});
        else previous=undefined;
      }
      const items=[], evaluators=new Map();
      for(const kind of delivery.due){
        const unavailable=()=>Object.freeze({kind,status:'NOT_PROVEN',color:palette[kind],label:'Quelle nicht verifiziert'});
        let source=null;
        try { if(typeof resolveContent==='function')source=await resolveContent({kind,deliveryId,runOrdinal:row.ordinal,repository:s.repository,conversationId:s.conversationId,ownerScope:s.ownerScope,finishedAt:row.finished_at,previous}); }
        catch { items.push(unavailable());continue; }
        if(!source || source.verified!==true){items.push(unavailable());continue;}
        if(kind==='PR_OVERVIEW'){
          // Never turn incomplete pagination into an empty or complete list.
          const rows=projectPrInventory(source.rows,s.repository);
          if(rows===null||typeof source.complete!=='boolean'){items.push(unavailable());continue;}
          const comparison=projectPrComparison(source,s.repository,row.ordinal,{conversationId:s.conversationId,ownerScope:s.ownerScope,finishedAt:row.finished_at,deliveryId,previous});
          const complete=source.complete&&comparison.status==='VERIFIED';
          items.push(Object.freeze({kind,status:complete?'VERIFIED':'NOT_PROVEN',inventoryStatus:source.complete?'VERIFIED':'NOT_PROVEN',partial:!complete,color:palette[kind],rows:Object.freeze(rows),comparison}));continue;
        }
        try {
          if(kind==='ARCHITECTURE'&&source.card?.sourceStatus!=='VERIFIED')throw Error('ARCHITECTURE_SOURCE');
          const f=createVocabularyFlashcard({...source.card,id:hash([deliveryId,kind])});
          evaluators.set(kind,f.evaluate);
          items.push(Object.freeze({kind,status:f.card.sourceStatus,color:palette[kind],card:f.card,accessibleText:true,reducedMotion:true}));
        }catch { items.push(unavailable()); }
      }
      const current=scope(context,'READ');
      if(current.historyComplete!==true||key(current).some((v,i)=>v!==key(s)[i]))throw Error('CHAT_SCOPE_CHANGED');
      // Only public question data is serialized. Evaluation must be invoked by
      // the trusted host after an actual user selection, not exposed as key data.
      return Object.freeze({...delivery,status:items.some(i=>i.status==='NOT_PROVEN')?'PARTIAL':'PROJECTED',items:Object.freeze(items),evaluate(kind,answer){
        const current=scope(context,'READ');
        if(current.historyComplete!==true||key(current).some((v,i)=>v!==key(s)[i]))throw Error('CHAT_SCOPE_CHANGED');
        if(!evaluators.has(kind))throw Error('CHAT_CARD_UNAVAILABLE');
        return evaluators.get(kind)(answer);
      }});
    },
    acknowledge(context,deliveryId,evidence) {
      const s=scope(context,'DELIVERY_ACK');
      if(s.historyComplete!==true)throw Error('CHAT_HISTORY_UNVERIFIED');
      const authorizedKey=key(s);
      const row=byDelivery(s,deliveryId);
      if(row.acknowledged===1)return false;
      if(!learningCadence(row.ordinal).due.length || typeof verifyDelivery!=='function'||verifyDelivery(context,{deliveryId,due:learningCadence(row.ordinal).due,evidence})!==true)throw Error('CHAT_DELIVERY_NOT_PROVEN');
      return transaction(db,()=>{
        // The delivery verifier may revoke or replace the context. Revalidate
        // after that callback and transaction admission; this is not an atomic
        // host authorization fence against concurrent external revocation.
        const current=scope(context,'DELIVERY_ACK');
        if(current.historyComplete!==true||key(current).some((v,i)=>v!==authorizedKey[i]))throw Error('CHAT_SCOPE_CHANGED');
        return db.prepare(`UPDATE chat_completion_receipts_v1 SET acknowledged=1 WHERE ${where} AND delivery_id=? AND acknowledged=0`).run(...authorizedKey,deliveryId).changes===1;
      });
    }
  });
}
