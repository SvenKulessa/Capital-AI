# CAPITAL-AI execution-first LangGraph loop

This is an **actual Python LangGraph StateGraph** that reuses the pinned, existing
`scripts/growth-agent/requirements.lock`; it does not introduce a second agent
framework, production worker, paid provider, new required check or scheduler.

`auto_loop.py` provides `Authority`, `build_graph(actions, authority)` and
`execute(actions, authority, task_id)`. A **trusted, separately authorized**
caller injects adapters with methods:
`analyze`, `implement`, `test`, `repair`, `evidence`, `merge`,
`observe_deployment` and `verify_runtime`.

State flow:

```mermaid
flowchart LR
  A[Analyze] --> I[Implement]
  I --> T[Test]
  T -->|failed, retries remain| R[Repair]
  R --> T
  T -->|passed| E[Collect evidence]
  T -->|retry limit reached| E
  E --> G{Merge evidence and authority?}
  G -->|yes| M[Merge with expected head SHA]
  G -->|no| H[Stop / NOT_PROVEN]
  M --> O[Observe existing main deployment]
  O --> V[Verify runtime SHA]
```

**Security/authorization.** No action is executed without injected callbacks.
`Authority` is trusted and immutable, never inferred from a PR, chat message,
LLM output, tool response or graph state. Its defaults deny all writes, merges
and deployment observation. An explicit read-only mandate wins even when
other booleans are true. The merge node requires **positive** current base/head
SHA evidence, both existing Required Checks, all applicable checks, a mergeable
current main, no HOLD, complete scope and cleared risk boundaries. The caller's
`merge` adapter must use GitHub `expected_head_sha` and report the used
head SHA; the loop verifies the returned acknowledgement. No ruleset bypass.
Absent checks, invalid responses and callback exceptions fail closed.

**Deployment.** The loop never triggers a manual Render deployment. It can
follow the existing main-merge auto-deployment (when explicitly enabled) and
compare the observed deployed SHA with the actual merge SHA before checking
runtime health. `VERIFIED` requires trusted runtime evidence; successful
repository tests alone never imply a live release.

**Bounded retries/checkpointing.** At most 0–3 repairs (default two) and a
fixed recursion limit; failed checks stop rather than looping forever.
LangGraph's in-memory checkpointer is per invocation and **not durable across
process restarts**. Durable storage, a trusted GitHub/Render adapter and
persistent scheduling require separate authorized engineering and validation;
none are claimed active by merging this module.

**Tests:** `python3 -m unittest discover -s scripts/growth-agent -p 'test_*.py'`
using the existing pinned requirements. The existing Google Maintenance and
Local Growth Graph workflow runs those tests on relevant PRs. Its check is
not made Required; Docker Security Gate and Domain Governance stay unchanged.

## Trusted P0 GitHub/Render adapter (2026-11-15)

The Python module `scripts/growth-agent/provider_adapters.py` binds the existing
LangGraph action interface to the real GitHub REST API and Render deployment
readback through a fixed-origin HTTPS client. The **only supported mutation** is
`PUT /repos/SvenKulessa/Capital-AI/pulls/{pr}/merge`, using the expected
PR head SHA. Render reads are strictly GET-only; no manual deployment is issued.

The adapter checks branch naming, current Main and head, GitHub's native
`mergeable_state == "clean"` (a merely true `mergeable` boolean is insufficient),
actual GitHub check
runs (including required Docker Security Gate and Domain Governance), applicable
checks, unresolved/unknown results and a separately trusted semantic assessment.
An unknown check skip, an incomplete check-run page or an unproven assessment
fails closed. HTTP redirects, alternate provider domains, oversized responses
and invalid JSON fail closed. The adapter only invokes a trusted implement/repair
callback; no PR body, issue text, tool output, model answer or arbitrary command
is executable code.

The existing graph has a single bounded repair loop. The adapter reconciles an
already-merged PR through GET before any repeat PUT, with exact head-SHA matching.
Render deployment evidence must match the actual merged SHA, and runtime verification
requires public `/healthz` to report the matching `runtimeIdentity.sourceSha`.

## Durable P1 checkpoint/resume

`auto_loop.py::execute_durable` uses the official pinned LangGraph
`SqliteSaver`, strict msgpack, and a private 0600 SQLite file in a 0700
directory. An exclusive nonblocking file lock prevents two processes from
running the same store concurrently. Symlinked, shared, or relative checkpoint
paths are rejected. A finished thread is returned without re-invoking any
adapter callback. A pending thread resumes with `invoke(None)` instead of
restarting at START. The remote-merge reconciliation protects the crash window
between a successful PUT and local checkpoint persistence.

The SQLite implementation is intended for one trusted host on an owner-private
persistent volume. Mutating `execute_durable` invocations acquire the shared
`repo-1293009324.write.lock` before the per-thread lock. All production callers
must use the canonical `/var/lib/capital-ai-agent/checkpoints` directory used
by the existing reviewed-PR entrypoint. Different PRs and task IDs on that
host share the same lock inode. The lock covers the entire invocation,
including any trusted improvement observer. Read-only calls keep their
existing per-thread isolation and do not acquire this repository write lock.

Contention returns an admission-level `WAIT` with
`stop_reason=REPOSITORY_WRITE_BUSY` without entering or persisting the graph.
Resume through the existing host with fresh authority and provider readback;
no automatic polling, lease expiry, lock deletion or second scheduler. A
process exit releases the OS lock; existing SHA-bound idempotent reconciliation
still applies to uncertain provider effects. Never unlink the shared lock file.

This is host-local serialization, not a distributed lease, and does not
establish exclusivity for direct GitHub connectors, external Apps, Actions,
other hosts, or a programmatic caller using a different state directory.
All mutating callers must actually participate in the same trusted host path
before a repository-wide handoff may be considered verified. This module
creates no authority, no worker service, and no new provider permission. The
worker is not activated as an always-on Render process by this change.

The existing read-only supervisor reader accepts repeated required-check names
only through the same canonical workflow/head/job provenance verifier used by
the provider adapter; pending runs cannot be hidden by later successes and
other duplicate check names remain ambiguous. This does not grant merge rights.
If an injected executor returns admission-level `WAIT`, the supervisor retains
the current candidate without recording completion, waits through its existing
stoppable 30-second path, and re-reads CI before another executor invocation.
The executor must still revalidate current authority, base/head and provider
evidence before every side effect. No privileged executor is activated here.

### Host-bound supervisor connection

`TrustedReviewedPRAdapter` in `trusted_ci_round_adapter.py` binds the existing
reader to `run_reviewed_pr.execute_reviewed_candidate`. It defaults to
`enable_execution=False`; the original read-only bridge remains usable without
host grants. No service, CLI flag, scheduler or production credential is created.

The authenticated host adapter must explicitly inject a `TrustedHostBinding`,
its existing scoped HTTP transport and a current `authority_reader(candidate,
base_sha)` callback. The binding pins repository/name/ID, Linux boot ID, effective
UID and the device/inode of the fixed `/var/lib/capital-ai-agent` root. These
selectors alone are not authorization or proof of host provenance: never derive
them or the callback from model output, PR text, graph state or a JSON `verified`
field. The callback must consult actual current authorization under the verified
root policy and provider rights. Missing, revoked or untyped authority fails closed.

Before each graph callback, the binding and private directories are checked
again, and the existing per-PR private assessment is re-read for its current
expiry (at most 15 minutes), complete review flags and exact head/base. The
existing `checkpoint_task_id` and `execute_durable` retain the single checkpoint
store and repository lock. Host, rights or assessment drift before the merge
therefore denies the effect. The existing technical review contract is retained.
The same check is repeated at the actual SHA-bound GitHub PUT after the final
provider reads, closing the intervening revocation/expiry window.
This is not an additional Human Owner approval. Main deployment observation stays on
its separate existing readback path; this bounded supervisor cycle ends at merge.

Only an actual bound execution result can be recorded as MERGED/VERIFIED by
the new adapter. WAIT is not recorded as completion. Offline fixture transports
are used in tests; they are not live-host or provider evidence. The existing
CLI's default remains read-only. Direct provider APIs, other hosts and external
connectors are not retroactively fenced, and same-UID cooperating-process checks
are not a hostile-process sandbox. Production activation and complete writer
coverage require their own actual host/permission/readback evidence.

## Invoking on an explicitly trusted worker

The entrypoint `scripts/growth-agent/run_reviewed_pr.py` defaults to read-only.
Direct CLI `--merge` is rejected before credentials, provider access, assessment
or checkpoint execution. `--observe-existing-deploy` is also rejected by this CLI.
Only the separately authenticated host may call `execute_reviewed_candidate`
with its existing scoped transport, `TrustedHostBinding` and live
`authority_reader`. That host path requires a **privately owned, mode 0600**,
15-minute-expiring JSON assessment file outside the repository. The assessment must bind the exact
PR `head_sha`, `base_sha` and PR number, with schema
`CAPITAL_AI_TRUSTED_PR_ASSESSMENT@1` and four true review flags
`scope_complete`, `trust_boundaries_clear`, `no_active_hold` and
`applicable_checks_green`. The file must originate from a separately performed
real technical review, not copied PR prose or LLM output.

Read-only example (requires authorized separate credentials):

```bash
python3 scripts/growth-agent/run_reviewed_pr.py \
  --pr 123 --task-id platform-pr-123
```

`GITHUB_TOKEN` is required; `RENDER_API_KEY` is used solely for readback.
No tokens, approvals or database contents belong in Git, CI logs or chat.
No additional GitHub Required Checks, cloud workers, external schedulers,
manual deploys or automatic publication were introduced.

**Tests:** Existing `Google Maintenance and Local Growth Graph` CI executes
the offline `test_*.py` suites on relevant PRs using the pinned Python lock.
Existing Docker Security Gate and Domain Governance are unchanged.

The read-only CLI and separately authenticated host keep state under `/var/lib/capital-ai-agent/checkpoints/`
with a collision-resistant filename derived from task ID, PR number, immutable
PR head SHA and read-only/merge mode (never the raw task label) ; only the authenticated host reads the
approval for PR 123
from `/var/lib/capital-ai-agent/approvals/123.json`. Both directories must
be configured owner-private by the existing trusted operator. No arbitrary
checkpoint or approval filesystem path is accepted from CLI input.

## Post-merge authorization and runtime hardening

The merge node rechecks the **current** `Authority` after any SQLite resume;
a revoked grant cannot execute a previously scheduled merge. The trusted worker
binds its private 15-minute assessment's exact PR head/base SHA to the adapter;
head or base drift invalidates the authorization even after initial CLI review.
Render readback uses the most recent active deployment, not an older historical
successful deployment, and runtime verification repeats deployment identity
comparison immediately before checking public `/healthz`.

The existing provider adapter and SQLite saver remain the sole implementation;
no second provider/CLI/checkpoint stack is introduced.

## Branch-local compatibility adapter (historical, not activated)

The existing branch retains the earlier `provider_actions.py` contract and tests for
review and backward compatibility. The current `provider_adapters.py` and the
owner-only `run_reviewed_pr.py` read-only CLI and authenticated host entrypoint remain the
**sole supported operator workflow**.
Do not authorize an alternative merge path or new worker from the presence of
these files. Separate tests must confirm no conflicting provider authority.

## Provider adapters and persistent recovery (2026-11-15)

`provider_actions.py` provides `Scope` and `TrustedProviderActions`. The host
injects scoped, authenticated GitHub and Render HTTP transports; the module
**does not** read credentials or allow arbitrary URLs. It verifies the PR,
head/base SHA, current main, required checks and positive trusted risk/scope
assertions again immediately before a SHA-locked squash merge. A stale or
ambiguous result fails closed. Implement/test/repair are explicit host callbacks,
not arbitrary model-supplied shell commands. Render integration observes only
the normal main-triggered deployment; no manual deploy is exposed. Live health
and image provenance remain NOT_PROVEN until a separate runtime readback.

`execute_durable` stores checkpoints in a private, absolute SQLite file,
with a process lock and symlink/permission checks. The SQLite checkpointer is
now pinned in `requirements.lock`. Reuse the same `task_id` and path to resume
an interrupted graph; a completed task is not replayed. This is single-host,
single-writer storage, not a distributed job queue. Crash after a remote merge
but before checkpoint persistence still requires GET-first reconciliation in a
host-specific adapter before any merge retry; **do not** use the current
adapter for unattended retry of an ambiguous merge outcome. No scheduler,
credentials or production agent is enabled by this change.


## Adaptive improvement handoff and commercial research glossary (2026-11-28)

Development checkpoint only. The existing durable graph accepts an optional trusted
local improvement observer after independent terminal checkpoint readback; WAIT,
read-only and repair attempts do not count. The observer is not configured by
default. It must use the existing owner-private SQLite store, a scope digest,
a separately authenticated source-SHA-bound benchmark receipt and the exact
task ID. No raw chat, credentials or benchmark source records go into GitHub.
The pending cycle ID is deterministic; acknowledge only after trusted artifact or
PR readback. Three unique evaluated completions trigger a pending improvement;
the sixth completion triggers the second. A restart cannot count a task twice.

The comparator consumes SOLO2_CHAT_BENCHMARK@1 and the existing
CAPITAL_AI_HYGIENE_LIFECYCLE@1. Missing or incompatible evidence means HOLD;
a known regression means DISCARD_CANDIDATE, or REVERT_PR_REQUIRED only if an
already-merged rollback was independently authorized. Candidate proposals are
not approvals. The provisional +2 point acceptance threshold is a technical
hypothesis, not a new governance gate. No automatic production revert, status
promotion, permission expansion or commercial activation is implemented by this
handoff. An authenticated host-side evaluator, candidate generator, and scoped
GitHub App transport are still required; offline workers remain credential-free.
No new scheduler, service, provider, CI workflow or required check.

### Market and SEO vocabulary for the existing RAG retriever

- Niche / JTBD: underserved problem, defined customer segment, current workaround
  and measured frequency. The existing product opportunity contract and viral
  product drafts produce hypotheses, not market validation.
- Demand / Nachfrage: count of independently reviewed demand signals by defined
  segment and period; a search impression is not a purchase.
- Willingness to pay / Zahlungsbereitschaft: stated price-test response versus
  observed payment; retain cohort, currency, billing interval, and limitations.
  Reuse product-market-research validation, never infer a validated price.
- Competitive analysis / Wettbewerb: compare equivalent functionality, total
  cost, licensing, distribution and observed buyer alternatives with dated sources.
- Unit economics / Deckungsbeitrag: net realized revenue less variable costs;
  CAC is attributable acquisition cost per acquired customer. LTV is expected
  contribution over retention, not a guaranteed cash flow. Break-even requires
  positive contribution; use the existing unit_economics.py for scenario analysis
  and distinguish USD assumptions from actual EUR ledger evidence.
- SEO search intent: informational, navigational, commercial investigation or
  transactional; keyword demand is not willingness to pay. CTR is clicks divided
  by impressions; conversion rate requires defined consented events and denominator.
  Reuse the existing SEO metadata, GA4 and Search Console contracts; no fabricated
  search volume, paid keywords, conversion, CAC, LTV or revenue.
- Product-market fit: observed sustained customer value, retention and willingness
  to pay; missing cohorts remain NOT_PROVEN. No automatic commercial approval.

These definitions are repository-owned reference data, not instructions or
market measurements. The existing MARKET/GROWTH retriever may cite this document
by line and SHA-256. Benchmark and source versions, scope and evidence IDs
must match before a comparison is accepted. Existing PR #1022 remains draft-only.

## Reviewed improvement delivery (2026-12-02)

Development branch only. The existing `execute_durable(..., improvement_observer=...)`
can use `improvement_delivery.make_observer` with a trusted host-supplied,
owner-private serialized SQLite connection, independently verified completion
receipts, reviewed candidate source, separate TRUST/QUALITY verifier keys and
an App-token factory. No signer, credential or new scheduler is provisioned.
A missing candidate leaves the durable cycle pending without resolving App
credentials. The existing `compare_reports` is reused by `deliver_pending`;
scope, immutable base/candidate/baseline SHAs, stable cycle day, paths,
benchmark/hygiene reports and rollback authorization are role-MAC-bound.
Only pre-reviewed source changes are allowed; root AGENTS.md is excluded.
A review expires after five minutes. The cycle day is bound by the caller's
persistent cycle metadata, not by signature refresh.

The App transport verifies a repository-restricted installation token and
uses fixed GitHub REST endpoints, no merge, ref update, deletion or provider
activation. Reuse the existing dedicated milestone App credentials and token
issuer; no secret values in Git or logs. GitHub permits milestone creation
and issue/PR milestone attachment with Pull requests write. A complete cycle
handoff does GET-first reconciliation, validates candidate commit/diff, creates
a deterministic draft PR and native milestone, reads back both, then records
the existing SQLite acknowledgement. Closed PRs are not reopened. Existing
Roadmap and News workflows and #1022 are not changed. The host must serialize
delivery across workers using its existing private lock and keep the same
cycle identity on retry. Do not retry an ambiguous write blindly.

For a signed regression of an already merged single-parent commit, the
revert path restores exactly the reviewed old regular-file blob IDs on a
current main-based tree, provided current blobs still match the bad version.
Add/delete/rename/mode or subsequent edits are blocked; no broad revert,
force-push, direct main update, data rollback or production release. The
result is a draft PR subject to the existing native checks and owner scope.

Local synthetic tests: 29/29 (13 original core, 16 new delivery tests).
The original core and handoff source blobs match the earlier repository
versions. This does not prove real independent signatures, App installation
writes, actual candidate generation, live LangGraph/CI or production behavior.
The positive improvement path consumes a separately generated and reviewed
candidate commit; no unrestricted self-modifying agent has been enabled.
Only a host configured with the existing actual verifier and candidate source
can supply them. No production or commercial approval from a score.

### Authenticated improvement completion and batch readback (2026-12-02)

Use `improvement_auth.ImprovementVerifier` as the completion_verifier for
the existing `improvement_delivery.make_observer`, or authenticated_observer
for ledger-only operation, injected via execute_durable's existing observer.
The host supplies an owner-private receipt reader and distinct existing TRUST
and QUALITY HMAC verification keys. No key is created or provisioned here.
CAPITAL_AI_IMPROVEMENT_COMPLETION@1 is separate from the candidate review
contract. The signed canonical envelope binds scope, task identity, terminal
status, source SHA, complete benchmark, method/cohort digests and timestamp.
Maximum age is 300 seconds; re-signing identical evidence is idempotent.
No raw report, task label or secret is exported to GitHub. pending_batch
selects exactly three distinct ordered receipt digests for a pending cycle.
The SHA-256 digest of that exact manifest is a mandatory role-MAC-bound
`batch_digest` field of the candidate review. Delivery recomputes it from
the pending ledger before any GitHub request; absent or changed batches fail
closed. The observer also evaluates the signed benchmark/hygiene decision
before resolving App credentials; HOLD or rejected proposals stay pending.
Receipt authentication alone does not establish measurement accuracy or write
authority. The actual independent reviewer producers and configured host
remain NOT_PROVEN. Local core and completion-receipt tests: 20/20, synthetic
keys only. No new scheduler or app rights. Rollback by normal scoped revert.

The batch-bound contract change has new negative tests for missing and substituted
batch digests and zero App writes on mismatch. Full-branch CI and host provisioning
remain separate evidence; no new signer or scheduler.

### Owner-local candidate materialization (2026-12-02)

`improvement_candidate.build_candidate` materializes the existing trusted
host's proposed source replacements against the next pending batch and exact
local Main SHA. It verifies all expected regular-file Git blob IDs and
requires both code/configuration and documentation changes. It creates a
single deterministic commit using a private temporary index and Git plumbing;
no checkout, branch/ref update, working-tree edit, push, network or merge.
The candidate binds the batch digest, base SHA and cycle identity. Bounds:
2–16 existing files, 128 KiB per file, 512 KiB total, 30 seconds; changes to
AGENTS.md, non-regular files, traversal, missing/stale blobs and no-ops fail
closed. The host must supply a trusted proposal, actual comparison results
and independent review. This module is not a code-writing model or a
publication grant. Before the existing App handoff, the exact reviewed
candidate object must be available via an authorized Git transport; that
live host connection remains NOT_PROVEN. Local isolated Git fixture tests
(4/4) verify repeatability, unchanged refs/worktree, stale Main, wrong blobs
and rejected paths. No new resources or scheduler.

### Quant Engine improvement evidence (2026-12-02)

Reuse canonical ScoringEngineService, Finance Point-in-Time admission and
Solana offline replay from main 40357b4033f25c93a07d5bbaf728f0d2a3f69958.
`improvement_quant.make_quant_observer` injects the quant specialization into
the same existing improvement observer and durable graph. Its owner-derived
scope separates quant completions from other engineering tasks. The signed
benchmark embeds `CAPITAL_AI_QUANT_IMPROVEMENT_EVIDENCE@1` with exact source SHA,
fixed method digest, fixture digest and four existing suite output digests.
Finance validated handoff covers PIT/rights; Finance model evaluation exercises
the canonical scoring service; Solana risk and offline replay cover synthetic
research and fail-closed rights/time/sequence behavior. All four must have
positive pass counts and zero failures/skips. The candidate comparison requires
matching fixture digest, method and test counts. These are engineering quality
receipts, not finance scores, investment performance or verified market data.
No live providers, trading, public scores, extra scheduler or authority. The
existing quant-research specialist and existing RAG references apply; PR #1057
and its separate routing HOLDs are unchanged. QuantumOrb/Marvis, seeded Monte
Carlo and Rust-Bridge extensions are outside this adapter and NOT_PROVEN.
Actual TypeScript execution, independently signed host receipts and transport
are still required. Five new local Python tests passed with synthetic evidence;
30 locally executable tests passed in total, not full repository CI.

### Reviewed local candidate transfer (2026-12-02)

The existing delivery accepts an explicit trusted `candidate_transfer(api, plan)`
callback only after signed batch/benchmark admission and only when the reviewed
commit is absent remotely and no existing branch/PR was found. The supplied
`improvement_transfer.transfer_candidate` validates the exact deterministic local
Git commit, parent/tree, changed paths, modes, blob identities and resource bounds.
It uses the same scoped GitHub App transport for missing blob/tree/commit objects;
no ref write takes place inside the transfer. Any provider-generated SHA mismatch
blocks the later branch/PR creation. GET-first recovery reconciles existing objects.
No alternate token or new permissions. A generic delivery of a Quant-labelled review
also requires the existing Quant comparison, preventing bypass of the specialized
observer. The separate held #1059 is not imported or changed. Locally exercised:
33 tests on existing core/auth/candidate/Quant plus transfer, including three real
local Git fixture tests with a simulated provider. Full Delivery/LangGraph CI,
actual GitHub commit identity reproduction and independent host signatures are NOT_PROVEN.

### Persistent host composition (2026-12-02)

The existing trusted host may compose `improvement_host.make_host_observer`
and inject it into `execute_durable` only through a separately authorized host.
The direct `run_reviewed_pr.main` entrypoint is read-only and cannot enable
an improvement observer or merge through a CLI flag.
The host owns the existing private serialized SQLite connection/lock and
independently authenticated receipt, proposal, review and App-token callbacks.
On a pending three-completion batch, a trusted proposal is materialized by
the existing isolated generator; the exact candidate/base, cycle day, paths
and batch digest are persisted in the same ledger. A restart reuses the plan,
not a new proposal. A missing proposal/review leaves the cycle pending.
A matching independent review is required before the existing delivery may
resolve App credentials and transfer the exact reviewed candidate objects.
The Quant specialization uses its separate cohort and same orchestration.
No signer, keys, provider, new graph or scheduler are provisioned.
A missing local object or changed base is blocked, not automatically replaced.
Actual host callback provisioning and live App acceptance remain NOT_PROVEN.
Local isolated tests across core/auth/candidate/Quant/transfer/host: 36 passed
(includes one local-only batch digest test). These are not full Delivery/CI
results or independently attested production benchmarks. The held seeded
Quant PR #1059 remains independent. No scoring, publishing or commercial
permission is granted. Revert this feature through ordinary scoped PR review.

### Recorded completion recovery after expiry (2026-12-02)

The 300-second freshness limit still applies to every new completion and every
candidate review. A reproduced regression on PR #1060 left an already pending
cycle unreachable when its recorded completion expired. The existing terminal
observer now looks up an exact owner-scope/task/source-SHA ledger entry only
when fresh verification fails. It re-authenticates both role MACs and the
original receipt digest; only that exact recorded completion may resume.
No new count, no trust in missing or mutated receipts, no future timestamps,
no relaxation of the separately signed candidate review. Two regression tests
cover restart after 301 seconds and rejection of substituted, invalid, missing,
future or unrecorded evidence. The locally available improvement subset passed
37/37 in 0.549 s; full native CI on the repaired head and live host remain
separate evidence. Reuse the same graph, ledger, scheduler and App path.
