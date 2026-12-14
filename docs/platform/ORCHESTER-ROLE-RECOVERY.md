# ORCHESTER role recovery — private registry operator slice

A logical role (A–F or Sunny) outlives a conversation. A conversation-length
limit, replacement or lost target requires a new generation, never a second
active alias. This slice consumes the existing ORCHESTER_TARGET_CHAT_REGISTRY@1
format (or the seven-role @2 format) and produces a private candidate for its existing versioned storage.
It is not a new database, scheduler, chat API, or authorization mechanism.

## Operator workflow

1. Read the actual current private registry bytes and storage version from the
   authorized source. Do not select an older duplicate or indexed snippet.
2. Create the replacement chat within the existing project (or a replacement
   Dot for Sunny) using the supported host UI. Obtain the exact owner-selected
   private URL. Never infer a chat ID, and do not use a share link.
3. Recover the last independently verified checkpoint from GitHub and existing
   private evidence. The supplied checkpoint is a reference, not a proof.
4. In a user-owned private directory outside the checkout (0700, files 0600),
   save the registry under ORCHESTER_TARGET_CHAT_REGISTRY.json and prepare
   recovery-request.json with schema ORCHESTER_ROLE_RECOVERY_REQUEST@1,
   repository, context_id, project_id, role, expected_registry_sha256 (SHA-256
   of exact original bytes), expected_generation (1 for legacy entries),
   new_private_url, checkpoint (task_id, source_sha, pr, head_sha; pr and
   head_sha may both be null). All fields are required. No credentials or raw
   chat content.
5. Run the operator-only CLI from an authorized checkout:

       node packages/benchmark-core/orchester-role-recovery-cli.mjs prepare /absolute/private/directory

   It stages ORCHESTER_TARGET_CHAT_REGISTRY.next.json without overwriting any
   file. Capture the sanitized JSON receipt in recovery-receipt.json.
6. Apply the candidate through the existing authorized Library/storage adapter
   with BOTH the observed storage version and base digest as preconditions.
   If a conflict occurs, stop and reread; never overwrite a newer registry.
   Read back the committed raw bytes to the private registry file and run:

       node packages/benchmark-core/orchester-role-recovery-cli.mjs verify /absolute/private/directory

The readback verifies exact bytes only. No native Library writer is introduced.
The external adapter must independently verify the source and its atomic version
check; until then storage_commit remains NOT_PROVEN. Use the existing owner
approval and tool rights, not a role label as authorization.

## State and invariants

Legacy entries are generation 1. Replacement appends the previous snapshot as
RETIRED, increments generation, preserves every other role, and resets the
selected role to PENDING_BINDING / OWNER_SELECTED_UNVERIFIED. Existing target
or historical IDs cannot be reselected. A–F use exact project conversation
addresses; Sunny uses the separate Dot address format. Both are private routing
configuration, not credentials. The host must independently verify the new
chat, membership, connection, and runtime identity; no role or merge authority
is inherited. Only then can a future authorized binding adapter proceed.

This offline slice is deliberately limited to TRANSPORT=OFF, zero budget and
a target with no registered subscription, transport permission or ACK. If a
subscription exists or its recorded state is ambiguous, stop: actual provider
revocation, task reconciliation and atomic replay-state evidence are required
before recovery. No fake revocation or ACK. No automatic task re-execution.
Old checkpoint references survive; use the current SHA and independent review
before resuming development or merge. Raw URLs and registry bytes must never
be committed or logged. The receipt contains digests, not addresses.

## Tests and rollback

Native node:test suite is wired into the existing domain-skills test path.
Test fixtures are synthetic and exercise all six roles, sequential replacement,
stale snapshots, cross-role reuse, malformed addresses, active subscriptions,
private staging and byte readback. No provider calls. No changes to PR1249's
OAuth dispatcher or PR1245. Rollback before a commit is discarding the staged
candidate. After an external commit, do not resurrect a retired generation:
use a fresh authorized recovery and version check. Actual host creation,
authenticated discovery, storage commit, binding, transport and ACK remain
separate NOT_PROVEN capabilities.


## Versioned commit coordinator (operator host)
`packages/benchmark-core/orchester-role-recovery-storage.mjs` exposes
`commitRoleRecovery` and `libraryVersionedTarget`. The operator injects the
existing, independently authorized provider adapter with these contracts:

- `readCurrent(storageId)` returns the provider's current stable storage ID,
  integer version and original bytes (not indexed text, cached candidate, or
  a historical snapshot).
- `compareAndSwap({storageId, expectedVersion, expectedSha256, bytes})` performs
  one atomic conditional replacement of that same record and returns its
  stable storage ID and incremented version. Immutable version-to-byte binding
  plus atomic version CAS can implement the digest precondition; a read/check
  followed by unconditional upload cannot.

The coordinator re-derives the exact candidate from the fresh current bytes
using the existing recovery transform, rejects unrelated changes, and performs
an independent current-version read after the commit. It never retries an
uncertain result. Its receipt describes matched provider readback, not
independent evidence of provider atomicity, authenticated target or ACK.

For the ChatGPT Library canonical versioned replacement, use the existing
operator host's documented conditional-upload lane only on an explicitly
shared editable record with a provider-reported current_version_number. Map
the observed stable Library ID and expected version to the conditional upload,
and bind the SHA to the immutable provider version. Do not convert a private
version_id into a current_version_number, use a path overwrite, change sharing,
create a second canonical registry, or upload private bytes to GitHub. If the
current private record does not offer a supported CAS lane, stop before upload;
the staged candidate and current authoritative registry remain separate.
The host-specific calls are external to this repository module. Synthetic tests
exercise orchestration only; actual provider capability, storage commit and
authenticated chat binding remain separately evidenced.

## Additive F / GROWTH enrollment

Create/select the real F conversation in the existing ORCHESTER project via
the supported host UI. Do not invent its private URL. Before any storage
mutation, read the current authorized canonical @1 registry bytes and version.

Use the same private CLI and request fields as recovery, with these differences:

- schema: ORCHESTER_ROLE_ENROLLMENT_REQUEST@1
- role: F
- expected_generation: 0 (new role only)
- new_private_url: exact owner-selected F project conversation URL

The transformation requires a transport-OFF @1 registry and no registered or
ambiguous subscription, transport permission or ACK for any existing role.
It preserves all six existing targets and selections, upgrades the schema to
ORCHESTER_TARGET_CHAT_REGISTRY@2, and adds F at generation 1 with no retired
instances, no subscription, no authority and no ACK. Existing/retired targets
and a repeated enrollment are rejected. Later F recovery uses the ordinary
recovery request with its actual generation.

The same commitRoleRecovery coordinator accepts the distinct
ORCHESTER_ROLE_ENROLLMENT_RECEIPT@1, re-derives the exact candidate from the
current bytes, and requires version+digest CAS and independent readback.
No second registry or new storage API. This is additive configuration, not
chat creation, OAuth enrollment, role-key provisioning, grant or dispatch.
All expanded transport routes remain disabled until independent A/B runtime
acceptance, the applicable role bindings and real delivery/ACK evidence.
Before productive migration, verify all actual registry consumers support @2.
Do not downgrade @2 to @1 blindly or delete F to resolve an ambiguous commit.
