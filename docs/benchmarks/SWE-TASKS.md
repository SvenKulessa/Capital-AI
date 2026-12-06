# SWE-Task-Datenvertrag und offizielle SWE-bench-Grenze

## Interne Integration

`packages/benchmark-core/swe-task.mjs` ergänzt das vorhandene Benchmark-Paket.
Kein Scheduler, Testexecutor, Provider, Merge-Adapter oder neuer Required Check.
Die Tests laufen über das bestehende `test:domain-skills` im normalen Testpfad.
Der Skill-Router ordnet SWE-bench-Begriffe in allen fünf Domains dem bestehenden
TRUST-Skill `agent-evaluation` zu; der Primary-Domain-Agent bleibt unverändert.

```sh
node scripts/skill-routing.mjs --plan --domain PLATFORM 'SWE-bench FAIL_TO_PASS SQLite Recovery'
npm run benchmark:swe-tasks -- contracts/benchmark/swe-task-observations.empty.json
```

Die leere Vorlage ergibt Nenner 0 und Werte null, keinen bestandenen Benchmark.
Eine gemeldete Beobachtung benötigt den Umschlag
`{"schema":"CAPITAL_AI_SWE_TASK_OBSERVATIONS@1","tasks":[...]}`.
Pro Task gelten folgende Felder (exakte Schreibweise):

| Feld | Inhalt |
|---|---|
| id | eindeutige bereinigte Task-ID |
| baseSha / headSha | verschiedene volle Git-SHAs, 40 lowercase hex |
| patchSha256 | Hash des tatsächlich getesteten Patches, 64 lowercase hex |
| failToPass | nichtleere Liste vorab definierter fachlich fehlschlagender Test-IDs |
| passToPass | nichtleere, disjunkte Liste vorab definierter Regressionstest-IDs |
| baseline / candidate | je `{sha, runId, logSha256, tests:[{id,status}]}` |
| tests[].status | PASS, FAIL, SKIP, ERROR oder NOT_PROVEN |
| critique | `{status, provenance, sha, artifactSha256}`; Status PASS/FAIL/NOT_PROVEN, Herkunft author/independent/none; bekannte Kritik an headSha binden |
| idempotency | `{status, sha, runId, logSha256}`; Status PASS/FAIL/NOT_PROVEN; bekannte Messung benötigt eigenen Run auf headSha |
| costEur / durationMs | gemessene nichtnegative Zahl oder explizit null bei unbekannt |

Bei NOT_PROVEN dürfen die unbekannten Kritik-/Replay-Belegfelder entfallen.
Run-IDs dürfen weder innerhalb einer Task noch zwischen Tasks wiederverwendet
werden. Gleiche Test-ID in verschiedenen Tasks ist erlaubt; doppelte Test-ID
im selben Lauf oder überlappende Testmengen werden abgelehnt. Leere Testmengen,
SHA-Mismatch, fehlerhafte Zahlen und unbekannte Statuswerte sind ungültig.

Nur tatsächlich laufende Testassertions liefern FAIL_TO_PASS; Infrastruktur-,
Import-, Setup- oder Timeoutfehler als ERROR erfassen. SKIP/ERROR/fehlende
Pflichttests führen zu NOT_PROVEN. Eine zusätzliche gemeldete Regression oder
nicht bestandene zusätzliche Kandidatenprüfung verhindert REPORTED_RESOLVED.
PASS_TO_PASS verlangt auch eine bestandene Baseline. Idempotenz separat
bewerten: ein fachlich gelöster Bug kann weiterhin ein negatives Replay haben.

`resolved` und `resolvedWithCritique` liefern `{numerator,denominator,value}`
mit allen eingereichten Tasks als Nenner. Pro Task Testquote ebenfalls mit
explizitem Nenner. Idempotenzquote zählt nur gemessene Replays; Coverage zeigt
deren Anteil an allen Tasks. Wenn eine Task unbekannte Kosten hat, bleiben
Gesamtkosten und beide Kostenmittel null. Kosten pro gelöster Task umfassen
auch erfolglose Versuche im eingereichten Satz. Dauer wird pro Task berichtet.
Ungültige Eingaben: Exit 2 und feste bereinigte Fehlerklasse; keine Rohdaten.

## Trust Boundary und Ausführung

Ein Log-Hash bindet Bytes, bestätigt aber nicht deren Ursprung oder Wahrheit.
Der Auswerter nimmt ausschließlich Caller-Daten an und gibt deshalb immer
`CALLER_SUPPLIED_NOT_INDEPENDENTLY_VERIFIED` aus. Auch das Feld independent
ist nur eine gemeldete Herkunft. Tatsächlicher Caller muss Run/Commit/Patch,
Testidentitäten, unveränderte Tests, Logs und Reviewerherkunft unabhängig mit
bestehender CI/Repository-Evidence abgleichen. Dateien enthalten nur bereinigte
IDs, SHA und Messwerte, keine Credentials, Providerdaten oder Rohlogs.
JSON ist Dateninput, niemals ein Shell-/LLM-/Toolkommando. CLI liest genau eine
lokal explizit gewählte Datei, schreibt nur stdout und ruft keine Netzwerke auf.

## Offizieller SWE-bench-Harness (separater, nicht ausgeführter Pfad)

Quelle geprüft 2026-12-03: https://www.swebench.com/SWE-bench/guides/evaluation/
und https://github.com/SWE-bench/SWE-bench . Offizieller Harness wendet
Predictions auf Benchmark-Repositories an und testet sie in Docker.
Capital-AI-eigene Task-JSONs sind keine offiziellen SWE-bench-Instanzen.

Für einen ausdrücklich beauftragten offiziellen Lauf zuerst konkrete
Harness-Revision, Dataset-Revision, Instanz-IDs, Modell/Patch, Lizenzen und
verfügbare lokale Docker-/CPU-/RAM-/Disk-Ressourcen festhalten. Abhängigkeiten
nach bestehender Pin-/Supply-Chain-Policy in einer isolierten Umgebung prüfen.
Kein automatisches pip install, Dataset-/Image-Download oder Cloudlauf durch
diese Integration. Bei unbekannter Kostenexposition den Lauf halten.
Offizielles Predictions-JSONL enthält `instance_id`, `model_name_or_path`,
`model_patch`. Auf vorhandener autorisierter Installation lautet der dokumentierte
Aufruf beispielsweise (nur Anleitung, hier nicht ausgeführt):

```sh
python -m swebench.harness.run_evaluation \
  --dataset_name princeton-nlp/SWE-bench_Lite \
  --predictions_path predictions.jsonl \
  --max_workers 1 \
  --run_id unique-revision-and-patch-bound-run
```

Instanzauswahl auf den autorisierten Scope beschränken. Für geänderte Patches
neue run_id verwenden: der offizielle Cache verwendet run_id und instance_id.
Originalreports/Logs/Umgebungsrevisionen prüfen; Infrastrukturfehler nicht als
gelöst zählen. Kein offizieller Score aus dem internen Offline-Auswerter ableiten.

## Compliance-Referenzen und Grenzen

Primärquellen geprüft 2026-12-03:
- https://www.iso.org/standard/42001 — ISO/IEC 42001:2023, AI management systems.
- https://www.iso.org/insights/iso-42001-explained — Managementsystem und unabhängige Zertifizierung.
- https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai — EU AI Act, vor konkreter Rechtsbewertung erneut aktuelle Anwendbarkeit prüfen.

Die Evidence-Themen in `agents.md` sind eine Engineering-Checkliste, keine
vollständige ISO-Kontrollabbildung, Rechtsberatung oder Zertifizierung.
Keine neue Rechtsnorm-/Ressourcenfreigabe, kein öffentliches Badge.

## Einmalige Baseline-Sichtung

Basis: `99522cc29e0b0c5c75be08e11314906b5a0282eb`, 2026-12-03.
2.958 versionierte Pfade strukturell gesichtet (`ls`, `tree -L 2`, `rg --files`,
gezielte Inhaltsprüfung, sauberes `git status`, `git log --oneline -10`).
Kein vollständiger Quellcode-/Security-Audit behauptet. Befunde:
- Tokio bereits in `services/provider-bridge-rs/Cargo.toml` und `src/main.rs`.
- LangGraph, begrenzte Reparatur und privater SQLite-Checkpointer vorhanden.
- Benchmark-Paket, fünf Domains und TRUST-eigener agent-evaluation vorhanden.
- `render.yaml` nutzt bestehenden Webservice und checksPass-Deployment.
- Separate Rusti-Disk nur in Candidate-Blueprint; tatsächliche A/B-Disk-Topologie offen.
- Sentry in gezielt gesichteten Runtime-/Agent-Pfaden nicht belegt.
- Vor Änderung kein SWE-bench-Signal im Task-Skill-Routing und kein interner
  FAIL_TO_PASS-/PASS_TO_PASS-Metrikauswerter vorhanden.

Offene PRs vor Umsetzung per GitHub gesichtet; Rusti #1077 und die dort
referenzierten #1069/#1075/#1076 bleiben eigenständige Scopes. Queue-Tasks
werden vor tatsächlicher Umsetzung erneut gezielt mit aktuellen PRs abgeglichen.
Diese Integration ändert weder Rusti/Render noch Disks/Produktion.
Interner Lifecycle-Nutzen: reproduzierbare Reparaturen und weniger Fehlclaims;
TCO auf kleine dependencyfreie Offline-Auswertung begrenzt. Kein eigenes
Verkaufsprodukt, kein gemessener Umsatz-/Geschwindigkeitsgewinn. Rücknahme
über geschützten Revert der Integration; bestehende Checkpoints bleiben erhalten.
