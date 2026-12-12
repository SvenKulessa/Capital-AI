# CAI-ACT Workstream Handoff and Enterprise Architecture Blueprint Generator

Status: PRIVATE DEMO CANDIDATE, non-authorizing. Source snapshot: `cc411742ab82740a133c9bfb401516e257d4aaa7`.
Root AGENTS.md is authoritative. Historical #1200 prototype: the internal source catalog and task editor must not be imported into the public frontend. The public website uses fixed synthetic output examples only. This public repository and its history do not provide confidentiality; production IP must reside behind a separately authorized private source and server delivery boundary.

## Product scope
CAI-EIF is the enclosing Governance-as-Code framework. CAI-ACT connects configurable A–D agents and Sunny to modular GIE, VIE, Social Intelligence, Learning Intelligence and News Hub. Data Pipeline and Analytics Toolkit remain planned. CAIDS is a separate BI/BA data plane; Rust ingestion is a target boundary, not a live service. Source presence, operational state, license and commercial admission are distinct.

## Machine-readable request
`createWorkstreamHandoff` and `parseWorkstreamHandoff` in `packages/eif-product/enterpriseBlueprint.ts` implement the closed `CAPITAL_AI_WORKSTREAM_HANDOFF@2-CANDIDATE` envelope. Version 2 refines the preliminary PR comment request format. Sender and source are declared, not authenticated. No raw chat content, secrets or customer data are copied into the envelope. Same sender/recipient is rejected, merge review requests only target D and a PR, Sunny is advisory-only under current policy. Request IDs are deterministic correlation keys, not signatures or replay protection.

The historical #1200 chat control is withdrawn from the browser bundle. The internal non-authorizing contract remains available for repository tests; no authenticated agent transport is implemented. A future private implementation must verify identities, source and permissions, receipt acceptance and replay resistance. Public task/PR comments are not private storage or delivery receipts.

## Generator
`generateEnterpriseBlueprint` generates JSON using module selection and the pinned public Git tree catalog; CAI-EIF is always included. It reuses the seven existing Product Lifecycle phases from the repository contract. Module source references include original paths, Git blob SHAs, commit and links. Source-present is not deployed/production verified; target relations are explicitly labelled. Unknown rights, pricing and commercial release remain unproven; checkout/publication disabled. Prototype output can be used for a B2B architecture discovery session and as a baseline for later VIE-rendered deliverables; no claim of market readiness or automatic publication. Source snapshot must be refreshed against an authorized tree before a new customer delivery.

## Acceptance and rollback
Native `npm run test:chat-followups` covers canonical envelope generation, rejection of tampering, role constraints, deterministic blueprint projection and existing chat SSR. The existing required CI remains unchanged. No new dependencies, PAT, provider calls, database migrations, paid resources, scheduler or production activation. Rollback via normal revert PR.

## Public example and release boundary
The pricing page offers a format, example and section selector with fixed synthetic output. Website PDF is a local synthetic export; MCP is a layout preview. Existing News Hub graphic catalog and pinned licensed font assets may be reused after renderer-specific admission. Real customer outputs require server authorization, isolated storage, approved rights, schema allowlisting, private source deployment and independent browser/build/output review. No claims of commercial release, PDF engine availability or protected Git history.


## Synthetic PDF export candidate
The public preview can generate a local example PDF from fixed selection IDs using the existing locked jsPDF 4.2.1 (MIT, package-lock integrity recorded). No new dependencies, WASM, uploaded fonts, customer text, internal source graph, provider calls, payment or server storage. Uses PDF standard Helvetica and fixed disclaimer, no embedded font file. This is not a customer PDF runtime or commercial activation. Existing chat-followup test suite exercises actual PDF bytes, selected text and rejected inputs; exact-head native CI and browser download acceptance required. Parent #1201 must be admitted independently before this stacked change is integrated; no merge or deployment by C.

## MCP PDF compatibility (E05)
After #1212, the shared public `BlueprintPreviewSurface.tsx` has no PDF dependency. The website `BlueprintGeneratorPreview.tsx` retains the exact fixed-ID PDF renderer and supplies an explicit local download adapter. The MCP entry imports only the shared surface and pins its Git blob; the previous website blob is not a valid MCP pin. The closed module allowlist, CSP hashes, no-network metadata and protocol version remain unchanged. The bound stable MCP Apps protocol 2026-01-26 does not establish a host-mediated PDF download contract; no download request, permission change or draft protocol is activated. Existing Chromium QA tests actual website PDF bytes and the packaged MCP resource under an opaque-origin sandbox plus local iframe lifecycle at 320/390/1440. A registered provider host and actual MCP PDF delivery remain NOT_PROVEN. No merge or deployment by C.
