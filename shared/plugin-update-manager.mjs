// Pure reconciliation. No network, writes, credentials, scheduler or activation.
import { createHash } from 'node:crypto';
const SHA=/^[a-f0-9]{40}$/; const DIGEST=/^[a-f0-9]{64}$/;
const products=new Set(['cai-act','vie','growth','spe','capital-intelligence-mcp','cai-orchester']);
const validTools=x=>Array.isArray(x)&&x.length>0&&x.length<=100&&x.every(t=>typeof t==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(t))&&new Set(x).size===x.length;
const catalog=x=>createHash('sha256').update(JSON.stringify([...x].sort())).digest('hex');
function valid(r){return r&&products.has(r.product)&&isSha(r.sourceSha)&&isDigest(r.artifactSha256)&&validTools(r.tools)&&r.ciSourceSha===r.sourceSha&&r.ciPassed===true&&r.admitted===true;}
export function reconcile({release,deployment,host,previous}={}){
 const result=(state,next)=>Object.freeze({state,next,execution:'NOT_EXECUTED',automaticHostRefresh:false,rollbackExecuted:false,additionalBudgetEur:0});
 if(!valid(release))return result('RELEASE_NOT_PROVEN','VERIFY_RELEASE');
 if(deployment?.sourceSha!==release.sourceSha||deployment?.state!=='live'||deployment?.providerVerified!==true)return result('DEPLOYMENT_NOT_PROVEN','VERIFY_RENDER');
 if(!host||host.product!==release.product||host.clientCatalogVerified!==true||!validTools(host.tools))return result('HOST_NOT_PROVEN','MANUAL_HOST_READBACK');
 if(catalog(host.tools)!==catalog(release.tools)||host.artifactSha256!==release.artifactSha256||host.sourceSha!==release.sourceSha)return result('HOST_DRIFT','MANUAL_REFRESH_AND_READBACK');
 return result('CURRENT','NO_CHANGE');
}
export function planRollback({current,previous}={}){
 if(!valid(current)||!valid(previous)||current.product!==previous.product||current.sourceSha===previous.sourceSha)return Object.freeze({state:'BLOCKED',execution:'NOT_EXECUTED'});
 return Object.freeze({state:'REVIEW_REQUIRED',product:previous.product,targetSourceSha:previous.sourceSha,targetArtifactSha256:previous.artifactSha256,targetCatalogSha256:catalog(previous.tools),execution:'NOT_EXECUTED',requiresOwnerApproval:true});
}

const isSha=x=>typeof x==='string'&&SHA.test(x)&&!/^0+$/.test(x);
const isDigest=x=>typeof x==='string'&&DIGEST.test(x)&&!/^0+$/.test(x);
export const engineProducts=Object.freeze({GIE:'growth',VIE:'vie',SPE:'spe'});
const licenses=new Set(['MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC']);
const fresh=(x,now)=>typeof x==='string'&&Number.isFinite(now)&&Number.isFinite(Date.parse(x))&&now>=Date.parse(x)&&now-Date.parse(x)<=86400000;
export function catalogDigest(tools){
 if(!Array.isArray(tools)||!tools.length||tools.length>100)throw Error('INVALID_CATALOG');
 const rows=tools.map(t=>{if(typeof t?.name!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(t.name)||!isDigest(t.schemaSha256))throw Error('INVALID_TOOL');return [t.name,t.schemaSha256]});
 if(new Set(rows.map(r=>r[0])).size!==rows.length)throw Error('DUPLICATE_TOOL');
 return createHash('sha256').update(JSON.stringify(rows.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0))).digest('hex');
}
// Inputs must come from independently authorized server readers, not request JSON.
// Schema digests are reader evidence, not signatures or authorization.
export function remoteEvidence({release,remote,host,now}={}){
 const result=state=>Object.freeze({state,automaticHostRefresh:false,execution:'NOT_EXECUTED',additionalBudgetEur:0});
 if(!valid(release)||!isDigest(release.catalogSha256))return result('RELEASE_NOT_PROVEN');
 for(const [row,kind] of [[remote,'REMOTE_SERVER'],[host,'CHATGPT_HOST']]){
  if(row?.kind!==kind||row.product!==release.product||row.sourceSha!==release.sourceSha||row.providerVerified!==true||!fresh(row.observedAt,now))return result(kind+'_NOT_PROVEN');
  try{if(catalogDigest(row.tools)!==release.catalogSha256||catalog(row.tools.map(t=>t.name))!==catalog(release.tools))return result(kind+'_DRIFT')}catch{return result(kind+'_NOT_PROVEN')}
 }
 return result('CATALOG_MATCH');
}
// Existing daily watch covers repository dependencies, not the candidate's transitive CVEs.
export function dependencyEvidence({candidate,watch,sourceSha,now}={}){
 const result=state=>Object.freeze({state,commercialRights:'NOT_PROVEN',installAllowed:false,activationAllowed:false,autoMerge:false,additionalBudgetEur:0});
 if(!isSha(sourceSha)||watch?.schema!=='CAPITAL_AI_DAILY_DEPENDENCY_EVIDENCE@1'||watch.sourceSha!==sourceSha)return result('NOT_PROVEN');
 if(watch.npmAudit==='failure'||candidate?.state==='BLOCKED')return result('SECURITY_BLOCKED');
 if(!licenses.has(candidate?.declaredLicense))return result('LICENSE_BLOCKED');
 if(!isSha(candidate?.exactRevision)||!isDigest(candidate?.artifactDigest)||!fresh(candidate?.observedAt,now)||!/^v?\d+\.\d+\.\d+$/.test(candidate?.version||''))return result('NOT_PROVEN');
 if(watch.npmAudit!=='success'||watch.lockedInstall!=='success'||watch.policyTests!=='success'||watch.npmOutdated!=='success')return result('NOT_PROVEN');
 return result('REVIEW_REQUIRED');
}
