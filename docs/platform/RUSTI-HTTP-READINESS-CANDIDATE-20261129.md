# Rusti HTTP readiness slice (DRAFT_ONLY)
Parent: #1037 f8adb97a0579e3276b9df60e1171151f8c3ea207. Separate review slice, no duplicate deployed worker. Offline only. Existing market-data rights and #913 HOLD preserved. No NATS/Valkey connection, no provider execution, no live data, no commercial activation.
P1/P2: internal reliability and recovery candidate, not a sale candidate yet. Demand, price, conversion and unit economics NOT_PROVEN; no incremental spend admitted.
P3/P4: Axum HTTP, fixed mount /var/data, private UID 65532 directory 0700 and DB 0600, durable startup counter (not LangGraph checkpoints). Server auth only for GET /v1/status: 64 hex chars owner-provisioned secret, SHA-256 comparison constant time, no secret in logs. Public /healthz returns minimal readiness. No provider API, no write API, no tenant identity, no exporter, no CORS. SQLite startup increments a local counter; does not read existing application data. DB integrity and mount checks fail closed. Do not reuse old disk or attach to another service blindly. Render's public HTTPS terminator is assumed only after ingress verification.
P5: Generate and review Cargo.lock in authorized build environment; run cargo test --locked, clippy --locked, cargo audit, cargo deny and OCI SBOM/scan; synthetic restart, permission/symlink/disk-full checks, HTTP rate limits, timeout, resource/DoS tests, verify no NATS traffic and no credentials in logs. Current sandbox lacks Rust compiler and registry access; no compile, lock or runtime claim. Existing provider bridge workflow must be extended to cover the candidate separately from legacy image before eligibility. Dockerfile intentionally requires lock. SQLite file metadata checks assume isolated single-service mount; verify no competing writer and restore. Check actual disk capacity, permissions and ownership in Render.
P6: Blueprint is un-applied; no deployment/paid provision. Verify 15 EUR Render cap including tax, builds and exchange rate; no market data or sales. Owner-authorized secret provisioning and persistent disk verification before activation. Never accept arbitrary provider calls or treat shared bearer as tenant auth.
P7: Readback health/boot count after restart and backup restore; track uptime, latencies, errors, resource use without PII. Separate LangGraph checkpoint adapter and external telemetry remain NOT_PROVEN. Valkey cache stays independent.
Sources: https://docs.rs/crate/axum/0.8.9 ; https://docs.rs/crate/rusqlite/0.43.0 ; https://render.com/docs/disks .

## EVOLVE 2026-11-29: independent HTTP path
#1037 remains a separate legacy/bootstrap candidate. CI 46289204965 revealed RustSec RUSTSEC-2026-0620, -0382, -0592, -0381 and Tokio -0386. No advisory is suppressed. Do not import the NATS lock graph into HTTP. Retarget #1041 to main 45aac565bc1d23876842d4fbef2886de1fdc23b7; preserve previous commits and #1037 branch. Tokio 1.54.1 addresses the observed unsoundness advisory. Hyper HTTP/1 header buffer 8192 bytes, max 32 headers, 2s read deadline, 5s connection deadline, 32 concurrent connections, global 64 accept/s fixed window, no keepalive, reject request bodies. These are candidate controls, not proven ingress-level rate limiting or tenant IAM. SQLite no-follow, exact private modes, file size ceiling, strict local startup counter and transaction. Native SQLite version exposed only on authenticated status. No actual 5GB disk claim, no production backup or migration. CI resolves a missing lock with read-only permissions and emits a public lock receipt; final acceptance fails if lock is not committed and unchanged. Locked tests, Clippy, RustSec, cargo deny, local loopback container restart, resource sample, Trivy and SBOM are independent scope. Existing legacy security workflow and #913 HOLD unchanged. No provider, paid resource, deployment or publication. Source evidence: https://rustsec.org/advisories/RUSTSEC-2026-0386 ; https://docs.rs/hyper/latest/hyper/server/conn/http1/struct.Builder.html .

### Lock candidate evidence
Run 46313771234 job 141505856215 generated 74 lock packages, SHA-256 ed2be5c1101697e6de5d5aae65c31c04d9342cc1dacf698deabb61a8ea7e5f43. Exact CI stdout bytes verified against the recorded SHA-256; tracked Cargo.lock contains only registry packages, no NATS/NKey/curve25519. Three Rust tests passed; Clippy rejected print_literal, repaired in this commit without weakening -D warnings. Audit, deny, OCI, local container restart and actual Render mount remain pending. Base synced to 35c49ad33b556df43d254c7d6ee2d8c6df217514 (unrelated vocabulary merge). No commercial activation.

## Startup diagnosis — 2026-12-02

Readback at main `d34a7cc081e0f2c988de0d6638068782916c11e4`: service
`srv-dc83ipnlot8c73fc3pag`, deploy `dep-dc83iqflot8c73fc3rd0`, build
`bld-dc83iqflot8c73fc3rdg`. Render reports the build succeeded (3 Rust tests,
locked release build and image export), then `update_failed` / exit 1.
The legacy `RUSTI_HTTP_STARTUP_BLOCKED` line does not identify the cause.
Actual token configuration, mounted UID/mode and internal HTTP readiness
remain NOT_PROVEN. This is a private service, not a public web endpoint.

Startup now emits a single bounded JSON `CAPITAL_AI_RUSTI_EVENT@1` event,
`event=startup_blocked`, with static `stage` and allowlisted `code` only.
No raw error, environment value, token or token hash is logged. Store
admission completes before binding TCP, preventing a TCP readiness probe
from accepting an instance whose disk has not passed validation.

| Code | Next targeted readback |
| --- | --- |
| `AUTH_CONFIG_MISSING` / `AUTH_CONFIG_INVALID` | Verify the existing service secret is present and matches the unchanged 64-hex contract through an authorized secret UI; never export its value. |
| `HTTP_MODE_NOT_ADMITTED` / `PORT_MISSING` / `PORT_INVALID` | Verify non-secret runtime configuration against the Blueprint (`offline`, port `8080`). |
| `PERSISTENT_MOUNT_NOT_PROVEN` / `PERSISTENT_MOUNT_ANCESTRY_DENIED` | Verify the exact dedicated mount and absence of symlink ancestors. |
| `PERSISTENT_MOUNT_PERMISSIONS_DENIED` / `PRIVATE_DIRECTORY_NOT_ADMITTED` / `PRIVATE_DATABASE_NOT_ADMITTED` | Read actual ownership, modes and file type first. Mount/private directory must remain UID 10001, mode 0700; DB mode 0600. No automatic chown/chmod, root runtime or guard relaxation. |
| `STORE_PERMISSION_DENIED` / `STORE_PATH_MISSING` / `STORE_OPEN_FAILED` | Obtain a restricted mount/SQLite diagnostic; arbitrary filesystem/SQLite text remains out of application logs. |
| `PORT_BIND_FAILED` | Verify actual listener configuration; Dashboard discovery port alone does not establish runtime `PORT`. |
| `BUILD_SOURCE_SHA_NOT_PROVEN` | Check the existing immutable build-source binding. |
| `DATABASE_INTEGRITY_FAILED` / `BOOT_COUNTER_LIMIT` | Preserve the disk; investigate recovery before any data mutation. |

Successful admission logs `offline_http_ready` with the actual listener
port, `persistentStoreReady=true` and baked source SHA. This is process
evidence; separately verify internal `/healthz`, authenticated `/v1/status`,
and persistent boot count on an authorized restart. Provider execution and
commercial activation remain false. The existing CI adds exact-code
negative container tests and checks readiness-event fields, retaining the
locked dependency/security/isolated restart workflow. This change does not
provision a resource, change a secret, alter the Blueprint, or trigger a
manual deployment. Source: Render MCP build/deploy/log readbacks in this
task; code and tests in the same commit.

## Render-native maintenance candidate — 2026-12-02

Evidence baseline: main `1a850df9215317e5a63b341d4eb8b5801d5ae8b7`,
service `srv-dc83ipnlot8c73fc3pag`, disk `dsk-dc83ipvlot8c73fc3q0g`,
deploy `dep-dc844rbm8hqs73e4hj6g`: build succeeded, startup blocked
by PERSISTENT_MOUNT_PERMISSIONS_DENIED, exit 1. Actual UID/GID/mode and
disk contents are NOT_PROVEN. Do not remove/recreate the disk or change
the private service, instance count, plan, region, provider mode or token.

Use Render-managed SSH/Shell, CLI and the existing MCP/API control plane.
Render requires shell utilities and a private ~/.ssh directory for a
non-root Docker user; minimal scratch/distroless images do not support
its shell. Disks are accessible only on the service instance at runtime,
not build, pre-deploy or one-off jobs. The initial deploy hook is too late
for this failure. Official references: https://render.com/docs/ssh ,
https://render.com/docs/disks , https://render.com/docs/docker ,
https://render.com/docs/blueprint-spec .

The candidate replaces the final scratch stage with digest-pinned
Alpine 3.24.4 (official multi-platform index), uses the existing security
floor and scans the actual OS packages in the existing CI. Default Docker
user stays 10001:10001 with /bin/sh and a 0700 /home/rusti/.ssh. No SSH
server or public port is added. Code/entrypoint are root-owned 0555.
Rust dependencies, offline mode, bearer auth, mount and SQLite checks
are unchanged. Render SSH and SFTP live capability is NOT_PROVEN until
the running service is verified. No private key or token enters Git,
logs or an ACOPY receipt; use existing owner-authorized SSH identity.
ACOPY LOCAL_INBOX_ONLY remains in effect; no remote transfer activation.

### Explicit exceptional recovery (not normal runtime)

There is no automatic chown/chmod in the normal non-root mode. The
temporary maintenance build requires both a reviewed build argument
RUSTI_RUNTIME_USER=0:0 and an explicit runtime environment value
RUSTI_STORAGE_INIT=repair-empty-mount-v1. Render translates non-secret
environment variables to Docker build args as documented. Do not set
either on the service until required checks, independent security review,
backup/empty-disk admission, owner scope and incremental build cost
are proven. The root image configuration is temporary and must not be
treated as a permanent SSH or deployment solution. Do not unlock root
for SSH. The script confirms the exact runtime mount and non-symlink
ancestry; only an already admitted mount or an empty root-owned mount
with mode 0700/0750/0755 is accepted. Unexpected content, including any
unexpected filesystem metadata, blocks recovery without recursive
changes, deletions, or copying data. Only the exact empty mount directory
can be changed to 10001:10001 / 0700. No application listener opens as
root: exec su-exec drops to UID/GID 10001 and then the original Rust
startup performs unchanged store/auth checks. A partial failure must
be inspected, not retried blindly.

Recovery sequence after approval: preserve the disk and read the
current Render configuration and cost ledger; deploy the reviewed commit
once with the two explicit values, check the sanitized storage-init and
offline_http_ready receipts, exact source SHA, and internal health.
Then restore RUSTI_RUNTIME_USER=10001:10001 and RUSTI_STORAGE_INIT to
empty (or remove both keys through the authorized UI/API), redeploy the
same reviewed code and verify non-root image metadata and PID 1,
authorized Render SSH, internal /healthz and authenticated /v1/status,
restart persistence and resource metrics. Render CLI/API/MCP readbacks
are complementary; MCP does not provide an arbitrary SSH executor.
No direct production Git mutation, no new SSH key without owner
authorization, no RAG/LangGraph persistence claim from the readiness
counter alone. Rollback: disable recovery variables and revert the
scoped commit through existing gates; preserve disk and inspect
metadata/backup before any recovery action. NATS/Valkey/provider and
commercial activation HOLDs remain. If the mount is not admitted, use
Render support with sanitized mount evidence instead of weakening guards.

Existing synthetic CI must verify non-root shell prerequisites, denial
without explicit recovery opt-in, denial without a mount, denial for a
nonempty mount, exact mount repair, PID 1 effective UID/GID and capability
drop, existing authentication/negative/restart tests, OCI scan and SBOM.
No runtime/CI success is asserted by this design receipt.
