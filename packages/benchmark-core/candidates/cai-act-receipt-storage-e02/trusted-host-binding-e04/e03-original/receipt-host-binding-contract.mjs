// LOCAL candidate; private composition only. No MCP registration or authority minting.
// The injected reader is trusted by composition, not authenticated by this module.
const repo='SvenKulessa/Capital-AI', context='CAI-ORCH-20261213-7F42A1';
const ingest='cai_act_ingest_receipt';
const reads=['cai_act_get_efficiency_metrics','cai_act_get_prompt_optimization'];
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const fields=['repository','contextId','tenantSha256','sourceSha','storageId','tool','operation','runId','requestId','requestSha256','operatorPinSha256','role','generation','deadlineMs'];
const exact=(v,ks)=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
function valid(s,now){return s&&s.repository===repo&&s.contextId===context&&hex(s.tenantSha256,64)&&hex(s.sourceSha,40)&&typeof s.storageId==='string'&&s.storageId.length>0&&s.storageId.length<=512&&hex(s.runId,32)&&hex(s.requestId,64)&&hex(s.requestSha256,64)&&hex(s.operatorPinSha256,64)&&positive(s.generation)&&positive(s.deadlineMs)&&s.deadlineMs>now&&s.deadlineMs<=now+30000&&[ingest,...reads].includes(s.tool)&& (s.tool===ingest?['A','B','C','D']:['A','B','C','D','E']).includes(s.role)&&['CLAIM','RECEIPT_VERIFY',s.tool,...(s.tool===ingest?['RECEIPT_READBACK']:[])].includes(s.operation);}
// Returns a predicate for use inside the existing receipt transaction. The provider
// must lock the authoritative generation/revocation record on tx, then read it.
// A boolean or shape match cannot establish that the provider really did so.
export function createReceiptHostBindingContract({enabled=false,hostBinding,readLockedAuthority}={}){
 const denied=async()=>false;
 if(enabled!==true||!exact(hostBinding,['repository','repositoryId','contextId','tenantSha256','sourceSha','storageId','operatorPinSha256','role','hostIdentitySha256'])||hostBinding.repository!==repo||hostBinding.repositoryId!==1293009324||hostBinding.contextId!==context||!hex(hostBinding.tenantSha256,64)||!hex(hostBinding.sourceSha,40)||!hex(hostBinding.operatorPinSha256,64)||!hex(hostBinding.hostIdentitySha256,64)||!['A','B','C','D','E'].includes(hostBinding.role)||typeof hostBinding.storageId!=='string'||!hostBinding.storageId.length||hostBinding.storageId.length>512||typeof readLockedAuthority!=='function')return denied;
 const b=Object.freeze({...hostBinding});
 return async function authorizeInTransaction(tx,scope){
  try{
   if(!tx||typeof tx.query!=='function'||!valid(scope,Date.now()))return false;
   const s=Object.freeze(Object.fromEntries(fields.map(k=>[k,scope[k]])));
   if(!['repository','contextId','tenantSha256','sourceSha','storageId','operatorPinSha256','role'].every(k=>s[k]===b[k]))return false;
   // Provider resolves identity and grant independently, NOT by echoing scope.
   const a=await readLockedAuthority(tx,s);
   const now=Date.now();
   return valid(s,now)&&exact(a,[...fields,'repositoryId','hostIdentitySha256','active','expiresAtMs'])&&fields.every(k=>a[k]===s[k])&&a.repositoryId===b.repositoryId&&a.hostIdentitySha256===b.hostIdentitySha256&&a.active===true&&positive(a.expiresAtMs)&&a.expiresAtMs>now&&a.expiresAtMs>=s.deadlineMs;
  }catch{return false;}
 };
}
