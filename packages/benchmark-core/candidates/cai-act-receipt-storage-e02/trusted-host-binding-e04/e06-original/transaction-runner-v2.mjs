// Inactive candidate; no production composition or authority.
export const TX_IDENTITY_SQL="SELECT current_user AS role, session_user AS session_role, current_setting('transaction_read_only') AS read_only, current_setting('transaction_isolation') AS isolation";
export const TX_SETTINGS=Object.freeze([
  "SET LOCAL lock_timeout = '1500ms'",
  "SET LOCAL statement_timeout = '5000ms'",
  "SET LOCAL idle_in_transaction_session_timeout = '10000ms'",
  'SET LOCAL search_path = pg_catalog'
]);
const quarantinedPools=new WeakSet();
export function createPgTransactionRunnerV2(pool,{readOnly=false,expectedUser,checkoutMs=1500,cleanupMs=5000,onCleanupFailure=()=>{}}={}) {
  if(typeof pool?.connect!=='function'||typeof expectedUser!=='string'||!expectedUser||typeof readOnly!=='boolean'||typeof onCleanupFailure!=='function'||!Number.isSafeInteger(checkoutMs)||checkoutMs<1||checkoutMs>30000||!Number.isSafeInteger(cleanupMs)||cleanupMs<1||cleanupMs>30000)throw Error('INVALID_POOL_CONFIGURATION');
  // A release failure has ambiguous pool state; do not reuse this runner/pool.
  const cleanup=async(client,broken)=>{
    let timer;
    try{
      if(typeof client?.release!=='function')throw Error('INVALID_CLIENT');
      await Promise.race([Promise.resolve().then(()=>client.release(broken)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('RELEASE_TIMEOUT')),cleanupMs);})]);
    }catch{quarantinedPools.add(pool);try{onCleanupFailure();}catch{}}finally{clearTimeout(timer);}
  };
  return async work=>{
    if(quarantinedPools.has(pool)||typeof work!=='function')throw Error('RECEIPT_STORAGE_DENIED');
    let timer,expired=false,client,began=false,committing=false,broken=true;
    try{
      const pending=Promise.resolve().then(()=>pool.connect()).then(async c=>{
        if(expired||quarantinedPools.has(pool)){await cleanup(c,true);throw Error('LATE_OR_QUARANTINED_CHECKOUT');}return c;
      });
      try{client=await Promise.race([pending,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error('CHECKOUT_TIMEOUT'));},checkoutMs);})]);}finally{clearTimeout(timer);}
      if(typeof client?.query!=='function'||typeof client?.release!=='function')throw Error('INVALID_CLIENT');
      const beginAck=await client.query(`BEGIN ISOLATION LEVEL READ COMMITTED ${readOnly?'READ ONLY':'READ WRITE'}`);
      if(beginAck?.command!=='BEGIN')throw Error('BEGIN_ACK_MISSING');began=true;
      for(const sql of TX_SETTINGS)await client.query(sql);
      const {rows}=await client.query(TX_IDENTITY_SQL);
      if(rows?.length!==1||rows[0].role!==expectedUser||rows[0].session_role!==expectedUser||rows[0].read_only!==(readOnly?'on':'off')||rows[0].isolation!=='read committed')throw Error('IDENTITY_OR_MODE_MISMATCH');
      broken=false;
      const result=await work(client);
      committing=true;
      const ack=await client.query('COMMIT');
      if(ack?.command!=='COMMIT')throw Error('COMMIT_ACK_MISMATCH');
      return result;
    }catch{
      if(committing)broken=true;
      else if(began){try{if((await client.query('ROLLBACK'))?.command!=='ROLLBACK')broken=true;}catch{broken=true;}}
      // Do not surface driver/provider details and never retry an uncertain commit.
      throw Error(committing?'RECEIPT_STORAGE_COMMIT_UNCERTAIN':'RECEIPT_STORAGE_DENIED');
    }finally{if(client)await cleanup(client,broken);}
  };
}
export function createSeparatedRunners(writer,reader,options){
  if(writer===reader||!options?.writerUser||!options?.readerUser||options.writerUser===options.readerUser)throw Error('IDENTITY_SEPARATION_REQUIRED');
  return Object.freeze({writeTransaction:createPgTransactionRunnerV2(writer,{...options,expectedUser:options.writerUser,readOnly:false}),readTransaction:createPgTransactionRunnerV2(reader,{...options,expectedUser:options.readerUser,readOnly:true})});
}
