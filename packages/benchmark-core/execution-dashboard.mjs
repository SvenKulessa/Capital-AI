// Closed read-only projection of PR1156 snapshots. Imported data is not authority.
export const MAX_BYTES = 4 * 1024 * 1024;
export const DOMAINS = Object.freeze(['PLATFORM','TRUST','PRODUCT','GROWTH','MARKET']);
const steps = new Set('analyze task_binding_denied write_denied implement test_denied test_blocked wait_ci test test_not_proven repair_denied repair_budget_exhausted repair_no_progress repair evidence_denied evidence merge_not_authorized merge_authorized merge_denied merge observe_denied wait_deploy observe_deployment verify_denied verify_runtime resume_denied resume_wait'.split(' '));
const statuses = new Set('ANALYZED BLOCKED IMPLEMENTED WAIT TESTED TEST_FAILED NOT_PROVEN REPAIRED READ_ONLY_COMPLETE MERGE_NOT_PROVEN MERGE_READY MERGED DEPLOYED DEPLOYMENT_NOT_PROVEN VERIFIED'.split(' '));
const exact = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k=>Object.hasOwn(v,k));
const fields = ['schema','run_id','sequence','timestamp','step','previous_step','status','domain','authority_granted'];
/** @typedef {{schema:string, run_id:string, sequence:number, timestamp:string, step:string, previous_step:string|null, status:string, domain:string|null, authority_granted:false}} ExecutionEvent */
/** @param {string} text */
export function parseExecutionSnapshot(text) {
  if(typeof text !== 'string' || new TextEncoder().encode(text).length > MAX_BYTES) throw Error('SIZE');
  const input = JSON.parse(text);
  if(!exact(input,['schema','events','authority_granted','evidence_status']) || input.schema !== 'CAPITAL_AI_BA_TELEMETRY_SNAPSHOT@1' || input.authority_granted !== false || input.evidence_status !== 'REVIEW_REQUIRED' || !Array.isArray(input.events) || input.events.length > 10000) throw Error('SNAPSHOT');
  /** @type {Map<string, Readonly<ExecutionEvent>[]>} */
  const runs = new Map();
  for(const e of input.events) {
    if(!exact(e,fields) || e.schema !== 'CAPITAL_AI_EXECUTION_TELEMETRY@1' || e.authority_granted !== false || typeof e.run_id !== 'string' || !/^[a-f0-9]{32}$/.test(e.run_id) || !Number.isInteger(e.sequence) || e.sequence<1 || e.sequence>256 || !steps.has(e.step) || !statuses.has(e.status) || !(e.domain===null || DOMAINS.includes(e.domain)) || typeof e.timestamp !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?\+00:00$/.test(e.timestamp) || !Number.isFinite(Date.parse(e.timestamp))) throw Error('EVENT');
    if(new Date(Date.parse(e.timestamp)).toISOString().slice(0,19)!==e.timestamp.slice(0,19)) throw Error('DATE');
    const run = runs.get(e.run_id) ?? [];
    if(e.sequence !== run.length+1 || e.previous_step !== (run.at(-1)?.step ?? null)) throw Error('CHAIN');
    run.push(Object.freeze({...e}));
    runs.set(e.run_id,run);
  }
  return Object.freeze([...runs.values()].flat());
}
/** @param {readonly Readonly<ExecutionEvent>[]} events */
export function projectExecution(events, {domain='all',run='all',since=0,status='all'}={}) {
  const rows=events.filter(e=>(domain==='all'||e.domain===domain)&&(run==='all'||e.run_id===run)&&(status==='all'||e.status===status)&&Date.parse(e.timestamp)>=since);
  const counts=new Map(),edges=new Map();
  for(const e of rows) {
    counts.set(e.status,(counts.get(e.status)??0)+1);
    if(e.previous_step!==null) {
      const key=e.previous_step+' → '+e.step;
      edges.set(key,(edges.get(key)??0)+1);
    }
  }
  return {rows:rows.slice().sort((a,b)=>a.timestamp.localeCompare(b.timestamp)||a.run_id.localeCompare(b.run_id)||a.sequence-b.sequence),statuses:[...counts].sort(),edges:[...edges].sort(),runs:new Set(rows.map(e=>e.run_id)).size,evidenceStatus:'REVIEW_REQUIRED',authorityGranted:false};
}
