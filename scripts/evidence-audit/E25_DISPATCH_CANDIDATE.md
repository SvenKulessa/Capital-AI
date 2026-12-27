# CAI_SYMBIOSIS_RUNTIME_E25 R2 — inactive synthetic dispatch ledger

**Candidate only, activation=false, authorityGranted=false, effect=NONE, cost=0.**
Source baseline: `0bca3e7de989310d43c31a94449f253abab130ff`. Current
root AGENTS.md is the sole engineering authority; this candidate is not a new
policy, scheduler, IAM grant, merge admission or provider authorization.
No changes to production code, existing workers, Supabase, Valkey, GitHub
Rulesets, GitHub Actions, credentials or other domains.

## Bounded implementation

The standard-library Python module creates a new 0700 temporary fixture root,
0600 marker/control records and a local SQLite database. No arbitrary
database path can be supplied. A separate fixture membership capability opens
the test database; a distinct control capability alone provisions approved
fixture tasks and grants. Worker tokens are hashed; roles, exact tenant,
task/revision/action, project and repository ID, operation, scope, target,
payload hash, current source/policy and expiry are checked against persisted
fixture authority before each applicable transition. Only synthetic identifiers,
`SYNTHETIC_TEST`, provider NONE and a strictly integer zero budget are accepted.

Every claim and state transition uses a real SQLite BEGIN IMMEDIATE
transaction. The effect slot is independent of request content; identical
requests reuse prior receipts, changed fingerprints at one slot are
rejected. Current task revision is monotonic. A single exact canonical
scope is exclusive across workers and tenants, with a persistent monotonically
increasing fence. A single global synthetic worker is occupied across all
scopes through durable intent and unknown outcomes until a receipt is separately
verified in a new transaction. Unresolved slots retain their scope through
writeback. Independent scopes can proceed sequentially after receipt readback.
The logical task identity excludes revision, action and scope; unresolved prior
intent/writeback blocks changed revisions and preprovisioned alternate actions.
HOLD is sticky at logical task level even if no claim was created; there is no
HOLD release operation in this candidate. This is not a production writer slot.
Claim ownership is tied to
the grant and opaque claim ID; an ACK transition checks persisted state before
intent. Lease and ten-minute fixture deadline are checked before progress.
The fixture control clock is deterministic, not a real runtime timer.

Durable intent precedes synthetic receipt creation. An abrupt worker exit or
uncertain result after intent leaves the scope held. Expiry is insufficient
for takeover; pre-intent reclaim requires an explicitly stopped fixture worker
and expired lease, and is limited to three total claims within ten minutes.
An expired or revoked grant cannot resume even after a fixture stopped-worker
assertion; this is BLOCKED_REQUIRES_RECONCILIATION under R2, not a new grant.
Stale tokens cannot progress. Revocation, stop, HOLD, stale revision, stale
policy/Main, missing readiness and conflicting scope all fail closed.

Receipts are deterministic projections of immutable fixture request/claim
fields with trigger/run/worker identity, exact operation slot and hashes. The
receipt hash and expected projection are independently compared on readback.
The persisted state must progress RECEIPT_READY -> RECEIPT_VERIFIED before
WRITEBACK_PENDING or DONE; a direct writeback failure/confirmation from READY
is rejected without changing state or releasing the worker. Before explicit
verification, replay returns VERIFY_RECEIPT_ONLY; after verification it returns
WRITEBACK_ONLY, and after DONE it returns REUSE_RECEIPT. No second effect.
Final writeback is a local synthetic status transition only. There
is no callback, connector, network, shell execution, SQL/RPC endpoint, real
Notion writeback, provider effect port, paid call, timer or hosted worker.
Never pass this fixture to a real operation.

## Validation

Run in isolation with Python 3 and the standard library only:

    python3 -B -m unittest discover -s scripts/evidence-audit -p test_e25_dispatch_ledger.py -v

Tests start separate child processes against one private SQLite fixture and
assert a single winner for the same slot, distinct slots sharing a
scope, and distinct scopes sharing the global synthetic worker. Regressions
exercise logical task HOLD, unknown intent across revision/action/scope,
writeback-only replay, explicit receipt verification across process reopen,
direct premature failure/confirmation rejection, and expired-grant fail-closed
recovery. A child exits abruptly after committed intent; a fresh connection
confirms the scope stays held. A different child commits an effect-free
receipt and a new connection replays it. Other tests exercise authorization,
revision/tenant drift, scope and payload conflicts, independent scopes,
expiry, stop/revocation, retry/time limits, receipt tampering, private file
boundary, and static absence of networking/execution imports.
Existing Evidence Audit Python workflow already discovers test_*.py beneath
this directory; no new workflow or required check. Native test execution
must be separately read back after an admissible PR run.

## Non-production limits and rollback

This is a local disposable SQLite test fixture. It does NOT prove authenticated
SUNNY runtime identity, real trigger admission, provider-side fencing,
production Supabase claim/ACL/backup/restore, live cost controls, secure
same-UID OS isolation, real cross-chat/ACOPY ACK or durable Notion delivery.
Exact scope strings are a fixture, not a production hierarchical overlap
resolver. The test control can provision synthetic authority, advance
the deterministic clock and certify stopped fixture workers; none of those
assertions is evidence of real authority. A hostile process with the same
OS identity or direct DB access is outside the isolation model.
The candidate deliberately refuses non-synthetic operations and all paid
requests; it is not an implemented price/reservation adapter.
The existing generic outbox, lease RPC and historic shadow adapters are
not wired or reactivated. The 16 E25 R1 end-to-end validations and E24.5
runtime gaps remain NOT_PROVEN except for explicitly demonstrated fixture
properties; no claim that real runtime acceptance is completed.

Rollback: discard the isolated branch or revert this additive three-file
candidate through ordinary authorized review. No database or infrastructure
migration exists. Tests clean only their own temporary fixture. PR913,
DRIVE_UPLOAD, HOLD_SYNC_BOUNDARY and CAI-ISSUE-664 remain unchanged, as do
existing project-specific controls and merge/production boundaries.
