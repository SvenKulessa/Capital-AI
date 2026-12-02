# Solana offline replay adapter — 2026-12-02

## Governance
- Base: `a2ce36c61cd3deb4fefdc6de65d7c70cae7d31c2`
- Contract: `SOLO_MAINTAINER_FLOW@2` and canonical `ScoringEngineService`
- Work package: `SOLANA_OFFLINE_REPLAY@1`, research only
- Dependencies: existing Zod validation, MarketDataRightsEligibility, SolanaRiskResearch
- No additional libraries, services, configuration, paid providers, RPC endpoints, keys, persistence, runtime registration or network I/O

## Boundaries
- Every input must be `OFFLINE_SYNTHETIC`; every nested research record must declare `synthetic: true`
- All source provenance, provider credentials and rights evidence are supplied offline; a fixture claiming an allowed use case is NOT verified provider permission
- Reuse `evaluateMarketDataRights` with `internal_analysis` and `derived_scoring_research`, plus exact provider ID and exact feed-scope matching
- Fail closed on absent, expired, future, unknown, prohibited or obligation-encumbered rights
- Replay accepts ordered sequences and strictly increasing Solana slot numbers; consistent point-in-time observed/received/replay timestamps
- One token per batch, maximum 128 records, no partial result if any record fails; stale data rejected
- Outputs are research-only and `scoreEligible`, `rankEligible`, `alertEligible`, `decisionEligible`, `productionEligible` always false
- No access to Solana mainnet or third-party RPC occurs. This is a read-only **offline replay adapter**, not a production RPC client or an assertion of chain truth

## Negative-case test matrix
1. Missing, mismatched and out-of-scope provider rights
2. Denied, unverified, expired, future-reviewed and unfulfilled-obligation rights
3. Replay sequence gaps/reordering, repeated slots, timestamp inversions, future receipts, stale messages
4. Mixed token identity, incorrect evaluation time
5. Live mode, unexpected endpoint fields, empty batch, non-synthetic inputs and nonfinite numbers

## Acceptance and rollback
- Node test: `node --import tsx --test src/contracts/__tests__/solanaOfflineReplay.test.ts`
- Existing `npm test`, TypeScript lint and GitHub Docker Security Gate + Domain Governance
- Record actual workflow run IDs and outcomes separately; do not infer PASS from source or PR creation
- Rollback by reverting the feature PR; no migration or runtime changes
- Production provider admission and any commercial use remain NOT_PROVEN
