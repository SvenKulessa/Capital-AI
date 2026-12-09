import { evaluateLifecycle } from './adaptive-product-lifecycle.mjs';
import { lifecycleLearningNextStep } from '../../shared/business-process-learning.mjs';

// Opt-in companion. The legacy lifecycle receipt and its HOLD are untouched.
export function evaluateLifecycleLearning(input, phase, skill) {
  return { receipt: evaluateLifecycle(input), lesson: lifecycleLearningNextStep(phase, skill), authorityGranted: false };
}
