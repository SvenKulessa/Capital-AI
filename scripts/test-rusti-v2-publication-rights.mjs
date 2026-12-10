import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { assess, repository, registry } from './assert-rusti-v2-publication-rights.mjs';
const notice='Synthetic complete notice fixture only; not a legal approval.';
const inputs={'services/provider-bridge-rs/http-v2':'a'.repeat(40),'deploy/Dockerfile.rusti-v2':'b'.repeat(40),'deploy/Dockerfile.rusti-v2.dockerignore':'c'.repeat(40),noticeSha256:createHash('sha256').update(notice).digest('hex')};
const review={schema:'CAPITAL_AI_RUSTI_V2_PUBLICATION_REVIEW@1',product:'capital-ai-rusti-v2',repository,registry,status:'APPROVED',redistributionApproved:true,deployEligible:false,legalApproval:{reference:'synthetic-legal'},packageAccessApproval:{reference:'synthetic-access'},costApproval:{reference:'synthetic-cost',additionalBudgetEur:0},reviewedInputs:inputs,remainingGates:[]};
const base={review,inputs,sourceSha:'d'.repeat(40),packageInfo:{name:'capital-ai-rusti-v2',package_type:'container',visibility:'private',owner:{login:'SvenKulessa'},repository:{full_name:repository}},admissionRef:'synthetic-cost',notice};
assert.deepEqual(assess(base),[]);
for(const patch of [
  {sourceSha:'bad'}, {review:{...review,status:'REVIEW_OPEN'}}, {review:{...review,legalApproval:null}},
  {review:{...review,remainingGates:['OPEN']}}, {review:{...review,deployEligible:true}},
  {inputs:{...inputs,'services/provider-bridge-rs/http-v2':'e'.repeat(40)}}, {notice:'changed'},
  {packageInfo:{...base.packageInfo,visibility:'public'}}, {packageInfo:{...base.packageInfo,repository:null}},
  {packageInfo:{...base.packageInfo,name:'capital-ai'}}, {admissionRef:'wrong-ref'}, {review:{...review,costApproval:{reference:'synthetic-cost',additionalBudgetEur:1}}}
]) assert.ok(assess({...base,...patch}).length>0);
console.log('RUSTI_PUBLICATION_RIGHTS_SYNTHETIC_13_CASES_PASS');
