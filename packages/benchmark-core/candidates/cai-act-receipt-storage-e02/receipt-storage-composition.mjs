// Inactive composition, explicit import only. This module grants no authority.
import { createReceiptStorageCandidate } from './packages/benchmark-core/cai-act-receipt-storage.mjs';
import { validateReceipt } from '../../cai-act-receipt-intelligence.mjs';
import { payloadDigest } from '../../../../scripts/analytics/workstream-e/handoff.mjs';
import { createSeparatedRunners } from './transaction-runner-v2.mjs';
export function createBoundReceiptStorageCandidate({writerPool,readerPool,poolOptions,authorizeInTransaction,verifyOriginalEvidence,...config}={}) {
  if(config.enabled!==true)return createReceiptStorageCandidate();
  const {writeTransaction,readTransaction}=createSeparatedRunners(writerPool,readerPool,poolOptions);
  // Callers cannot override original validator, digest or transaction runners.
  return createReceiptStorageCandidate({...config,writeTransaction,readTransaction,authorizeInTransaction,verifyOriginalEvidence,validateReceipt,payloadDigest});
}
export {validateReceipt,payloadDigest};
