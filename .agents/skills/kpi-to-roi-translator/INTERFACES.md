# Schnittstellen
Domain Owner: MARKET
Escalation Owner: CAPITAL-AI-MARKET
Governance Owner: CAPITAL-AI-TRUST
## Dependencies
server/kpi-to-roi-translator.mjs, server/unit-economics-readmodel.mjs, scripts/skill-routing.mjs.
## Security Boundary
Nur bestehende vertrauenswürdige Host-Reader injizieren; keine direkte Client-Eingabe als Autorität.
## Validation Rules
Mandant, Produkt, Zeitraum und Evidence prüfen. Nullkosten ergeben keinen ROI. Keine Rohtexte oder Secrets in Ausgaben. Opportunity-Routing bleibt beratend.
