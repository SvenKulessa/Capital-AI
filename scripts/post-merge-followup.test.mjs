import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePostMerge } from './post-merge-followup.mjs';

const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const c = 'c'.repeat(40);
const runs = ['Docker Security Gate', 'Domain Governance']
  .map(name => ({ name, status: 'completed', conclusion: 'success', started_at: '2026-10-08T05:00:00Z' }));

test('postmerge evidence never authorizes sync, merge, licenses or production', () => {
  const result = summarizePostMerge({
    eventSha: a, currentMainSha: a, mergedPr: 257, targetPr: 250,
    selectedHead: b, liveHead: b, behindBy: 2, files: ['AGENTS.md'],
    checkRef: c, checkRuns: runs,
  });
  assert.equal(result.synchronizeNextPr.state, 'SYNC_REQUIRED_MANUAL_CODE_UPDATE');
  assert.equal(result.synchronizeNextPr.autoSync, false);
  assert.equal(result.requiredChecks.state, 'CI_SNAPSHOT_PASS_ONLY');
  assert.equal(result.requiredChecks.mergeApproval, false);
  assert.equal(result.humanOwnerApprovalRequired, false);
  assert.equal(result.licenseEvidence.rightsApproval, false);
  assert.equal(result.autoMerge, false);
  assert.equal(result.productionApproval, false);
});

test('changes to selected PR head cannot inherit green CI from the prior head', () => {
  const result = summarizePostMerge({
    eventSha: a, currentMainSha: a, mergedPr: 257, targetPr: 250,
    selectedHead: b, liveHead: c, behindBy: 1, checkRuns: runs, checkRef: c,
  });
  assert.equal(result.selectedHeadChanged, true);
  assert.equal(result.requiredChecks.state, 'REVALIDATION_REQUIRED');
});

test('missing and failing required checks stay NOT_PROVEN or BLOCKED', () => {
  const inputs = { eventSha: a, currentMainSha: a, mergedPr: 257, targetPr: 250, selectedHead: b, liveHead: b };
  assert.equal(summarizePostMerge(inputs).requiredChecks.state, 'NOT_PROVEN');
  const failed = runs.map(run => run.name === 'Docker Security Gate' ? { ...run, conclusion: 'failure' } : run);
  assert.equal(summarizePostMerge({ ...inputs, checkRuns: failed }).requiredChecks.state, 'BLOCKED');
});

test('separate license and security path signals are never approvals', () => {
  const result = summarizePostMerge({
    eventSha: a, currentMainSha: b, mergedPr: 257, targetPr: 250,
    files: ['docs/licenses/rights.md', 'deploy/Dockerfile.nats', 'src/components/Hero.tsx'],
  });
  assert.equal(result.newerMainObserved, true);
  assert.deepEqual(result.securityEvidence.affectedPaths, ['deploy/Dockerfile.nats']);
  assert.deepEqual(result.licenseEvidence.affectedPaths, ['docs/licenses/rights.md']);
  assert.equal(result.securityEvidence.evidenceCompleteness, 'NOT_PROVEN');
  assert.equal(result.licenseEvidence.rightsApproval, false);
});

test('no affected PR creates no mutation or fake check success', () => {
  const result = summarizePostMerge({ eventSha: a, currentMainSha: a, mergedPr: 257 });
  assert.equal(result.selectedPr, null);
  assert.equal(result.requiredChecks.state, 'NOT_APPLICABLE');
  assert.equal(result.securityEvidence.state, 'NOT_APPLICABLE');
  assert.equal(result.autoMerge, false);
});

test('governance and provenance changes are security evidence paths', () => {
  const files = [
    'AGENTS.md',
    '.agents/skills/registry.json',
    'scripts/container-evidence-identity.mjs',
    'scripts/container-evidence-identity.test.mjs',
    'scripts/verify-production-handoff.mjs',
    'scripts/registry-manifest-evidence.test.mjs',
    'scripts/post-merge-followup.mjs',
    'scripts/verify-main-ruleset.test.mjs',
  ];
  const result = summarizePostMerge({
    eventSha: a, currentMainSha: a, mergedPr: 703, targetPr: 705,
    selectedHead: b, liveHead: b, files,
  });
  assert.deepEqual(result.securityEvidence.affectedPaths, files);
  assert.equal(result.securityEvidence.state, 'REVIEW_REQUIRED');
  assert.equal(result.securityEvidence.evidenceCompleteness, 'NOT_PROVEN');
  assert.equal(result.requiredChecks.mergeApproval, false);
  assert.equal(result.autoMerge, false);
  assert.equal(result.productionApproval, false);
});

test('security evidence classification rejects lookalike and unrelated paths', () => {
  const files = [
    'AGENTS.md.bak',
    '.agents/skills/registry.json.old',
    'docs/AGENTS.md',
    'scripts/container-evidence-identity-extra.mjs',
    'scripts/post-merge-followup.test.mjs.tmp',
    'scripts/verify-main-ruleset.mjs.backup',
    'scripts/unrelated.mjs',
    'src/components/Hero.tsx',
  ];
  const result = summarizePostMerge({
    eventSha: a, currentMainSha: a, mergedPr: 703, targetPr: 705,
    selectedHead: b, liveHead: b, files,
  });
  assert.deepEqual(result.securityEvidence.affectedPaths, []);
  assert.equal(result.securityEvidence.evidenceCompleteness, 'NOT_PROVEN');
});

test('existing workflow, infrastructure and auth security paths remain recognized', () => {
  const files = [
    '.github/workflows/build-security.yml',
    'deploy/Dockerfile.nats',
    'supabase/migrations/20261113152000_oauth_client_default_deny.sql',
    'docs/security/OAUTH-RLS-P0-CUTOVER-20261113.md',
    'server/auth.mjs',
    'package-lock.json',
  ];
  const result = summarizePostMerge({
    eventSha: a, currentMainSha: a, mergedPr: 703, targetPr: 705,
    selectedHead: b, liveHead: b, files,
  });
  assert.deepEqual(result.securityEvidence.affectedPaths, files);
  assert.equal(result.licenseEvidence.rightsApproval, false);
});


// The existing post-merge and Docker native test paths verify the controlled
// handoff projection; no GitHub write, scheduler or role grant is exercised.
import { projectQueue } from './pr-queue.mjs';
const mergeRow = (number=20, patch={}) => ({
  number,repositoryId:1293009324,head:b,observedHead:b,base:a,filesComplete:true,
  files:['file-'+number],draft:false,sameRepo:true,open:true,behind:0,
  mergeable:true,mergeState:'clean',hold:null,unresolvedThreads:0,
  checksComplete:true,checkRef:b,
  checks:['Docker Security Gate','Domain Governance','CodeQL'].map((name,i)=>({
    name,id:100+i,head_sha:b,app:{id:name==='CodeQL'?57789:15368},
    status:'completed',conclusion:'success'
  })),...patch
});
const controlled = (...prs) => projectQueue({mainSha:a,endMainSha:a,complete:true,prs}).controlledAutoMerge;
test('controlled auto-merge routes one ordered SHA-bound technical candidate to D without granting rights',()=>{
  const out=controlled(mergeRow(21),mergeRow(20));
  assert.equal(out.next.number,20);
  assert.equal(out.next.expectedHeadSha,b);
  assert.equal(out.next.main,a);
  assert.equal(out.next.mergeMethod,'squash');
  assert.equal(out.maxConcurrent,1);
  assert.equal(out.recipient,'D');
  assert.equal(out.next.requiredCheckRuns.length,3);
  assert.equal(out.independentReview,'NOT_PROVEN');
  assert.equal(out.runtimeAuthority,'NOT_PROVEN');
  assert.equal(out.effectiveRuleset,'NOT_PROVEN');
  assert.equal(out.holdClearance,'NOT_PROVEN');
  assert.equal(out.nativeAutoMergeRequested,false);
  assert.equal(out.mergeAuthority,false);
  assert.equal(out.next.mergeAuthority,false);
});
test('controlled auto-merge blocks draft, fork, explicit HOLD, conflicts, unresolved review and stale base',()=>{
  for(const patch of [{draft:true},{sameRepo:false},{repositoryId:1},{hold:true},
    {hold:undefined},{mergeable:false},{mergeState:'unknown'},{unresolvedThreads:1},
    {base:c},{behind:1},{checksComplete:false}]) {
    const out=controlled(mergeRow(20,patch));
    assert.equal(out.next,null);
    assert.equal(out.candidates[0].state,'WAIT_OR_REVIEW');
  }
  assert.equal(controlled(mergeRow(20),mergeRow(21,{files:['file-20']})).next,null);
});
test('controlled auto-merge blocks missing, duplicate, foreign, pending or failed required checks',()=>{
  const good=mergeRow().checks;
  for(const checks of [good.slice(0,2),[...good,good[0]],
    good.map(x=>({...x,app:{id:1}})),good.map(x=>({...x,head_sha:c})),
    good.map(x=>({...x,id:1})),good.map(x=>({...x,id:undefined})),
    good.map(x=>({...x,status:'in_progress',conclusion:null})),
    good.map(x=>({...x,conclusion:'failure'})),
    [...good,{name:'Other security',status:'completed',conclusion:'failure'}]]) {
    assert.equal(controlled(mergeRow(20,{checks})).next,null);
  }
});
test('controlled auto-merge does not trust PR fields as review or authority and chooses the next eligible row',()=>{
  const out=controlled(mergeRow(20,{hold:true,authority:true,review:'APPROVED'}),
    mergeRow(21,{authority:true,role:'D',review:'APPROVED'}));
  assert.equal(out.next.number,21);
  assert.equal(out.independentReview,'NOT_PROVEN');
  assert.equal(out.runtimeAuthority,'NOT_PROVEN');
  assert.equal(out.mergeAuthority,false);
  assert.equal(controlled().next,null);
});

test('blocker resolution groups repeated CI issues without clearing any HOLD or changing routing',()=>{
  const badChecks=mergeRow().checks.slice(0,2);
  const out=controlled(mergeRow(21,{checks:badChecks,hold:true}),
    mergeRow(20,{checks:badChecks}),mergeRow(22));
  const plan=out.blockerResolution;
  const ci=plan.actions.find(a=>a.action==='REUSE_OR_REPAIR_NATIVE_CI');
  assert.deepEqual(ci.affected.map(p=>p.number),[20,21]);
  assert.ok(ci.affected.every(p=>p.head===b&&p.main===a));
  assert.deepEqual(ci.affected[0].reasons,['CI','REQUIRED_CHECK_IDENTITY_NOT_PROVEN']);
  assert.deepEqual(plan.actions.find(a=>a.action==='VERIFY_HOLD_SCOPE_AND_CLEARANCE')
    .affected.map(p=>p.number),[21]);
  assert.equal(out.next.number,22);
  assert.equal(plan.clearsHold,false);
  assert.equal(plan.mutates,false);
  assert.equal(plan.mergeAuthority,false);
});
test('blocker resolution preserves unknown HOLD and ignores injected clearance or authority',()=>{
  const out=controlled(mergeRow(20,{hold:undefined,authority:true,review:'APPROVED',
    blockerResolution:{clearsHold:true},clearance:{verified:true}}));
  assert.equal(out.next,null);
  assert.equal(out.blockerResolution.actions[0].action,'READ_HOLD_STATE');
  assert.ok(out.blockerResolution.pendingAdmission.every(x=>x.state==='NOT_PROVEN'));
  assert.equal(out.blockerResolution.mergeAuthority,false);
  assert.equal(controlled().blockerResolution.actions.length,0);
});
test('blocker resolution reports overlap without inferring dependency direction',()=>{
  const out=controlled(mergeRow(20),mergeRow(21,{files:['file-20']}));
  const plan=out.blockerResolution;
  assert.equal(out.next,null);
  assert.deepEqual(plan.actions.find(x=>x.action==='REVIEW_OVERLAPPING_PR_SCOPE')
    .affected.map(p=>p.number),[20,21]);
  assert.ok(plan.actions.every(x=>!Object.hasOwn(x,'mergeOrder')));
});
