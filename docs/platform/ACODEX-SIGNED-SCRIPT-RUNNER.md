# Federated AcodeX Script Agent Runner — inactive reference
PLATFORM/TRUST. Authority remains Root AGENTS.md and actual existing owner approvals.
The existing offline LangGraph worker is unchanged; its research inbox is not a command channel.
The separately provisioned device adapter accepts an Ed25519-signed typed job on stdin.
Only RELEASE_GUARD and RELEASE_CHECK are permitted, and only exact pinned v3 guard bytes
are executed; no user command, script upload/execution, arguments, shell, APK installation,
profile edit, listener, scheduler, new credential or paid API is introduced.
The device root /var/lib/acodex-security/script-runner-v1 must already be owner-private
0700 and contain owner-provisioned 0600 policy.json and owner-public.der.
Policy fields: device_id (opaque 16–64 chars), base_sha (exact authorized SHA),
public_key_sha256, operations (subset of the fixed operations). Key is 44-byte DER Ed25519 SPKI.
The owner private signing key stays outside Acode and outside shared Drive/GitHub.
Job fields: schema CAPITAL_AI_ACODE_SCRIPT_JOB@1, job_id, repository, device_id,
base_sha, operation, issued_at, expires_at; epoch seconds, at most 300 seconds.
Sign ASCII canonical sorted compact JSON job bytes, envelope fields job and base64 signature.
The authorized transport may deliver only that envelope; no transport is installed.
Call python3 -I -B acode_script_runner.py --once with the signed envelope on stdin
only after SHA-verified shared delivery and owner provisioning. The runner claims before
execution, never reruns a claimed ID after a crash, emits a sanitized local receipt and
a non-authorizing next prompt candidate. Private claim/receipt files need operator-managed
retention. No receipt attestation or score promotion without separate authenticated return.
No claim that PRoot is an OS sandbox; no arbitrary code operations allowed.
Current transport/device activation NOT_PROVEN; runner source is an inactive reference.
Reuse the existing LangGraph checkpoint, trusted learning adapter, #1026 correlated
healthz receipt and #1027 benchmark when their authorized host adapters are available.
Acode shared delivery requires the existing name/parent/SHA/create-only contract and
an intentional owner invocation; no auto execution from synced files. No public ranking.

The existing worker_service private inbox accepts the exact sanitized receipt schema as an unauthenticated offline PLATFORM research observation, reusing existing domain binding and durable checkpoints. This is a proposal path, not an authenticated result return or an execution adapter. No promotion to trusted failure learning or Agent Race until separate verification.

Phase 2: Owner authorizes secure key provisioning, private transport and authenticated return (zero additional budget). A separate device-signing.pem, private 0600, signs a schema-bound receipt; the trusted supervisor verifies against its independently enrolled device public key and exact dispatched job. Device signature proves origin under that key, not runtime attestation or independent TRUST/QUALITY. No private key in Drive, GitHub or chat. The existing owner-private Drive work folder is a transport candidate only; connector permission metadata does not prove an exclusive create lease or a live device round trip. No transport is automatically activated. Keep the public code delivery folder separate from job transport. No new scheduler.

Controller consumption uses an exclusive persistent receipt claim keyed by the dispatched job digest, after verifying the enrolled device signature. A crash after the claim is held rather than auto-replayed. A separate correlation helper binds the existing FEDERATED_HEALTHZ receipt to the trusted request UUID and exact job SHA; it cannot upgrade an HTTP claim to signed runtime identity or confer execution, score or promotion authority. This is an adapter contract pending live host routing, not a second Healthz workflow.

## Owner-operated controller reference
The controller reads the provisioner's existing private controller key pair and enrolled device policy. It issues only a fixed signed job with a 300-second admission window, persists the exact envelope before returning it, and verifies the saved job and device receipt before exclusive consumption. The explicit base SHA must match the enrolled policy; this is not proof of current Main and must be checked by the trusted supervisor before dispatch. No Drive job transport, device enrollment, polling, credential migration or live dispatch is activated. The synthetic full roundtrip uses temporary test keys and a mocked operation only, with real Ed25519 signatures and replay denial. Non-root controller paths may traverse root-owned non-writable ancestors; the private leaf must still belong to the permitted process identity. Device trust and recovery must be established before production provisioning or any use of real credentials.

## Private temporary storage compatibility (PRoot)
`CAPITAL_AI_ACODE_PRIVATE_TMP@1`: the device provisioner uses its existing private security root `/var/lib/acodex-security` for a fresh 0700 temporary directory and explicit `TMPDIR`, after verifying directory ownership, absence of writable ancestors, and a create-only 0600 single-link synthetic file with matching lstat/fstat ownership. The controller uses an independently trusted host and its owner-private home. Do not relax the owner-pair check, chmod a shared directory to force acceptance, or treat a virtual environment as host isolation. The ordinary temporary directory on a PRoot device can report a different group ID even for an otherwise correct 0600 file; fail closed there, and use the verified private root rather than broadening the allowed IDs. Verify that `tempfile.gettempdir()` resolves exactly to the intended private directory before provisioning; do not fall back to shared storage. Temporary synthetic keys and files must remain local; persistent device identity is reused. No user-specific UID, key, device identifier, private transport metadata or new credential is embedded in the repository. The controller CI fixture now uses a private directory below the existing home and checks actual secure-root metadata, without mocking the ownership gate. The operation itself remains synthetic; CI is not proof of Android runtime integrity or a live transport.

## Global chat admission — inactive integration candidate

The owner-approved global execution scope is not a live device enrollment. The existing controller offers an internal `prepare_chat_guard` reference that reads a private 0600 `chat-grants.json` under its verified root. An independently authenticated supervisor must supply the principal, never a role claimed by a chat or a request field. Main must be independently read back. Strict typed grants and requests bind repository, Main, task, exact V3 SHA-256, authorization ID and 300-second expiry. All four roles are eligible only for `RELEASE_GUARD` planning; dispatch remains false. Missing/expired grants, wrong repo or Main, unknown principals, role spoofing, arbitrary arguments, changed script bytes, `RELEASE_CHECK`, remote write and merge requests are denied. No real grant file, keys, listener, watcher, new scheduler or transport is created. Existing manual `issue`/`accept` behavior and v1 job/receipt schema are unchanged. Before activation, prove authenticated caller binding, current Main, device enrollment and recovery, private transport, actual operation/exit evidence, revocation at dispatch and isolated execution. Do not execute code from synced files automatically, relax the existing shared-delivery/ACOPY guard, or treat a signed result as runtime attestation.
