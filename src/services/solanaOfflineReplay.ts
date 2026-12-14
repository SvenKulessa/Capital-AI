import { SolanaOfflineReplaySchema, type SolanaOfflineReplay } from '../contracts/solanaOfflineReplay';
import { MarketDataRightsEvidenceSchema, evaluateMarketDataRights } from '../contracts/marketDataRightsEligibility';
import { computeSolanaRiskResearch } from './solanaRiskResearch';
import type { SolanaRiskResearchResult } from '../contracts/solanaRiskResearch';

export type SolanaOfflineReplayOutcome = Readonly<{
  state: 'BLOCKED' | 'REPLAYED';
  reasonCodes: readonly string[];
  results: readonly SolanaRiskResearchResult[];
  scoreEligible: false;
  rankEligible: false;
  alertEligible: false;
  decisionEligible: false;
  productionEligible: false;
}>;

/**
 * Deterministic, network-free fixture adapter.
 * A rights decision over supplied evidence is NOT provider onboarding or live access approval.
 * Any invalid sequence/time/rights/scope blocks the WHOLE batch (no partial results).
 */
export function replaySolanaOffline(input: SolanaOfflineReplay): SolanaOfflineReplayOutcome {
  const block = (reasons: string[]): SolanaOfflineReplayOutcome => ({
    state: 'BLOCKED', reasonCodes: reasons, results: [],
    scoreEligible: false, rankEligible: false, alertEligible: false,
    decisionEligible: false, productionEligible: false,
  });
  const parsed = SolanaOfflineReplaySchema.safeParse(input);
  if (!parsed.success) return block(['OFFLINE_REPLAY_SCHEMA_INVALID']);
  const data = parsed.data;
  const reasons: string[] = [];
  if (!data.rights) reasons.push('PROVIDER_RIGHTS_MISSING');
  else {
    const rights = MarketDataRightsEvidenceSchema.parse(data.rights);
    if (rights.providerId !== data.providerId) reasons.push('PROVIDER_ID_MISMATCH');
    if (!rights.feedsSymbolsAndVenues?.includes(data.feedScope)) reasons.push('FEED_SCOPE_UNVERIFIED');
    const decision = evaluateMarketDataRights(rights, [
      'internal_analysis', 'derived_scoring_research',
    ], new Date(data.replayAt));
    if (!decision.eligible) reasons.push('PROVIDER_RIGHTS_NOT_ELIGIBLE', ...decision.reasons);
    // Obligations cannot be silently fulfilled by fixture code.
    if (decision.obligations.length) reasons.push('RIGHTS_OBLIGATIONS_UNFULFILLED');
  }
  let previousSequence = -1;
  let previousSlot = -1;
  let previousObservedAt = -1;
  let previousReceivedAt = -1;
  const firstMint = data.records[0].input.tokenMint;
  for (const record of data.records) {
    if (record.sequence !== previousSequence + 1 && previousSequence !== -1)
      reasons.push('SEQUENCE_GAP_OR_REORDER');
    if (record.slot <= previousSlot) reasons.push('SLOT_NOT_MONOTONIC');
    if (record.observedAt < previousObservedAt || record.receivedAt < previousReceivedAt)
      reasons.push('REPLAY_TIME_NOT_MONOTONIC');
    if (record.observedAt > record.receivedAt || record.receivedAt > data.replayAt)
      reasons.push('FUTURE_OR_INVALID_CAPTURE_TIME');
    if (record.input.observedAt !== record.observedAt ||
        record.input.evaluatedAt !== data.replayAt)
      reasons.push('RESEARCH_TIME_MISMATCH');
    if (record.input.tokenMint !== firstMint) reasons.push('MIXED_ASSET_REPLAY');
    if (data.replayAt - record.receivedAt > 60_000)
      reasons.push('STALE_REPLAY_RECORD');
    previousSequence = record.sequence;
    previousSlot = record.slot;
    previousObservedAt = record.observedAt;
    previousReceivedAt = record.receivedAt;
  }
  if (reasons.length) return block([...new Set(reasons)]);
  return {
    state: 'REPLAYED', reasonCodes: [],
    results: data.records.map(record => computeSolanaRiskResearch(record.input)),
    scoreEligible: false, rankEligible: false, alertEligible: false,
    decisionEligible: false, productionEligible: false,
  };
}
