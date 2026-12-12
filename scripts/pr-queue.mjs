// Advisory queue projection only. Never grants authority or performs mutations.
const SHA = /^[a-f0-9]{40}$/;
const required = ['Docker Security Gate', 'Domain Governance'];
export function projectQueue({mainSha, endMainSha, complete, prs}) {
  if (!SHA.test(mainSha ?? '') || mainSha !== endMainSha || complete !== true || !Array.isArray(prs)) throw new Error('INCOMPLETE_OR_STALE_SNAPSHOT');
  const ids = new Set();
  for (const p of prs) {
    if (!Number.isSafeInteger(p.number) || p.number < 1 || ids.has(p.number) || !SHA.test(p.head ?? '') || p.observedHead !== p.head || p.filesComplete !== true || !Array.isArray(p.files) || p.files.some(f=>typeof f !== 'string' || !f)) throw new Error('INVALID_PR_SNAPSHOT');
    ids.add(p.number);
  }
  const edges=[];
  const sorted=[...prs].sort((a,b)=>a.number-b.number);
  for (let i=0;i<sorted.length;i++) for(let j=i+1;j<sorted.length;j++) {
    const paths=[...new Set(sorted[i].files.filter(f=>sorted[j].files.includes(f)))].sort();
    if(paths.length) edges.push({a:sorted[i].number,b:sorted[j].number,paths});
  }
  const queue=sorted.map(p=>{
    const reasons=[];
    if(p.draft!==false || p.sameRepo!==true || p.open!==true) reasons.push('INELIGIBLE');
    if(p.behind!==0 || p.base!==mainSha) reasons.push('SYNC_REQUIRED');
    if(p.mergeable!==true || p.mergeState!=='clean') reasons.push('GITHUB_NOT_CLEAN');
    if(p.hold!==false) reasons.push('HOLD_NOT_CLEARED');
    if(p.unresolvedThreads!==0) reasons.push('REVIEW_NOT_CLEARED');
    if(p.checksComplete!==true || p.checkRef!==p.head || !required.every(n=>p.checks?.filter(c=>c.name===n).length===1 && p.checks.some(c=>c.name===n && c.status==='completed' && c.conclusion==='success'))) reasons.push('CI_NOT_PROVEN');
    if(edges.some(e=>e.a===p.number||e.b===p.number)) reasons.push('OVERLAP_REVIEW');
    return {number:p.number,head:p.head,base:mainSha,reasons,state:reasons.length?'WAIT_OR_REVIEW':'CANDIDATE_ONLY',mergeAuthority:false};
  }).sort((a,b)=>a.reasons.length-b.reasons.length||a.number-b.number);
  return {schema:'CAPITAL_AI_PR_QUEUE@1',mainSha,queue,edges,authority:'READ_ONLY_EVIDENCE',mergeAuthority:false};
}

export {shadowAdmission,dependencyOrder,createShadowAdapter} from './pr-shadow-admission.mjs';
