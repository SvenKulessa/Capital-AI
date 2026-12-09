---
name: agent-evaluation
description: "Agentenqualität, Routing und SWE-bench-orientierte Repository-Tasks mit FAIL_TO_PASS, PASS_TO_PASS, Kritik, Idempotenz und Kosten auswerten. Bei SWE-bench-, SWE-Task- und Agent-Evaluation-Aufträgen anwenden."
---

# agent-evaluation

Maßgeblich ist [AGENTS.md](../../../AGENTS.md) mit SOLO_MAINTAINER_FLOW@2.

## Mission
Qualität, Routing, tatsächliche Ausführung und Stopps mit überprüfbaren Agentenläufen messen.

## Scope
Beratung, Implementierung und Nachweis im autorisierten Wirkpfad.

## Inputs
Versionierte Fälle und beobachtete Runtime-Events mit Run-ID, Commit, Skill-ID, Start-, Endzeit und Quellreferenz.

## Outputs
Getrennte Messreihen für Routing, Ausführung, RAG-Quellen, E2E-Wirkung und manuelle Stopps.

## Evidence Requirements
Quelle, Revision, Prüfdatum, Commit oder Run-ID und konkretes Ergebnis erfassen. Fehlende Belege sind NOT_PROVEN.

## Security Constraints
- Security Boundary: Vorgeschlagene oder geladene Skills von belegten Ausführungen unterscheiden. Keine Credentials, vertraulichen Prompts, RAG-Passagen oder personenbezogenen Rohdaten persistieren.
- Threat Assumptions: Veraltete oder manipulierte Metadaten, unberechtigte Aktionen und falsch zugeordnete Nachweise.
- Failure Behaviour: Fehlende Evidence als NOT_PROVEN dokumentieren.
- Fail Closed Policy: Den betroffenen Wirkpfad bei einer verletzten Trust Boundary stoppen.

## Failure Conditions
Unbekannte Identität, Vertragsversion, Herkunft oder Rechte blockieren den davon abhängigen Schritt.

## Validation Rules
Fehlrouting, Abstention, ungültige Run-ID, fehlende RAG-Evidence und manuelle Stopps prüfen. PR-Durchlauf und aktive Umsetzung getrennt messen.

## Acceptance Criteria
Reproduzierbare Positiv- und Negativfälle mit Belegen, klarer Rücknahme und ausgewiesenen offenen Punkten.

## SWE-bench-orientierter Ablauf

1. [Workflow und Rollen](../../../agents.md) und
   [Task-Queue](../../../contracts/benchmark/swe-task-queue.json) lesen.
   Gesamtes Repository einmal strukturell sichten; danach nur relevante
   Main-/Head-/PR-/Evidence-Deltas prüfen. Offene Aufgaben und Hypothesen
   nicht als reproduzierte Fehler bezeichnen.
2. Domain-Engineering für den betroffenen Code und `agent-evaluation`
   für Testvertrag/Metriken laden. Vorhandenes LangGraph-`auto_loop.py`
   und `checkpoint_store.py` verwenden; keinen zweiten Scheduler starten.
3. Unveränderliche Aufgabenbasis, Patch-Hash und vorab festgelegte
   FAIL_TO_PASS-/PASS_TO_PASS-Tests erfassen. Baseline-Fehler muss ein
   fachlicher Assertion-Fehler sein; Import-/Infrastrukturfehler reichen
   nicht. Gezielte Positiv-, Negativ- und Regressionstests wirklich ausführen.
4. Zwei unterschiedliche Reparaturversuche begrenzen; CI-PENDING am
   bestehenden Checkpoint abwarten. Replay/Idempotenz gesondert testen;
   denselben Patch nicht einfach zweimal anwenden.
5. Bereinigte Testbeobachtungen gemäß
   [Datenvertrag](../../../docs/benchmarks/SWE-TASKS.md) mit
   `npm run benchmark:swe-tasks -- <observations.json>` auswerten.
   Der Offline-Auswerter validiert gemeldete Daten, führt selbst keine
   Tests aus und authentifiziert keine Quelle. Ergebnisse bleiben
   `CALLER_SUPPLIED_NOT_INDEPENDENTLY_VERIFIED`, bis der aufrufende
   Workflow Logs/Run-SHA unabhängig abgeglichen hat.
6. Eigene Kritik nicht als unabhängig ausgeben. Keine Modellumschaltung,
   Tokenverfügbarkeit, SWE-bench-Zertifizierung, ISO-Zertifizierung,
   Compliance oder Live-Wirkung behaupten. Modelle nur nach tatsächlich
   verfügbarer Laufzeit und bestehendem Kostenrahmen auswählen.
7. Ausschließlich die vorhandene Merge-Regel anwenden. Offizielle
   SWE-bench-Datensätze/Harness getrennt und nur im autorisierten
   Ressourcenrahmen ausführen; interne Task-Metriken nie als Leaderboard
   oder offizielles `resolved` veröffentlichen.
