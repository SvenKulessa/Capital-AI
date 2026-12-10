# Acode sealed artifact admission (inactive candidate)

Checkpoint ACODEX_SEALED_INTEGRITY_E08. Related transport: PR #1171. Authority: AGENTS.md.

The new context manager in scripts/growth-agent/acode_sealed_integrity.py
does not start a worker, execute code, or extend the signed runner operation
allowlist. It requires an independently trusted caller, system Python and
OpenSSL, a stable private claim root and a purpose-enrolled controller public
key with an independently obtained SHA-256 pin. A system interpreter context
check is necessary but does not establish interpreter provenance or isolation.
No production key, policy, trust root or controller signing operation is provisioned.

The caller supplies the exact repository scope, device ID, source SHA,
artifact identifier and source path. A separate canonical Ed25519 manifest
(CAPITAL_AI_SEALED_ARTIFACT@1) binds these to an artifact digest and byte size,
128-bit nonce and at most 300 seconds of validity. Do not treat the existing
job-signing permission as permission to sign new manifests. There is no
activation or signing CLI. Enrollment and a trusted bootstrap are prerequisites.

A single non-symlink regular file with one link and at most 16 MiB is copied
into an anonymous memfd. All four seals are applied and reread; SHA-256 is
computed from the sealed bytes, not a second path lookup. Only after expiry
and digest checks does the existing create-only claim helper persist the
manifest digest. The consumer must read the yielded fd before the context
closes; it must never reopen the source path or treat admission as execution
authority. Failure or unavailable sealing has no unsealed fallback. The claim
root must be stable and private; after a claim, no automatic replay is allowed.

Scope: protects the admitted artifact bytes against source-path replacement
and writes to the sealed memory object. It does NOT protect the interpreter,
dynamic loader, Python imports, other packages, mutable signature-verifier
temporary files or state against a hostile process with the same identity.
It is not a hardware isolation or runtime attestation claim. The existing
runner's OpenSSL verification and claim helpers are reused without changing
their trust assumptions. No process launch, new scheduler, provider mutation,
lock deletion or change to LangGraph execution. The live integration remains
HOLD pending independently trusted bootstrap, purpose-bound enrollment and
end-to-end consumer validation.

Synthetic tests: native OpenSSL Ed25519 signatures, real Linux memfd seals,
wrong signature and key pin, source/expiry mismatch, replay, path replacement,
tampered bytes, symlink/hardlink, schema/scope, missing kernel operation and
venv rejection. Existing optional worker CI discovers the tests alongside the
signed runner regression suite. No new required check or workflow.
Rollback: revert this additive PR; no live migration or policy change.
