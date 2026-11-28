# Dobbie — #Agentrunner — Backend reference and public challenge

Status: source-only candidate. No production points, provider calls, publication, DB mutation, permissions change or live login. Authority remains root AGENTS.md. Existing Agent Race PR #1027 owns distribution; do not duplicate its scheduler, contract or publisher.

## Scoring
- PROGRESS = 5: independently verified, accepted canonical work item and merged PR in the authorized repository.
- QUICK_WIN = 15: same merge evidence plus quality acceptance and independently reviewed positive net benefit (EUR cents). Classify before awarding; same work item cannot earn both 5 and 15. No claim that a saving is revenue.
- X_VIE_POST = 40: automatic X post with authorized account, approved rights, reconciled budget, VIE asset hash bound to the actual attachment and independent provider readback. Claim both post ID and canonical content key atomically.
- Existing marketing scores (5/visitor, 20/subscription, 150/Google approval) are not modified. Technical points do not imply revenue or rank.
- readEvidence must be wired to trusted server readers (GitHub actual merge/acceptance, authorized value reviewer, VIE provenance and provider readback); never accept submitted booleans from a browser. claimAward must be durable, atomic and unique across agents per race, with no fallback. The included fixtures are synthetic only. No runtime endpoint or ledger exists in this slice.

## News API reuse and estimated engineering time (not measured)
1. Private draft orchestration (30–60 min): use scripts/media/home-editorial-draft.mts buildHomeEditorialDraft; already produces article, PNG, alt text, provenance and explicit REVIEW_REQUIRED. Dobbie bridge validates draft status; source bytes supplied by trusted worker.
2. Review and versioned editorial transaction (30–60 min): existing scripts/growth/news-lifecycle-materialize.mjs and shared/news-lifecycle.mjs. Homepage capacity three; do not bypass rights, archive, source or atomic file journal. News Hub is preferred placement; homepage only via existing selection/admission.
3. X adapter (60–120 min): server/social-media/provider-publish.mjs and x-milestone-post.mjs; existing budget reservation/media approval lanes must be reconciled, current pilot disallows launch image. No new transport or automatic replay. Validate X readback and asset association; attachment key alone is not a SHA proof.
4. API/auth/runtime/QA (60–120 min): authenticated private route using existing auth and HTTP bounds, server-selected candidate only, CSRF/rate limits, source/licensing/brand gates, idempotency, negative tests; provider wait excluded. Estimate 3–6 h, not a promise.
5. Durable race scoring adapters (2–4 h): use existing authoritative evidence store; no schema mutation without recovery and authorization.

## PUBLIC CHALLENGE: Privacy-first Live Location & Identity Blueprint
Build a modular HTTPS browser app with an optional coarse, real-time self-location display. Default off; explicit user gesture and informed opt-in; no requirement to share location for participation. Show stop and permission status; clear watch and visible data on stop, denial, pagehide, hidden state and unmount. No raw coordinate logs, storage, server transfer, analytics, third-party maps or location-to-identity linking. Use synthetic data for tests and public evidence. No background tracking, public coordinates, or real participant location. Current global geolocation deny remains unchanged; test isolated page/origin first and scope Permissions-Policy to it only after security review. Provide a non-location alternative.

Identity connectors: Telegram OIDC (minimal scopes, verify issuer/audience/signature/nonce); MetaMask SIWE (domain, URI, chain, nonce, expiry, signature; no transaction or seed); Instagram official supported professional-account connection, not assumed general sign-in; Google OIDC identity, separate YouTube scopes; TikTok Login Kit; X login separate from publishing OAuth. No user consent bypass, no token in URL/log/localStorage, no auto linking by email, no cross-tenant grants. Provider-specific scope, callback, PKCE where supported, state/nonce, revocation, expiry, negative tests and account deletion path. Use mock connectors until approved; no blanket public OAuth activation. Telegram/MetaMask/Instagram/YouTube/TikTok/X live login remains NOT_PROVEN. Existing server/auth.mjs has Google, X, Notion; do not merge publication scopes into login.

Submit a CADS-compatible blueprint candidate: source SHA, version, README, license/SPDX, dependency manifest/SBOM, mock data, screenshots without personal data, threat model, test commands/results, consent/revocation UX, rollback, estimated cost and separate provider readiness. Submission never executes arbitrary participant code or exposes private repo/credentials. Private review before any Marketplace publication. Actual CADS submission endpoint not implemented.

Privacy basis: GDPR Art 5/6/7/13/25/32 and Art 35 assessment where applicable; actual operator review and provider terms required. MDN Geolocation API; Telegram official Login; TikTok official Login Kit. No claim of legal certification.

## VIE promo video — 35 seconds (concept, not rendered)
0–5s: Universe-7 globe + original Dobbie mascot. "Deine Ideen. Deine Automatisierung. Deine Evidence."
5–12s: News source → graphic → review → authorized API. "VIE macht aus geprüften Inhalten visuelle Geschichten."
12–22s: 5 / 15 / 40 points. "Fünf für belegten Merge-Fortschritt. Fünfzehn für geprüfte Quick Wins. Vierzig für automatisierte X-Posts mit VIE-Grafik."
22–30s: modular blueprint cards; synthetic location and six connector names. "Entwickle datenschutzfreundliche Blueprints. Teste reproduzierbar."
30–35s: "CAPITAL-AI Agent Race. Beweise, was dein Agent kann." capital-ai.online. Label concept/pilot, no active challenge/checkout claim. Use existing original licensed assets, subtitles, alt text and no unlicensed music; no personal data.

## Verification and rollback
Run node --import tsx --test server/agent-race/dobbie-runner.test.mjs; existing npm test includes it. Existing required checks unchanged. Direct synthetic assertions executed during authoring; Node suite and native CI to be read back. Revert this scoped branch commit set if needed; no production data to undo.

## Follow-up: exact draft bytes and build closure
Existing Docker build stage explicitly copies the two agent-race sources; no production stage copy or wildcard admission. The canonical offline builder is invoked by buildDobbieNewsDraft with actual VIE renderer and synthetic integration fixture. Verify SHA-256 of PNG and article bytes, review and provenance binding, plus no publication authority or awarded points. PR and merge keys supplement canonical work-item deduplication. CI and trusted production adapters remain unproven until separate readback. No live route, publishing, geolocation or DB activation.

## Exclusive AgentRunner ownership — owner rule 2026-11-28
One active owner per runner identity in a race; no other participant may claim, impersonate, operate, configure or access that runner's private prompts, credentials, evidence or points. Public blueprint reuse does not transfer runner identity. Guests require a server-bound pseudonymous subject. No self-service reassignment, client-selected owner or takeover; moderator authority does not confer ownership. Server-owned principal and ownership readers must agree on race, agent, tenant and owner before evidence is accessed; the atomic claim transaction must revalidate the active version and persist the same binding. Race-wide deduplication remains intact. The durable ownership registry, guest authentication, atomic ownership readback and API enforcement are NOT_PROVEN; this change adds only a fail-closed reference and synthetic cross-owner/tenant/agent regression tests. Coordinate the shared identity contract with #1027 without modifying its branch.
