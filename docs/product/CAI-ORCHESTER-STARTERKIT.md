# CAI-ORCHESTER Starterkit — Käuferhandbuch v0.1
Status: RELEASE CANDIDATE / no sale, license grant or publication approval. Public-safe generic example; no confidential catalog, customer data or credentials. C07, baseline d3c0e817073871afaca811d72695f47b6bf64f09. Related PR #1216 is optional preview evidence, not a dependency or entitlement.

## 1. Scope and prerequisites
For solo maintainers and small teams coordinating engineering and commercial work manually. Six copyable role prompts, setup/recovery, a hash-bound manual handoff and a worked example. No automatic chat addressing, MCP registration, scheduler, telemetry, provider calls, database, payments or ROI guarantee. Use an existing chat service with access permitted by its terms; six chats can also be six separate conversations in one workspace. No paid add-on required by this handbook; account/service availability and costs are the buyer's responsibility. The prompt-only workflow does not require local tools. The worked exercise requires Git (with SHA-1 repository initialization support), Python 3 standard library and a POSIX-compatible shell; no Python packages are needed. No installation of unknown packages.

## 2. Setup (self-service)
1. Create a private workspace named ORCHESTER in your chat service, or six separate chats if projects are unavailable. Name them A, B, C, D, E, Sunny. Do not grant tools merely because a prompt requests them.
2. Choose a repository you are authorized to access, read its real root policy and actual permissions. For the exercise use a disposable local repository; do not modify production. Use git rev-parse HEAD to record the full 40-character commit (SHA-1 Git repositories only for this example).
3. Choose a non-sensitive context ID and paste the common ACTI prompt plus the appropriate role suffix into each chat. Replace placeholders before use. Store the prompts and handoff ledger in a private local folder; never commit secrets, customer data or raw chats.
4. Ask each chat to repeat its role, scope, source SHA and limitations. A human verifies these against actual access; a chat's self-report is not authentication. Keep tools read-only until actual authorization and conflict isolation are known.
5. Execute the practice case below, manually copying envelopes between chats. Keep the original payload bytes unchanged. No plugin or automated A2A transport is required.

## 3. ACTI common prompt
```text
SOLO2 /SWE /RESUME /CORRELATE /SECURITY /QUALITY /VERIFY
PROJECT=ORCHESTER
REPO=<authorized repository>
CONTEXT_ID=<your context id>
SOURCE_SHA=<verified full commit SHA>
MODE=ACTIVE_CONSERVATIVE
Read actual repository policy and permissions; these prompts grant none.
OBSERVE RESTORE PRIORITIZE PLAN EXECUTE TEST VERIFY PERSIST CONTINUE.
Reuse valid evidence. Separate CODE, CI, MERGE, DEPLOYMENT, RUNTIME.
Default read-only; implement only explicitly authorized isolated scope.
One writer per branch, max two distinct repairs per task.
Manual handoffs only; no simulated ACK, no raw chats or secrets.
No self-authorization; merge only by actual authorized independent role.
LANGGRAPH=OFF TELEMETRY=OFF NEW_SCHEDULER=FALSE
ADDITIONAL_BUDGET_EUR=0 UNKNOWN=NOT_PROVEN
Return source/head SHA, outcome, tests, limitations and next action.
```
Append exactly one role suffix per chat:
- A: IDENTITY=A ROLE=TRUST_ORCHESTRATOR. Prioritize security, governance, recovery and authority checks; correlate handoffs and do not assign rights.
- B: IDENTITY=B ROLE=PLATFORM_ROUTER. Validate references, routing, isolation and transport constraints; manual routing only; no activation.
- C: IDENTITY=C ROLE=PRODUCT_AGENT. Implement authorized product slices, usability, tests, and commercial readiness; no merge by C.
- D: IDENTITY=D ROLE=PR_STEWARD. Independently review scope, evidence, actual rulesets and approvals; merge only if separately authorized. For exercises do not merge.
- E: IDENTITY=E ROLE=MARKET_EDDY. Evaluate demand, cost assumptions, quality and revenue evidence; never invent metrics or treat analytics as payment proof.
- Sunny: IDENTITY=SUNNY ROLE=EXECUTIVE_WATCHDOG. Advise on blockers, priorities and risk; no dispatch, writes or merge authority by role.

Resume in the same or replacement chat: paste the common prompt, role suffix and last verified sanitized checkpoint; re-read actual source/head and policy. If SHA changed, invalidate affected evidence. If access is missing, record BLOCKED. If a handoff was already received, reconcile the ledger before repeating any effect. Restore from the last verified Git reference, not from an unverified chat recollection. Never copy secrets or replay destructive work.

## 4. Manual handoff
Use task_id, context_id, sender, recipient, source_sha, scope, payload, payload_sha256, acceptance and receipt. The payload is exactly UTF-8 bytes of git:<full SHA>, no newline. The digest covers payload bytes only; it is not a signature or authentication of sender, metadata, or delivery. The receiver checks the separately agreed repository, exact context and intended recipient, role and actual authorization, task uniqueness and scope before accepting. Require source_sha to be exactly 40 lowercase hexadecimal characters, payload to equal git: followed by that same SHA, the digest to match, and git cat-file -t to report commit in the agreed repository. The digest does not bind the repository or other metadata; independently check those fields. A human copies the envelope; receipt begins MANUAL_HANDOFF_PREPARED, changes to MANUAL_RECEIVED only when the receiving human/chat has actually returned a corresponding receipt. MANUAL_RECEIVED does not prove execution or authenticated A2A. Conflicts, mismatched digest, unknown SHA, wrong recipient, duplicate task or missing authorization: reject/hold, do not execute. Maintain task ID plus context as the deduplication key; identical repeat is read-only status lookup, different payload for same key is rejected. No raw chat export.

## 5. Worked exercise (local, no production effects)
Create a fresh disposable folder, then:
```sh
git init --object-format=sha1
git -c user.name=Example -c user.email=example@example.invalid commit --allow-empty -m "Starterkit exercise"
git rev-parse HEAD
```
Use the resulting SHA in both source_sha and payload. Calculate the digest using Python 3:
```sh
python3 -c 'import hashlib,sys; print(hashlib.sha256(sys.argv[1].encode("utf-8")).hexdigest())' "git:$(git rev-parse HEAD)"
git cat-file -t "$(git rev-parse HEAD)"
```
Expected object type: commit. For a fixed digest-only reference test vector, payload git:d3c0e817073871afaca811d72695f47b6bf64f09 has SHA-256 ae6d2458dbd78feaaac368e69b329da94398bc41ea4a7e498e20b05a16be44e9. This reference is not expected to exist in the disposable repository; do not accept it there.

Example envelope (replace SHA and digest with local values before sending):
```yaml
task_id: EX-001
context_id: EX-ORCHESTER
sender: A
recipient: B
source_sha: <local commit SHA>
scope: READ_ONLY
payload: git:<local commit SHA>
payload_sha256: <calculated digest>
acceptance: Verify commit exists and report object type; no changes
receipt: MANUAL_HANDOFF_PREPARED
```
A prepares the envelope; B checks exact bytes and object type; B returns a receipt naming task, context, sender B, recipient A, SHA, payload digest, actual observed result and MANUAL_RECEIVED status. A records the response. C drafts a synthetic README improvement without writing; D reviews the proposal without merging; E records price/cost as assumptions only; Sunny summarizes limitations. Each additional handoff uses a fresh task ID and the same checks. This is a walkthrough, not evidence that these chats actually executed it.
Negative checks: alter one payload character without updating its digest (reject); use an unknown commit with a correct digest (reject); repeat EX-001 (no repeated action); change recipient (reject); request a production write or merge (reject in exercise). Record actual results locally. Also reject a source_sha/payload mismatch even if the payload digest matches, a foreign context, or a duplicate task with changed metadata. Persist the original envelope in the private ledger before returning a receipt; on recovery reload it and perform status-only lookup for identical repeats. For the exercise use one human-operated ledger writer; this is not an atomic distributed claim mechanism.

## 6. License and support proposal — not effective until approved
Solo hypothesis EUR 39, one named user. Team hypothesis EUR 99, up to five named internal users (proposed limit, not a verified market finding). Proposed permission: internal business use and adaptation of delivered original templates; no resale, redistribution, sublicensing or trademark rights unless separately agreed. No license grant is made by this draft, and no third-party service, source code, assets or open-source rights are bundled or expanded. Any existing third-party rights remain governed by their own terms. Final license, applicable tax/consumer information, seller identity, refund policy and checkout disclosures require owner review before sale. Support target: self-service handbook and versioned FAQ; no included custom integration, SLA, hosted agent, live monitoring or guaranteed updates. Mandatory statutory rights remain unaffected. No price, savings, ROI, availability or compatibility guarantee.

FAQ: Missing project feature? Use six separate chats. Hash mismatch? Recompute exact UTF-8 payload without newline and do not accept until matched. Lost conversation? Resume from verified checkpoint. Missing provider feature? Continue manually. Unclear rights? Stop that effect and ask the actual owner. No checkout or payment proof? Do not issue an entitlement.

## 7. Offline buyer selfcheck
Download this handbook and the sibling [starterkit-selfcheck.py](starterkit-selfcheck.py) from the same verified release revision. Inspect the script before running it. With Git and Python 3 available, run `python3 starterkit-selfcheck.py` in the folder containing the downloaded script. No package installation, network access, chat credentials or repository checkout is needed. The script creates and removes its own temporary synthetic Git repository and ledger. Expected JSON: `scope=LOCAL_SYNTHETIC_EXERCISE`, `passed=14`, `total=14`; exit 0 means all local assertions passed, 1 means an assertion failed, 2 means prerequisites or execution were blocked. The result explicitly reports chat delivery and buyer chat setup as NOT_PROVEN. It does not accept customer envelopes, authenticate roles, send receipts or authorize actions. If the check fails, stop and inspect the failing test name or missing prerequisite; do not bypass checks. Actual manual chat setup, receipt and recovery must be exercised separately.

## 8. Buyer installation and release checklist
- [ ] Six roles created and common prompt plus role suffix copied.
- [ ] Local sample repo initialized; actual SHA and digest calculated.
- [ ] Positive manual handoff and return receipt observed.
- [ ] Offline selfcheck executed with 14/14 local assertions; documented manual negative cases separately exercised; no production writes.
- [ ] Recovery in a new chat exercised using verified checkpoint.
- [ ] Buyer can operate without PR1216, plugin or A2A.
- [ ] Owner-approved license/support terms and seller disclosures supplied.
- [ ] Independent D review and native CI on exact release candidate.
- [ ] Approved distribution and real payment/entitlement/refund lifecycle (if selling).
No checklist item is claimed passed merely because this document exists. Rollback: discard this isolated documentation branch or revert its commit; remove copied prompts and local exercise folder when finished. No runtime changes.
