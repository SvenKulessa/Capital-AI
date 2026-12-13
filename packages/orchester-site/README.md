# CAI Orchester Site + MCP plugin

Private stateless control center requested by the owner on 2026-12-13. Companion to Capital-AI PR1216 (MCP Apps UI), PR1229 (disabled Render A/B transport) and PR1231 (governance). Does not replace or activate their runtime.

## Behavior

- Configured A–E and Sunny roles, manual resume prompts.
- Four MCP tools: `orchester_status`, `orchester_roles`, `orchester_prepare_handoff`, `orchester_validate_handoff`.
- Pure A/B read-only Git-reference envelopes; SHA-256 binds exact UTF-8 `git:<40 hex>` bytes, compatible with the evidence-reference format in PR1229.
- Schema and reference digest validation does not authenticate sender/recipient, retrieve the Git object, verify its content, provide a claim or prove an ACK.
- Snapshot is pinned to Main d3c0e817073871afaca811d72695f47b6bf64f09 and the recorded PR heads. No live polling, CI claim or automatic refresh.
- Personal Site access comes from Sites gateway authentication. Tool execution requires gateway user identity. Public protocol discovery/catalog contains only static metadata. No provider credentials or personal data in responses.
- No database, queue, events capability, subscriptions, outgoing backend requests, LangGraph, telemetry or scheduler.

## Validation

Node 22+ with Web Crypto: `node --test worker/index.test.js` (15 tests).
Build: `bash scripts/build.sh` then `node scripts/validate-artifact.mjs`.
The server is a dependency-free Cloudflare Worker ESM with a default fetch handler. All runtime assets are embedded in worker/index.js.

## Sites deployment

Use the existing Site identity and source credential. Do not register another Site on resume. Set `.openai/hosting.json` to the actual project ID and `capabilities: ["mcp"]`; omit unused storage bindings. Publish owner-private through the normal Sites source workflow. MCP endpoint is `/mcp`; publishing provisions the Site's own personal plugin. Read back plugin ID, exact MCP URL and OAuth resource through Sites. These are not shared rights with any backup plugin. Installation/connection and live tool execution are separate acceptance steps.

Owner requested creation of this distinct companion Site and plugin; earlier read-only account-admission work did not authorize changes to an existing backup connection. That connection remains untouched. Publishing this companion does not authorize activation of PR1229, production data migration or arbitrary prompt execution.

## Remaining transport acceptance

A/B target-chat addressing, distinct authenticated principals, atomic claims, tenant isolation, replay protection, authenticated result ACK and roundtrip require independent runtime evidence before activating the existing Render broker. No unsupported Events API is advertised here. Extend to C–E only after A/B acceptance.

## Costs and rollback

Additional budget is 0 EUR. No paid add-on, subscription, storage or secret configured. Account hosting quota and future price entitlements remain NOT_PROVEN; this implementation makes no unlimited/free hosting claim. Stop before any paid upgrade.

Rollback: restore the previous saved private Site version, or unpublish this new Site; revert the isolated source PR through the normal protected-main process. No broker data to migrate and no credentials to revoke in this implementation.

## CAI-EIF Integration Control Center (unpublished E01)

Task `CAI-ORCHESTER-EIF-DASHBOARD-E01` extends the existing private Site in its existing source/PR scope. The homepage contains five engine evidence views, A–E/Sunny, unchanged SEC01–SEC07, SHA/PR links, last evidence timestamp, manual Refresh, live-roundtrip/ACK status and hosting unknowns. Original manual handoff and role prompts remain under `/handoff`. No plugin tool, permission, transport, subscription or activation endpoint added.

### Percentage meaning

`EVIDENCE_STAGE_COVERAGE@1`: verified criteria divided by the five explicitly requested evidence categories, equally counted: CODE (contract-referenced source inventory), CI (both required checks on the exact component SHA from the GitHub Actions App), MERGE (current main source inventory or candidate merge with verified ancestry), DEPLOYMENT (component-specific provider/image provenance), RUNTIME (complete engine acceptance). Unknown criteria stay in the denominator, failed evidence is not credited. This is a **proof coverage ratio**, not an estimate of engineering effort or the completeness of an entire engine. The full integration percentage is NOT_PROVEN while complete engine acceptance is unavailable. The UI states both facts. Social's existing passDefinition and BLOCKED declaration remain visible; a source snapshot cannot clear them or the seven security findings. None of the current engines is COMPLETED.

The initial minimized source snapshot is a real GitHub connector read, not sample data. Its own timestamp and heads are retained. The original engine catalog's historical blob IDs are not reused as current evidence: paths are re-resolved in complete current SHA-bound trees. Open PR inventory is explicitly bounded and completeness disclosed.

### Read-only Refresh

`POST /api/dashboard` requires the existing Sites authenticated-user header and same-origin requests. It accepts exactly `{}`. All provider targets are server-owned constants. Server code reads the public GitHub repository through unauthenticated GET APIs and the existing public Render `/healthz`; no visitor tokens, cookies, service credentials or backup-plugin rights are copied. Source metadata is bounded, redirects rejected, requests time out, and main is read again to reject mixed-main projections. CI source ambiguity, wrong SHA/App, pagination gaps, rate limits and provider failures stay unproven. The last displayed snapshot is retained with a stale warning after a failed Refresh; Refresh does not run on a timer or automatically on load.

The existing protected `/api/profile/growth-intelligence/engine-readback` is identified but is not called with Site identity. No Sites-compatible private connector eligibility endpoint is available in this session. No private connected-app access is bypassed; only public GitHub/health reads are used. Hosted visitor refresh/consent remains NOT_PROVEN until an independently authorized future publication and live check. Existing backend readback is a build-artifact projection and cannot itself prove full engine runtime acceptance.

Quota remains NOT_PROVEN: Sites metadata exposes no remaining usage. The 5 GB Render mount is separately labelled configured disk capacity, not Sites quota.

### Validation and publication boundary

Run `node --test worker/*.test.js`, `bash scripts/build.sh` and `node scripts/validate-artifact.mjs`. Build copies only the four runtime modules, excluding preview scripts and tests. The dependency-free local preview is `npm run dev`; `/__qa/mobile` provides a same-origin 390px iframe for layout QA only and is absent from production Worker routes. Local preview deliberately has no forged Sites user identity; Refresh is denied and retains the snapshot. Real public GitHub/health reads are tested separately through the actual collector. This does not establish hosted session authorization, runtime acceptance, screen-reader certification or physical Android-device testing.

Do not publish, install, enable publish-on-push or activate transport without separate Owner approval. Save the source candidate only. Rollback by reverting the isolated dashboard source commit or restoring the existing private Site version after a separately authorized publication.

## E04: SHA-bound GitHub refresh (save-only)

The dashboard keeps the existing Universe layout and adds a focus table for #1216, #1229 and #1231. The table reports the confirmed HEAD, draft/open/closed/merged state, exact-HEAD PR workflow results, and required check status independently. Workflow counts use the latest run per workflow for the same repository/PR/head and exclude the separately displayed CodeQL gate. A missing or changed PR cannot inherit Main evidence. The collector reads active Main ruleset #24259174 and expects Docker Security Gate, Domain Governance and CodeQL with their respective GitHub App origins. Ruleset drift, ambiguous checks and inconclusive reads remain NOT_PROVEN. No visitor credentials are forwarded.

The evidence timestamp is explicit, snapshots are labelled as saved, and the browser marks evidence older than 30 minutes as stale on load, focus or visibility change. Failed refreshes preserve the last displayed snapshot. Refresh is manual; there is no polling or scheduler.

The native Sites MCP catalog exposes only the four original tools, unchanged. Local discovery advertises tools only and rejects all three Events methods with JSON-RPC Method not found. The existing Render broker remains the candidate; no proxy, subscription, second storage, transport activation or delivery is claimed. SEC01–SEC07 remain open.

Save the candidate only. Do not publish, activate or change the current audience in this step.


## Refresh sign-in recovery

Anonymous visitors of the public Site retain the read-only snapshot. Refresh stays behind the existing Sites authenticated-user identity. The toolbar now offers the platform-owned, same-origin `/signin-with-chatgpt?return_to=%2F` link with top-level navigation; a 401 explains this personal step and preserves stale data. No OAuth server, login handler, proxy token, credential storage, anonymous refresh grant or automatic navigation was added. The exact return path is fixed. Authenticated refresh hides the redundant sign-in link after success.
