# CAPITAL-AI — CAI_ACT_RECEIPT_STORAGE_E02

Status: LOCAL_CANDIDATE / PARTIAL. Baseline: `bfe3459553ea272ee3f97d4e43765e0cab5c5db5` (PR #1298). No repository write, migration execution, provider activation, permission change, merge, or deployment. All examples and tests use synthetic data.

## Contents

- `packages/benchmark-core/cai-act-receipt-storage.mjs`: parameterized PostgreSQL adapter candidate, default disabled. It exposes the receipt-specific `claimRequest` and `authorize` callback shapes expected by the existing private host adapter. It also provides a transaction runner for an existing compatible pool. No dependency installation.
- `packages/benchmark-core/cai-act-receipt-storage.test.mjs`: executable Node contract tests ST-T01–ST-T12 and two additional fail-closed tests. The SQL test double serializes requests, not actual database connections. The domain validator and original evidence reader are fixtures.
- `migration-draft/cai_act_receipt_storage.sql`: reviewable DDL draft; not yet a Supabase CLI-generated migration. It creates two private, RLS-enabled, forced-RLS tables with unique keys and no runtime grants. It is intentionally not an active migration.
- `test-results.txt`, `EVIDENCE.yml`, `SHA256SUMS`: local test log, status, file hashes.

## Local reproduction

From the extracted directory, using the existing Node.js installation:

```sh
sha256sum -c SHA256SUMS
node --check packages/benchmark-core/cai-act-receipt-storage.mjs
node --test packages/benchmark-core/cai-act-receipt-storage.test.mjs
```

No network, database access or credentials are required by these tests. No production data was queried or persisted by the candidate.

## Contract and scope

Reuse `validateReceipt` from `packages/benchmark-core/cai-act-receipt-intelligence.mjs` and `payloadDigest` from `scripts/analytics/workstream-e/handoff.mjs` at the actual integration boundary. The candidate requires these functions as explicit dependencies, rather than replacing their domain logic. The local fixtures are NOT replacements for the original implementations. `receipt_json` contains the exact canonical JSON bytes used for SHA-256 verification; SQL also constrains the binding fields and digest. Application validation is still required for the full minimized schema. All writes use parameterized SQL with conflict rejection/deduplication; no UPDATE or DELETE in the adapter.

A provider composition may use the following shape, initially **disabled**. The placeholders below are deliberately not implemented authority providers:

```js
const receipts = createReceiptStorageCandidate({
  enabled: false,
  tenantSha256, sourceSha, storageId,
  writeTransaction: createPgTransactionRunner(existingScopedWritePool),
  readTransaction: createPgTransactionRunner(existingIndependentReadPool),
  authorizeInTransaction: lockAndVerifyExistingAuthoritativeHostState,
  verifyOriginalEvidence: authorizedOriginalEvidenceReader,
  validateReceipt, payloadDigest
});
```

The existing host must explicitly route only the three receipt tools to these callbacks, preserving its other tool lanes and its default-off controls. No runtime composition is present in this bundle. The existing private host adapter handles DENIED before dispatch and HOLD after uncertain dispatch. Do not retry a write with an uncertain COMMIT; reconcile via a fresh independently authorized read request. The candidate checks expiry against both host and database clocks and rechecks authorization before returning from the transaction. The authoritative revocation/generation lock MUST be implemented using the actual existing trust store and held through COMMIT. A boolean callback, distinct JS functions, or an evidence-shaped response is not a proof of provider independence. An evidence provider capable of returning correctly shaped forged bindings remains an unresolved trust boundary.

## Migration preparation (isolated local DB only)

The local environment lacked PostgreSQL binaries and Supabase CLI. No SQL statements from the DDL draft were executed anywhere. When a verified local Supabase CLI and isolated database are available, first inspect `supabase migration new --help` and `supabase test db --help`; generate the proper migration filename via `supabase migration new cai_act_receipt_storage`. Review the draft, adapt it to the native migration transaction conventions, and copy it only into the local migration. Update the static test path to reference the resulting actual migration. Run native PostgreSQL tests with two connections, check lock/expiry behavior, RLS and inherited grants, and run DB advisors. Do not link or apply to production. Do not add a new public RPC, SECURITY DEFINER function or production grants to solve a local test failure.

## Pre-activation blockers

1. Current writer slot assignment and actual connector authority; check all open PR scopes and current Main again before repository mutation. The previous PR's writer allocation is not reused implicitly.
2. Local PostgreSQL/CLI migration execution, real parallel transactions, rollback, and SQL authorization tests. Native EDDY validator and host-adapter integration tests must also pass.
3. Independently authenticated tenant/role mapping, original GitHub/CI/economic evidence reader, and transaction-held authoritative generation/revocation lock. A raw echo is rejected, a well-shaped false binding cannot be identified without a trustworthy original-source verifier.
4. Independent committed readback with verified separate provider credentials/roles; minimal effective grants and RLS policies including tenant binding. The draft intentionally grants none, including to service_role. Do not grant broad service-role table access as a shortcut.
5. Retention and deletion contract (request markers must outlive valid proofs; receipt retention and data minimization must follow policy), storage quota/cost review, backup/recovery evidence and explicit production migration/activation authorization. No new scheduler is proposed.

Repository rollback before activation: discard the isolated branch or revert its candidate files. Do not delete production tables or data as a rollback strategy.
