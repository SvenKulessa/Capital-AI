# SWE-CAI-001 — SQLite checkpoint durability

## Scope and baseline

Base: `f710fd5450f0bda1feb74cbbe986654e0268246e` (PR #1078).
Task: recover the existing `auto_loop.execute_durable` flow after real process
termination, preserving single-writer exclusion and existing authority checks.
This is an internal reliability repair, not an official SWE-bench dataset task.

The existing pinned LangGraph 1.2.14 defaults to async durability. Both the
initial and resumed invocation in this caller omitted an explicit durability.
The separate `checkpoint_store.py` helper is already modified by draft PR #1075;
that file and its candidate scope remain untouched here. The present fix is
independently applicable to the legacy reviewed-PR execution caller.

## Reproduction and change

The new `test_checkpoint_crash.py` runs separate Python interpreters with real
LangGraph/SqliteSaver and temporary private SQLite files. A subclass delays both
superstep and pending-write persistence for the IMPLEMENTED result by 300 ms.
The next node terminates the process using `os._exit(73)`, without cleanup.
All actions are local synthetic audit writes; no GitHub/Render/provider calls.

Before the fix, the two predeclared regression cases fail on the base:
- Initial invocation resumes with a stale ANALYZED result instead of completing
  the expected test/merge-boundary flow.
- Invocation resumed from a prior ANALYZED checkpoint repeats the implementation
  audit write (2 instead of 1).

Set `durability="sync"` on both existing `graph.invoke` paths. Persist the
completed superstep before another node can begin; preserve terminal-state,
authority, repair-budget, merge-evidence and observer semantics.

After the fix both cases reach MERGE_NOT_PROVEN with one implementation and
one successful test event. This final state is deliberate: no merge evidence
or external merge authority is supplied by the synthetic fixture.
A separate-process lock test proves a second writer is denied before any DB or
audit mutation; after releasing the existing flock, one execution succeeds.
Existing restart, revoked-authority, scope/SHA binding and WAIT tests are reused.

## Reproducible checks

Use the repository-pinned `scripts/growth-agent/requirements.lock` in an isolated
local environment, with tracing disabled and no provider credentials:

```sh
PYTHONPATH=scripts/growth-agent python3 -B -m unittest -v test_checkpoint_crash
PYTHONPATH=scripts/growth-agent python3 -B -m unittest -q test_auto_loop test_durable_loop test_process_restart test_offline_scope test_checkpoint_crash test_domain_task_contract test_domain_profile_binding
```

The existing Google Maintenance and Local Growth Graph workflow discovers
`test_*.py`; no new workflow, scheduler, service, dependency or Required Check.
Base/head, real CI run references and final results are recorded in the PR.
Source-bound offline RAG reused `docs/architecture/EXECUTION-FIRST-LANGGRAPH.md`,
SHA-256 `a9045920ea15ae9754a7bb2edac85dfb378cf8b3be2ee6f296ade7e5b6e41251`.
Independent local QUALITY reviewed both invocation paths and the crash tests.

## Limits, lifecycle and rollback

The fix narrows the process-crash window between completed graph nodes. It is
not an atomic transaction between an external mutation and SQLite. A crash
inside an adapter or before its result is checkpointed still requires the
existing provider readback/idempotency logic. Power-loss/fsync/storage-device
failure, actual production graph invocation and latency overhead are NOT_PROVEN.
Explicit sync may trade throughput for durability; no performance gain claimed.

No existing checkpoint migration or deletion; rollback by protected revert.
Synthetic databases are disposable test data, not production backup/restore proof.
Internal operational benefit: prevent stale continuation or duplicate work across
node boundaries. No new product SKU, price, certification, customer-data flow,
provider activation or commercial publication. Provider and commercial HOLDs
remain independent. PR #1075 remains responsible for its separate helper path.
