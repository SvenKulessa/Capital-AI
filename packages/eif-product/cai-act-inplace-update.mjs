// Pure admission and owner-only projection; no host calls, credentials or side effects.
import { createHash } from 'node:crypto';
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const version=x=>typeof x==='string'&&/^\d+\.\d+\.\d+$/.test(x);
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(x);
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
export const fingerprint=x=>createHash('sha256').update(canonical(x)).digest('hex');
const validTools=x=>Array.isArray(x)&&x.length>0&&x.length<=64&&new Set(x.map(t=>t?.name)).size===x.length&&x.every(t=>id(t?.name)&&digest(t?.schemaDigest));
const validScopes=x=>Array.isArray(x)&&x.length<=64&&new Set(x).size===x.length&&x.every(id);
const same=(a,b)=>fingerprint(a)===fingerprint(b);
const fresh=(t,now)=>Number.isSafeInteger(t)&&Number.isSafeInteger(now)&&t<=now&&now-t<=3600000;
const sorted=x=>[...x].sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
const valid=x=>!!x&&id(x.pluginId)&&id(x.connectionId)&&version(x.version)&&sha(x.sourceSha)&&digest(x.artifactDigest)&&validTools(x.tools)&&validScopes(x.scopes);
const evidence=(x,e,now)=>!!e&&e.sourceSha===x.sourceSha&&e.artifactDigest===x.artifactDigest&&e.catalogDigest===fingerprint(sorted(x.tools))&&e.ciPassed===true&&e.securityPassed===true&&e.admitted===true&&fresh(e.observedAt,now);
const result=(state,reason)=>Object.freeze({state,reason,execution:'NOT_EXECUTED',authorityGranted:false,reinstall:false,scopeExpansion:false,additionalBudgetEur:0});
export function assessUpdate({current,release,releaseEvidence,host,now}={}){
 if(!valid(current)||!valid(release))return result('BLOCKED','INVALID_IDENTITY');
 if(current.pluginId!==release.pluginId||current.connectionId!==release.connectionId)return result('BLOCKED','CONNECTION_CHANGED');
 if(!evidence(release,releaseEvidence,now))return result('BLOCKED','RELEASE_EVIDENCE');
 if(!same([...current.scopes].sort(),[...release.scopes].sort()))return result('BLOCKED','SCOPES_CHANGED');
 // Conservative exact schema compatibility; additions require separate review.
 if(!same(sorted(current.tools),sorted(release.tools)))return result('BLOCKED','CATALOG_CHANGED');
 if(!host||host.pluginId!==current.pluginId||host.connectionId!==current.connectionId||host.sourceSha!==release.sourceSha||host.artifactDigest!==release.artifactDigest||host.catalogDigest!==fingerprint(sorted(release.tools))||host.version!==release.version||host.providerVerified!==true||!fresh(host.observedAt,now))return result('NOT_PROVEN','HOST_READBACK_REQUIRED');
 return result('OBSERVED','EXACT_HOST_MATCH');
}
export function planRollback({current,previous,previousEvidence,now}={}){
 if(!valid(current)||!valid(previous)||current.sourceSha===previous.sourceSha||current.pluginId!==previous.pluginId||current.connectionId!==previous.connectionId||!same([...current.scopes].sort(),[...previous.scopes].sort())||!same(sorted(current.tools),sorted(previous.tools))||!evidence(previous,previousEvidence,now))return result('BLOCKED','ROLLBACK_EVIDENCE');
 return Object.freeze({...result('REVIEW_REQUIRED','OWNER_APPROVAL_REQUIRED'),targetSourceSha:previous.sourceSha,targetArtifactDigest:previous.artifactDigest});
}
// Callers must supply identity from the existing authenticated server boundary;
// this pure helper does not authenticate caller-supplied values.
export function projectUpdateHistory({ownerId,authenticatedOwnerId,receipts=[]}={}){
 if(!id(ownerId)||ownerId!==authenticatedOwnerId)return Object.freeze({state:'DENIED',rows:[]});
 if(!Array.isArray(receipts)||receipts.length>100)return Object.freeze({state:'REJECTED',rows:[]});
 const seen=new Set(),rows=[];
 for(const x of receipts){
 if(!x||!id(x.receiptId)||seen.has(x.receiptId)||!sha(x.sourceSha)||!digest(x.artifactDigest)||!version(x.version)||!Number.isSafeInteger(x.observedAt)||!['OBSERVED','NOT_PROVEN','BLOCKED'].includes(x.state))return Object.freeze({state:'REJECTED',rows:[]});
 seen.add(x.receiptId);rows.push(Object.freeze({receiptId:x.receiptId,sourceSha:x.sourceSha,artifactDigest:x.artifactDigest,version:x.version,observedAt:x.observedAt,state:x.state}));
 }
 return Object.freeze({state:'READ_ONLY',rows:Object.freeze(rows),authorityGranted:false});
}
