# CAI-ACT public ChatGPT plugin — 0.1.0 candidate

This is the public **planning** edition of CAI-ACT (Action Intelligence Center).
It lists three integration workflows and returns acceptance checklists. It does
not inspect tenants, authenticate users, dispatch work, read private chats,
operate the Orchester registry, change configuration or prove a live ACK.
Each planned item starts NOT_PROVEN. No completion percentages are synthesized.

## Use cases and cost

Target: IT consultants preparing M365, MCP and evidence integrations. The
recognizable output is a compact checklist with acceptance criteria. This is
an initial public entry point, not the complete authenticated CAI-ACT product.
It uses the existing Render service and API abuse limiter. No new database,
queue, model API, scheduler or subscription is introduced. There is no checkout
or invented selling price. Marginal hosting capacity remains NOT_PROVEN;
additional budget is 0 EUR. Notion stays the existing knowledge database.

## Package

From an authorized checkout, using Python's standard library:

    python CAPITAL-AI-PRODUCT/cai-act-public-plugin/package.py /absolute/path/CAI-ACT-0.1.0.zip

The ZIP has exactly four allowlisted entries: the supported Codex compatibility manifest .codex-plugin/plugin.json, .mcp.json,
assets/icon.png and assets/logo.png. No credentials, source checkout, hooks,
private app IDs, chat URLs or registry data are bundled. The existing Capital-AI
favicon artwork is reused byte-for-byte (256 px composer / 512 px listing).
Brand rights are retained; this package grants no third-party trademark rights.
The builder creates a new file, refuses overwrite and prints its SHA256.

## Endpoint and deployment

Stable candidate: https://capital-ai.online/api/cai-act/public/mcp.
The dedicated handler is anonymous because it returns only public static
planning material. It has no access to OAuth readers, provider clients,
database, secrets or the private transport dispatcher. auth.type=none must
never be copied to the private /api/cai-act/mcp endpoint. MCP 2025 Streamable
HTTP and opt-in per-request 2026-07-28 envelopes are supported, without Events
or session issuance. The normal BFF API limiter is applied before routing.

Default deployment state is OFF: CAI_ACT_PUBLIC_PLUGIN_ENABLED must be exactly
true to serve the new route. Review and merge go through the existing GitHub
flow. Enable only the reviewed public route, then verify the exact deployed
SHA and actual initialize/server-discover/tools-list and both tool calls. Do
not alter CAI_ACT_ENABLED, private OAuth flags, subscriptions or role bindings.
Rollback: disable the public flag; it does not delete or change account data.

## Public-directory acceptance — not yet claimed

1. Independent D review and native checks on the final PR SHA.
2. Reviewed merge and Render rollout; public flag and real endpoint readback.
3. Check business/individual publishing identity and correct Platform project.
4. Validate listing, support, terms and privacy URLs for this exact public
   planning service. Existing site policies are references, not a legal review.
5. Upload the ZIP as a new **CAI-ACT** draft, not an update to the private
   CAPITAL INTELLIGENCE MCP connection. Preserve existing plugin identifiers.
6. Satisfy the portal's exact domain-verification challenge through a scoped
   follow-up. Never replace another plugin's token blindly.
7. Scan the live two-tool catalog, run the five positive and three negative
   prompts in the manifest, record actual ChatGPT results, and provide the
   required accessible video walkthrough. Local tests are not those UI results.
8. Complete review attestations only after they can truthfully be made. Identity
   verification and legal attestations require the actual owner's participation.
9. Submit for OpenAI review and publish only after approval. No directory ID,
   approval or installation is fabricated by this source package.

Sources checked 2026-12-14:
- https://developers.openai.com/plugins/build/plugins
- https://developers.openai.com/plugins/deploy/submission
- https://developers.openai.com/plugins/deploy/app-review

The OpenAI-documented auth extension is not accepted by the portable Agent Plugins 1.0 MCP JSON Schema (additionalProperties=false on server entries). This candidate therefore uses OpenAI's explicitly supported Codex compatibility layout, with mcpServers pointing at ./.mcp.json. No generic portable-schema PASS is claimed for this compatibility package. Portal validation remains required.
