// SPDX-License-Identifier: MIT
// Never publishes source observations, BYOK payloads, scores, personal identifiers or credentials.
import { createHash } from 'node:crypto';

export const FINANCE_RESEARCH_RECEIPT_SCHEMA = 'CAPITAL_AI_FINANCE_RESEARCH_RECEIPT@1';
const MAX_BYTES = 8192;
const HEX = /^[a-f0-9]{64}$/;
const MODEL = /^[a-z][a-z0-9-]{1,79}$/;
const ASSET_CLASSES = new Set(['crypto', 'equity_us', 'equity_eu', 'forex', 'commodities', 'fixed_income']);
const CONTEXT_FIELDS = new Set([
  'assetClass', 'instrumentFingerprint', 'rightsEvidenceFingerprint',
  'sourceScope', 'rightsDecision', 'evaluatedAt',
]);
const EVALUATION_FIELDS = new Set([
  'contractVersion', 'state', 'modelId', 'sourceModelVersion',
  'sourceIdentityFingerprint', 'featureFingerprint', 'effectiveWeightFingerprint',
  'research', 'researchReplayFingerprint', 'reasons', 'scoreEligible', 'rankEligible', 'decisionEligible', 'productionEligible',
]);
const digest = value => createHash('sha256').update(value).digest('hex');
const hasOnly = (input, allowed) => Object.keys(input).every(field => allowed.has(field));

export function projectFinanceResearchReceipt(evaluation, context, now = Date.now()) {
  if (!evaluation || typeof evaluation !== 'object' || Array.isArray(evaluation) ||
      !context || typeof context !== 'object' || Array.isArray(context) ||
      !hasOnly(context, CONTEXT_FIELDS) || !hasOnly(evaluation, EVALUATION_FIELDS)) {
    throw new Error('RESEARCH_RECEIPT_CONTRACT_INVALID');
  }
  if (evaluation.contractVersion !== 'CAPITAL_AI_FINANCE_MODEL_EVALUATION@1' ||
      evaluation.state !== 'RESEARCH_EVALUATED' || !evaluation.research ||
      evaluation.scoreEligible !== false || evaluation.rankEligible !== false ||
      evaluation.decisionEligible !== false || evaluation.productionEligible !== false ||
      !Array.isArray(evaluation.reasons) || evaluation.reasons.length !== 0) {
    throw new Error('RESEARCH_ONLY_RESULT_REQUIRED');
  }
  if (!ASSET_CLASSES.has(context.assetClass) ||
      !HEX.test(context.instrumentFingerprint || '') ||
      !HEX.test(context.rightsEvidenceFingerprint || '') ||
      !HEX.test(evaluation.sourceIdentityFingerprint || '') ||
      !HEX.test(evaluation.featureFingerprint || '') ||
      !HEX.test(evaluation.effectiveWeightFingerprint || '') ||
      !HEX.test(evaluation.researchReplayFingerprint || '') ||
      !MODEL.test(evaluation.modelId || '') ||
      !/^[0-9]+(?:\.[0-9]+){1,3}$/.test(evaluation.sourceModelVersion || '') ||
      !Number.isSafeInteger(context.evaluatedAt) || context.evaluatedAt <= 0 ||
      context.evaluatedAt > now) {
    throw new Error('RESEARCH_PROVENANCE_INVALID');
  }
  // Exact positive admission, not inferred from BYOK, provider connectivity, or a source PASS.
  if (context.sourceScope !== 'NON_PRIVATE_OPEN_DATA' ||
      context.rightsDecision !== 'OPEN_SOURCE_OPEN_DATA_ADMITTED') {
    throw new Error('RESEARCH_PRIVATE_OR_RIGHTS_BLOCKED');
  }
  const record = Object.freeze({
    schema: FINANCE_RESEARCH_RECEIPT_SCHEMA,
    assetClass: context.assetClass,
    instrumentFingerprint: context.instrumentFingerprint,
    modelId: evaluation.modelId,
    modelVersion: evaluation.sourceModelVersion,
    evaluatedAt: context.evaluatedAt,
    rightsEvidenceFingerprint: context.rightsEvidenceFingerprint,
    sourceIdentityFingerprint: evaluation.sourceIdentityFingerprint,
    featureFingerprint: evaluation.featureFingerprint,
    effectiveWeightFingerprint: evaluation.effectiveWeightFingerprint,
    researchReplayFingerprint: evaluation.researchReplayFingerprint,
    sourceScope: 'NON_PRIVATE_OPEN_DATA',
    state: 'RESEARCH_EVALUATED',
    scoreEligible: false,
    rankEligible: false,
    decisionEligible: false,
    productionEligible: false,
  });
  // Do not include evaluation.research: it can contain protected feature values/provenance.
  const raw = JSON.stringify(record);
  if (Buffer.byteLength(raw) > MAX_BYTES) throw new Error('RESEARCH_RECEIPT_TOO_LARGE');
  return Object.freeze({ record, eventId: digest(raw), raw });
}

// Projection is local only. An ephemeral cache is never a receipt authority.
export async function persistFinanceResearchReceipt() {
  throw new Error('RESEARCH_TRANSPORT_DISABLED');
}
