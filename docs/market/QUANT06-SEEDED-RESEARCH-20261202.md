# QUANT06 — Seeded Quant Research Slice (A–C)

- Base main: `40357b4033f25c93a07d5bbaf728f0d2a3f69958`
- Contract: `CAPITAL_AI_QUANT_RESEARCH@1`; result: `CAPITAL_AI_QUANT_RESULT@1`
- Algorithm: `block_bootstrap_v1`; PRNG: `xorshift32_v1`; canonical sample: seed 42
- Modes: `OFFLINE_SYNTHETIC` only. No live market adapter, RPC, broker, persistence, provider change, new external services, client secrets or runtime deployment.
- Existing canonical scoring authority: `ScoringEngineService.inspectQuantResearch()`; no second scorer.
- Existing rights policy: `evaluateMarketDataRights` requires `internal_analysis` and `derived_scoring_research`, matching provider ID, feed and no unfulfilled obligations. Fixture rights are not verified real provider permission.
- Existing Finance PIT authority is commodity-specific: `FinancePointInTimeAdmission.ts` remains unchanged and is not improperly used for Solana/other assets. New synthetic dataset boundary checks `observedAt <= availableAt <= decisionAt <= evaluatedAt`, `retrievedAt <= evaluatedAt`.
- Dataset digest: SHA256 of UTF-8 `JSON.stringify(returns)` in declared order; input receipt: SHA256 of UTF-8 `JSON.stringify(parsedRequest)`. All keys are validated by a strict Zod schema. Result receipt: SHA256 of version + input hash + quantiles.
- Numerical definitions: unsigned 32-bit xorshift, modulo index into [0,n-blockSize] inclusive (possible sampling bias explicitly acknowledged), non-circular contiguous blocks; Type-7 linear interpolation; arithmetic in IEEE 754 binary64; cumulative wealth starts at one, running peak starts at one, drawdown = max(1 - wealth / peak).
- Safety bounds: <=4096 observations, <=10000 simulations, <=365 steps, <=250000 total simulated steps. Numeric overflow blocks entire output. No partial sample output.
- Every output carries `scoreEligible=false`, `rankEligible=false`, `alertEligible=false`, `decisionEligible=false`, `productionEligible=false`.
- No probabilistic confidence claim about actual risk or production predictions; quantiles are synthetic scenario summaries.

## Test matrix and evidence separation

T01–T18: in `src/contracts/__tests__/quantResearch.test.ts`; existing Solana risk and offline replay reused for T15–T18.

Rust reference crate: `services/quant-research-rs`, no dependencies, no transport, no compilation into the productive provider bridge. `cargo test --locked --offline` runs in the existing TRUST npm Capsule; independent TS comparisons use matching PRNG sequence, block-index list, quantile interpolation, terminal-return and maximum-drawdown fixtures.

Not yet verified until CI results have been read: TS/Rust execution, full regression suite, Docker Security Gate and Domain Governance. Do not equate TypeScript success with Rust parity. Do not infer production/runtime readiness.

## Rollback and controls

Rollback is a single PR revert; source authority manifest scorer blob SHA must be restored in the same revert.
Budget: additional 0 EUR; MERGE=HOLD, DEPLOY=HOLD, PROVIDER_ACTIVATION=HOLD, PUBLIC_SCORING=HOLD.

## Q5/Q6 — existing offline orchestration and Learning review

- MARKET domain profile metadata now describes the actual quant contract and algorithms. Its existing profile/bundle SHA is already bound into the owner-local checkpoint identity. MARKET RAG may retrieve this fixed repo-owned profile, already copied into the existing worker image; no new source mount, scheduler, task schema or graph. The reference-only handoff excludes query/excerpts and grants no authority.
- Quant metadata readback/reopen and stale-profile rejection are covered by the existing offline worker checkpoint test. This is source research, not a Python-to-TypeScript execution bridge; no numeric compute receipt is persisted by the worker.
- `projectQuantLearningReview()` invokes the canonical scorer on the fixed owned golden fixture (seed 42) and exposes only hashes and synthetic quantiles for internal review. No caller-supplied data, private provider payload, endpoint, or Learning publication. The existing T01–T18 fixture is reused, not duplicated.
- Existing lifecycle `CAPITAL_AI_IDEA_TO_REVENUE_LIFECYCLE@1` P5 (Verification & UAT): review candidate only. No customer validation, commercial rights, pricing, checkout, publication, paid sales or actual return claims. P6 remains blocked until independently evidenced and authorized. No change to public SEO/Vocabulary content, entitlements or product priority.
- New CI evidence at the new head is required for these changed paths. Preserve existing HOLDs and zero additional budget.
