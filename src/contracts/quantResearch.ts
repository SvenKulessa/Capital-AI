import { z } from 'zod';
import { MarketDataRightsEvidenceSchema } from './marketDataRightsEligibility';

/** Deterministic offline research; no provider calls, trading or production eligibility. */
export const QuantResearchRequestSchema = z.strictObject({
  schemaVersion: z.literal('CAPITAL_AI_QUANT_RESEARCH@1'),
  mode: z.literal('OFFLINE_SYNTHETIC'),
  model: z.literal('block_bootstrap_v1'),
  prng: z.literal('xorshift32_v1'),
  seed: z.number().int().min(1).max(0xffffffff),
  dataset: z.strictObject({
    id: z.string().min(1).max(128),
    assetId: z.string().min(1).max(128),
    providerId: z.string().min(1).max(128),
    feedScope: z.string().min(1).max(256),
    vintageId: z.string().min(1).max(128),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    observedAt: z.string().datetime(),
    availableAt: z.string().datetime(),
    retrievedAt: z.string().datetime(),
    decisionAt: z.string().datetime(),
    evaluatedAt: z.string().datetime(),
    synthetic: z.literal(true),
    returns: z.array(z.number().finite().min(-1).max(10)).min(2).max(4096),
  }),
  rights: MarketDataRightsEvidenceSchema.nullable(),
  config: z.strictObject({
    simulations: z.number().int().min(100).max(10000),
    horizonSteps: z.number().int().min(1).max(365),
    blockSize: z.number().int().min(1).max(30),
    confidenceLevels: z.array(z.number().finite().gt(0).lt(1)).min(1).max(5),
  }),
}).superRefine((request, ctx) => {
  if (request.config.blockSize > request.dataset.returns.length)
    ctx.addIssue({code:'custom',message:'BLOCK_EXCEEDS_DATASET'});
  if (new Set(request.config.confidenceLevels).size !== request.config.confidenceLevels.length)
    ctx.addIssue({code:'custom',message:'DUPLICATE_CONFIDENCE_LEVEL'});
});
export type QuantResearchRequest = z.infer<typeof QuantResearchRequestSchema>;

export const QuantResearchResultSchema = z.strictObject({
  schemaVersion: z.literal('CAPITAL_AI_QUANT_RESULT@1'),
  state: z.enum(['BLOCKED', 'RESEARCH_ONLY']),
  reasonCodes: z.array(z.string()),
  inputSha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  datasetSha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  resultSha256: z.string().regex(/^[0-9a-f]{64}$/).nullable(),
  terminalReturnQuantiles: z.array(z.strictObject({level:z.number().finite(),value:z.number().finite()})).nullable(),
  maximumDrawdownQuantiles: z.array(z.strictObject({level:z.number().finite(),value:z.number().finite()})).nullable(),
  modelVersion: z.literal('block_bootstrap_v1'),
  scoreEligible: z.literal(false),
  rankEligible: z.literal(false),
  alertEligible: z.literal(false),
  decisionEligible: z.literal(false),
  productionEligible: z.literal(false),
  synthetic: z.literal(true),
});
export type QuantResearchResult = z.infer<typeof QuantResearchResultSchema>;
