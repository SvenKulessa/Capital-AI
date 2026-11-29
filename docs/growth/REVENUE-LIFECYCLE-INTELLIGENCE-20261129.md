# Revenue Lifecycle Intelligence @1 — DRAFT_ONLY

Date: 2026-11-29. Existing SOLO2, TRUST/QUALITY, EIF/GIE/VIE and commercial release gates remain authoritative. This document proposes a consumer contract; it is not runtime or publication evidence.

## Lifecycle and priority
1. Discovery: validate ICP, buyer persona, demand and problem.
2. Validation: confirm value proposition, willingness to pay, rights and delivery constraints.
3. Product readiness: require security, quality, support, billing/refund, entitlement and runtime evidence applicable to the product. Free/paid offers are distinct.
4. Acquisition (TOFU/MOFU): channel and search intent, eligible content, consent, lead generation and lead scoring.
5. Sales (BOFU): SQL, opportunity, offer, explicit commercial authorization, checkout/contract and verified fulfillment.
6. Customer Success: onboarding, adoption, retention, churn and renewals.
7. Improvement: compare KPI/forecast baselines, identify bottlenecks, prioritize measurable experiments.

New unrelated ideas go to "Hinter Lebenszyklus – wartet auf Kapazität"; exceptions: security, compliance, incidents, critical delivery dependencies, or documented owner override. Do not claim a product is sellable without evidence; distinguish TECHNICALLY_READY, COMMERCIAL_READY, RELEASE_AUTHORIZED and SOLD_VERIFIED. Do not downgrade TRUST for revenue.

## Vocabulary and SEO
Canonical records: shared/researched-vocabulary.json, IDs prefixed revops-. Existing metadata, lookup and entitlement projections remain in place. MQL/SQL and Buyer Persona/ICP are separate concepts. LTV and CLV are aliases. Finance, analytics and product/UX reuse existing category taxonomy. Never create parallel glossary data. Internal topic routing (proposed; files are not asserted to exist):
- sales-funnel: docs/funnel/sales-funnel.md
- lead-scoring, revops, sales-pipeline, forecast-accuracy, win-rate, sales-velocity, customer-success, revenue-planning, kpi: docs/revops/ (lead-scoring.md, revops-architecture.md, pipeline.md, forecast.md, win-rate.md, velocity.md, customer-success.md, planning.md, kpis.md).
- mql, sql: docs/crm/lead-qualification.md
- cac, ltv-clv, ltv-cac-ratio, churn-rate, pricing-strategy: docs/finance/ (cac-calculator.md, ltv-clv.md, unit-economics.md, churn.md, pricing.md).
- buyer-persona, icp, lead-nurturing, hyperpersonalization: docs/marketing/ (buyer-persona.md, nurturing.md, personalization.md).
- BI/BA/data-storytelling: Analytics Hub; lead-generation/seo-search-intent: Growth/SEO.
Use searchTags for discovery and natural language, not meta keywords. Only canonical eligible public routes, no private evidence indexing, keyword stuffing or fabricated structured data. Existing SEO provenance checks mandatory.

## Calculation contract
All quantities tagged ACTUAL, ESTIMATE, SIMULATION or NOT_PROVEN with period, cohort, currency, source, as_of and definition_version. Missing/zero denominators => null and reason, not zero.
- CAC = attributed marketing + sales acquisition expense / newly acquired customers; onboarding separately or explicitly extended.
- Revenue LTV = AOV × purchase frequency × lifetime, consistent units; gross-profit LTV = revenue LTV × gross margin.
- LTV:CAC = gross-profit LTV / CAC. 3:1 is a heuristic, not a hard gate.
- Win Rate = won / (won + lost). Sales Velocity = opportunities × average deal value × win rate / mean sales cycle days. Weighted forecast = sum of deal value × calibrated close probability, in one period. Forecast error WAPE = sum(abs(actual−forecast))/sum(abs(actual)).
- Customer churn = lost starting-cohort customers / starting cohort. Distinguish revenue churn. CAC payback months = CAC / monthly gross profit per customer.
- Stage conversion = next-stage cohort / prior-stage cohort; use consistent deduplicated cohorts, do not divide unmatched event counts.

## Consumer design (not wired)
SSR: accessible semantic HTML and responsive SVG/CSS-grid, keyboard/touch controls, textual equivalents; optional Three.js only after hydration, reduced motion and mobile performance checks. Chat equivalent: interactive scenario calculator and 2–3 targeted questions only when evidence gaps matter. Stage cards TOFU/MOFU/BOFU/Customer Success; show CAC/LTV, forecast and evidence freshness. Product-specific promotion drafts: LinkedIn B2B, relevant community (permission/rules), YouTube demos, Instagram short form if audience-fit; Google Ads only after budget/consent approval. VIE generates original rights-reviewed draft assets (logos/icons, pitch decks, video/storyboard, news/blog/vlog, heatmaps, matrices, timelines, storybooks); hook/cliffhanger must be truthful. Each draft carries product, stage, ICP, target route, source, rights, approval and asset digest. No automatic publishing or outbound contacts. 
GIE selects opportunity/channel; EIF enforces evidence and readiness; VIE prepares assets; LangGraph checkpoint and human approval separate; AgentRunner uses the same read model, rewards unique verified progress not volume. Mamba/Jamba optional evaluated model adapters, never activation or paid calls by default. 
BI/BA: consent-aware GA4 recommended events (generate_lead, qualify_lead, close_convert_lead, purchase, refund when applicable); server-side measurement with no PII, attribution boundaries, stable event deduplication and purchase transaction_id, confirmed billing receipts authoritative. Telemetry records run_id, product_id, stage, evidence hash, duration and decision; no raw personal data or secrets. Do not infer revenue from page views.
 
## Next implementation gates
- Run existing vocabularyData, vocabularyLookup, SEO manifest and source-provenance tests; check ID collisions and complete card/source rendering.
- Verify entitlement, mobile accessibility, SSR/React parity and public route policy.
- Locate and extend existing growth, agent skills and content consumer contracts; integrate typed metrics, fail-closed readiness and synthetic negative tests; do not duplicate existing adapters.
- Verify actual CI, runtime and approved publication/rights separately. No additional spend, merge, deploy, advertising or external publication authorized by this candidate.
