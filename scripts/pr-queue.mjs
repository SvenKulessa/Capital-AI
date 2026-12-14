// Advisory queue projection only. Never grants authority or performs mutations.
const SHA = /^[a-f0-9]{40}$/;
const required = ['Docker Security Gate', 'Domain Governance'];
// Existing workflow_run success and post-merge correlation readers call
// projectQueue. This projection routes ONE technical candidate to the existing
// D interactive review/merge path; it is not admission, a writer or a scheduler.
// A live D host must independently verify current root policy, effective rules,
// all applicable checks, independent review, HOLD clearance and authority.
// Native deferred auto-merge is not requested: it cannot bind a future merge to
// this exact main/head pair and expiring host authority.
const AUTO_REQUIRED = ['Docker Security Gate','Domain Governance','CodeQL'];
// Advisory remediation only: group repeated blockers without clearing any gate.
const RESOLUTION_ACTIONS = Object.freeze({
  STALE: 'SYNC_AND_REVALIDATE',
  IDENTITY: 'VERIFY_PR_ELIGIBILITY',
  REVIEW: 'RESOLVE_CONFLICT_OR_REVIEW',
  EXPLICIT_HOLD: 'VERIFY_HOLD_SCOPE_AND_CLEARANCE',
  HOLD_STATE_UNKNOWN: 'READ_HOLD_STATE',
  CI: 'REUSE_OR_REPAIR_NATIVE_CI',
  CHECKS_INCOMPLETE: 'REUSE_OR_REPAIR_NATIVE_CI',
  REQUIRED_CHECK_IDENTITY_NOT_PROVEN: 'REUSE_OR_REPAIR_NATIVE_CI',
  OTHER_CHECK_REVIEW_REQUIRED: 'REVIEW_CHECK_APPLICABILITY',
  DEPENDENCY: 'REVIEW_OVERLAPPING_PR_SCOPE',
});
function blockerResolution(candidates) {
  const groups = new Map();
  for (const candidate of candidates) {
    for (const reason of candidate.reasons) {
      const action = Object.hasOwn(RESOLUTION_ACTIONS, reason)
        ? RESOLUTION_ACTIONS[reason] : 'VERIFY_UNCLASSIFIED_BLOCKER';
      if (!groups.has(action)) groups.set(action, new Map());
      const affected = groups.get(action);
      if (!affected.has(candidate.number)) affected.set(candidate.number, {
        number: candidate.number, head: candidate.head, main: candidate.main, reasons: []
      });
      affected.get(candidate.number).reasons.push(reason);
    }
  }
  return {
    schema: 'CAPITAL_AI_PR_BLOCKER_RESOLUTION@1',
    mode: 'ADVISORY_ONLY',
    actions: [...groups].map(([action, affected]) => ({
      action, affected: [...affected.values()]
    })).sort((a,b) => a.action < b.action ? -1 : a.action > b.action ? 1 : 0),
    pendingAdmission: ['INDEPENDENT_REVIEW','RUNTIME_AUTHORITY','EFFECTIVE_RULESET','HOLD_CLEARANCE']
      .map(check => ({check, state: 'NOT_PROVEN'})),
    clearsHold: false, mutates: false, mergeAuthority: false
  };
}

function controlledMergeProjection(prs, mainSha, edges) {
  const candidates = prs.map(p => {
    const overlaps = edges.filter(e=>e.a===p.number||e.b===p.number)
      .map(e=>e.a===p.number?e.b:e.a);
    // Keep shadow admission as the single existing technical gate. Its
    // missing external clearance/ruleset are intentionally not supplied here.
    const validChecks = Array.isArray(p.checks) && p.checks.every(c=>c && typeof c==='object');
    const shadow = shadowAdmission({...p,checks:validChecks?p.checks:[]},mainSha,{
      dependencies:overlaps
    });
    const reasons = shadow.reasons.filter(r=>r!=='RULESET'&&r!=='HOLD');
    if(p.hold!==false&&p.hold!==null) reasons.push(p.hold===true?'EXPLICIT_HOLD':'HOLD_STATE_UNKNOWN');
    if(p.checksComplete!==true||!validChecks) reasons.push('CHECKS_INCOMPLETE');
    const checkRuns = AUTO_REQUIRED.map(name=>{
      const matches=(validChecks?p.checks:[]).filter(c=>c.name===name);
      const c=matches.length===1?matches[0]:null;
      return c && c.status==='completed' && c.conclusion==='success' &&
        c.head_sha===p.head && c.app?.id===(name==='CodeQL'?57789:15368) &&
        Number.isSafeInteger(c.id) && c.id>0 ?
        {name,id:c.id,headSha:c.head_sha,appId:c.app.id}:null;
    });
    if(checkRuns.some(c=>c===null)||new Set(checkRuns.filter(Boolean).map(c=>c.id)).size!==AUTO_REQUIRED.length)
      reasons.push('REQUIRED_CHECK_IDENTITY_NOT_PROVEN');
    // A passing required check does not override an observed failing or
    // nonterminal scoped run. Unproven optional/applicability evidence must
    // still be independently reviewed by D.
    if(validChecks&&p.checks.some(c=>c.status!=='completed'||
      !['success','skipped'].includes(c.conclusion))) reasons.push('OTHER_CHECK_REVIEW_REQUIRED');
    return {number:p.number,head:p.head,main:mainSha,
      state:reasons.length?'WAIT_OR_REVIEW':'D_REVIEW_CANDIDATE',
      reasons:[...new Set(reasons)],requiredCheckRuns:checkRuns.filter(Boolean),
      mergeAuthority:false};
  });
  const next=candidates.find(c=>c.state==='D_REVIEW_CANDIDATE')??null;
  return {schema:'CAPITAL_AI_CONTROLLED_AUTO_MERGE@1',repositoryId:1293009324,
    mainSha,mode:'EVIDENCE_ONLY',recipient:'D',maxConcurrent:1,
    nativeAutoMergeRequested:false,mergeAuthority:false,
    independentReview:'NOT_PROVEN',runtimeAuthority:'NOT_PROVEN',
    effectiveRuleset:'NOT_PROVEN',holdClearance:'NOT_PROVEN',
    blockerResolution:blockerResolution(candidates),
    candidates,next:next?{number:next.number,head:next.head,main:next.main,
      requiredCheckRuns:next.requiredCheckRuns,operation:'REVIEW_THEN_SHA_BOUND_SQUASH',
      expectedHeadSha:next.head,mergeMethod:'squash',mergeAuthority:false}:null};
}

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
  return {schema:'CAPITAL_AI_PR_QUEUE@1',mainSha,queue,edges,authority:'READ_ONLY_EVIDENCE',mergeAuthority:false,
    controlledAutoMerge:controlledMergeProjection(sorted,mainSha,edges)};
}

import {shadowAdmission} from './pr-shadow-admission.mjs';
export {shadowAdmission,dependencyOrder,createShadowAdapter} from './pr-shadow-admission.mjs';
