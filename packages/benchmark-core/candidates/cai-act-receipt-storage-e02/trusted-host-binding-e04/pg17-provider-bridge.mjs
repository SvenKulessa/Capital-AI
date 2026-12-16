// Disposable test composition only. No production provider or grant.
import {AUTH_SQL} from './e06-original/pg17-authority-fixture.mjs';
export const SESSION_SQL="SELECT pid::text AS pid, backend_start::text AS started, application_name AS app FROM pg_catalog.pg_stat_activity WHERE pid=pg_catalog.pg_backend_pid()";
export const CANCEL_SQL="SELECT pg_catalog.pg_cancel_backend(pid) AS cancelled FROM pg_catalog.pg_stat_activity WHERE pid=$1::integer AND backend_start=$2::timestamptz AND application_name=$3 AND usename=$4 AND datname='postgres' AND application_name LIKE 'cai_js_e06_%'";
export const SLEEP_SQL='SELECT pg_catalog.pg_sleep($1::double precision) AS slept';
const deny=()=>{throw Error('E04_FIXTURE_DENIED');};
// Query is not raced against abort. Both query and cancellation command must
// settle before returning control to the transaction runner. Driver errors
// are propagated; existing runner discards a session if rollback fails.
export async function queryWithDrain(tx,sql,params,{signal},cancel){
 if(signal.aborted)deny();
 let cancellation;const abort=()=>{cancellation??=Promise.resolve().then(cancel).then(v=>({ok:v===true}),()=>({ok:false}));};
 signal.addEventListener('abort',abort,{once:true});
 try{
  if(signal.aborted)deny();
  const result=await tx.query(sql,params);
  if(signal.aborted)deny();
  return result;
 }finally{
  signal.removeEventListener('abort',abort);
  if(cancellation){const outcome=await cancellation;if(!outcome.ok)deny();}
 }
}
export function createPg17FixtureProvider({binding,grant,adminPool,role,lockKey,identityReader,onSession=()=>{},onRead=()=>{},onCancel=()=>{},readDelaySeconds=0}){
 const b=Object.freeze({...binding}),g=Object.freeze({...grant});
 if(!['cai_reader_a','cai_writer_a'].includes(role)||lockKey!==1||b.tenantSha256!=='a'.repeat(64)||b.operatorPinSha256!=='2'.repeat(64)||b.role!=='A'||typeof identityReader!=='function'||typeof adminPool?.connect!=='function')deny();
 const sessions=new WeakMap();
 async function query(tx,sql,params,options){
  if(options.signal.aborted)deny();
  const s=sessions.get(tx);if(!s)deny();
  return queryWithDrain(tx,sql,params,options,async()=>{
   const c=await adminPool.connect();try{const {rows}=await c.query(CANCEL_SQL,[s.pid,s.started,s.app,role]);const ok=rows.length===1&&rows[0].cancelled==='t';onCancel(ok);return ok;}finally{await c.release();}
  });
 }
 return Object.freeze({
  readHostIdentity:identityReader,
  async acquireAuthorityLock(tx,p,options){
   if(p.tenantSha256!==b.tenantSha256||options.signal.aborted)deny();
   const {rows}=await tx.query(SESSION_SQL);const s=rows[0];
   if(rows.length!==1||!/^\d+$/.test(s.pid)||!/^cai_js_e06_[a-f0-9]{16}$/.test(s.app)||!s.started)deny();
   sessions.set(tx,Object.freeze({...s}));onSession(s);
   await query(tx,AUTH_SQL.shared,[lockKey],options);return true;
  },
  async readAuthority(tx,scope,options){
   if(readDelaySeconds)await query(tx,SLEEP_SQL,[readDelaySeconds],options);
   const {rows}=await query(tx,AUTH_SQL.read,[b.tenantSha256,b.operatorPinSha256,b.role],options);onRead();
   if(rows.length!==1)deny();
   // Grant is pre-provisioned fixture data, not reconstructed from scope.
   return {...g,generation:Number(rows[0].generation),active:rows[0].active==='t'};
  }
 });
}
