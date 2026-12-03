# Rusti controlled teardown and staged rebuild — 2026-12-03

Status: IN_PROGRESS / phase R0 started. This runbook is evidence and a scoped owner-requested work plan, not a new repository policy or required GitHub gate. Root AGENTS.md / SOLO_MAINTAINER_FLOW@2 remains authoritative. Primary PLATFORM, supporting TRUST and PRODUCT. Incremental paid activation: HOLD; no automatic budget increase.

## R0 — freeze and inventory (readback complete, physical teardown pending)

Baseline main: 99522cc29e0b0c5c75be08e11314906b5a0282eb.
- Render private service capital-ai-rusti-http, srv-dc83ipnlot8c73fc3pag, Frankfurt, 1 instance, 0.5c-512mb, autoDeployTrigger=off. Existing dedicated disk dsk-dc83ipvlot8c73fc3q0g, 5 GB, /var/lib/capital-ai-agent. Service not suspended.
- Dedicated legacy blueprint file deploy/render-rusti-http.candidate.yaml, blob ff24b2b98fe61eb79e5645a59a3d0c867a6eaefc. It still declares the old service, disk, Git build and manual secret. Blueprint integration exs-ID and autoSync NOT_PROVEN; autoDeploy=off does not establish autoSync=off.
- Render events: disk_created evt-dc83iq7lot8c73fc3qk0 (2026-12-02T15:29:44Z); four deploy_ended failures, latest evt-dc8bes83cfjs738nr43g, deploy dep-dc8bdbm8bjmc73d1bnc0, 2026-12-03T00:27:29Z, exit 1. Prior application logs show PERSISTENT_MOUNT_PERMISSIONS_DENIED. No successful deploy in retrieved history. No restore event in retrieved event page; backup and disk contents NOT_PROVEN.
- Do not infer empty storage from startup failure or prior emptyDir shell projection. Configured Render disk and runtime mount identity differ in evidence level.
- Preserve main web service srv-dau1rp893c1s73cdhm1g and its disk, root render.yaml, unrelated blueprints and provider resources. No NATS/Valkey/provider activation.
- No API for listing/deleting blueprints, suspending/deleting services or detaching/deleting disks exposed in current Render connector; exact blueprint can be inspected/paused if ID obtained. Owner dashboard/API action may be needed. No invented exs-ID.
- Existing PRs #1069 (alternative root initializer), #1075 (hybrid SSR), #1076 (read-only diagnostics) remain drafts; no concurrent edits to their paths. #1037, #1041, #1067, #1072 merged; #1070 superseded. Preserve Git history and all existing HOLDs. No blanket PR closure or reversion.

## R1 — preserve evidence and safely retire old infrastructure

1. Obtain dedicated blueprint ID from Dashboard, verify exact YAML path, managed service IDs and autoSync; if shared with other resources, do not disable shared integration. Pause only the dedicated old blueprint, then verify readback. Do not equate removal of a YAML declaration with deletion of provider resources.
2. Secure existing source refs, PR diffs, sanitized event and CI receipts, SBOM and artifact hashes using existing authorized evidence storage. Artifact metadata is not downloaded-byte verification. No secret values, raw tokens, SSH keys, pod identities or production data in Git; ACOPY LOCAL_INBOX_ONLY.
3. Identify the actual disk and contents read-only, obtain a verified recoverable snapshot/export plus restore receipt, or a verified empty/no-data receipt. If unavailable, keep disk and service deletion blocked; do not repair permissions or start a privileged container solely to infer emptiness. No unapproved paid resources.
4. Verify callers, internal DNS references, credentials, attached resource IDs and absence of required dependencies; preserve primary web app. Revoke/rotate only dedicated old-service credentials through authorized controls after checking consumers.
5. Unlink/delete only the dedicated old blueprint integration, confirm it cannot recreate the service. Remove legacy YAML in the scoped branch only after integration separation is verified; retain original Git commit. Provider deletion is separate from Git changes.
6. Detach/delete only the identified Rusti disk after step 3 and provider semantics are established; if Render requires deletion of the disk rather than non-destructive detach, explicitly record irreversible effect. Delete only the old private service after checking dependency impact. Record API/dashboard receipts, absence readback, and cost delta. No main-service deletion. Rollback before deletion: re-enable only reviewed configuration if authorized. After deletion: recovery requires preserved backup and newly authorized provisioning; no promise of automatic undo.

## R2 — deep source provenance review (no execution of untrusted code)

Pinned evidence baseline:
- HTTP Cargo.lock 38a2d12c899994ae599717e0b091c2e5bd2a8903; Provider Cargo.lock 1ce76fca1dae62512239394d172eaf76b108f699.
- HTTP main.rs a2fffb3ded91e74f24a9dbbab14656b28d1c657f; Dockerfile 9593a9d4d9d5cb98c73539ecafd54243dbf0f277; entrypoint f068d3f53377f2ac78f403f3e668ace744afef79.
- Prior provenance audit in chat: 168 unique external package versions / 151 names, 197 external lock entries, all index checksums matched, zero yanked; no downloaded archive-byte or publisher verification claimed. Reuse rather than rescan unchanged locks.
- Historical #1072 successful HTTP and provider runs 46948565031/46948565082; #1075 candidate 47010047719/47010047691; tested merge ref a439869e3f0c505d6c74cf4f2b2b3fb29a18101c, not current main. Main Docker run 47007308663 passed in prior audit. No live image attestation claimed.
- Investigate actual commit/author/signature chain, version-specific publisher and upstream refs, .crate archive integrity, build.rs/proc-macros/native C, unsafe/FFI, shell/privilege recovery, secret and network flow, license/NOTICE, OS and CI tool provenance. Review all directly affected files and diffs, especially #1069/#1072 overlap and #1075 queue/supervisor. Use static inspection and existing isolated synthetic CI, not production execution.
- Initial confirmed design gaps: HTTP requires mount before bind; build source is BUILD_ARG_UNATTESTED; root recovery path changes mount metadata; Alpine apk upgrade and su-exec version not fully reproducible; runtime TLS/transport and image digest unproven. These are findings/risk, not malware allegations. Do not weaken existing guards to make service start. Full publisher/third-party source audit remains NOT_PROVEN.

## R3 — minimal stateless private HTTP v2

Target capital-ai-rusti-v2, private service (pserv, not public web), Frankfurt, single 0.5c-512mb candidate subject to cost readback; no disk, shell, root init, SSH requirement, NATS, providers or public ingress. No automatic deploy or blueprint sync. Explicit stateless mode, no fake persistence/boot counter. Retain bearer auth, bounded HTTP, sanitized diagnostics and source identity; minimal public-to-private health response, authenticated status, providerReady=false. No fallback to old service or unauthorized data transfer.
Implement only after R2 scoped source review and conflict correlation. Reuse audited HTTP code where appropriate; remove disk and native SQLite from the stateless target dependency closure if no other usage, do not silently alter legacy or hybrid candidates. Test missing/invalid auth, multiple headers, no write/provider route, connection bounds, nonroot/capability drop, no disk/no root recovery, offline network behavior, no secrets/log leakage, stop/restart and resource caps. Tests in existing scope CI; no new required checks. Independent TRUST/QUALITY and native rulesets before any delegated merge.

## R4 — existing product pipeline, one artifact

Canonical product path docs/product/MONETIZABLE-PRODUCT-REGISTRY.md, GHCR Marketplace product pipeline: source -> build -> SBOM -> scan -> attestation -> immutable GHCR digest -> Render Blueprint -> runtime readback -> release evidence. Reuse .github/workflows/build-security.yml (blob c1abbb5a46fbda361ebd881fd0d980d39b4f0b96). Current publish job is explicitly dispatch-only on main and bound to ghcr.io/svenkulessa/capital-ai (main image). Do NOT publish Rusti over that image or change main-service handoff. Extend existing pipeline with a separately scoped Rusti artifact only after reviewing contract, package visibility/rights, cost and existing gates. Build once; exact scanned artifact, SBOM and verified attestations must bind same OCI subject digest; do not substitute ZIP/config digest for manifest digest. No public publish or workflow dispatch from this planning slice.
Blueprint installation product: separate versioned path, runtime=image, image.url bound to verified manifest digest, pserv, region/plan explicit, no disk or dockerfilePath, autoDeployTrigger off, secret provisioned out-of-band, manual blueprint autoSync=false at integration level. No executable YAML with a fake digest; render the installable template only from admitted evidence. Existing registry credentials reuse requires confirmed package access, no secrets exported.

## R5 — manually install and verify

After R1 retirement, R2 source acceptance, R3 tests, R4 artifact proof and cost/owner authorization, preview only the dedicated new blueprint, inspect resource diff (exactly one private service, no disk, no changes to primary app), approve manually only after reviewed plan. Verify provider readback of image digest, source, service identity, private reachability, authenticated/unauthenticated status, process privileges and resource metrics. Check no accidental public endpoint or provider activation. Rollback to a verified prior v2 digest or remove new resource under authorized scope; no resurrection of unsafe old recovery path. No production success claim from CI. Commercial activation separate HOLD; internal reliability product, demand and ROI unproven.

## Current receipt

R0 inventory VERIFIED; R1 actual blueprint/disk/service mutations BLOCKED (identity, recovery, tool capability); R2 partial audit evidence reused; R3-R5 PENDING. No new builds manually triggered, no Render mutations, no publishing, no paid resources created. Existing PR CI may run under repository configuration; no dispatch/rerun. No independent quality delegation yet. Next checkpoint RUSTI_REBUILD_R0_DOCUMENTED_R1_BLOCKED. Record new receipts in this PR, avoid parallel overlapping source edits.
