import assert from 'node:assert/strict';
import test from 'node:test';
import { ScoringEngineService } from '../../services/scoringEngine';
import type { SolanaOfflineReplay } from '../solanaOfflineReplay';

const yes = { allowed: true, evidenceReference: 'fixture://rights', obligations: [] as string[] };
const no = { allowed: null, evidenceReference: null, obligations: [] as string[] };
const fixture = (): SolanaOfflineReplay => {
  const replayAt = Date.parse('2026-12-01T10:00:00.000Z');
  const input = {
    schemaVersion: 'CAPITAL_AI_SOLANA_RISK_RESEARCH@1' as const,
    synthetic: true as const, tokenMint: 'synthetic-only-mint',
    observedAt: replayAt - 1000, evaluatedAt: replayAt,
    totalSupply: 1_000_000, creatorFirstSlotPurchased: 100_000,
    creatorRemainingTokens: 100_000, creatorHistoricalLaunches: 2,
    creatorHistoricalIncidents: 0, mintAuthorityRevoked: true,
    freezeAuthorityRevoked: true, holderGroupTokens: 100,
    poolTokenReserve: 10_000, evidenceReferences: ['fixture://event/1'],
  };
  return {
    schemaVersion: 'CAPITAL_AI_SOLANA_OFFLINE_REPLAY@1',
    mode: 'OFFLINE_SYNTHETIC', providerId: 'offline-fixture', dataset: 'offline',
    feedScope: 'offline:synthetic-only-mint:SOLANA', replayAt,
    rights: {
      providerId: 'offline-fixture',
      applicableEntityAndRegion: 'Synthetic unit test / no actual provider',
      subscriptionTierAndAddOns: 'Synthetic fixture only',
      feedsSymbolsAndVenues: ['offline:synthetic-only-mint:SOLANA'],
      contractOrPermissionReference: 'fixture://rights',
      reviewedAt: '2026-11-30T00:00:00.000Z',
      validUntil: '2026-12-31T00:00:00.000Z',
      permissions: {
        internal_analysis: yes, scientific_research_tdm: no,
        public_display: no, api_redistribution: no,
        derived_scoring_research: yes, cache_retention: no,
        export_resale: no,
      }, scientificResearchTdm: null,
    },
    records: [
      { sequence: 0, slot: 1, observedAt: replayAt - 1000,
        receivedAt: replayAt - 900, input },
      { sequence: 1, slot: 2, observedAt: replayAt - 500,
        receivedAt: replayAt - 400,
        input: { ...input, observedAt: replayAt - 500, creatorFirstSlotPurchased: 400_000,
          evidenceReferences: ['fixture://event/2'] },
      },
    ],
  };
};
const replay = (payload: SolanaOfflineReplay) =>
  ScoringEngineService.inspectSolanaOfflineReplay(payload);

test('two synthetic events replay deterministically and cannot become public/live scores', () => {
  const data = fixture();
  const a = replay(data);
  const b = replay(data);
  assert.deepEqual(a, b);
  assert.equal(a.state, 'REPLAYED');
  assert.equal(a.results.length, 2);
  assert.equal(a.results[1].developerRiskFlag, true);
  assert.equal(a.results[0].developerRiskFlag, false);
  for (const result of a.results) {
    for (const key of ['scoreEligible', 'rankEligible', 'alertEligible',
      'decisionEligible', 'productionEligible'] as const) assert.equal(result[key], false);
    assert.equal(result.synthetic, true);
  }
  assert.equal(a.productionEligible, false);
});

test('missing rights and mismatched provider/feed scope fail closed', () => {
  for (const variant of [
    { ...fixture(), rights: null },
    { ...fixture(), providerId: 'different-provider' },
    { ...fixture(), feedScope: 'wrong:token:SOLANA' },
  ]) {
    const result = replay(variant);
    assert.equal(result.state, 'BLOCKED');
    assert.deepEqual(result.results, []);
  }
});

test('denied, unverified, expired, future and obligated rights fail closed', () => {
  const variants = [
    { permissions: { derived_scoring_research: { ...no } } },
    { permissions: { internal_analysis: { allowed: false, evidenceReference: 'fixture://deny', obligations: [] } } },
    { validUntil: '2026-12-01T10:00:00.000Z' },
    { reviewedAt: '2026-12-02T00:00:00.000Z' },
    { permissions: { internal_analysis: { ...yes, obligations: ['ATTRIBUTION'] } } },
  ];
  for (const variant of variants) {
    const data = fixture(), rights = data.rights!;
    const changed = { ...rights, ...variant,
      permissions: { ...rights.permissions, ...variant.permissions } };
    const result = replay({ ...data, rights: changed });
    assert.equal(result.state, 'BLOCKED', JSON.stringify(variant));
    assert.deepEqual(result.results, []);
  }
});

test('sequence, slots, timestamps, stale data and mixed assets block entire replay', () => {
  const mutate = [
    (x: SolanaOfflineReplay) => { x.records[1].sequence = 3; },
    (x: SolanaOfflineReplay) => { x.records[1].slot = 1; },
    (x: SolanaOfflineReplay) => { x.records[1].observedAt = x.records[0].observedAt - 1; },
    (x: SolanaOfflineReplay) => { x.records[1].receivedAt = x.replayAt + 1; },
    (x: SolanaOfflineReplay) => { x.records[0].input.evaluatedAt = x.replayAt - 1; },
    (x: SolanaOfflineReplay) => { x.records[1].input.tokenMint = 'different-mint'; },
    (x: SolanaOfflineReplay) => { x.records[0].receivedAt = x.replayAt - 61_000; },
  ];
  for (const modify of mutate) {
    const data = fixture(); modify(data);
    const result = replay(data);
    assert.equal(result.state, 'BLOCKED');
    assert.deepEqual(result.results, []);
  }
});

test('live mode, non-synthetic record, malformed quantities and injected endpoint are rejected', () => {
  const variants: unknown[] = [
    { ...fixture(), mode: 'LIVE_RPC' },
    { ...fixture(), endpointUrl: 'https://unauthorized.example' },
    { ...fixture(), records: [] },
    { ...fixture(), records: [{...fixture().records[0], input: {
      ...fixture().records[0].input, synthetic: false,
    }}]},
    { ...fixture(), records: [{...fixture().records[0], input: {
      ...fixture().records[0].input, poolTokenReserve: Number.POSITIVE_INFINITY,
    }}]},
  ];
  for (const item of variants) {
    const result = replay(item as SolanaOfflineReplay);
    assert.equal(result.state, 'BLOCKED');
    assert.deepEqual(result.results, []);
  }
});
