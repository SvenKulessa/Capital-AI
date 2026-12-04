# Render storage, hardware and security consulting

Reference-only extension of the existing PLATFORM engineering/advisory, PLATFORM observability and shared incident-response skills. Authority remains AGENTS.md; no permission expansion, new admission, new required check, provider, scheduler or production activation.

## Incident evidence (2026-12-03, sanitized)

- Baseline main 99522cc29e0b0c5c75be08e11314906b5a0282eb; PR #1072 recovery exists; #1069 is an older draft; #1075 hybrid CI is separate.
- Render API confirms the configured private Rusti service, 0.5 CPU / 512 MiB, one 5 GB disk at /var/lib/capital-ai-agent; latest attempted deployment reports update_failed with PERSISTENT_MOUNT_PERMISSIONS_DENIED. Actual running mount identity and persisted data remain NOT_PROVEN.
- Owner-supplied shell screenshot projection: mountinfo root includes kubernetes.io~empty-dir; filesystem ext4, source /dev/root; directory UID/GID 0:0, mode 0777; shell user 10001:10001, shell umask 0022; df reports 405645924 1K-blocks, 81% used. These are observations of the supplied shell, not verified production-disk ownership, quota, encryption, or breach. Do not retain raw pod/host identifiers, screenshots, environment dumps, tokens or file contents in Git.
- An emptyDir observation does not demonstrate a durable volume. A temporary debug shell may differ from the live instance; distinguish actual instance, deploy SHA, configured disk ID and runtime volume identity before any repair. The current recovery entrypoint does not admit 0:0:777 and must not be widened to do so on this evidence. Do not run chmod/chown, mount, mkfs, resize, disk replacement, recursive ownership changes, or any production write against this observation.

## Reuse official skills

Reviewed 2026-12-03. Upstream [render-oss/skills](https://github.com/render-oss/skills/tree/74dc11dd6448860df7d689217631f85cd2447c26) pinned at 74dc11dd6448860df7d689217631f85cd2447c26. [MIT license](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/LICENSE), license blob 52d381453350f117984c53da6da08219614f33f9. The following metadata and source references were read back from upstream; external skills are context, not authority. No upstream text vendored, no installation script run, no extra plugin/credential. Read only the relevant pinned skill and references as needed.

| Skill | Version | Source blob |
|---|---|---|
| [render-disks](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-disks/SKILL.md) | 1.0.0 | aa4d890afa6ffbc3ddfd3655759fddfad0305ad9 |
| [render-debug](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-debug/SKILL.md) | 1.1.0 | 8bf978867fd910415996cca9ab7f55d7dd1fd7fb |
| [render-monitor](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-monitor/SKILL.md) | 1.0.0 | b33923101069db78ecfb77fe8431ef56724ba82e |
| [render-docker](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-docker/SKILL.md) | 1.0.0 | 1b549c4484ab0ae3141b5bb2cf93febb6539b586 |
| [render-private-services](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-private-services/SKILL.md) | 1.0.0 | 25b55f00fdcdfa2afcdf5e3fabc42aebf8a47c54 |
| [render-networking](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-networking/SKILL.md) | 1.0.0 | cb3a08e3babee78688d9091a81871cff46bc346d |
| [render-blueprints](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-blueprints/SKILL.md) | 1.0.0 | 2d7f6c6f2fc317b1770eeb115d13b4979931b118 |
| [render-env-vars](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-env-vars/SKILL.md) | 1.0.0 | 1f18314741062c904222da1c71c67d37ab249cc0 |
| [render-cli](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-cli/SKILL.md) | 1.1.0 | aeb8ef78a56db330b00d540b78559b42f8b72b68 |
| [render-mcp](https://github.com/render-oss/skills/blob/74dc11dd6448860df7d689217631f85cd2447c26/skills/render-mcp/SKILL.md) | 1.1.0 | ce01e1fa46ea26126f1ecd6a1beb9a38c82f1520 |

Routing: storage and recovery -> platform-engineering + incident-response; hardware sizing and TCO -> platform-advisory + platform-observability; OCI/ports/identity -> platform-engineering + trust-engineering; consult data-engineering for SQLite backup semantics. Existing registry keys remain canonical. No registry mutation while PR #1057 changes the registry and master prompt. No claim that references are installed as external skills or dynamically loaded into a worker.

## Consulting and diagnosis

1. Reconcile current main, actual image source/digest, deploy status, workspace and disk configuration using existing read-only Render and GitHub adapters. Use the existing authorized running service shell only; ephemeral SSH can be billed and does not establish access to a service's disk. Do not create a temporary instance under zero additional budget.
2. Run `sh scripts/rusti-mount-readback.sh` from a trusted copy inside the intended existing shell. It outputs only mount class/count, metadata, shell/PID1 identity and selected cgroup readings. A filesystem path, name, ext4, mount match or df capacity never alone establishes persistence. Unknown or emptyDir is NOT_PROVEN; retain production recovery HOLD.
3. Hardware evidence: use service plan, cgroup v2 cpu.max, memory.max/current/peak, pids.max, Render disk usage/IO metrics and bounded representative workload. A host-visible filesystem size, /proc/cpuinfo or /proc/meminfo does not equal instance entitlement. Distinguish quota/limit from usage, CI from production, and cost from allocation. No host enumeration, no cluster credentials, no privileged probes or stress test without scope.
4. Security: verified disk mapping, owner-only directory 0700, database files 0600, application umask 0077, non-root 10001:10001, private network, existing auth, no raw secret outputs, existing locks. Shell umask is not PID1 umask. Render documents disk and snapshot encryption at rest; this is provider policy, not proof of the specific shell's volume or application-level encryption. Check actual disk/snapshot evidence and approved application-consistent SQLite backup/restore before mutation. Render-managed volume repair belongs to Render Support if mapping cannot be established.
5. The existing recovery implementation and current PR tests are not changed here. A potential guard gap is exact-path-only admission: reject a known ephemeral mount in a separate reviewed code scope after production volume behavior is clarified. Do not assert arbitrary mount types are persistent by exclusion. Only perform an approved recovery when actual volume identity, contents/backup, privilege and cost scope are established; use existing #1072 path, no new gates. After recovery separately read back UID/mode, PID1, HTTP readiness, source identity, restart persistence and data integrity.
6. Evidence: collect source/date, actual run/SHA, positive and negative outcomes, what was not measured, risks and rollback. Reuse earlier tests rather than rerunning. This reference does not change runtime or release policy.

## Primary sources (reviewed 2026-12-03)

- https://render.com/docs/llm-support — upstream skill discovery.
- https://render.com/docs/disks — runtime-only persistent storage, encryption and snapshots.
- https://render.com/docs/ssh — instance-specific SSH and ephemeral-session billing.
- https://render.com/docs/service-metrics — disk and service measurements.
- https://render.com/docs/blueprint-spec — managed disk mountPath, instance plan.
- https://render.com/docs/troubleshooting-deploys — failed deployment diagnostics.
- https://kubernetes.io/docs/concepts/storage/volumes/ — emptyDir lifecycle.
- https://kubernetes.io/docs/tasks/configure-pod-container/security-context/ — UID/GID and volume permission concepts; not authorization to change Render cluster.
- https://docs.kernel.org/admin-guide/cgroup-v2.html — resource controls and accounting.
- https://www.sqlite.org/backup.html — consistent SQLite backup API.
- https://github.com/openai/skills/tree/main/skills/.curated/security-threat-model — supplemental threat-model reference only; not vendored, not pinned for execution.

## Local diagnostic test evidence

Exact Git blobs: rusti-mount-readback.sh c8f7e1e4bfa6416842788bdb3acb1b8f3c1ed5f9; test-rusti-mount-readback.sh 0d002cc83457263194338ca143044de49874c1f9. POSIX shell syntax checks passed for both. Six synthetic cases passed: emptyDir, exact unidentified mount, near-path mismatch, duplicate mounts, missing mount, unexpected argument rejection. No raw pod ID emitted; every case remains PERSISTENCE=NOT_PROVEN. Local test, not production volume proof. Reproduce with `sh scripts/test-rusti-mount-readback.sh`. No new workflow or required check. Rollback: revert this scoped documentation/diagnostic change; no persistent state migration.
