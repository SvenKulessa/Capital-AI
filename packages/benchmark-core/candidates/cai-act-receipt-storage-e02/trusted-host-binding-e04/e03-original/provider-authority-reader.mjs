// Inactive server-only candidate. Trusted composition must supply actual provider
// capabilities; this module cannot authenticate a callback or attest a DB lock.
import {createReceiptHostBindingContract} from './receipt-host-binding-contract.mjs';
const deny=async()=>false;
const identityKeys=['repository','repositoryId','contextId','tenantSha256','sourceSha','storageId','operatorPinSha256','role','hostIdentitySha256'];
const exact=(v,ks)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const match=(a,b)=>exact(a,identityKeys)&&identityKeys.every(k=>a[k]===b[k]);
// Cooperative cancellation: never race an outstanding database query against
// rollback/release. Provider must settle only after cancellation/drain completes.
// A noncooperative provider is NOT bounded by this wrapper and is inadmissible.
export function createProviderAuthorityReader({enabled=false,hostBinding,provider,signal,maxReadMs=1500}={}){
 if(enabled!==true||!exact(hostBinding,identityKeys)||!Number.isSafeInteger(maxReadMs)||maxReadMs<1||maxReadMs>5000||!['readHostIdentity','acquireAuthorityLock','readAuthority'].every(k=>typeof provider?.[k]==='function')||(signal!==undefined&&!(signal instanceof AbortSignal)))return deny;
 const b=Object.freeze({...hostBinding});
 const identity=provider.readHostIdentity.bind(provider),lock=provider.acquireAuthorityLock.bind(provider),read=provider.readAuthority.bind(provider);
 return createReceiptHostBindingContract({enabled:true,hostBinding:b,readLockedAuthority:async(tx,s)=>{
  const deadline=Math.min(s.deadlineMs,Date.now()+maxReadMs),controller=new AbortController();
  const abort=()=>controller.abort();
  const check=()=>{if(controller.signal.aborted||signal?.aborted||Date.now()>=deadline)throw Error('AUTHORITY_READ_DENIED');};
  const options=Object.freeze({signal:controller.signal,deadlineMs:deadline});
  signal?.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,Math.max(0,deadline-Date.now()));
  try{
   check();
   // No request selectors supplied to the independent host identity reader.
   const first=await identity(options);check();if(!match(first,b))throw Error('AUTHORITY_READ_DENIED');
   // Lock key must be derived by the provider from the immutable trusted host
   // binding, never generation/request fields. Shared xact lock on this tx;
   // every revoker must take the same key exclusively. No session-level lock.
   const acquired=await lock(tx,b,options);check();if(acquired!==true)throw Error('AUTHORITY_READ_DENIED');
   // Separate statement AFTER lock acquisition for READ COMMITTED freshness.
   // Reader must obtain grant from authoritative state, not construct it from s.
   const grant=structuredClone(await read(tx,s,options));check();
   const last=await identity(options);check();if(!match(last,b))throw Error('AUTHORITY_READ_DENIED');
   return grant;
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
 }});
}
