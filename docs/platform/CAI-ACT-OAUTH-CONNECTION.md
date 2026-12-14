# CAPITAL INTELLIGENCE MCP: OAuth connection admission

Base: `a782450c9168f7ed7108636c5d960d447c673069` (PR1242).

PR1242 shipped an isolated verifier but did not call it from the server. The
discovery bootstrap therefore returned `oauth_transport_not_configured` for every
request, including an OAuth-linked ChatGPT connection. This change wires that
verifier through fixed-destination JWKS and fresh Auth-catalog readers.

## Boundaries

The default OAuth connection lane implements `initialize`, `ping`, `tools/list`, and one
read-only `cai_act_connection_status` tool. It never opens the transport SQLite
store, calls the legacy actor dispatcher, subscribes, claims, sends or ACKs.
Without separately enabled receiver enrollment it advertises tools only, without an Events capability. OAuth authentication
does not grant A/B/D identity, repository mutation or merge authority.

Every request checks the ES256 signature, pinned issuer and exact resource
audience, the one configured client, subject/session UUIDs, role, time and
`openid` scope. Fresh service-only SQL readback matches the client/user/session
tuple and current consent/session scopes, denies deleted clients/users, bans,
expired sessions and revoked consents. No binding cache or request-supplied
authority reader is used. Each provider read is bounded and cancelled on timeout;
redirects, duplicate JWKS kids and provider failures are denied.

## Deployment prerequisites — not applied by this PR

1. D reviews the current PR head and native checks. Merge and the existing main
   deployment path are separate from productive Auth configuration.
2. Before any productive SQL, obtain the separately required scoped migration
   authorization and applicable recovery evidence. Review
   `supabase/migrations/20261213211500_cai_act_oauth_connection.sql`.
   It creates two functions and function-level EXECUTE grants only. It creates
   no table or queue and changes no existing Auth rows. It is not executed by
   server startup, Docker build or these HTTP tests.
3. Inspect the project's existing Custom Access Token Hook. Integrate the
   client-specific audience mapping without replacing an existing hook blindly.
   The prepared function changes only this registered client's audience and
   preserves all claims for normal logins and other clients. Hook attachment
   itself is a separate productive Auth setting and is not performed here.
4. Keep `CAI_ACT_ENABLED=false`. Preserve the existing single-client
   `CAPITAL_AI_OAUTH_ALLOWED_CLIENT_IDS` and exact callback allowlist. Set
   `CAI_ACT_OAUTH_BOOTSTRAP_ENABLED=true` and, only after the readers and audience
   configuration are installed, `CAI_ACT_OAUTH_ADMISSION_ENABLED=true` on the
   existing service. `SUPABASE_URL` must equal the pinned project URL. Reuse the
   existing server-only Supabase secret; never put it in a plugin or frontend.
5. Reauthorize the existing ChatGPT connection to obtain a new resource-bound
   token. Existing tokens with `aud=authenticated` remain rejected. No token is
   requested in chat, decoded from provider storage or included in evidence.
6. Verify real authenticated `initialize`, `tools/list` and connection-status
   calls through the actual ChatGPT plugin. Locally signed fixtures and recorded
   connection scopes are not that live acceptance. Verify revocation with an
   authorized disposable test session before closing runtime security evidence.

Canonical resource: `https://capital-ai-uvsl.onrender.com/api/cai-act/mcp`.
Issuer: `https://ryzywoktpmyhwzxmstyu.supabase.co/auth/v1`.

## Host authority remains separate

Reuse `scripts/growth-agent/run_reviewed_pr.py` and
`scripts/growth-agent/trusted_ci_round_adapter.py` for actual host-admitted
reviewed actions. `execute_reviewed_candidate(candidate, *, http, host_binding,
authority_reader)` invokes `authority_reader(candidate, record["base_sha"])`.
It additionally requires an independently authenticated local host binding and
private current assessment. The Work Engine must not construct these from
OAuth `sub`, MCP metadata, a role label, repository permissions or model output.
No new `Authority` or `TrustedHostBinding` instance is introduced by this change.

A/B target addressing, per-role authorization, expiry/revocation of that host
grant, atomic claims, replay protection, actual chat execution and result ACK
remain required before transport activation. Existing SEC01–SEC07 are not closed
by this connection-only integration. Sites' four tools are untouched.

## Verification and rollback

Run the existing Node test path:

```sh
node --test server/cai-act-oauth-admission.test.mjs server/cai-act-events.test.mjs server/oauth-consent.test.mjs scripts/docker-context.test.mjs scripts/mcp-isolation.test.mjs
```

The tests use explicitly synthetic signed identities and mocked provider reads,
including an actual BFF HTTP request. They prove code wiring and isolation, not
productive OAuth login or host authorization. Validate SQL against PostgreSQL
before authorization; test exact tuple, mismatches, revoked consent, expired
session, deleted client/user, bans, role EXECUTE ACLs and unaffected normal-login
claims. Production readback remains separate.

Rollback connection admission by setting `CAI_ACT_OAUTH_ADMISSION_ENABLED=false`
while retaining `CAI_ACT_ENABLED=false`; metadata-only bootstrap remains usable.
Apply through the approved configuration path. If reverting the Auth hook,
restore the inspected previous hook configuration before dropping either new
function. Neither rollback grants legacy access nor restores revoked sessions.
No new scheduler, telemetry, provider subscription or paid resource is needed.


## Optional A/B receiver enrollment (transport remains disabled)

This change supplies the missing connection-to-subscription preparation path.
It does **not** make a ChatGPT URL an authenticated receiver, assign TRUST/PLATFORM
execution authority, enable offers/claims/ACKs or attest a real target chat.

1. Keep `CAI_ACT_ENABLED=false`. The existing OAuth flags must remain enabled.
   After independent PR acceptance and the existing deployment, an operator can
   separately enable `CAI_ACT_OAUTH_BINDING_ENABLED=true`. Its default is off.
2. In each intended target, invoke the new read-only `cai_act_binding_identity`
   tool. Its digest is SHA256 of the UTF-8 JSON array
   `[issuer, client_id, sub, session_id]`, calculated only after the existing
   signature and fresh client/session/consent checks. Raw claims and tokens are
   never returned. This is a **connection** identifier, not a chat identifier.
   The same connected Primary account may produce the same digest in both chats.
   If so, stop: do not copy it into both roles or manufacture a second identity.
   Establish separately authenticated supported connections using the platform's
   account controls, then repeat. Whether that account capability exists is a
   runtime prerequisite, not a promise from this implementation.
3. Correlate each collected digest with the owner-selected private target in the
   existing registry. Apply the server-only configuration below using the existing
   authorized operator path. It grants receiver enrollment only, never host action
   or merge authority. No manifest or private target URL is committed by this PR.
4. A pending role has `callbackSha256:null, secretScryptHex:null`. ChatGPT's real
   `events/subscribe` request returns only callback/signing-secret **digests** in
   a categorized rejection. It does not open storage, contact the receiver, create
   a subscription or return a secret. Obtain these digests from the actual target
   subscription attempt; never invent its callback URL. The exact
   `CAI_ACT_CALLBACK_HOST` must come from the actual platform callback and be
   approved by the operator. The OAuth redirect is not this callback.
5. Approve both digests through the same operator configuration path. Retry from
   that actual target. The existing public-address validation, signed challenge,
   encrypted subscription store, deterministic IDs, refresh and unsubscribe are
   reused. A and B require distinct identity, target, callback and keyed signing-secret
   pins. The manifest is limited to one hour, pinned to the running Render
   source SHA, and must be renewed explicitly; there is no scheduler.
6. Existing `/var/data/cai-act-events.sqlite`, its exact two-table schema,
   private ownership/mode and recovery admission must already be verified. This
   change never creates or migrates it. Reuse an approved `CAI_ACT_SEAL_KEY_HEX`;
   never use an identity digest as an encryption key.

Server-only `CAI_ACT_OAUTH_TARGET_BINDINGS_JSON` shape (placeholders below are
not valid production values):

```json
{
  "repository": "SvenKulessa/Capital-AI",
  "contextId": "CAI-ORCH-20261213-7F42A1",
  "sourceSha": "<exact-running-render-commit>",
  "tenantSha256": "<verified-existing-tenant-digest>",
  "issuedAtMs": 0,
  "expiresAtMs": 0,
  "roles": {
    "A": {"identitySha256":"<verified-A-connection>","targetSha256":"<sha256-of-exact-private-A-url>","callbackSha256":null,"secretScryptHex":null},
    "B": {"identitySha256":"<verified-B-connection>","targetSha256":"<sha256-of-exact-private-B-url>","callbackSha256":null,"secretScryptHex":null}
  }
}
```

Use the exact selected registry URL's UTF-8 bytes for each target digest; do not
silently canonicalize or substitute a Share URL. Source comparison uses
`RENDER_GIT_COMMIT` as environment identity, **not** independent attestation.
Webhook pins and enrollment scope use native scrypt (N=16384, r=8, p=1,
32-byte output, 32 MiB maxmem) with a purpose-specific salt consisting of
the UTF-8 label CAI-ACT/ENROLLMENT/v2/webhook-pin (or /scope), a NUL byte,
and the existing private 32-byte seal key. The input is the decoded webhook
key (or canonical scope material). This is a keyed verifier for machine keys,
not a password-storage policy. Existing webhook signatures remain HMAC-SHA256.
Never export the seal key. Legacy secretSha256 and secretHmacSha256 manifests
are rejected; collect fresh pins through the existing pending enrollment path
after independent review. A single-entry scope cache invalidates on key or
material change; authorization, expiry and fresh provider checks are not cached.
Pin derivation is bounded but synchronous; measure latency and resource use
before production enrollment. Key rotation invalidates old pins and scope.
No automatic migration or production configuration change.
Digest pins are operator-approved routing configuration, not a new Authority or
TrustedHostBinding. Any pin/target/source/expiry change changes the subscription
scope, preventing reuse of previous bindings. Keep the prior configuration for
controlled rollback; restoring it must not revive expired/revoked access.

The OAuth lane exposes only the two read-only tools. Even with both receiver
subscriptions it cannot dispatch legacy `offer`, `claim`, `status` or `ack`.
Connection status continues to report `transportAllowed:false` and
`targetChatBinding:NOT_PROVEN`: a successful callback challenge proves receiver
control, while exact chat association still needs authenticated platform evidence
or an explicitly recorded owner confirmation tied to that subscription. Neither
can grant native A/D host capability. SEC01–SEC07, real task/result delivery,
revocation acceptance and genuine ACK remain open for the subsequent transport
slice. C/D/E/Sunny enrollment is not introduced before A/B acceptance.

Rollback this optional slice by disabling `CAI_ACT_OAUTH_BINDING_ENABLED`; default
connection-only authentication remains. Do not delete the existing database or
rotate unrelated secrets. No provider settings, flags, production data or
subscriptions are changed by the PR itself.

## Conversation correlation probe (shared OAuth account)

The owner reports A–E and Sunny use the same OAuth identity. Separate OAuth
connections are not a proven way to distinguish those chats. The documented
MCP tool-call metadata `openai/subject` and `openai/session` can be observed
for correlation only:
https://developers.openai.com/plugins/reference

After independent review, deployment and scoped operator approval, optionally
set `CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED=true`. Leave
`CAI_ACT_OAUTH_BINDING_ENABLED=false` and `CAI_ACT_ENABLED=false`.
The probe is off by default and requires the existing OAuth admission path.
It returns a SHA-256 correlation digest of bounded metadata and the verified
connection digest; it never returns raw metadata, reads the store, contacts a
callback or grants a role. No manifest or seal key is needed for this probe.
Missing or malformed metadata returns NOT_PROVEN. Supplied metadata remains
untrusted even when a digest is present. Different digests are observations,
not proof of distinct authenticated conversations. No raw metadata or private
target URL should be committed or logged.

Invoke `cai_act_conversation_probe` with empty arguments in each actual target.
Compare observations across repeated calls and targets in the private registry.
Do not infer chat or tenant authority from the result. Prove trusted platform
origin and exact target binding independently before changing enrollment rules.
ChatGPT's documented mTLS client authentication is a candidate, not proven on
the existing Render ingress. No changes to existing subscription admission,
Scrypt verifiers, callbacks, claims or ACKs are made here. Roll back by disabling
the probe flag. No new service, storage or scheduler.

## Opt-in MCP 2.0 read-only compatibility slice

OpenAI documents both legacy initialize and modern server/discover for event
discovery. This candidate implements only the authenticated modern read-only
subset by default, not full MCP certification. The separately gated receiver
enrollment extension below adds modern Events without enabling task transport.
Sources:
- https://modelcontextprotocol.io/specification/2026-07-28/server/discover
- https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning
- https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http
- https://developers.openai.com/plugins/build/mcp-events

After native CI, independent review and scoped deployment approval, optionally
set CAI_ACT_OAUTH_MCP2_DISCOVERY_ENABLED=true on the existing endpoint. Default
off; keep CAI_ACT_ENABLED=false and CAI_ACT_OAUTH_BINDING_ENABLED=false.
The modern lane requires existing OAuth admission, per-request version and
client capabilities, matching protocol/method/name HTTP mirrors, and returns
complete results with server identity metadata. Header mismatches and unsupported
versions are rejected. No modern session identifier is minted. Only discovery,
ping, tools/list and the read-only status and separately enabled diagnostic
probe are exposed. Modern events, subscriptions, binding identity and task
tools remain inaccessible with the discovery flag alone, even if the old
enrollment flag is enabled. Legacy
initialize and legacy OAuth behavior are preserved. No new dependencies, store,
provider settings or costs are introduced by this code. Roll back by disabling
the new flag. Platform origin, shared-user conversation binding, actual modern
client interoperability, subscription admission and ACK remain NOT_PROVEN.

## Direct Render MCP 2.0 receiver enrollment (default off)

The authenticated live connection currently negotiates MCP 2.0. The original
receiver adapter only accepted legacy RPC envelopes, so simply switching on
legacy enrollment cannot enroll a modern client. This extension adds modern
`events/list`, `events/subscribe` and `events/unsubscribe` on the same endpoint,
behind the new exact opt-in `CAI_ACT_OAUTH_MCP2_ENROLLMENT_ENABLED=true`.
It also requires the existing bootstrap, admission, modern discovery and binding
flags, with conversation probe disabled. Absent, invalid or false opt-in leaves
the deployed read-only behavior unchanged. The status tool allowlists this flag
and reports `effective.mcp2EnrollmentFlagGate`; this is only a flag gate, not
an acceptance or authenticated target-chat claim.

Discovery advertises Events only for a valid current receiver manifest and
authenticated principal. Protocol/version/method mirrors are validated before
any receiver action. Modern protocol `_meta` is removed before calling the
shared receiver adapter; it never becomes a role, target or tenant claim.
Modern requests receive complete result envelopes and categorized errors.
The binding-identity tool is available only in the opt-in modern enrollment
lane and remains a read-only connection digest, not a chat identity.

Both protocols reuse the same manifest, role-scoped principals, encrypted
subscription records, keyed callback/signing-secret pins, deterministic IDs,
signed challenge, refresh, unsubscribe, expiry and fresh OAuth consent checks.
Disabling the new flag while a modern challenge is in flight prevents its
commit. No new queue, database, schema, scheduler, dependency or service is
introduced. Modern task offer, claim, status and ACK tools stay unavailable;
`authorityGranted:false`, `transportAllowed:false` and
`targetChatBinding:NOT_PROVEN` remain explicit. No native A/D authority follows
from an accepted receiver challenge.

### Current shared-account blocker and next acceptance

The real A/B diagnostic readbacks have the same verified connection digest and
different untrusted conversation observations. The existing manifest requires
distinct A/B connection digests. This extension deliberately continues to reject
the shared digest; copying an observation into an identity pin is not a fix.
The direct Render route still needs independently proven platform-origin and
exact target binding, or separately authenticated connections actually selected
in A and B. Any shared-account binding design requires its own reviewed scope.

Before enabling this candidate, D must independently review the exact PR head
and native checks. Then verify the existing private store/recovery admission,
approved unexpired source-bound manifest and real ChatGPT-supplied callbacks.
Obtain actual receiver subscriptions in both target Work chats, verify signed
challenges and revocation, then implement/accept the separate application
transport slice and genuine roundtrip ACK. Local signed-token fixtures and
callback doubles are protocol/security regression evidence only. They are not
SEC01–SEC07 production acceptance or authenticated A2A delivery.

Use the existing public Render HTTPS endpoint and Supabase OAuth for this
candidate. No tunnel is installed or activated; tunnel service costs remain
NOT_PROVEN. Notion remains the existing knowledge database for approved
knowledge and evidence references, not a second transport queue or source of
chat authority. Existing hosting capacity is not inferred from passing tests.
Rollback: disable the new flag; disabling the existing binding flag also blocks
enrollment. Do not delete records, rotate unrelated secrets or reset the store.

Primary protocol sources (checked 2026-12-14):
- https://developers.openai.com/plugins/build/mcp-events
- https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http

### Conflicting optional flags (D02-F01)

If both `CAI_ACT_OAUTH_CONVERSATION_PROBE_ENABLED` and
`CAI_ACT_OAUTH_BINDING_ENABLED` are exactly `true`, both optional lanes are
blocked across legacy and modern dispatchers. OAuth connection status remains
available; modern discovery remains read-only. Disable one flag to select an
exclusive mode. No production configuration is changed by this repair.

## Authenticated runtime readback on the existing status tool

The existing empty-argument `cai_act_connection_status` tool now includes
`runtimeReadback` (schema CAI_ACT_RUNTIME_READBACK@1), after the unchanged
OAuth admission checks. Its original connection status fields and
CONNECTION_CHECK_ONLY receipt remain unchanged. No new tool, endpoint, scope,
dependency, storage access, callback or provider configuration is introduced.

The fixed allowlist reports seven process environment flags as literal strings
true, false, UNSET or INVALID. Invalid input is never echoed. The only other
environment value projected is RENDER_GIT_COMMIT, accepted only as a
nonzero lowercase 40-hex SHA; otherwise null/NOT_PROVEN. A runtime-reported
SHA is not a cryptographic deployment attestation: compare with Render's
active deployment and GitHub Main separately.

Effective flag gates report probe, modern discovery, legacy enrollment gate
(not actual actor or subscription admission), and optional-lane conflict.
`offeredTools` is derived from the exact server catalog for the protocol
lane used by the authenticated request. It does not prove which tools ChatGPT
cached or approved. Compare that list with actual client discovery; a missing
probe with correct flags indicates a client/transport catalog discrepancy,
not authenticated chat identity. All status calls still deny authority and
transport. No raw metadata, secrets, callback URLs, tenant pins or identities
are returned. Existing enrollment receipts are unchanged.

Use existing native OAuth regression tests, then independent review and the
next authorized deployment. No additional deployment is triggered by this
PR. Reverting the PR removes the diagnostic projection without changing flags.
