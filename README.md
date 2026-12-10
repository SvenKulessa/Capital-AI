<p align="center">
  <img src="public/branding/capital-ai-logo.jpg" alt="CAPITAL-AI Logo" width="128">
</p>

<h1 align="center">CAPITAL-AI</h1>

<p align="center">
  Multi-Asset Market Intelligence · Evidence-first Architecture · Secure Software Supply Chain
</p>

<p align="center">
  <a href="https://github.com/SvenKulessa/Capital-AI/actions/workflows/build-security.yml"><img alt="Docker Security Gate" src="https://github.com/SvenKulessa/Capital-AI/actions/workflows/build-security.yml/badge.svg"></a>
  <a href="https://github.com/SvenKulessa/Capital-AI/pulls"><img alt="Pull Requests" src="https://img.shields.io/github/issues-pr/SvenKulessa/Capital-AI"></a>
  <a href="https://github.com/SvenKulessa/Capital-AI"><img alt="Repository" src="https://img.shields.io/badge/CAPITAL--AI-public-gold"></a>
</p>

> **Release-Hinweis:** Dieses Repository befindet sich im evidenzgebundenen Aufbau. Ein erfolgreicher Test, Build oder Security-Scan ist allein **keine** Lizenz-, Security- oder Production-Freigabe.

## Inhaltsverzeichnis

- [Über CAPITAL-AI](#über-capital-ai)
- [Architektur](#architektur)
- [Domänen](#domänen)
- [Entwicklung](#entwicklung)
- [Supply Chain](#supply-chain)
- [Dependency Boundaries](#dependency-boundaries)
- [Security und Evidence](#security-und-evidence)
- [Dokumentation](#dokumentation)
- [Sponsoring und Forschung](#sponsoring-und-forschung)
- [Status und Grenzen](#status-und-grenzen)

## Über CAPITAL-AI

CAPITAL-AI ist eine in Entwicklung befindliche Multi-Asset-Market-Intelligence-, Scoring- und Screening-Plattform. Ziel ist die nachvollziehbare Verbindung von Marktdaten, Scoring, Pipeline-Konfiguration, Evidence und sicherem Deployment für private, research-orientierte und professionelle Nutzung.

Produktive Marktdaten, Providerrechte, Scoring-Eligibility und Release-Freigaben bleiben fail-closed. Demo-, geschätzte oder unbelegte Daten gelten nicht als produktive Evidence.

## Architektur

```mermaid
flowchart TB
  USER[Web / Agent Client] --> PRODUCT[PRODUCT]
  PRODUCT --> MARKET[MARKET\nScoring · Screener · Provider]
  MARKET --> DATA[NATS + Valkey\nEvidence Transport]
  PRODUCT --> PLATFORM[PLATFORM\nRuntime · Docker · CI/CD]
  MARKET --> TRUST[TRUST\nSecurity · License · Governance]
  PLATFORM --> TRUST
  TRUST --> POLICY[Release Policy Engine]
  POLICY -->|decisionEligible| GHCR[GHCR Digest]
  GHCR --> RUNTIME[Render Runtime]
  GROWTH[GROWTH\nDocs · SEO · Social · Branding] --> PRODUCT
```

### Build-once / Promote-many

```mermaid
flowchart LR
  SHA[Git SHA] --> CI[Required Checks]
  CI --> BUILD[Deterministischer Build]
  BUILD --> SCAN[Security + License + SBOM]
  SCAN --> DIGEST[GHCR sha256 Digest]
  DIGEST --> ATTEST[Provenance + SBOM Attestation]
  ATTEST --> HANDOFF[Production Handoff]
  HANDOFF --> RENDER[Render by Digest]
```

## Domänen

| Domain | Verantwortung |
|---|---|
| **CAPITAL-AI-PRODUCT** | Frontend, Agent Client, UX, Konto und Profil |
| **CAPITAL-AI-MARKET** | FinTech, Provider, Scoring, Screener und Market Data |
| **CAPITAL-AI-PLATFORM** | Render, Docker, NATS, Valkey, CI/CD und Observability |
| **CAPITAL-AI-TRUST** | Security, Compliance, Governance, QA, Lizenz und Provenance |
| **CAPITAL-AI-GROWTH** | Dokumentation, SEO, Social, Branding und Veröffentlichung |

Der verbindliche Einstiegspunkt für Engineering- und Agent-Arbeit ist [AGENTS.md](AGENTS.md).

## Entwicklung

Pull Requests können jederzeit erstellt oder aktualisiert werden. Die autoritativen Prüfungen laufen in den kostenlosen GitHub-Actions-Checks des Pull Requests.

Für einen lokalen Build:

```sh
npm run lint
npm test
npm run build
npm run verify:browser
```

Build-/Test-Erfolg ersetzt keine Production-Freigabe.

## Supply Chain

CAPITAL-AI verfolgt einen Evidence-first-Releasepfad:

- Actions auf Commit-SHAs pinnen.
- Base Images auf Version **und Digest** pinnen.
- Lockfiles deterministisch installieren.
- Install-Skripte standardmäßig deaktivieren.
- Source-, Build- und Runtime-Scans getrennt behandeln.
- SBOM und Provenance an den exakten Registry-Digest binden.
- Runtime non-root, read-only-fähig und ohne Paketmanager halten.
- Lizenz-/Provider-/Runtime-Gates vor Production separat schließen.

Details: [Production Handoff](docs/security/PRODUCTION-HANDOFF.md) und [Dependency Update Trust Model](docs/security/DEPENDENCY-UPDATE-TRUST-MODEL.md).

## Dependency Boundaries

Root-Build und produktive Node-Runtime werden getrennt verwaltet.

```mermaid
flowchart LR
  ROOT[Root package-lock] --> BUILD[Build + Tests]
  RLOCK[deploy/runtime/package-lock] --> RDEPS[Minimal Runtime Dependencies]
  BUILD --> DIST[dist/]
  DIST --> IMAGE[Runtime Image]
  RDEPS --> IMAGE
  POST[Triggered/Postflight Units] --> EVIDENCE[Separate Evidence]
```

Das finale Webservice-Image übernimmt nicht länger pauschal alle Root-`dependencies`. Die konkrete Policy steht in [Runtime Dependency Boundary](docs/architecture/RUNTIME-DEPENDENCY-BOUNDARY.md).

## Security und Evidence

Security-relevante Änderungen werden gegen Herkunft, Registry-/Artefaktidentität, Advisories, Lizenz/Redistribution und Maintainer-/Community-Signale geprüft. Major-Upgrades sind eigenständige Migrationen.

Bekannte Release-Gates bleiben nicht kompensierbar: ein hoher Benchmark- oder Qualitätswert kann einen BLOCKED Security-, License-, Provenance- oder Production-Gate nicht überschreiben.

## Dokumentation

Dokumentation verwendet bevorzugt GitHub-native Markdown- und Mermaid-Funktionen. Diagramme müssen zusätzlich textuell verständlich bleiben. Drittanbieter-Dokumentations-Actions werden nicht allein für Darstellung eingebunden; sie unterliegen vor Aufnahme derselben Supply-Chain- und CADS-Prüfung wie andere Tools.

Wichtige Einstiegspunkte:

- [Architektur](docs/architecture/)
- [Security](docs/security/)
- [Governance](docs/governance/)
- [Compliance](docs/compliance/)
- [Roadmap-Quelle](src/data/roadmapData.ts)
- [Ecosystem-Modernisierung, ADR und Vermarktungsroadmap](docs/platform/CAPITAL-AI-ECOSYSTEM-ROADMAP-2026-11-10.md)

## Sponsoring und Forschung

CAPITAL-AI untersucht sichere, nachvollziehbare Architektur für Market Intelligence, Software Supply Chain, Evidence und Compliance. Sponsoring und Forschungsförderung sollen die Weiterentwicklung unterstützen, ohne Security-, Lizenz- oder Provider-Gates abzusenken.

GitHub unterstützt Repository-Sponsorbuttons über `.github/FUNDING.yml`; die Aktivierung und Empfängeridentität werden separat verifiziert, bevor ein Funding-Ziel als aktiv dargestellt wird.

## Status und Grenzen

Die Oberfläche und Architektur befinden sich in aktiver Entwicklung. Insbesondere gelten bis zur jeweiligen Evidence-Abnahme:

- Provider-/Redistribution-Rechte können offen sein.
- Scoring ist nicht automatisch für produktive Anlageentscheidungen freigegeben.
- Candidate Images sind erst nach vollständigem Handoff deployEligible.
- Supabase-Auth-, Runtime-, Domain-/DNS- und Mail-Flows werden getrennt abgenommen.
- Öffentliche Dokumentation darf keinen weitergehenden Freigabestatus behaupten als die zugrunde liegende Evidence.

---

**CAPITAL-AI** · Security-, Evidence- und Release-Entscheidungen bleiben nachvollziehbar, versioniert und fail-closed.

## Mobile-Repository-Grenze

Die eigenständige Android-Anwendung, ihr lokaler Scoring-Kern und ihre Build-/Release-Pipeline
werden ausschließlich im separaten Repository
[Capital-AI-Mobile](https://github.com/SvenKulessa/Capital-AI-Mobile) gepflegt.
Dieses Repository enthält **keinen Android-App-Quellcode, keinen APK-/AAB-Build
und keinen separaten Mobile-Scorer-Webserver**.

Die zentrale, abgesicherte Authentifizierungs-API bleibt aus Kompatibilitätsgründen
im Hauptsystem: `/api/auth/mobile-login` und `/api/auth/mobile-exchange`
sind serverseitige PKCE-/Einmalcode-Schnittstellen der ausgelagerten App.
Der gemeinsame Finance-Evidence-/Scorer-Bus bleibt ein Backend-Bestandteil
und ist weder eine mobile Anwendung noch ein APK-Release.

## Skill-Architektur und Governance

Die fünf bestehenden Domains bleiben unverändert. Die autoritative Zuordnung und die getrennten Rollen Domain Owner, Escalation Owner und Governance Owner sind ausschließlich in [der Skill-Registry](.agents/skills/registry.json) definiert. Geteilte Nutzung eines Spezialisten ändert dessen eindeutige Ownership nicht.

| Domain | Eigenständig verantwortete Skills |
|---|---|
| PRODUCT | `product-engineering`, `product-advisory`, `mobile-engineering`, `customer-success`, `accessibility-audit`, `accessibility-advisory`, `accessibility-engineering`, `visual-chat` |
| MARKET | `market-engineering`, `market-advisory`, `quant-research`, `data-engineering`, `analytics-intelligence`, `kpi-to-roi-translator` |
| PLATFORM | `platform-engineering`, `platform-advisory`, `ai-engineering`, `platform-observability`, `integration-engineering`, `skill-lifecycle` |
| TRUST | `trust-engineering`, `trust-advisory`, `legal-compliance`, `incident-response`, `agent-evaluation` |
| GROWTH | `growth-engineering`, `growth-advisory`, `sales-enterprise`, `seo-engineering`, `revenue-engineering` |

Pro Skill: `SKILL.md` (Arbeitsmodus), `RESPONSIBILITIES.md` (Pflichten, KPIs, Evidence und Security) und `INTERFACES.md` (Input-/Output- und Trust-Boundary-Vertrag). Einzelne Framework-Verweise wie DDD, Team Topologies, DevSecOps, DataOps, MLOps, FinOps, SRE, NIST CSF, ISO 27001, OWASP ASVS, WCAG 2.2, DSGVO, DORA und EU AI Act sind **methodische Referenzen** und keine pauschale Compliance-Zertifizierung. Die ausschließlich autorisierende Richtlinie bleibt [AGENTS.md](AGENTS.md).

```sh
npm run validate:all
npm run test:domain-skills
```

Die Checks laufen im vorhandenen `Docker Security Gate`, ohne neuen Required Check. Berichte: [Skill Inventory](generated/SKILL-INVENTORY.md), [Readiness](generated/SKILL-READINESS.md), [Expansion Report](generated/CAPITAL-AI-SKILL-EXPANSION-REPORT.md), [Architecture Gap Analysis](generated/ARCHITECTURE-GAP-ANALYSIS.md). Readiness bewertet ausschließlich belegbare Dokumentations-/Governance-Merkmale, keine Runtime-Reife oder regulatorische Konformität.
