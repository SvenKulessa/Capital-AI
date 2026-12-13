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
