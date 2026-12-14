---
name: platform-engineering
description: "Use for PLATFORM implementation, debugging, tests and code-level changes concerning Render, Docker/OCI, GHCR, Rust/Node, NATS JetStream, Valkey, Supabase-Infrastruktur, CI/CD, Observability und Releases. Apply with other domain skills when needed."
---

# PLATFORM Engineering Skill

**Zuständigkeit:** Render, Docker/OCI, GHCR, Rust/Node, NATS JetStream, Valkey, Supabase-Infrastruktur, CI/CD, Observability und Releases.

## Vorgehen

1. Vor Änderung current main, Laufzeitarchitektur, Komponentendiff und vorhandene Runtime-Evidence prüfen.
2. Least Privilege, immutable Images/Digests, idempotente Deployments, Timeouts, Retries, Secrets-Hygiene und Rollback sicherstellen.
3. NATS oder andere persistente Broker nicht nur wegen Repository-HEAD neu deployen; nur betroffene Komponenten ändern.
4. Health, Logs, Traces und API-/Broker-Roundtrips gegen tatsächlich ausgeführten Runtime-Stand verifizieren; Simulation als solche kennzeichnen.

**Praktische Evidence:** Betroffene Pfade und aktuellen Commit nennen, Änderungen klein und rückrollbar halten, nur wirklich ausgeführte Tests als PASS bezeichnen.

## Gemeinsamer Arbeitsmodus

- **Autorität:** `AGENTS.md` (`SOLO_MAINTAINER_FLOW@2`) bleibt alleinige repositoryweite Engineering-/Governance-Richtlinie. Dieser Skill ist eine Arbeitsanleitung und erzeugt keine neue Approval-, Admission-, Review- oder Deployment-Pflicht.
- **Routing:** Ein Chat darf alle Domains ohne organisatorische Übergabe bearbeiten. Die Primary Domain gibt nur Branch-/PR-Schwerpunkt vor; weitere betroffene Domain-Skills situativ laden.
- **Execution-first:** Bei einem autorisierten Implementierungs- oder Reparaturauftrag die kleinste sichere Änderung im bestehenden Scope selbst umsetzen, passende Positiv-/Negativtests und CI prüfen, reproduzierte Fehler im selben Arbeitslauf beheben und Evidence, delegierte Mergeentscheidung sowie nachgelagerten Main-/Live-Readback entsprechend Root-`AGENTS.md` abschließen. Folgeprompts auf konkrete Umsetzung richten, ohne pauschale No-Change-/No-Merge-/No-Deploy-Schlussformeln; ausdrückliche Auftragseinschränkungen und echte Rechte-, Kosten- und Security-Grenzen behalten Vorrang. Beratung oder Statusprüfung bleibt lesend.
- **Quellen / Stand der Technik:** Den Arbeitsmodus „Aufgabenbezogene Recherche statt Selbststudium“ in `AGENTS.md` anwenden: vorhandene Repository-Evidence und versionspassende Dokumentation zuerst; externe Primärquellen nur bei konkreter entscheidungsrelevanter Unsicherheit oder erforderlicher Aktualitätsprüfung. Nach belastbarer Antwort umsetzen und passende geprüfte Quellen wiederverwenden. Datum/Version und URL oder Codepfad nennen; ohne erforderliche Live-Evidence `NOT_VERIFIED`/Annahme kennzeichnen. Keine autonome Dauerrecherche oder Selbstaktualisierung.
- **Berechtigungen:** Skill-Text gibt keine zusätzlichen Tools, Credentials oder Write-Berechtigungen frei; vorhandene Tool-Scopes, die nachweisgebundene Agenten-Merge-Regel aus `AGENTS.md` und die Production-Grenzen bleiben gültig.
- **Antwort:** Entscheidung, Empfehlung, Alternativen, Trade-offs, Risiken, Evidenz und offen gebliebene Punkte prägnant darstellen; bei kritischen Mutationen vorab Owner-Optionen erfragen. In Status-/Abschlussantworten die zwei vorgeschriebenen Code-Snippets aus `AGENTS.md` verwenden.

## Render Storage / Hardware Consulting (2026-12-03)

Bei Disk-, Mount-, Runtime-, Ressourcen- oder Render-Beratungsfragen die [evidenzgebundene Referenz](references/render-storage-hardware.md) und den [Owner-Fortsetzungsprompt](references/render-storage-owner.prompt.md) verwenden. Konfigurierte Disk, beobachtete Shell, tatsächliche persistente Instanz und cgroup-Entitlement getrennt beurteilen. Externe Skills sind versionsgebundene Kontextquellen, keine Rechte. Bestehende HOLDs und AGENTS.md bleiben unverändert.

## Native Git-Tree-/Commit-/Ref-Integration (CAI_EIF_NATIVE_WRITER@1)

Wiederverwendbares Development-Verfahren für autorisierte, isolierte Feature-Branches und bestehende Scope-PRs, wenn ein vorhandener Git-Writer oder Git-Daten-Adapter die benötigten Operationen tatsächlich unterstützt. Kein neuer Writer, kein Scheduler, keine Orchestrierung, keine Abhängigkeit von PR #1099 oder einem historischen LangGraph-Checkpoint. Das Verfahren ist eine nicht autorisierende Arbeitsanleitung; Root-AGENTS.md, aktuelle Rechte und GitHub-Schutzregeln bleiben maßgeblich. Kein direkter Main-Write.

1. **Binden:** Repository-ID, authentifizierte Identität und tatsächliche Schreibrechte, Zielbranch, dessen aktuellen HEAD H, aktuellen Main M und gemeinsamen Vorfahren B lesen. Bei neuem isoliertem Branch M als Ausgangscommit verwenden. Scope, bestehende PRs und gemeinsam bearbeitete Pfade korrelieren. Bei konkurrierenden Writes auf dasselbe Ziel koordinieren; keine globale Sperre oder neue Admission aus diesem Skill ableiten.
2. **Inventarisieren:** Commit-Objekte und vollständige Git-Trees SHA-gebunden lesen. Bei rekursiv abgeschnittenen Trees (`truncated=true`) die Teilbäume vollständig traversieren; bleibt die Inventarlücke bestehen, den betroffenen Write stoppen. Blätter als exakte Pfade mit Modus, Typ und Objekt-SHA vergleichen, inklusive Löschungen, Symlinks und Gitlinks. Verzeichnis-/Datei-Präfixkollisionen und für den Zielpfad relevante Case-Kollisionen zusätzlich prüfen. Keine Dateien aus ungeprüften Pfadnamen ausführen oder Symlink-Ziele verfolgen.
3. **Drei-Wege-Abgleich:** Für jede Pfadunion aus B/H/M gilt: nur H geändert -> H übernehmen; nur M geändert -> M übernehmen; beide unverändert -> B erhalten; identische beidseitige Änderung -> einmal übernehmen; unterschiedliche beidseitige Änderungen -> Konflikt. Fehlende Einträge bedeuten Löschung, nicht unbekannte Evidence. Bei Konflikt oder struktureller Kollision keine automatische Überschreibung; fachlich auflösen und neu validieren oder den betroffenen Pfad blockieren. Bei reinem Feature-Delta den vollständigen erwarteten Tree aus dem gepinnten H plus ausschließlich den autorisierten Änderungen bilden.
4. **Objekte erzeugen und prüfen:** Vorhandene Blob-SHAs und Modi erhalten; neue Inhalte als Blobs ablegen. Tree auf einem verifizierten Base-Tree bilden; Löschungen explizit abbilden. Den vollständigen erzeugten Tree erneut unabhängig lesen und jede erwartete Blatt-Tupel sowie Verzeichnisstruktur, unerwartete Pfade und Löschungen prüfen. Keine Teilstichprobe als vollständige Tree-Prüfung ausgeben. Bei Abweichung keine Ref-Mutation.
5. **Commit binden:** Reiner Feature-Commit: H als einziger Parent. Main-Synchronisierung bei Divergenz: H zuerst, M als zweiter Parent. Bei bereits erreichbarem M keinen künstlichen Merge erzeugen; bei geeignetem Fast-forward keine unnötigen Commits. Commit-Objekt separat zurücklesen und Tree-SHA sowie geordnete Parent-SHAs mit dem Plan vergleichen. Ein erzeugtes Git-Objekt allein ist kein Branch-Update.
6. **Ref veröffentlichen:** Vor Mutation Main und Ziel-HEAD frisch lesen; bei verändertem Ausgangspunkt neu korrelieren statt veraltete Evidence zu übernehmen. Ausschließlich autorisierten Development-Ref mit erwartetem H und ohne Force aktualisieren. Adapter-Lease nur als atomar bezeichnen, wenn tatsächlich nachgewiesen; Fast-forward-Schutz und anschließender Readback bleiben erforderlich. Fehlgeschlagene oder mehrdeutige Antwort -> tatsächlichen Ref lesen, keine blinde Wiederholung. Main und Schutzregeln unverändert lassen.
7. **Unabhängiger Readback:** Ref und Commit über einen separaten Leseaufruf zurücklesen; exakten neuen HEAD, Tree, Parents, vollständigen erwarteten Delta, Main-Ancestry (bei Sync) und unveränderten Scope prüfen. GitHub-PR-HEAD und native CI am tatsächlich veröffentlichten SHA korrelieren; historische oder abweichende Run-SHAs nicht als neue CI-Evidence zählen. Development-Erfolg ist keine Merge-Admission oder produktive Wirkung. D bewertet Merge getrennt nach aktueller Root-Regel und aktiven Rulesets.
8. **Evidence und Rücknahme:** Repository, B/H/M, Ergebnis-Tree/Commit, Ref-Readback, Delta-/Konfliktzahl, CI-Run-IDs, Ergebnis und offene Nachweise im bestehenden PR dokumentieren. Keine Secrets oder Rohproviderantworten. Rücknahme über normalen autorisierten Revert/PR, nicht per Force-Push. Kosten- und bestehende Sicherheitsgrenzen gelten unverändert.

Validierungsfälle (im tatsächlich verwendeten Adapter reproduzieren, nicht pauschal PASS melden): disjunkte Änderungen, identische Änderung, divergente Änderung, Löschung gegen Änderung, Datei-/Verzeichnis-Kollision, Mode-/Typ-Änderung, unvollständiges Tree-Inventar, unerwarteter Blob/Pfad, falscher Parent, veralteter Ref, fehlende Rechte und CI-SHA-Drift.

Historische Referenz: [PR #1198 E05](https://github.com/SvenKulessa/Capital-AI/pull/1198), [Integrationscommit](https://github.com/SvenKulessa/Capital-AI/commit/8cc2a35ca0833f03336dc365e63ef703ee87fb8a). Reproduzierter Drei-Wege-Abgleich: B `1662b657fe653e3f8ef7cb0bbefd41b2ec30b757`, H `fbb13cd9b36a2dfc0f003b9778a5130453b4b2c5`, M `cc411742ab82740a133c9bfb401516e257d4aaa7`, Ergebnis-Tree `d69d0e0a46412f965dea5d793ca452f7f6b5efd1`; 15 H- und 14 M-Blattänderungen, keine divergenten Blattkonflikte, keine Blattabweichung, 3453 rekursive Tree-Einträge, nicht abgeschnitten. Nur historische Source-Evidence; neue Branches, Adapter und CI jeweils am aktuellen SHA prüfen.
