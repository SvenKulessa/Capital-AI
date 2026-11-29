# Rusti – CAPITAL_AI_INTELLIGENCE_WORKER@1

Offline candidate only. Rusti (Paris) uses Tokio, the asynchronous Rust runtime, not a geographic endpoint. Existing market rights HOLD and #913 HOLD remain unchanged.

## Recovery
Legacy startup attempted NATS before the healthcheck. Default/bootstrap now makes no NATS connection, has no inbound listener and requires no disk. Explicit CAI_WORKER_MODE=nats retains legacy transport for authorized synthetic CI; real market activation remains held. Bootstrap healthcheck is a configuration probe, not live provider or persistence attestation. SIGTERM exits cleanly; unknown modes/arguments fail closed.

## Combined candidate
The existing glibc LangGraph worker Dockerfile has an opt-in intelligence target reusing the pinned Python dependency set and static Rust build. The original default target is unchanged. Only one execution mode is active at a time (bootstrap or offline research); offline requires the original private mount and enable flag, rejects legacy NATS environment and does not admit controller signing. No Git mutation tools, provider credentials, exporter, additional services or LLM are enabled. Git CLI and OpenTelemetry SDK/exporter require pinned supply-chain and authority evidence; structured bootstrap logs do not prove telemetry delivery. Controller deployment requires independent key isolation, persistent replay store, final main binding and #1036; no keys are generated or copied by this candidate.

## Storage migration decision
The live webservice references /var/data/capital-ai-private-blueprints, /var/data/capital-ai-private-knowledge and /var/data/capital-ai-growth-evidence. Actual disk contents/usage are not proven by repository code. Before a disk change: owner-authorized read-only runtime metadata (mount identity, sizes/counts only, no customer data or keys), encrypted backup and restore test, verify every consumer and document migration decision. Never delete/detach/shared-mount based on assumed emptiness. Existing offline worker requires /var/lib/capital-ai-agent as actual mount, mode 0700, UID 10001, checkpoints/inbox/approvals private; verify fresh mount ownership and initialization. Start inert without disk first; switch offline only after mount evidence and existing gates. Restart persistence and actual Render readback remain required. No storage mutation here.

## CI and runtime
Existing provider bridge workflow validates locked Rust tests, bootstrap without network/disk, legacy synthetic NATS/Valkey roundtrip, combined candidate imports/offline RAG and fail-closed mount check, and scans. Existing LangGraph candidate CI tests original default image. No new required check or scanner exception. Render auto-deploy stays off; no paid activation. 512 MiB / 0.5 CPU: one task at a time, no local model; measure RSS before activation.
