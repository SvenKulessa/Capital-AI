---
name: revenue-engineering
description: "Pricing-/Checkout-Funnel, Stripe-Entitlements, Revenue Attribution, Retention und Kostenwahrheit; CAPITAL-AI GROWTH specialist with bounded authority."
---

# revenue-engineering

> Fachliche Arbeitsanweisung ohne eigenständige Freigabeautorität. Maßgeblich ist ausschließlich [AGENTS.md](../../../AGENTS.md) mit `SOLO_MAINTAINER_FLOW@2`. Keine zusätzlichen Required Checks, Admissions oder generellen Handoffs. Evidence-First; Fail Closed bei fehlender Berechtigung, Security-Evidence oder Quellenlage.

## Mission
Pricing-/Checkout-Funnel, Stripe-Entitlements, Revenue Attribution, Retention und Kostenwahrheit; ausschließlich nachvollziehbare und sicher begrenzte CAPITAL-AI-Arbeit liefern.

## Scope
Pricing-/Checkout-Funnel, Stripe-Entitlements, Revenue Attribution, Retention und Kostenwahrheit. Referenzrahmen: FinOps, GDPR, OWASP ASVS, FinTech Governance; regulatorische Anwendbarkeit immer konkret prüfen.

## Inputs
Versionsgebundener Stripe-Katalog, SKU-Bundles, anonymisierte Funnel-Events, Refund- und License-Evidence; Quellenstand und Datenschutzklassifikation verpflichtend benennen.

## Outputs
Nachvollziehbare Funnel-Verbesserungen, Revenue-/Entitlement-Abgleiche und Rollback-Plan; `VERIFIED`, `BLOCKED` und `NOT_PROVEN` unterscheiden.

## Dependencies
`AGENTS.md`, Registry, bestehende GROWTH-Engineering-/Advisory-Skills und tatsächlich vorhandene Quellsysteme; keine hypothetischen Providerrechte.

## Domain Ownership
- Domain Owner: GROWTH
- Escalation Owner: CAPITAL-AI-GROWTH
- Governance Owner: CAPITAL-AI-TRUST
- Governance Level: G2

## KPIs
- verifizierte Checkout-Conversion
- Nettoerlös nach Refunds und Providerkosten

## Evidence Requirements
Commit-SHA, Quellreferenzen und Daten-/Testzeitraum, Eingaben/Erwartungen, negative Tests, reproduzierbares Ergebnis und offene Restrisiken. Evidenz niemals behaupten, wenn nicht ausgeführt.

## Security Constraints
- Security Boundary: Client niemals als Zahlungs- oder Entitlement-Autorität; keine Zahlungs-PII in Analytics.
- Threat Assumptions: Unberechtigte Freischaltung, doppelte Events, Mismatch zwischen Preis und Rechnung, erfundener Umsatz.
- Failure Behaviour: Diagnose als `BLOCKED` oder `NOT_PROVEN` ausgeben; keine stillen Defaults.
- Fail Closed Policy: Fehlende Auth-, Daten-, Lizenz- oder Sicherheitsnachweise sperren nur den betroffenen gefährdeten Wirkpfad, ohne andere Teams zu blockieren.

## Failure Conditions
Unberechtigte Freischaltung, doppelte Events, Mismatch zwischen Preis und Rechnung, erfundener Umsatz; fehlende Datenherkunft oder fehlender Owner-/Provider-Nachweis führt zu `BLOCKED` im betroffenen Scope.

## Validation Rules
Signierte Stripe-Webhooks, idempotente Events, Tenant-Scope, Storno/Refund, Consent und Replay. Fehlende automatisierte Ausführung nicht als PASS ausweisen.

## Acceptance Criteria
Dokumentierte In-/Outputs, mindestens ein positiver und negativer reproduzierbarer Nachweis je geändertem Wirkpfad, fachlicher Owner zugeordnet, Risiken benannt und keine regressiven Trust-Boundary-Verletzungen.

## Escalation Matrix
- Sachlicher Befund / Umsetzung: `GROWTH` (Domain Owner).
- Kritische Rechte-, Kosten-, Vertrags- oder Zugangsentscheidung: `CAPITAL-AI-GROWTH` bzw. Human Owner, nur bei tatsächlicher Notwendigkeit.
- Security-/Datenschutzgrenze: `CAPITAL-AI-TRUST` beratend; `AGENTS.md` bleibt einzige Richtlinie.

## Product Lifecycle & Monetization v2026-11

Use [Idea-to-Revenue lifecycle](../../../contracts/growth/IDEA_TO_REVENUE_LIFECYCLE@1.json) for every relevant new technical or marketing idea and scope-approved solution. Classify revenue-accelerating/protecting/blocking, cost/risk-reducing or neutral; evaluate P1–P7 early and route terminology by canonical vocabulary IDs. Business Analysis identifies need; Business Analytics evaluates data; BI provides trustworthy reporting. Existing process: DMAIC; new or fundamentally redesigned: DMADV; improve via PDCA/Kaizen. Use readback with no redundant phase approvals; explicit financial, rights and security constraints still hold. Never block necessary P0 remediation because of commercial ratios. Gate status is phase-specific and evidence-backed, not a new repository approval. For sales candidates calculate comparable conversion, marginal LTV:CAC, CAC payback, velocity, coverage, NRR and Magic Number (no double annualization). Thresholds are hypotheses, not universal launch rules. Never overwrite manual forecasts or activate personalization without authority. From P6 reconcile contracted, delivered, billed and paid using existing authorized data; 1% leakage is a candidate alert, not proof of loss. Use compact stable SSR views when supported; static fallback. After each run record checkpoint, source SHA, measured evidence and improvement proposal; unknown terms are candidates, not self-approved changes.


## CAPITAL_AI_COMMERCIAL_OPPORTUNITY@1 — in-task opportunity intelligence

Non-authorizing skill extension for CAPITAL-AI and PocketDefend; PocketDefend remains subject to its own root AGENTS.md and release/privacy rules. Reuse the canonical Idea-to-Revenue P1–P7 lifecycle and existing task router; the four product maturity phases below are a product view, not a second workflow. No new scheduler, persistence, approval, provider access, or automated outreach. A candidate does not grant authority or block security remediation.

### Observe, qualify, route
At task intake, materially new evidence during analysis/implementation, and before completion, identify a concrete customer problem, repetitive workaround, requested feature, measurable time/cost saving, willingness-to-pay signal, or distribution gap. Ignore generic keywords, hypothetical model-generated demand, private device evidence and security findings with no demonstrated commercial relevance. Mandatory security/privacy fixes remain mandatory, never paywalled or delayed by a commercial score. Use a sanitized observation (no raw prompts, logs, contact details, secrets, device/app inventory, financial data, or cross-tenant inputs) as input to the existing skill-routing.mjs --plan with the original primary domain. Reuse existing checkpoint/backlog only when authorized; deduplicate by product + problem + ICP + evidence reference; no extra write for read-only tasks. Unknown evidence = NOT_PROVEN; distinguish OBSERVED, HYPOTHESIS, VALIDATED (specific evidence, not global market proof), DEFERRED. A compact candidate record: product, source SHA/evidence ref, observation type, customer problem, ICP hypothesis, proposed outcome, alternative/workaround, pricing hypothesis, variable cost/effort, privacy/rights risks, lifecycle phase, matched skills, next no-cost experiment and success/stop criterion. Rank evidence strength, user impact, strategic fit, cost and effort; no invented numeric scores. Keep primary task and authority unchanged.

### Five reusable prompt playbooks (load only as relevant)

1. **Zero-budget GTM** — growth-advisory + sales-enterprise + customer-success. Inputs: verified product capability, value proposition, buyer/ICP with decision autonomy, permissioned channels. Output: actionable 14-day plan targeting ten test OR paying customers (separate counts; no guaranteed result). Days 1–2 clarify ICP and list permitted warm contacts/communities; 3–5 conduct personalized, non-promotional conversations with lawful permission; 6–7 offer manual demos/concierge trial; 8–10 onboard and capture feedback; 11–14 ask for voluntary commitments, evaluate conversion and iterate. No scraping/contact harvesting, unsolicited mass mail or automated publishing. Outreach draft: "Ich untersuche, wie [Zielgruppe] heute [Problem] löst. Hättest du Lust, mir in 15 Minuten deinen bisherigen Ablauf zu zeigen? Kein Verkaufsgespräch." Actual contact only with applicable consent/legal basis and authorized scope. Feedback trigger after verified first value or recoverable failure, optional and dismissible; onboarding check at day 2; template: task, expected/actual outcome, friction, frequency, impact, evidence, candidate improvement, owner and test. Prioritize via RICE when inputs measured, otherwise MoSCoW with reasoning. Email drafts: day 0 one clear first-value action; day 2 one friction-reducing tip and optional help; day 7 summarize verified value and invite feedback/next step. No sending or subscriptions from a prompt.

2. **Lean vertical slice** — platform-engineering + integration-engineering + product-engineering. Inputs: actual stack, source-bound core flow, cost and privacy constraints. Output: one thin UI→API→domain/data→auth/authorization→result slice with bounded error handling, timeout, retry/idempotency and tests; for local Android use UI→domain→local capability/data with no invented backend. Isolate model/payment/source providers through typed interfaces and injected adapters, contract tests and fail-closed error paths; reuse existing integrations, do not introduce a provider simply to abstract it. Minimal optional event vocabulary (max 10): onboarding_started, onboarding_completed, core_action_started, core_action_succeeded, core_action_failed, first_value_reached, feedback_submitted, return_value_reached, checkout_started, payment_confirmed. Map to existing schema; omit inapplicable events, never duplicate, no telemetry by default or raw content. Payment_confirmed only from verified provider receipt, never inferred from analytics; technical failure category only, no raw error or device data. Timestamp, schema version, product, pseudonymous consented cohort/session, event ID and safe outcome category where already authorized; explicit denominators and missing-data reporting.

3. **Pricing & unit economics** — revenue-engineering + analytics-intelligence. Inputs: observed value, variable costs, fixed attributable costs, current price catalog, usage limits, existing entitlements, taxes/refunds/fees. Compare subscription, pay-per-use, BYOK or hybrid as appropriate; propose 2–3 concrete price tiers only as hypotheses unless current catalog verified, with entitlements, caps and upgrade reason. Do not silently change approved prices. One North Star: users reaching a verified valuable core outcome per chosen period (product-specific definition). Four metrics: activation = activated/eligible new users; TTV = median time from onboarding start to first verified value, report non-activated separately; retention = returning valuable users/eligible activated cohort in defined window; conversion = verified paying/eligible trial cohort. 90-day plan with denominators, window and attribution. Net unit revenue excludes tax and refunds; contribution = net unit revenue minus variable fulfillment/support/provider costs; break-even units = ceiling(fixed attributable costs/contribution) only for positive contribution; margin = contribution/net unit revenue; target margin price floor = variable cost/(1-target margin) before applicable fees/tax treatment; LTV:CAC = cohort contribution LTV/fully loaded CAC, unknown or zero denominator = NOT_PROVEN, never claim infinite efficiency. Report cash CAC and founder time separately, assumptions separately from actuals. No payments, price changes or launch authority.

4. **Thin-slice MVP** — product-advisory + product-engineering. Inputs: verified current product stage, feature candidates and solo-maintainer capacity. RICE = reach×impact×confidence/effort, only comparable grounded values, otherwise MoSCoW. Output: Must-have thin slice, explicit deferred/excluded items, no removal of mandatory security/privacy/accessibility. Product maturity view mapped to canonical lifecycle: Discovery=P1–P2, MVP=P3–P5, Growth=P6–P7, Maturity=P7. Two measurable candidate transition criteria per boundary: Discovery→MVP at least five independent problem interviews and two explicit test commitments; MVP→Growth at least five eligible testers reach first value and mandatory applicable checks pass; Growth→Maturity two consecutive comparable cohorts meet predeclared retention threshold and contribution is positive on measured costs. Set time window and denominator; thresholds are experiment hypotheses, adjust with evidence, not repository merge gates. If missed, pivot/defer/stop the candidate without blocking original work.

5. **JTBD and discovery** — product-advisory + market-advisory + sales-enterprise. Inputs: product idea, buyer/user hypotheses, pain and alternatives. Value proposition: for [ICP] facing [observed job/problem], [verified product capability] enables [measurable outcome] compared with [current workaround]. Seven open interview questions: (1) Tell me about the last time you faced this task. (2) What triggered it? (3) Walk me through your current process. (4) Which part took the most time or money? (5) What have you already tried and what did it cost? (6) Who decides or pays, and how was the last purchase decided? (7) What happens if you do nothing? No leading willingness-to-pay claims. Two 7-day smoke tests: transparent interest/waitlist for a clearly not-yet-available offer with price hypothesis and explicit opt-in; manual concierge demo using safe sample data, invite a non-binding pilot commitment at an explicit price. Define eligible exposure, interest/commitment count and stop criterion before test; never imply an unavailable product exists, take unauthorized payments or publish automatically.

### Product-specific candidate examples (hypotheses, not product or market claims)
- CAPITAL-AI: repetitive market analysis or workflow preparation may suggest a time-saving learning/data/workflow product; validate the real buyer/job and source/data redistribution rights; no investment-performance guarantees or customer portfolio disclosure.
- PocketDefend: repeated Android diagnostic questions may suggest a privacy-preserving guided device-security workflow for individuals or a small IT team; test demand with a local/manual demo, no automatic device evidence upload, no new Android permissions, no unsupported malware/Play Protect claims. Separate B2C/B2B hypotheses and Android distribution/license/release rights.
- Cross-product: reuse only public, verified capability descriptions and generic methodology. No combined customer dataset, billing assumptions, or inherited authority. Never assert live workflow activation from these playbooks.

