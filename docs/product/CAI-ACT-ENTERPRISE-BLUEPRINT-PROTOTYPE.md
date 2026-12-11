# CAI-ACT Workstream Handoff and Enterprise Architecture Blueprint Generator

Status: PRIVATE DEMO CANDIDATE, non-authorizing. Source snapshot: `cc411742ab82740a133c9bfb401516e257d4aaa7`.
Root AGENTS.md is authoritative. This prototype extends the existing chat follow-up UI, not the execution runtime.

## Product scope
CAI-EIF is the enclosing Governance-as-Code framework. CAI-ACT connects configurable A–D agents and Sunny to modular GIE, VIE, Social Intelligence, Learning Intelligence and News Hub. Data Pipeline and Analytics Toolkit remain planned. CAIDS is a separate BI/BA data plane; Rust ingestion is a target boundary, not a live service. Source presence, operational state, license and commercial admission are distinct.

## Machine-readable request
`createWorkstreamHandoff` and `parseWorkstreamHandoff` in `src/contracts/enterpriseBlueprint.ts` implement the closed `CAPITAL_AI_WORKSTREAM_HANDOFF@2-CANDIDATE` envelope. Version 2 refines the preliminary PR comment request format. Sender and source are declared, not authenticated. No raw chat content, secrets or customer data are copied into the envelope. Same sender/recipient is rejected, merge review requests only target D and a PR, Sunny is advisory-only under current policy. Request IDs are deterministic correlation keys, not signatures or replay protection.

The shared chat control in `src/components/WorkstreamBlueprintPanel.tsx` generates JSON, displays the full payload, and supports explicit copy. A user can paste it into the target chat or attach it to the relevant GitHub PR/issue. Repository users must independently verify the sender's authority, the current source, exact scope and effective permissions before action. A persisted comment proves storage only, not a recipient acknowledgment. No browser command, cross-chat send, automatic execution, new scheduler or PAT is implemented. An authenticated future transport must verify sender, recipient and resource; maintain deduplicated inbox/outbox, replay/expiry checks, explicit acceptance and completion receipts; enforce current AGENTS and separate read/write/merge authority. Do not execute arbitrary imported objectives or raw prompts. Sunny may advise and return a request; it cannot grant authority or dispatch work as a prerequisite for development. Changes to that role require a reviewed governance change.

## Generator
`generateEnterpriseBlueprint` generates JSON using module selection and the pinned public Git tree catalog; CAI-EIF is always included. It reuses the seven existing Product Lifecycle phases from the repository contract. Module source references include original paths, Git blob SHAs, commit and links. Source-present is not deployed/production verified; target relations are explicitly labelled. Unknown rights, pricing and commercial release remain unproven; checkout/publication disabled. Prototype output can be used for a B2B architecture discovery session and as a baseline for later VIE-rendered deliverables; no claim of market readiness or automatic publication. Source snapshot must be refreshed against an authorized tree before a new customer delivery.

## Acceptance and rollback
Native `npm run test:chat-followups` covers canonical envelope generation, rejection of tampering, role constraints, deterministic blueprint projection and existing chat SSR. The existing required CI remains unchanged. No new dependencies, PAT, provider calls, database migrations, paid resources, scheduler or production activation. Rollback via normal revert PR.
