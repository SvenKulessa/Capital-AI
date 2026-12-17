import { parseHandoff } from './handoff.mjs';
import { lifecycleLearningNextStep } from '../../shared/business-process-learning.mjs';

// Companion to the existing hash-bound readback. The receipt is neither copied nor changed.
export function suggestHandoffLearning(raw, phase, skill) {
  const checked = parseHandoff(raw);
  return { importSha256: checked.importSha256, evidenceStatus: checked.sourceAuthentication,
    commercialEligible: false, authorityGranted: false, lesson: lifecycleLearningNextStep(phase, skill) };
}
