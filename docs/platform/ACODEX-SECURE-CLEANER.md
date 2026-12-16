# AcodeX Secure Cleaner — inactive inventory candidate

Issue #1177 / master #1174; checkpoint ANDROID_HYGIENE_03_E03.
Recovered E02 source and tests; no device scan or installation. Existing
Evidence Audit Python CI runs the synthetic fixtures; PR #1172 is already
merged and its workflow and sealed artifact adapter are untouched.

## Trust boundaries and use
The only CLI allowlist is the proposed dedicated export directory
`/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/exports`. Its existence, ownership,
contents and independence from Drive sync or active work are NOT_PROVEN.
Do not invoke on the device until the owner has independently confirmed that
this is a disposable-export-only directory, not a credential, runtime, backup,
repository or sync root, and verified the script/interpreter provenance.
No recursive SD-card scan, no arbitrary CLI root, no scheduler or auto-loop
registration. The Python library's injected allowlist is trusted test/host
configuration, not a user- or task-controlled interface.

Directory components are opened via dirfd with O_NOFOLLOW. Only flat regular
single-link files owned by the effective UID, on the root filesystem device,
without group/other write permission, with selected extensions and without
protected name markers are hashed. Filename filters are heuristic and cannot
detect disguised credentials or all active files; safe scope selection is
mandatory. Metadata is checked before, during and after each read, and root
identity is rechecked. This is not a snapshot, a hostile same-UID isolation
boundary or complete TOCTOU protection. Reading may update access times.
The cooperative 15-second budget is not a hard syscall timeout. Default
limits: 1000 entries, 8 MiB per file, 64 MiB total hashed bytes.

## Privacy and quarantine
Only aggregate JSON counts and enums leave the scanner; no paths, names,
content digests or file contents in successful ACOPY output. Invoke via the
existing single ACOPY transport only after separate native scope admission.
No actionable per-file quarantine manifest exists. Candidate counts are not
proof of deletability; no automatic keeper selection, move, restore or delete.
Open handles, mount/alias exclusion and a private hash-bound restore manifest
remain NOT_PROVEN. Oversized, unknown or unsafe entries are excluded from
hashing; a complete bounded scan is not full content coverage.
A future private quarantine plan needs explicit owner-confirmed scope, stable
file identities, open-handle exclusion, encrypted backup, retention approval,
restore verification and a separate authorized operation. No private manifest
may enter ACOPY, GitHub or plaintext Drive. Any local LangGraph retirement
remains blocked until #1176 remote cutover and verified restore, plus specific
owner approval. No existing locks, credentials or runtime files are altered.

## Validation / rollback
17 synthetic Linux tests (E02 rerun): traversal, symlink, hardlink, filename
protection, identity swap, limits, duplicates, privacy, read-only behavior.
These are not a device scan or proof of active handle detection. Revert this
additive PR to roll back; there is no state migration.

## E09 private classification adapter (inactive)
The additive classifier consumes trusted caller-supplied per-file evidence bound to a Main SHA and complete PR-head mapping. It does not collect or authenticate those assertions, scan public/shared, verify backup or live handles, or authorize any move/delete. Unknown/stale evidence is held; protected names and executable suffixes stay KEEP. Candidate labels are advisory. A bounded canonical JSON manifest is SHA-256 bound and can be created exclusively in the existing private 0700 security root with mode 0600; no overwrite, no automatic cleanup. Only aggregate counts and manifest digest may be emitted. Same-UID compromise, root aliases, live sync exclusion and actual recovery remain unproven. No CLI, scheduler or activation. Synthetic tests are wired into existing CI; device integration remains HOLD. E05–E07 owner metadata evidence is not per-file architecture proof.

## E11 bounded collector (inactive)
A trusted caller must review exact direct filenames and scope before invoking the collector. No automatic discovery or CLI activation. Only selected narrow artifact suffixes are hashed; protected names, executable files, unsafe metadata, symlinks and hardlinks are excluded. Limits: 100 selected files, 8 MiB each, 64 MiB total, cooperative 15 seconds. No recursive traversal. File and root metadata are rechecked; no atomic snapshot or hard syscall deadline. Read access may change atime. Filename filtering cannot detect disguised secrets. Main and PR heads remain caller-supplied context, not independently authenticated architecture evidence; all collected per-file assertions remain unknown and REVIEW_REQUIRED. The private create-only manifest is available through collect_private; no file names or per-file digests are returned in its summary. No device activation, sync, deletion or move. No new scheduler. Synthetic CI only; actual device provenance and architecture correlation remain HOLD.

## E12 metadata-only selection (inactive)
Direct public and shared inventory, at most 1000 entries and cooperative 15 seconds per call; no file content read by inventory. Private selection binds metadata signatures and context to a canonical SHA-256 digest; incomplete inventories cannot be handed off. A trusted local caller must review exact names and independently pin the selection and reference digests before invoking the collector (no CLI or automatic activation). Collector checks selected metadata before opening, then existing identity checks; max 100 files and 64 MiB per handoff. Historical GitHub reference snapshot contains 77 selected blob references from Main and PRs 1171, 1075, 1102 plus 22 observed PR heads. Positive exact Git blob identity matches cause conservative KEEP only, never prove current activity or authorize deletion. SHA-1 is used solely for Git object identity, SHA-256 for private manifests. Absence is not evidence; other PR files, installed startup pins, open handles, sync and restore remain NOT_PROVEN. Selection and reference hashes are integrity bindings, not authentication. No user file move/delete, provider call from runtime, second scheduler or device activation. Same-UID compromise, directory aliases, disguised secrets and hard syscall timeouts remain limitations.

## E15 EPERM partial review
Explicit partial_review=True retains a separate private PARTIAL_REVIEW_ONLY schema only when the bounded scan finishes, root checks pass and all metadata errors are EPERM. Unaccessible names are excluded; other errors, entry/time limits and root instability retain the existing fail-closed behavior. Default inventory remains strict. Partial manifests have complete=false and are rejected by reviewed_collect before any content read, even if complete is changed without changing schema. Digests bind bytes, not authorization. No permissions changed, no deletion or move. Observed regular bytes exclude protected-name prefilters and unreadable entries; not reclaimable space. Existing manifest persistence remains create-only. E14 owner evidence: 485 entries, two EPERM, 2225469375 observed logical bytes in diagnostic. Device rerun pending.

## E16 naming review and architecture retention
Runner (including 007), GHCR, Rusti, container, publication, deployment, bridge and recovery name markers are conservative KEEP signals across existing cleaner, classifier and collector. Names do not prove dependencies or cover disguised artifacts; Runner007 lifecycle remains unverified. Separate metadata-only script naming review uses the existing shared-delivery contract and mirrors its validator. Nonconforming scripts, including executable scripts with otherwise safe metadata, are REVIEW_REQUIRED only. Separate schema is never admitted by the collector, even for complete scans. EPERM excluded; other errors and bounds fail closed. No script execution, content read, deletion, move, provider mutation or activation. Protected-name bytes not measured; size statistics are not reclaimable space. Private manifest create-only; owner review and independently verified dependencies/restore still required.

## E18 owner review (HOLD only)
Reads only exact digest-pinned private naming manifests with nofollow, owner/mode/link and size checks, canonical byte verification. Revalidates candidate metadata and current protection rules, never reads candidate contents. Separate schema with empty approved_entries; all dependency, startup pin, recovery, sync and handle evidence remains NOT_PROVEN. No collector handoff or deletion authority, no mutation of user files. Context is observational, not authentication; historical inputs remain historical. The two E17 manifests are device-local; no raw names exported. Native device invocation only after source pin verification. No production deployment or merge.
