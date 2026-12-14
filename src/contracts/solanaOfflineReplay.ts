import { z } from 'zod';
import { MarketDataRightsEvidenceSchema } from './marketDataRightsEligibility';
import { SolanaRiskResearchInputSchema } from './solanaRiskResearch';

/** Offline fixture ingestion only: no URL, RPC method, credential, or provider activation. */
export const SolanaOfflineReplaySchema = z.object({
  schemaVersion: z.literal('CAPITAL_AI_SOLANA_OFFLINE_REPLAY@1'),
  mode: z.literal('OFFLINE_SYNTHETIC'),
  providerId: z.string().min(1).max(128),
  dataset: z.string().min(1).max(128),
  feedScope: z.string().min(1).max(256),
  rights: MarketDataRightsEvidenceSchema.nullable(),
  replayAt: z.number().int().positive(),
  records: z.array(z.object({
    sequence: z.number().int().nonnegative(),
    slot: z.number().int().nonnegative(),
    observedAt: z.number().int().nonnegative(),
    receivedAt: z.number().int().nonnegative(),
    input: SolanaRiskResearchInputSchema,
  }).strict()).min(1).max(128),
}).strict();
export type SolanaOfflineReplay = z.infer<typeof SolanaOfflineReplaySchema>;
