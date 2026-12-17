# Learning entitlement revocation candidate
Status: CANDIDATE / production HOLD. No migration, environment flag, webhook subscription or provider mutation authorized.
The candidate lives outside supabase/migrations intentionally. Existing grant signature stays compatible. The service-role RPCs serialize with one transaction advisory lock; unique checkout and intent identities and permanent tombstones prevent replay, including revoke-before-grant. Existing access projection, quiz state and independent owner/trial rights are preserved. Full refunds and signed dispute-created events are terminal; partial refunds block new grants under #1047 but do not revoke existing rights pending owner policy. No automatic dispute reinstatement.
Before rollout: run existing isolated PGlite test and concurrent two-connection PostgreSQL tests; verify existing historical payment IDs and reconcile any missing IDs and old provider events. Candidate backfill only covers currently recorded purchases, not lost historical secondary purchases. Check service-only ACLs, restore rehearsal and actual provider TEST events. Keep flag off until approved migration and provider subscription verified. Pause grant traffic during deployment transition or otherwise prove compatibility and replay. No claim of atomicity across Stripe and PostgreSQL; only database transactions are serialized.
Rollback before activation: revert branch. After activation: disable new admissions only with owner incident procedure; preserve ledger/tombstones and never restore revoked access by simply dropping them. Recovery must retain revocation evidence. Signed runtime and commercial activation independent.
Test: CAPITAL_AI_PGLITE_MODULE=/absolute/path/to/existing/pglite/dist/index.js node scripts/test-learning-access-postgres.mjs. No production DB.

## Historical reconciliation acceptance (candidate, read-only)

Reuse PG17 workflow 46677764734 / job 142750285005 at PR head
`c9e665aec17b941b6aa22bf246ae644fdce7a4e2` for isolated grant/revoke and
concurrency evidence. The following inventory is a separate read-only
preflight for the legacy table, not a reconstruction of payment history.
Execute only through an existing authorized readback identity with SELECT
access, in the intended environment; never grant new access or export row IDs.

```sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '15s';
WITH recorded AS (
  SELECT stripe_checkout_session_id AS session_id,
         stripe_payment_intent_id AS intent_id
  FROM private.vocabulary_access
  WHERE entitled_at IS NOT NULL
), duplicate_intents AS (
  SELECT intent_id FROM recorded
  WHERE intent_id IS NOT NULL AND trim(intent_id) <> ''
  GROUP BY intent_id HAVING count(*) > 1
), duplicate_sessions AS (
  SELECT session_id FROM recorded
  WHERE session_id IS NOT NULL AND trim(session_id) <> ''
  GROUP BY session_id HAVING count(*) > 1
)
SELECT count(*) AS recorded_entitlements,
       count(*) FILTER (WHERE session_id IS NULL OR trim(session_id) = '') AS missing_session,
       count(*) FILTER (WHERE intent_id IS NULL OR trim(intent_id) = '') AS missing_intent,
       count(*) FILTER (WHERE session_id IN (SELECT session_id FROM duplicate_sessions)) AS conflicting_session_rows,
       count(*) FILTER (WHERE intent_id IN (SELECT intent_id FROM duplicate_intents)) AS conflicting_intent_rows,
       count(*) FILTER (WHERE session_id IS NOT NULL AND trim(session_id) <> '' AND session_id !~ '^cs_[A-Za-z0-9_]{1,250}$') AS invalid_session,
       count(*) FILTER (WHERE intent_id IS NOT NULL AND trim(intent_id) <> '' AND intent_id !~ '^pi_[A-Za-z0-9_]{1,250}$') AS invalid_intent
FROM recorded;
ROLLBACK;
```

A zero anomaly count is not payment-history completeness. Reconcile against
all verified historical Checkout sessions for the explicit Learning catalog
and account/mode, including pagination, PaymentIntent/charge identity,
refunds and disputes, and the existing user binding. Use a fixed cutoff and
reconcile changes since the cutoff before activation. Do not equate emails,
amounts alone, test-mode purchases or analytics events with payment identity.
Unknown ownership, incomplete pages, missing or conflicting identities,
unsupported legacy SKUs, and ambiguous provider results remain NOT_PROVEN.
Retain only aggregate counts, scope, timestamp and protected evidence refs in
chat; do not emit customer or payment identifiers. Do not grant/revoke from
this inventory or replay historical events automatically.

For recovery reuse the existing isolated PG17 backup-reader contract
(run 46110816443 / job 140873735835) as a fixture baseline only. A dedicated
Learning fixture must show the restored ledger, terminal tombstones,
independent purchases, ACLs and projection are identical before and after a
separate-cluster restore; replay a late grant against a restored tombstone
and verify no re-grant. Provider TEST events, actual historical reconciliation,
production backup/restore and migration authorization remain NOT_PROVEN.
Keep migration, reversal flag and publishing holds unchanged.

## Isolated recovery fixture extension
The existing native PG17 Learning CI step now exercises a logical dump and restore into a fresh synthetic database in the same disposable cluster. It compares ledger, projection, ACLs and RLS and checks restored late-grant denial, surviving purchases and owner rights. This is a test implementation, not evidence of a passing run. Roles are shared in this cluster; cross-cluster role recreation, production backup/restore and actual provider reconciliation remain NOT_PROVEN until separately demonstrated.

## Separate-cluster fixture extension
The same pinned CI service also starts a second PG17 cluster as the unprivileged postgres OS user with a private temporary directory and Unix socket, no TCP listener. It recreates the three fixture roles, verifies distinct cluster system identifiers, restores a logical dump and checks role attributes, RLS/ACL denial, terminal replay, surviving purchases, owner access and unchanged source state. The new implementation requires successful exact-head CI before promotion. It does not prove a provider or production restore.

## Historical inventory regression and evidence lineage
The documented aggregate now also counts malformed Checkout Session and PaymentIntent identities using the candidate ledger's exact constraints. Native CI executes this exact query before the staged migration under the existing service-role fixture with a read-only transaction. Additional rollback-only fixtures cover missing IDs, duplicate intents, invalid formats, rejection of writes in read-only mode and the legacy projection losing a second checkout even when aggregate anomaly counts are zero. No provider data is fetched and no payment identifier is emitted in evidence. Actual paginated provider reconciliation, verified account/mode/catalog and a closed historical cutoff/delta remain NOT_PROVEN.

Prior exact-head evidence (head 6d1b7ba23f205d6bdf0ad6005607b985a4f472f1): PG17 run 46692552445 / job 142803609729, 121 assertions, separate-cluster and same-cluster restore markers PASS; Docker Security run 46692552389 / job 142803609918 PASS. This evidence is historical and does not attest the new inventory fixtures or new head. Production and migration HOLD remain.

## Historical no-cost compatibility hypothesis (test-only)
The isolated Node test exercises historical payment-mode zero-total orders with a full discount, exact persistent catalog, complete line items, verified account/mode, existing session/user binding and separately authorized historical promotion evidence. The test-local classifier distinguishes a candidate no-cost entitlement from a monetary payment; it never grants or revokes access and emits no provider identities. The current production grant predicate is explicitly tested to remain unchanged, including rejection of a historical zero-total `paid` status. No live provider calls, activation, policy change, migration or license change. Any operational use requires independently verified evidence, an approved production contract and the existing rollout gates.

## Historical no-cost evidence separation
A case-specific owner confirmation of historical promotional authority is distinct from authorization to change production grant behavior. Preserve the existing entitlement; do not synthesize a PaymentIntent for a zero-total order, count it as monetary revenue, or replay a grant. A reviewed no-cost classification requires the existing session/user binding, exact historical catalog, account/mode and provider discount evidence as well as independently recorded owner authority. Current configuration declarations alone do not attest deployed environment values. Unmatched records, unknown catalog history, and incomplete cutoff/delta evidence remain unresolved. Keep case-specific business records and identifiers outside this public repository; no actual owner receipt or live reconciliation dataset is embedded here. This documentation does not authorize a migration, grant, revocation, provider change, or new promotion.

Test-only evidence at head cfd0b1506c352c74bf1940816e0f3d9c126a47bd: compatibility suite 34/34 (run 46699959160, job 142830406879); PG17 128 assertions and both isolated restore markers (same run, job 142830406274); Docker Security (run 46699959312, job 142830407443) PASS. Historical CI evidence does not establish a new head's acceptance or production recovery.

## Disabled-path parity
With the reversal flag unset or not exactly `true`, signed refund/dispute events retain the existing ignored-event response (HTTP 200, `received: true`, `ignored: true`), with no provider or database access. This preserves the existing webhook contract before activation. Do not subscribe to reversal events while disabled; provider subscription, historical reconciliation and replay coverage must be verified before an explicitly authorized activation. The enabled candidate still fails closed and returns retryable errors on uncertain provider or RPC results. No migration or activation authorized. Exact-head tests required.

## Legacy-to-ledger cutover race characterization (test-only)
The native disposable PG17 fixture now schedules a real legacy grant after the exact staged backfill prefix but before replacing the RPC. It expects the committed legacy projection to contain the late checkout while the ledger does not; a successful test reproduces an unsafe gap, not cutover approval. The test rolls back the partial DDL, contrasts a quiescent full staged migration in a rollback transaction after the grant completed, removes its synthetic user, and then runs the existing lifecycle suite. The normal native fixture applies the candidate atomically. No candidate SQL or production contract is changed. Before activation, a separately authorized and verified admission pause/drain for all old writer paths, fixed provider cutoff/delta reconciliation, recovery evidence, transactional migration and post-cutover verification are required. Table locking alone is not claimed to fence already admitted legacy RPCs. No production data, provider mutation, migration, or activation is authorized. Exact-head test results required.

## Cutover evidence gate (candidate; no activation)

1. Inventory all writers to the legacy projection: API handlers, webhooks and retries, scheduled jobs, administrator paths, and roles that can write the table directly. Pausing one RPC is insufficient if the server role also has direct table writes. Keep reversal dispatch disabled.
2. In a separately approved maintenance window, pause new admissions on every inventoried path without dropping events. Drain already-admitted work and verify the ingress pause remains effective, including retries. If any writer or drain state is unknown, stop. A table lock or a quiet readback alone is not proof.
3. Reconcile against a fixed provider cutoff and record the pending delta, with a tested recovery point. Unmatched records or uncategorized missing payment intents stay unresolved. Document authorized, independently verified no-cost entitlements separately; never fabricate payment IDs or count these as revenue.
4. Only after explicit authorization, execute the staged migration in one transaction on the admitted target. Before commit and while writers remain paused, the following query must return zero. Roll back on any mismatch. The query checks projection-to-ledger equivalence only; it cannot detect provider purchases absent from both tables, so the provider reconciliation in step 3 is mandatory.

<!-- CUTOVER_LEDGER_MATCH_QUERY -->
```sql
select count(*)::int as legacy_rows_not_preserved
from private.vocabulary_access as legacy
left join private.learning_purchase_ledger as ledger
  on ledger.session_id = legacy.stripe_checkout_session_id
where legacy.entitled_at is not null
  and (ledger.session_id is null
       or ledger.user_id is distinct from legacy.user_id
       or ledger.granted_at is distinct from legacy.entitled_at
       or ledger.payment_intent_id is distinct from nullif(legacy.stripe_payment_intent_id, '')
       or ledger.customer_id is distinct from legacy.stripe_customer_id
       or ledger.revoked_at is not null)
```

5. Re-read grants, RLS and the recorded cutoff after commit. Replay only independently reconciled pending events through the supported idempotent path, then reopen admissions after the operator signs off. No live action is authorized by this document.
