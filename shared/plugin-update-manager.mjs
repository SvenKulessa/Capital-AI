// Pure reconciliation. No network, writes, credentials, scheduler or activation.
import { createHash } from 'node:crypto';
const SHA=/^[a-f0-9]{40}$/; const DIGEST=/^[a-f0-9]{64}$/;
const products=new Set(['cai-act','vie','growth','capital-intelligence-mcp','cai-orchester']);
const validTools=x=>Array.isArray(x)&&x.length>0&&x.length<=100&&x.every(t=>typeof t==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(t))&&new Set(x).size===x.length;
const catalog=x=>createHash('sha256').update(JSON.stringify([...x].sort())).digest('hex');
function valid(r){return r&&products.has(r.product)&&SHA.test(r.sourceSha||'')&&DIGEST.test(r.artifactSha256||'')&&validTools(r.tools)&&r.ciSourceSha===r.sourceSha&&r.ciPassed===true&&r.admitted===true;}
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
