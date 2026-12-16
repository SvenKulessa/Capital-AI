# Policy Advisor consolidation — E14_R04

Status: candidate documentation, not merge admission or runtime evidence.

## Source binding

- Historical PR #1049: f780b999ec106935609bcb21df65d26fba763bec.
- Merged baseline PR #1305 / main: 35ff30298368c11bd6f7f918cbaf9d67634e3dfc.
- PR #1307 implementation parent: ae25066435b1121e03dc0d7406f4b7d99e62cabc.
- PR #1306 closed as superseded; its nonconforming branch caused a failed Domain Governance check on the shared implementation commit (job 153231996799). The conforming #1307 branch passed job 153231880906. This document records the disposition and gives the candidate a distinct commit identity for native CI; no checks are waived.

## Replacement matrix

| Historical capability | Disposition | Evidence / limitation |
|---|---|---|
| Six source-bound policy signals and advisory digest | Retained in #1305 | packages/eif-product/policy-review.mjs |
| Selective CODEOWNERS simulation | Retained, advisory only | No reviewer or merge authority |
| Explicit bounded live GitHub GET and resume projection | Retained | Native rule evaluation remains separate |
| Owner-only engine snapshot readback | Retained | No new endpoint or permissions |
| Selectable local decisions and fixed options | Ported in #1307 | GrowthOwnerControlCenter.tsx and growthOwnerWorkspaceModel.ts |
| Documentation-only versioned export | Ported in #1307 | Existing workspace export; imported claims remain NOT_PROVEN |
| Durable receipt POST, retry reconciliation and host persistence | Not ported | Existing manually initiated workspace archive is a different mechanism, not protocol parity; archive activation and recovery independently required |
| LangGraph/SQLite checkpoint and resume writes | Retired from this scope | No reactivation, migration or new storage |
| Deterministic initial SSR timestamp | Not ported | Current entry uses createRoot CSR; no hydration result claimed |
| Browser interaction fixture for historical receipt UI | Not ported | Existing Chromium QA is not proof of every new advisor interaction |

## Native evidence already observed for implementation parent

Docker job 153224824598 passed; five named advisor/draft regression tests passed (source-bound advisory, quality separation, bounded GET, resume drift, local draft export). These results belong to the implementation parent, not the new commit. New native CI, Code Quality and merge-state readback remain required under existing ruleset 24259174. No synthetic results.

## Closure boundary

Close #1049 only after the compatible replacement is merged, main is correlated, and the intentional exclusions above are accepted as scope dispositions. No claim of full historical protocol equivalence. No automatic archive write, publication, deployment, execution authority or production activation. Additional budget EUR 0. PR #1216 is outside this scope.

Rollback: discard this candidate or revert its eventual integration through the existing PR lifecycle.
