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
| `PERSISTENT_MOUNT_PERMISSIONS_DENIED` / `PRIVATE_DIRECTORY_NOT_ADMITTED` / `PRIVATE_DATABASE_NOT_ADMITTED` | Read ownership, modes and file type. Mount/private directory must remain UID 10001, mode 0700; DB mode 0600. The bounded maintenance launcher below can initialize a fresh mount; it never recursively changes stored data. |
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

## Owner-directed disk maintenance — 2026-12-02

The owner commissioned execution of the mount-rights correction and a future
Acode / Render API / MCP maintenance path. Observed deploy
`dep-dc844rbm8hqs73e4hj6g` accepted the corrected token but failed at
`PERSISTENT_MOUNT_PERMISSIONS_DENIED`. A shell cannot be assumed in the
scratch image. Build/pre-deploy and one-off jobs cannot access this disk.

The same fixed-path scratch image now starts a small static Rust launcher
as UID 0 **only before the application starts**. It proves the exact mount
from `/proc/self/mountinfo`, rejects symlinks and unsafe parent directories,
opens a no-follow directory descriptor and binds metadata changes to its
inode. A mount not already owned by UID 10001 (group 0 or 10001) must be
empty, except for an empty root-owned `lost+found` with mode 0700. This
supports fresh platform-created disks without guessing their numeric owner.
Unknown contents under unadmitted ownership and special permission bits stop the
process. There is no recursive chown, deletion, migration or provider call.
Mount metadata is initialized to 10001:10001 / 0700 through the descriptor;
existing admitted application data is untouched. Repeating initialization
does not touch SQLite or increment its boot counter.

Before exec of the fixed HTTP binary, the single-threaded launcher clears
supplementary groups, all capability sets including the bounding/ambient
sets, all real/effective/saved UIDs/GIDs and enables `no_new_privs`.
The application independently verifies UID/GID 10001, no privileged groups,
zero capability sets and `no_new_privs` before opening the store or socket.
Bypassing the launcher to run the HTTP binary as root fails closed. No shell,
arbitrary command, dynamic mount path or privileged HTTP maintenance API is
introduced. NATS remains disabled and no NATS configuration is changed.

### Automation surface

| Caller | Existing operation | Observable result |
| --- | --- | --- |
| Render MCP | `trigger_deploy` for existing service `srv-dc83ipnlot8c73fc3pag`, workspace `tea-d90o4rj7uimc739i86ug`, retaining cache | The same bounded initializer executes before the server. Poll deploy to terminal state and read `disk_admitted` / `offline_http_ready` logs. |
| Render API | The existing service's deploy endpoint and deploy/log readbacks, using an existing privately stored API credential | Same initializer; no new service, disk, permission grant or scheduler. API adapter execution is not claimed by unit/CI tests. |
| Acode | Existing LOCAL_INBOX_ONLY dispatcher / ACOPY around noninteractive, sanitized Render control-plane calls | Reuse the same service and operations. Device authentication, wrapper integrity and actual device readback remain separately required; never capture secret entry. |
| Offline maintenance command | `/usr/local/bin/rusti-disk-bootstrap --inspect` or `--initialize` in an authorized container context with the same disk | Bounded JSON metadata or idempotent initialization only; neither action starts HTTP. No shell is required. |

Default deployments perform initialization followed by the non-root server;
no dashboard maintenance-mode switch is needed. A separate service cannot
share this disk. Do not mount production disks in CI. The existing CI uses
only a temporary synthetic mount and now proves fresh root-owned-disk
initialization, refusal of nonempty unadmitted mounts, missing-capability
rejection, direct-root-server rejection, irreversible privilege drop,
unchanged DB bytes across initialize-only, restart persistence and the
existing auth/security checks. Image Config.User=0 describes the launcher,
not the serving process; process-level proofs replace that insufficient
metadata-only assertion. No policy or required gate is weakened.

Cost/resource scope: existing one-instance 0.5 CPU / 512 MiB service and 5 GB
disk only. No added resource or schedule. Existing owner budget remains
binding; deployment success and actual runtime identity/persistence require
separate provider readbacks. Source: https://render.com/docs/disks.md and
the observed deploy/log receipts; libc 0.2.191 was already in Cargo.lock and
is now a direct pinned dependency without changing its bytes or version.
