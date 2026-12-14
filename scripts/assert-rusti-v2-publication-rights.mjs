import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA = /^[a-f0-9]{40}$/;
const DIGEST = /^[a-f0-9]{64}$/;
export const repository = 'SvenKulessa/Capital-AI';
export const registry = 'ghcr.io/svenkulessa/capital-ai-rusti-v2';
const crate = 'services/provider-bridge-rs/http-v2';
const inputPaths = [crate, 'deploy/Dockerfile.rusti-v2', 'deploy/Dockerfile.rusti-v2.dockerignore'];
const ref = value => typeof value === 'string' && value.trim().length >= 8 && value.length <= 512;

// Evidence contract only; never grant a legal or budget approval.
export function assess({review, inputs, sourceSha, packageInfo, admissionRef, notice}) {
  const blockers = [];
  if (!SHA.test(sourceSha || '')) blockers.push('SOURCE_SHA_INVALID');
  if (review?.schema !== 'CAPITAL_AI_RUSTI_V2_PUBLICATION_REVIEW@1' || review?.repository !== repository ||
      review?.product !== 'capital-ai-rusti-v2' || review?.registry !== registry ||
      review?.status !== 'APPROVED' || review?.redistributionApproved !== true || review?.deployEligible !== false)
    blockers.push('RUSTI_RIGHTS_REVIEW_OPEN');
  if (!ref(review?.legalApproval?.reference) || !Array.isArray(review?.remainingGates) || review.remainingGates.length)
    blockers.push('LICENSE_OR_REMAINING_GATES_OPEN');
  if (!inputs || !inputPaths.every(p => SHA.test(inputs[p] || '') && inputs[p] === review?.reviewedInputs?.[p]) ||
      Object.keys(review?.reviewedInputs || {}).length !== inputPaths.length + 1 ||
      !DIGEST.test(inputs.noticeSha256 || '') || inputs.noticeSha256 !== review?.reviewedInputs?.noticeSha256 ||
      typeof notice !== 'string' || !notice.trim() || notice.includes('REVIEW_OPEN') ||
      createHash('sha256').update(notice || '').digest('hex') !== inputs.noticeSha256)
    blockers.push('REVIEWED_INPUT_OR_NOTICE_MISMATCH');
  if (!ref(review?.packageAccessApproval?.reference) || packageInfo?.name !== 'capital-ai-rusti-v2' ||
      packageInfo?.package_type !== 'container' || packageInfo?.visibility !== 'private' ||
      packageInfo?.owner?.login?.toLowerCase() !== 'svenkulessa' ||
      packageInfo?.repository?.full_name?.toLowerCase() !== repository.toLowerCase())
    blockers.push('EXISTING_PRIVATE_PACKAGE_ACCESS_NOT_PROVEN');
  if (!ref(admissionRef) || admissionRef !== review?.costApproval?.reference ||
      review?.costApproval?.additionalBudgetEur !== 0)
    blockers.push('OWNER_ZERO_COST_ADMISSION_NOT_PROVEN');
  return blockers;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [reviewPath, sourceSha, packagePath, admissionRef] = process.argv.slice(2);
  if (!reviewPath || !packagePath || !SHA.test(sourceSha || '')) throw new Error('RUSTI_RELEASE_INPUT_INVALID');
  const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
  if (git('rev-parse','HEAD') !== sourceSha || git('status','--porcelain','--untracked-files=no'))
    throw new Error('RUSTI_SOURCE_CHECKOUT_NOT_CLEAN');
  const inputs = Object.fromEntries(inputPaths.map(p => [p,git('rev-parse',sourceSha+':'+p)]));
  const notice = readFileSync(crate+'/THIRD_PARTY_NOTICES.txt','utf8');
  inputs.noticeSha256 = createHash('sha256').update(notice).digest('hex');
  const blockers = assess({review:JSON.parse(readFileSync(reviewPath,'utf8')), inputs, sourceSha,
    packageInfo:JSON.parse(readFileSync(packagePath,'utf8')), admissionRef, notice});
  if (blockers.length) throw new Error(blockers.join(','));
  console.log('RUSTI_V2_PUBLICATION_EVIDENCE_CONTRACT_MATCHED');
}
