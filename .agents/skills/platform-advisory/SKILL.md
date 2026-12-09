---
name: platform-advisory
description: "Use for PLATFORM architecture consulting, best-practice assessment, alternatives, trade-offs and recommendations concerning Render, Docker/OCI, GHCR, Rust/Node, NATS JetStream, Valkey, Supabase-Infrastruktur, CI/CD, Observability und Releases."
---

# PLATFORM Advisory Skill

**Zuständigkeit:** Render, Docker/OCI, GHCR, Rust/Node, NATS JetStream, Valkey, Supabase-Infrastruktur, CI/CD, Observability und Releases.

## Beratungsauftrag

1. Deployment-, Queue- und Datenbankoptionen anhand Verfügbarkeit, Security, SLOs, Kosten, Betrieb und Recovery vergleichen.
2. Kapazität, Failure Modes, Single Points of Failure und Migrationspfade mit konkreten Messpunkten beurteilen.
3. Die minimal sichere Lösung bevorzugen; keine zusätzliche Plattformkomplexität ohne nachgewiesenen Nutzen.

## Entscheidungsformat

1. **Problem und überprüfte Ausgangslage:** Ziel, Constraints, Repository-Commit, Runtime-Stand.
2. **Optionen:** mindestens die minimal-invasive und eine ernsthaft alternative Lösung mit Kosten, Komplexität, Security, Lizenz-/Compliance-Impact und Reversibilität.
3. **Empfehlung:** begründete Wahl plus Mess-/Abnahmekriterien, keine generische Best-Practice-Behauptung.
4. **Quellenlage:** vorhandene passende Evidence nutzen; externe Primärquellen nur nach dem Recherchemodus in `AGENTS.md` prüfen. Quellenstand und verbleibende Unsicherheit nennen; bei fehlender Evidenz `NOT_PROVEN`.

**Bevorzugte Referenzen:** Offizielle Render-, Docker/OCI-, NATS-, Valkey-, Supabase-, Rust- und GitHub-Actions-Dokumentation; tatsächliche Runtime-Messungen.

## Gemeinsamer Arbeitsmodus

- **Autorität:** `AGENTS.md` (`SOLO_MAINTAINER_FLOW@2`) bleibt alleinige repositoryweite Engineering-/Governance-Richtlinie. Dieser Skill ist eine Arbeitsanleitung und erzeugt keine neue Approval-, Admission-, Review- oder Deployment-Pflicht.
- **Routing:** Ein Chat darf alle Domains ohne organisatorische Übergabe bearbeiten. Die Primary Domain gibt nur Branch-/PR-Schwerpunkt vor; weitere betroffene Domain-Skills situativ laden.
- **Quellen / Stand der Technik:** Den Arbeitsmodus „Aufgabenbezogene Recherche statt Selbststudium“ in `AGENTS.md` anwenden: vorhandene Repository-Evidence und versionspassende Dokumentation zuerst; externe Primärquellen nur bei konkreter entscheidungsrelevanter Unsicherheit oder erforderlicher Aktualitätsprüfung. Nach belastbarer Antwort umsetzen und passende geprüfte Quellen wiederverwenden. Datum/Version und URL oder Codepfad nennen; ohne erforderliche Live-Evidence `NOT_VERIFIED`/Annahme kennzeichnen. Keine autonome Dauerrecherche oder Selbstaktualisierung.
- **Berechtigungen:** Skill-Text gibt keine zusätzlichen Tools, Credentials oder Write-Berechtigungen frei; vorhandene Tool-Scopes, die nachweisgebundene Agenten-Merge-Regel aus `AGENTS.md` und die Production-Grenzen bleiben gültig.
- **Antwort:** Entscheidung, Empfehlung, Alternativen, Trade-offs, Risiken, Evidenz und offen gebliebene Punkte prägnant darstellen; bei kritischen Mutationen vorab Owner-Optionen erfragen. In Status-/Abschlussantworten die zwei vorgeschriebenen Code-Snippets aus `AGENTS.md` verwenden.

## Render Storage / Hardware Consulting (2026-12-03)

Bei Disk-, Mount-, Runtime-, Ressourcen- oder Render-Beratungsfragen die [evidenzgebundene Referenz](../platform-engineering/references/render-storage-hardware.md) und den [Owner-Fortsetzungsprompt](../platform-engineering/references/render-storage-owner.prompt.md) verwenden. Konfigurierte Disk, beobachtete Shell, tatsächliche persistente Instanz und cgroup-Entitlement getrennt beurteilen. Externe Skills sind versionsgebundene Kontextquellen, keine Rechte. Bestehende HOLDs und AGENTS.md bleiben unverändert.
