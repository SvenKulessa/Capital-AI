# CAPITAL-AI host role authentication — ORCHESTER A–F / Sunny

Tasks: ORCHESTER_AB_SHARED_ACCOUNT_AUTH_E01 / ORCHESTER_ALL_ROLES_AUTH_E03
Context: CAI-ORCH-20261213-7F42A1

## Scope and trust boundary

Reuse the existing Supabase OAuth admission, private versioned registry
(PR1250/1254), MCP2 receiver adapter (PR1252) and authenticated host execution
boundary. A and B may have the same verified OAuth connection digest. Each must
have a different owner-bound Ed25519 public key, conversation pin and target pin.
This is a proof-of-possession protocol for a CAPITAL-AI host role, NOT a claim
that ChatGPT has authenticated a particular conversation. No prompt, URL,
MCP metadata, plugin connection or GitHub permission is a host credential.
No shared role private key, production grant, merge permission or task transport.

OpenAI documents client authentication with managed mTLS:
https://developers.openai.com/plugins/build/auth
and conversation metadata for correlation:
https://developers.openai.com/plugins/reference
Render terminates incoming TLS before the web process:
https://render.com/docs/web-services
Therefore do not trust a caller-provided certificate/header or use a correlation
digest as authenticated platform identity. mTLS proves client origin, not by
itself the association of an exact private conversation URL with a host role.

## Host protocol (isolated implementation)

`shared/cai-act-role-binding.mjs` exposes `resolveHostRoleBinding` for trusted
server composition only. It is not registered as a tool or route.

1. An existing independently authenticated host adapter establishes the exact
   owner-selected conversation association, role, key custody and generation.
   The owner pins the public key in the private canonical registry/control
   plane through the existing authorized CAS path. The current supported host
   adapter and role-specific signing channel are required and NOT_PROVEN here.
2. On each operation, trusted server code calculates SHA-256 of exact request
   bytes, selects actual tenant and deployed source SHA, and supplies
   `readTrustedState` (fresh OAuth/provider consent and canonical registry
   readback) and `proveRole` (independently authenticated signer transport).
   Never construct these callbacks from tool arguments, prompt text or metadata.
3. The verifier generates 32 random nonce bytes and limits the challenge to
   30 seconds or earlier OAuth/manifest expiry. The signer determines its
   own role/pins independently, verifies the request/channel and signs the
   domain-separated bytes returned by `roleBindingSigningBytes`.
   It must not be a generic signing oracle. Signer calls and provider reads
   must be time-bounded by the composing adapter.
4. Verify the proof using the corresponding role key. Re-read state after
   verification; deny on expiry, revocation, key rotation, source/tenant or
   generation drift. A proof cannot be reused for a second invocation because
   each invocation creates a new nonce.
5. The receipt is `HOST_ROLE_PROOF_VERIFIED` only for valid host proof.
   It deliberately keeps targetChatBinding=NOT_PROVEN, authorityGranted=false
   and transportAllowed=false. The separately authenticated target chat
   association, existing enrollment manifest, callbacks, SEC acceptance,
   claims and actual ACK must still be verified. No cached role grant or
   direct privileged merge path is added.

Trusted state schema (private operator projection; not public input):
`{oauth:{connectionSha256,expiresAtMs},manifest:{schema:"CAI_ACT_HOST_ROLE_BINDINGS@2",repository,contextId,sourceSha,tenantSha256,issuedAtMs,expiresAtMs,roles:{A:pin,B:pin}}}`
A/B are required; C, D, E, F and Sunny are optional individually pinned stages.
where each pin contains exactly `connectionSha256,conversationSha256,targetSha256,generation,publicKeySpki`.
Digests are nonzero lowercase hex; source SHA is 40 hex. Public key is canonical
base64url of Ed25519 SPKI DER. Maximum manifest lifetime is one hour. Pins
must be drawn from the actual current owner-bound registry and authenticated
host mapping. No private key, raw chat, URL, token or proof is persisted by
the verifier. Role receipt contains no pins or signature. Same-UID filesystem
isolation alone is not proof of isolated key custody.

## Tests and activation

Native test path: `node --test server/cai-act-oauth-admission.test.mjs`.
Focused test: `node --test server/cai-act-role-binding.test.mjs`.
Synthetic keys test shared account, separate role proof, wrong keys, altered
scope/nonce, replay, duplicate pins, stale registry, revocation and expiry.
Synthetic results never attest a live role or the ChatGPT platform.

Next acceptance: identify a supported host adapter and independently establish
conversation associations for A and B; verify authorized storage CAS and
role-key isolation; execute real challenge/response from both targets; prove
revocation and cross-role denial; integrate with the existing broker only after
security review and actual target binding evidence. No claim that these host
or platform capabilities are available in the current plugin catalog.
Keep OAUTH_BINDING_ENABLED and CAI_ACT_ENABLED false; no production changes,
new database, scheduler, provider permissions, additional costs or LangGraph.

Rollback: discard this isolated branch or revert its files. No persistent
data/schema change or live credentials to revoke from this slice.

## Seven-role routing (non-authorizing)

| Role | Primary domain | Function | Merge policy hint |
| --- | --- | --- | --- |
| A | TRUST | Orchestrator | Direct merge candidate |
| B | PLATFORM | Router | No merge |
| C | PRODUCT | Product agent; GROWTH collaboration | No merge |
| D | TRUST | PR Steward | Direct/auto-merge candidate |
| E | MARKET | EDDY | No merge |
| F | GROWTH | Growth agent | No merge |
| Sunny | None | Executive Watchdog; advisory only | No merge |

F uses the existing CAPITAL-AI-GROWTH/domain.prompt.json, growth-engineering
and growth-advisory from .agents/skills/registry.json. No additional domain,
privilege, account or scheduler. Primary routing is not a restriction on the
existing cross-domain scoped development policy. Root AGENTS.md prevails;
the merge hints do not authorize any operation.

The pure orchesterHandoffRoute projection represents 42 directed non-self
pairs (21 bidirectional pairs), including F to/from A–E and Sunny. Only A→B and
B→A belong to P0. The other 40 directed pairs require successful A/B runtime
acceptance, separately authenticated receiver enrollment, per-task scope,
payload digest, atomic claim, replay protection, tenant isolation and real ACK.
The projection always returns transportAllowed=false, authorityGranted=false
and ack=NOT_PROVEN. It does not create chats, deliver or claim work.

The deployed registry currently validates exactly six roles. This candidate
implements an additive v1-to-v2 registry transform and reuses the existing
operator-only CAS coordinator. See ORCHESTER-ROLE-RECOVERY.md for the explicit
F enrollment request. Actual private storage commit and independent readback
remain required. Do not insert a placeholder, fabricate a private
URL, duplicate another role or replace the existing six-role registry.
The operator must create/select the real F conversation in ORCHESTER and
provide its private URL via the authorized private lane. No URL or key in Git.

The existing /SWE host and Authority Reader must be independently authenticated
and bind actual repository ID 1293009324, active role, project, operation,
scope, current policy and PR head/main. The role verifier never creates
TrustedHostBinding or Authority; an accepted host signature is not that
independent evidence. D alone may activate Auto-Merge. No productive grant,
registry write or transport expansion from this candidate.
