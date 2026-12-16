// Inactive receipt-only composition. Explicit trusted server import; no MCP registration.
// Injected provider and pools are NOT authenticated by this module. No production grant.
import {createPrivateHostAdapter} from '../../cai-act-private-host-adapter.mjs';
import {receiptTools} from '../../cai-act-receipt-intelligence.mjs';
import {createBoundReceiptStorageCandidate} from './receipt-storage-composition.mjs';
import {createProviderAuthorityReader} from './trusted-host-binding-e04/e03-original/provider-authority-reader.mjs';

const deny=()=>Object.freeze({status:'DENIED'});
const disabled=()=>Object.freeze({capabilities:Object.freeze([]),invoke:async()=>deny()});
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
const keys=['repository','repositoryId','contextId','tenantSha256','sourceSha','storageId','operatorPinSha256','role','hostIdentitySha256'];
const exact=(v,k)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export function createTrustedReceiptHostCandidate({enabled=false,hostBinding,provider,writerPool,readerPool,poolOptions,readTrustedState,proveRole,verifyOriginalEvidence,signal,maxReadMs=1500}={}){
 if(enabled!==true||!exact(hostBinding,keys)||hostBinding.repository!=='SvenKulessa/Capital-AI'||hostBinding.repositoryId!==1293009324||hostBinding.contextId!=='CAI-ORCH-20261213-7F42A1'||!hex(hostBinding.sourceSha,40)||!['tenantSha256','operatorPinSha256','hostIdentitySha256'].every(k=>hex(hostBinding[k],64))||!['A','B','C','D','E'].includes(hostBinding.role)||typeof hostBinding.storageId!=='string'||!hostBinding.storageId.length||hostBinding.storageId.length>512||![readTrustedState,proveRole,verifyOriginalEvidence].every(f=>typeof f==='function')||!['readHostIdentity','acquireAuthorityLock','readAuthority'].every(k=>typeof provider?.[k]==='function')||typeof writerPool?.connect!=='function'||typeof readerPool?.connect!=='function'||writerPool===readerPool||!poolOptions?.writerUser||!poolOptions?.readerUser||poolOptions.writerUser===poolOptions.readerUser||!Number.isSafeInteger(maxReadMs)||maxReadMs<1||maxReadMs>5000||(signal!==undefined&&!(signal instanceof AbortSignal)))return disabled();
 const binding=Object.freeze({...hostBinding});
 const options=Object.freeze({...poolOptions});
 const boundProvider=Object.freeze(Object.fromEntries(['readHostIdentity','acquireAuthorityLock','readAuthority'].map(k=>[k,provider[k].bind(provider)])));
 const capabilities=Object.freeze(receiptTools.filter(t=>binding.role!=='E'||t!==receiptTools[0]));
 // Only non-database, read/sign callbacks are raced against timeout. The
 // transaction reader retains cooperative drain semantics; never race a DB query.
 async function boundedRead(fn,args){
  if(signal?.aborted)throw Error('HOST_DENIED');
  let timer,abort;
  try{
   return await Promise.race([Promise.resolve().then(()=>fn(...args)),new Promise((_,reject)=>{
    abort=()=>reject(Error('HOST_DENIED'));
    signal?.addEventListener('abort',abort,{once:true});
    timer=setTimeout(abort,maxReadMs);
    if(signal?.aborted)abort();
   })]);
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }
 const authority=createProviderAuthorityReader({enabled:true,hostBinding:binding,provider:boundProvider,signal,maxReadMs});
 const storage=createBoundReceiptStorageCandidate({enabled:true,tenantSha256:binding.tenantSha256,sourceSha:binding.sourceSha,storageId:binding.storageId,writerPool,readerPool,poolOptions:options,authorizeInTransaction:authority,verifyOriginalEvidence:(...args)=>boundedRead(verifyOriginalEvidence,args)});
 const allowed=s=>capabilities.includes(s.tool)&&s.role===binding.role&&s.operatorPinSha256===binding.operatorPinSha256&&!signal?.aborted;
 const adapter=createPrivateHostAdapter({enabled:true,receiptIntelligenceEnabled:true,sourceSha:binding.sourceSha,tenantSha256:binding.tenantSha256,storageId:binding.storageId,host:{
  readTrustedState:()=>boundedRead(readTrustedState,[]),
  proveRole:challenge=>boundedRead(proveRole,[challenge]),
  claimRequest:s=>allowed(s)?storage.claimRequest(s):'DENIED',
  authorize:s=>allowed(s)?storage.authorize(s):null
 }});
 return Object.freeze({capabilities,invoke:async(tool,bytes)=>capabilities.includes(tool)&&!signal?.aborted?adapter.invoke(tool,bytes):deny()});
}
