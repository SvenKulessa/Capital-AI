# CAPITAL INTELLIGENCE MCP: OAuth connection admission

Base: `a782450c9168f7ed7108636c5d960d447c673069` (PR1242).

PR1242 shipped an isolated verifier but did not call it from the server. The
discovery bootstrap therefore returned `oauth_transport_not_configured` for every
request, including an OAuth-linked ChatGPT connection. This change wires that
verifier through fixed-destination JWKS and fresh Auth-catalog readers.

## Boundaries

The OAuth connection lane implements `initialize`, `ping`, `tools/list`, and one
read-only `cai_act_connection_status` tool. It never opens the transport SQLite
store, calls the legacy actor dispatcher, subscribes, claims, sends or ACKs.
It advertises tools only, without an Events capability. OAuth authentication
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
