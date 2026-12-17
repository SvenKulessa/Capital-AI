# ACTI-Host: Entwurfsprüfung, Leseverträge und Projektberechtigung

Stand 2026-12-07; Baseline `808442e9846ee0fec5f03c904776a07d1651905d`.
Scope: Policy-Änderung und konkrete Schnittstellenverträge. Keine Host-Implementierung, Provisionierung, IAM-Änderung oder produktive Datenbankmutation.

## Entscheidung

Der E09-Entwurf wird als Grundlage für einen eigenen CAPITAL-AI-Webservice mit genau einer Instanz und einer 5-GB-Disk beibehalten. Er ist noch nicht startfähig. Der Worker bleibt deaktiviert, bis Image, Mount, authentifizierte Adapter und Recovery tatsächlich abgenommen sind. Keine Render-Workflows oder zweite Orchestrierung hinzufügen. Agent007 und Game-/NEXAFORGE-Identitäten bleiben ausgeschlossen.

Jeder ausdrücklich beauftragte, an dieses Repository gebundene Projektordner darf den vorhandenen Entwicklungs-/PR-Pfad eigenständig nutzen. Sunny ist als Dispatcher und Writer-Freigabestelle entfernt. Die frühere zusätzliche zentrale Admission ist kein Gate. Ein fehlender optionaler Admission-Reader blockiert keine unabhängig authentifizierte, aktuell autorisierte Repository-Operation. Das entfernt keine technische Authentifizierung oder tatsächlich erforderliche Schreibsperre. Die Regel ist in AGENTS.md normativ und im Application-Profil nicht autorisierend abgebildet.

## Prüfung des E09-Entwurfs

| Befund | Evidence | Konsequenz |
| --- | --- | --- |
| Image ist Platzhalter | E09 `render-langgraph-host.candidate.yaml.template` | Kein ausführbares/publishbares Blueprint |
| Bestehender Worker hat keinen HTTP-Server | `worker_service.py`, Blob `81fbe73ba792ee66354b393ec6e3560616884b17` | Minimaler Health-/Readiness-/Readback-Adapter fehlt |
| Worker ist offline und weist Provider-Credentials ab | derselbe Worker; `Dockerfile.langgraph-worker`, Blob `9d3108788d7c54b2b0b611730c5458233881f16b` | Den Offline-Worker nicht durch Einfügen von Tokens zum Writer machen; vorhandenen reviewed-PR-Adapter getrennt wiederverwenden |
| Checkpoint-Verzeichnisse sind im Image vorbereitet, der echte Mount verdeckt Image-Inhalte | Dockerfile und Render-Disk-Vertrag | Einmalige, ausdrücklich autorisierte Initialisierung auf dem echten Mount vorsehen; kein rekursives chown und kein temporärer Fallback |
| Completion-Ledger erwartet injizierte Host-Authentifizierung und SQLite-Verbindung | `packages/benchmark-core/chat-governance-host.mjs` | Keine Completion aus Chattext, Tool-Erfolg oder ACOPY-Exit erzeugen |
| Python-Worker-Image enthält keinen belegten Node-Ledger-Host | Dockerfile und E09-Manifest | Vor Implementierung vorhandenen Node-Host anbinden oder einen kompatiblen Adapter konkret nachweisen; keinen zweiten Completion-Zähler anlegen |
| 512 MiB/0.5 CPU nur geplant | Keine Last-/Peak-Messung des kombinierten Hosts | RAM, CPU, Disk/WAL-Wachstum und Restart-Verhalten messen; keine belastbare Kapazitätszusage |
| E09 A01–A14 sind Abnahmefälle | ACCEPTANCE.md bezeichnet sie als nicht ausgeführt | Lokale 19/22 ACTI-Tests ersetzen weder diese Fälle noch Live-Events |

Ein Render-Webservice kann keine authentifizierten ChatGPT-Completion-Events allein durch Existenz bereitstellen. Solange keine tatsächliche Lifecycle-Bridge verfügbar ist, bleiben ChatGPT-Zähler und ChatGPT-ACK NOT_PROVEN. Chat-Buddy-Ereignisse zählen ausschließlich für ihre belegte eigene Conversation, niemals als Ersatz für ChatGPT-Ereignisse.

## Konkrete Leseverträge

Die folgenden relativen Routen sind ein Designvertrag, keine erreichbaren URLs. Authentifizierung und Autorisierung werden durch vorhandene vertrauenswürdige Host-/Provider-Adapter erledigt. Keine neuen Login-, Schlüssel- oder OAuth-Verfahren werden durch diesen Entwurf aktiviert.

| Methode und Route | Lesezweck | Antworttyp im Schema |
| --- | --- | --- |
| GET `/internal/acti/v1/completions/{runId}` | Bereits gespeicherte Completion und scoped Ledger-Projektion | COMPLETION |
| GET `/internal/acti/v1/deliveries/{deliveryId}/ack` | Bereits gespeicherten Empfangsbeleg lesen | DELIVERY_ACK |
| GET `/internal/acti/v1/writers/eligibility` | Projektberechtigung, aktuelle Runtime-Rechte und technische Konkurrenz getrennt lesen | WRITER_ELIGIBILITY |

Gemeinsamer Kontext: authentifizierter actor/owner/tenant/project/repository, Operation-Scope, Policy-SHA, run/task/trace/span, Beobachtungs- und Ablaufzeit. Vom Client übergebene Conversation-/Run-/Delivery-IDs sind nur Selektoren; der Server gleicht sie mit der eigenen authentifizierten Bindung ab. Der Ordner wird gegen die verifizierte Projektzuordnung aufgelöst, nicht aus einem freien Pfad als Berechtigung interpretiert.

GET verursacht keinen Completion-Eintrag, ACK, Lock-Erwerb, Renewal, Task-Start oder Zähleranstieg. Erforderliche bereinigte Zugriffs-Audits dürfen den vorhandenen Auditpfad nutzen; sie sind keine fachlichen Completion-Ereignisse. `Cache-Control: no-store`; keine Redirects an fremde Origins. 401 ohne Authentifizierung; 403 bei fehlendem aktuellen Recht; 404 für unbekannte oder nicht sichtbare Objekte ohne Cross-Tenant-Existenzleck; 503 bei nicht verfügbarer erforderlicher Quelle. Ein HTTP 200 beweist noch keine VERIFIED-Evidence. Obergrenzen: IDs gemäß Schema, maximal 64 KiB Antwort, keine offenen Listen oder Rohlogs, keine Secrets/Chat-Rohdaten.

Antwortschema: `.agents/contracts/acti-host-readback.schema.json`. Es ist ein nicht aktivierter Vertrag. Schema-Konformität oder ein `verified`-Feld authentifiziert keine Quelle. Der Reader akzeptiert ausschließlich die vorhandene verifizierte Transport-/Akteurbindung und unabhängig prüfbare Host-Provenance; sourceDigest, sourceEventId und verifierRef werden gegen die ursprüngliche Quelle geprüft. Ein frei erzeugtes JSON ist kein Receipt. Ein veralteter, widerrufener oder falsch gebundener Nachweis bleibt NOT_PROVEN/DENIED.

### Completion

Nur der authentifizierte Host finalisiert den bestehenden Operation-/Timing-Recorder und übergibt den originalen Receipt an den vorhandenen Ledger-Adapter. Eventtyp VERIFIED_CHAT_COMPLETION; Schlüssel owner/repository/conversation/run; vor Mutation aktuelle Berechtigung prüfen; eindeutiger Schlüssel und atomare Transaktion. Replay desselben Receipt ist idempotent, abweichender Receipt unter demselben Schlüssel ist Konflikt. WAIT/BLOCKED/FAILED/NOT_PROVEN zählen nicht. Vollständige historische Abdeckung muss nachgewiesen sein; andernfalls completedRuns/runOrdinal null, keine erfundene Null-Baseline. Nach Restart werden ursprüngliche Ordinal und Delivery-ID rückgelesen. finishedAt und Lifecycle stammen vom Host, nicht vom Modell.

### Delivery-ACK

ACK bindet Delivery-ID, Conversation, Empfänger, Kanal, Payload- und Receipt-Digest an einen tatsächlichen Empfangsbeleg. Der Reader verändert acknowledged nicht. Die vorhandene Host-ACK-Operation bleibt getrennt und prüft das aktuelle Recht unmittelbar vor dem Write. CHAT und ACOPY werden explizit unterschieden: SCRIPT_EXIT=0 und ACOPY_COMMAND_EXIT=0 belegen weder CHAT-Zustellung noch einen authentifizierten ACOPY-Empfängerbeleg. Unbekannter Empfang bleibt NOT_PROVEN; Pending ist keine erfolgreiche Zustellung. Replay erzeugt keinen zweiten ACK und keinen neuen Run.

### Writer-Berechtigung ohne Dispatcher

projectEligible bezeichnet die durch konkreten Auftrag, Root-Policy und Repository-Bindung belegte Projektberechtigung. runtimePermission bezeichnet die unabhängig geprüften aktuellen Tool-/Provider-Rechte. lockState beschreibt ausschließlich technische Serialisierung. Ein optionaler Reader erteilt keine Rechte; `authorityGranted=false`, `dispatcherRequired=false`, `additionalAdmissionRequired=false`.

Alle fünf gebundenen Domains sind gleichberechtigt. Für jede mutierende Operation prüft der vorhandene Adapter die aktuelle Autorisierung und erwirbt die vorhandene Repository-Sperre atomar. Ein zweiter technischer Writer wartet; keine Sunny-Zuweisung und kein zusätzliches Approval-Receipt. Bei mehreren tatsächlichen Writer-Hosts muss die bestehende Sperre hostübergreifend wirken oder ein nachgewiesener exklusiver Hostwechsel erfolgen; ein lokales flock wird nicht als globale Sperre bezeichnet. Ein gelesenes FREE ist keine Reservierung. Während einer gehaltenen Sperre werden Lease/Expiry/Fencing verwendet, soweit der vorhandene Adapter sie tatsächlich unterstützt; sie dürfen nicht erfunden werden. Erwarteter Main/Head, Idempotency-Key und Audit-Kontext werden unmittelbar vor dem Effekt erneut geprüft. Merge bleibt an bestehende Rulesets/Checks gebunden.

## Persistenz und Recovery

Nur `/var/lib/capital-ai-agent` ist für den eigenen Host dauerhaft vorgesehen; genau eine Instanz. Bestehende LangGraph-Checkpoints und das bestehende Completion-Ledger bleiben getrennte logische Verträge innerhalb des vorhandenen privaten State-Stores; keine neue Zählerdatenbank oder zweite Scheduler-Instanz anlegen. Die konkrete sichere Node-/Python-Anbindung an die bestehenden Verbindungen ist noch offen.

Verzeichnisse UID 10001/0700, Dateien 0600; keine Symlinks; Mount vor Readiness unabhängig nachweisen. Lifecycle-Ereignis, idempotenter Effekt und Checkpoint müssen bei Crash durch den bestehenden Provider-/Ledger-Readback korrelierbar sein. Externe Effekte werden vor Retry gelesen; kein Blind-Retry. Fehlender Mount, volle Disk, kaputte Datenbank oder geänderte Identität sperren nur den betroffenen Effekt. Öffentliche Liveness enthält keine privaten Task-/Identity-Daten; authentifizierte Readiness zeigt erst bei tatsächlich verwendbarem Store bereit an.

RAG nutzt die vorhandene Retrieval-/Zitationsvalidierung, keine neuen Modelle/Embeddings/Providerkosten. Volltexte und Indexe nicht ungeprüft vervielfältigen; Größe einschließlich SQLite-WAL, Backups, Audit und Reserve messen. Keine Chat-Rohdaten speichern.

SQLite: native Online-Backup-API oder quieszierter, geprüfter Backup-Pfad; Integritätsprüfung und isolierter Restore mit gleichen Ledger-Zählern, Delivery-IDs und LangGraph-Threads. Eine Kopie derselben Disk ist kein unabhängiges Backup. Vor Verlust/Löschung oder Cutover benötigen wir tatsächlich rückgelesene Backup-/Restore-Evidence. Render-Snapshots ersetzen diese SQLite-Abnahme nicht. Eine Disk ist nur für ihre einzelne laufende Service-Instanz verfügbar; keine Website-/Worker-Freigabe durch denselben Mount-Namen. Disk-basierte Deployments haben Unterbrechungen; kein Zero-Downtime-Versprechen.

## Kosten vor Provisionierung

Offizielle Render-Preise am 2026-12-07: `0.5c-512mb` 7 USD/Monat, provisionierte Disk 0,25 USD/GB/Monat. Ein neuer Host mit 5 GB ergibt rechnerisch 8,25 USD/Monat vor Steuern, Wechselkurs, Bandbreite, unabhängigen Backups und bestehenden Workspace-Gebühren. 1c-2g wäre 25 + 1,25 = 26,25 USD/Monat; keine automatische Tarifvergrößerung.

| Variante | Rechnerischer Monatsbetrag/Delta | Bewertung |
| --- | --- | --- |
| Neuer eigener Host + neue 5-GB-Disk, Bestand erhalten | +8,25 USD | Erfüllt Trennung, verletzt ohne belegte Gegenfinanzierung den Zusatzbudgetrahmen 0 EUR |
| Neuer Host, alte suspendierte Rusti-Disk später nach verifiziertem Restore und gesondertem Löschauftrag entfernt | +7,00 USD bei tatsächlich eingesparten 1,25 USD | Weiter positiver Mehrbedarf; keine vorhandene Löschfreigabe |
| Website-Disk mit Worker teilen | Kein belastbarer Preisvorteil nachgewiesen | Technisch keine gemeinsame Service-Disk; Website-/Worker-Isolation erhalten |
| Suspendiertes Rusti-Serviceobjekt umwidmen/reaktivieren | Keine freigegebene Variante | Keine automatische Reaktivierung, Umwidmung oder Übernahme von Game-/Altidentitäten |

Render-Live-Readback: Website `Capital-AI` hat 5 GB unter `/var/data/`, 0.5c-512mb, eine Instanz; Rusti-private-Service ist suspendiert und hat weiterhin 5 GB unter `/var/lib/capital-ai-agent`. Eine Suspension ist keine belegte Disk-Kündigung oder freie neue Budgetdeckung. Die Disk-Pfade gehören verschiedenen Services.

Budgetdeckung, Account-Gutschriften, tatsächliche Rechnung, Backup-Budget und unabhängiger Restore bleiben NOT_PROVEN. Der bestehende Backup-Journal-Connector lieferte HTTP 404 für Kosten-/Restore-Lesezugriff; daraus folgt keine leere Kostenhistorie und kein fehlendes Backup. Keine Provider-Mutation oder Provisionierung in diesem Auftrag. Der Code-/Policy-/Vertrags-PR benötigt keine zusätzliche Sunny-Admission.

## Verifikation und Rollback

Vor Provisionierung: unveränderliche Source-/Image-Digests, vorhandene CI, echte HTTP-/Auth-/Mount-Integration, zwei parallele Repository-Schreibversuche, Revocation, Duplicate/Restart, Cross-Tenant-Denial, Clock/Expiry, Crash-Recovery und native Backup-/Restore-Probe. Keine neuen Required Checks. Bereits gültige 19/22 Geräte-Regressionsprüfungen nur für ihren ursprünglichen Patch und ihre tatsächlichen Quellen wiederverwenden.

Diese Änderung implementiert nur Policy und Verträge. Runtime-Aktivierung und Host-Akzeptanz bleiben NOT_PROVEN. Rollback der Policy-/Vertragsänderung durch Revert des zugehörigen Commits; keine Datenmigration und kein Provider-Rollback erforderlich. Bereits autorisierte Effekte nach Policywechsel nicht ohne Provider-Readback erneut ausführen.

## Quellen

- E09-Paket: `2026-12-07_PLATFORM_RENDER_LANGGRAPH_E09_DRAFT.zip`, insbesondere ACCEPTANCE.md und Manifest.
- Aktueller Main und genannte Source-Blobs; Root-AGENTS.md ist die lokale Repository-Policy.
- Render authentifizierter Service-Readback im Workspace AICapital, 2026-12-07; kein Billing- oder Restore-Beleg.
- https://render.com/docs/disks.md
- https://render.com/docs/blueprint-spec.md
- https://render.com/pricing
- https://render.com/articles/set-up-self-hosted-github-actions-runners-on-render (aktuelle Compute-Tabelle; kein Runner-Deployment in diesem Scope).
