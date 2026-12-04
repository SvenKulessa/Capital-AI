# Google Asset Audit Kit — 0.1.0 Release Candidate

Aktueller Kandidat: **0.2.0-rc3**, Hauptdatei
`2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_APP_v4.py`.
Der Wiederanlauf eines bestehenden Vaults nutzt `--require-existing-vault start`
direkt im Terminal. Details: [SESSION_FIX.md](SESSION_FIX.md).
Die Domain-Prüfung ist überarbeitet; siehe [SECURITY_FIX.md](SECURITY_FIX.md).
Die darunter genannten v1/v2-Dateien bleiben historische Versionen.

## Hauptanwendung mit Credential-Vault: 0.2.0-rc1

Der neue Startpunkt `cai_app.py` bündelt den Audit-Code mit einem verschlüsselten
lokalen CLI-Session-Vault. Details, Aufrufe, Bedrohungsgrenzen und noch nötige
Geräteabnahme: [AUTH_VAULT.md](AUTH_VAULT.md). Der separat ausgelieferte
`2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_APP_v2.py` enthält das gesamte Runtime-
Paket einschließlich Profil in einer Datei. Die ältere Anleitung bleibt zur
historischen Zuordnung des unveränderten v1-Runners erhalten.

```sh
/public/.local/share/capital-ai-oci-readonly/venv/bin/python -I -B /public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared/2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_APP_v2.py start
```

`start` verlangt ein direktes TTY ohne ACOPY. `doctor`, `selftest` und der bereinigte
`report` können über vorhandenes ACOPY erfasst werden. Das Paket installiert nichts.

## Verbindlicher Acode-Aufruf ab 04.12.2026

Der Owner beschränkt die Ausführung auf die vorhandene venv
`/public/.local/share/capital-ai-oci-readonly/venv` und vorhandene Gerätewerkzeuge.
Der neue Launcher `2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_AUDIT_VENV_v1.sh`
ersetzt für den eigenen Acode-Piloten die direkten `python3`-Aufrufe unten.
Er prüft den tatsächlichen venv-Interpreter, abgeschaltete System-Site-Packages und
den separat gebundenen SHA-256 des unveränderten Audit-Runners. `gh` und `gcloud`
werden ausschließlich aus dem vorhandenen Geräte-PATH verwendet; für gcloud wird
`CLOUDSDK_PYTHON` auf denselben venv-Interpreter gesetzt. Keine Installation oder
Ersatzumgebung. Die CLI-Verfügbarkeit beweist keine Anmeldung oder Rechte.

```sh
acopy sh /public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared/2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_AUDIT_VENV_v1.sh run
```

Den Launcher vor Aufruf anhand seines separat gelieferten SHA-256 prüfen.
Seine tatsächliche Geräteausführung ist noch NOT_PROVEN. Die bisherigen 34 Tests
betreffen den unveränderten Audit-Code und sind kein Test dieses Launchers in Acode.

Ein lokales Python-Werkzeug für die technische Vorbereitung einer Google-OAuth-/YouTube-Prüfung. Zuerst für das bestehende Capital-AI-Projekt konfiguriert; die neutrale Edition lässt sich für andere GitHub-Repositories und Google-Cloud-Projekte konfigurieren.

**Produktgrenze:** Automatisiert Inventar, erlaubte kleine Cloud-Reparaturen, Datei-Integrität, Prüflog und Einreichungsunterlagen. Eine Google-Genehmigung, echte Nutzerzustimmung, ein authentisches Funktionsvideo und Medienrechte entstehen nicht durch das Script. `GOOGLE_APPROVAL=NOT_PROVEN` ist absichtlich unabhängig von grünen Tests und importierten Operator-Aussagen. Dies ist ein getesteter Kandidat; Gerätebetrieb und Google-Abschluss sind offen.

## Voraussetzungen

- Python 3.10+ auf Linux/Alpine/macOS; `fcntl` wird verwendet. Für Windows: WSL. Keine zusätzlichen Python-Pakete.
- Vorhandene GitHub CLI `gh` mit Zugriff auf das Zielrepository; Google Cloud CLI `gcloud` mit den für die jeweilige Aktion tatsächlich vorhandenen Rechten.
- Optional `ffprobe` für MP4-Prüfung. Keine Cloud-Shell-, Browser-, Drive- oder YouTube-Daten werden heruntergeladen, um Abhängigkeiten zu installieren.
- Authentifizierungen direkt im Terminal bzw. im jeweiligen Browser erledigen. **Interaktive Logins, Tokens, MFA und Secrets niemals über ACOPY aufzeichnen.** Das Script startet keine interaktive Anmeldung und installiert nichts.

## Start

Neutrale Edition: `profiles/example.json` in eine private Konfigurationsdatei kopieren, Repo-ID, Cloud-Projektnummer und Clients mit tatsächlich ermittelten Werten ersetzen. Beispielwerte sind keine vorhandenen Ressourcen. Client-IDs sind öffentliche Identifikatoren; Client-Secrets gehören niemals in dieses Profil.

```sh
python3 -I -B asset_audit.py --config /private/path/profile.json run
python3 -I -B asset_audit.py --config /private/path/profile.json status
```

Capital-AI: `profiles/capital-ai.json` verwenden. Der einzeln gelieferte versionierte Acode-Runner enthält dieses Profil bereits und braucht für die erste Bestandsaufnahme keine weitere Datei. Vor der Ausführung dessen SHA-256 mit dem separat gelieferten Digest vergleichen. Neue Scripts kommen in den vorhandenen `shared`-Pfad; keine zweite Synchronisation und kein automatischer Start.

```sh
acopy python3 -I -B /public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared/2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_AUDIT_v1.py run
```

Der Status liegt standardmäßig unter dem privaten Benutzerverzeichnis `.local/state/google-asset-audit` (0700). Mit `--state-dir` kann ein bereits privates Ziel gewählt werden; niemals `shared`, einen öffentlichen Exportordner oder eine Repository-Ablage dafür verwenden. Pro Profil einen eigenen Zustandsordner benutzen. Nach Profiländerungen ist ein neuer Ordner erforderlich, damit alte Ergebnisse nicht auf neue Ziele übertragen werden.

## Was ein Durchlauf macht

| Schritt | Wirkpfad | Aussagegrenze |
| --- | --- | --- |
| Source | `gh api`: Repo-ID, Branch-SHA, vollständiger Git-Tree, Blob mit Git-Hash | Literalinventar der angegebenen Dateien; kein Beweis des tatsächlich ausgeführten OAuth-Requests |
| Cloud | `gcloud projects describe` | Projekt-ID, Nummer und ACTIVE stimmen überein |
| Services | Vorhandene YouTube-/Drive-APIs lesen | API aktiv ist keine Nutzerzustimmung |
| IAM | Vorhandenen Operator und genau Service Usage Viewer lesen | Prüft nur die betrachteten Projektbindungen, keine vollständige effektive Organisations-IAM-Analyse |
| Assets | Lokale Originaldatei gegen erwarteten SHA-256 prüfen | Rechtebeleg wird referenziert; Eigentum/Lizenz wird dadurch nicht rechtlich bestätigt |
| Dossier | TODO.md, logic.mmd, report.json, reviewer_en_DRAFT.md | Bearbeitbare Unterlagen mit tatsächlichen Ergebnissen und offenen Schritten |

Fehlt eine CLI oder Berechtigung, werden unabhängige Schritte weiterbearbeitet und die Unterlagen trotzdem erstellt. Rohantworten, Token, stderr und private Kontodaten erscheinen nicht im Log. Jeder ausgeführte CLI-Prozess erhält einen bereinigten Exit-Code-Eintrag. Der SHA-256-verkettete Eventlog erkennt nachträgliche Inkonsistenzen, ist jedoch keine externe Signatur und kein manipulationssicherer Drittanbieter-Nachweis.

## Administrative Umsetzung

Die Capital-AI-Konfiguration dokumentiert die Owner-Anweisung vom 04.12.2026 für den begrenzten Scope. Die neutrale Edition enthält keine Freigabe. `authorization.owner_authorized`, `operations` und `evidence` müssen die konkrete Beauftragung des jeweiligen Betreibers abbilden. Das Script ist kein System zur unabhängigen Identitätsprüfung eines Auftraggebers.

Vor Cloud-Schreibzugriffen zusätzlich `admin_account_sha256` auf SHA-256 der exakten aktiven Gcloud-Konto-ID setzen. Diese Bindung gehört in eine private Kopie des Profils. Konto nicht in Chat/Shared-Logs ausgeben. Ein anderes Profil verlangt einen neuen Zustandsordner. Credential-Overrides und Impersonation werden in diesem kleinen Admin-Adapter abgelehnt.

```sh
python3 -I -B asset_audit.py --config /private/path/profile.json --state-dir /private/path/audit-state admin --apply
```

Erlaubt sind ausschließlich:

1. Fehlende `drive.googleapis.com` und `youtube.googleapis.com` aktivieren.
2. Den im Profil eindeutig benannten Service Account create-only anlegen, falls er nach vollständigem Readback fehlt.
3. Diesem Account ausschließlich `roles/serviceusage.serviceUsageViewer` am gebundenen Projekt zuordnen.

Vorhandene bedingte Bindungen werden nicht zu unbedingten Bindungen erweitert. Bekannte Owner-/Editor-Projektbindungen am Operator führen zum konkreten Befund statt automatischer Änderung. Bei verweigertem IAM-Readback wird keine Abwesenheit unterstellt. Keine menschlichen Adminnutzer, Workspace-Superadmins, Passwörter, OAuth-Clients, neuen WIF-Pools, persistenten Schlüssel, neuen Projekte oder kostenpflichtigen Ressourcen werden angelegt: Für die belegte Prüfaufgabe besteht dafür kein nachgewiesener Bedarf.

Vor jedem Schreibversuch wird ein Intent dauerhaft gespeichert. Unklare Antworten oder Abbrüche erlauben danach ausschließlich Readback/Reconciliation; kein blinder Retry. Ein erneut gestarteter Lauf prüft den tatsächlichen Bestand. Für eine Ressource, deren Zustand weiterhin unklar ist, bleibt der Schreibpfad gesperrt.

Rollback bewusst durch den Betreiber: nur tatsächlich neu hinzugefügte Bindung/Ressource nach Abhängigkeitsprüfung entfernen. Bestehende Dienste/Accounts nicht pauschal deaktivieren oder löschen. Es gibt keinen automatischen destruktiven Rollback.

## Bestehender GitHub-Workflow

`dispatch-readback --apply` kennt für Capital-AI ausschließlich den bestehenden `google-cloud-admin.yml`-Zweig `operation=readback`. Standardmäßig `max_workflow_runs=0`: kein Dispatch, keine zusätzliche CI-Quote. Nur bei tatsächlich verfügbarer freigegebener Quote auf 1 setzen und einen neuen Zustandsordner verwenden. Der POST wird höchstens einmal beantragt; Accepted beweist keinen erfolgreichen Lauf. Run-ID und echter Output müssen anschließend über GitHub geprüft werden. Keine automatische Wiederholung und kein YouTube-Upload-Dispatch. Die universelle Edition benötigt für ihre normalen API-Reads keinen neuen Workflow.

## Video, Nachweise und Prüfung

```sh
python3 -I -B asset_audit.py --config /private/path/profile.json demo-check --file /private/path/actual-demo.mp4
python3 -I -B asset_audit.py --config /private/path/profile.json record --kind console --file /private/path/console-receipt.json
```

`demo-check` prüft Container, Video-Stream, Dauer und SHA-256, nicht den sichtbaren Inhalt. Echte Aufnahme nach `docs/DEMO_STORYBOARD.md` erstellen bzw. den vorhandenen Film dagegen prüfen. Keine generierte Animation oder Mock-Oberfläche als echte Google-Funktionsaufnahme einreichen.

Die Beispiele in `docs/RECEIPTS.md` zeigen die erforderlichen strukturierten Operator-Nachweise. Auch eine als approved eingetragene Entscheidung wird nur als **Operator-Aussage** gespeichert. Nachweise bleiben am konkreten Projekt, Client und Verfahren; OAuth-Prüfung und YouTube-API-Audit dürfen nicht verwechselt werden. Eine offizielle Entscheidung muss im echten Google-Vorgang vorliegen und unabhängig abgenommen werden.

## Exit-Codes

| Code | Bedeutung |
| --- | --- |
| 0 | Ausgewählte lokale Aktion abgeschlossen; keine Aussage über Google-Genehmigung |
| 10 | Bestandsaufnahme erstellt, weitere echte Schritte erforderlich |
| 20 | Konfiguration/Zugriff/Teilprüfung blockiert |
| 30 | Schreibwirkung unklar; vor weiteren Mutationen abgleichen |
| 130 | Unterbrochen; mit identischem Profil/Zustandsordner fortsetzen |

## Tests und Vertrieb

```sh
python3 -B -m unittest discover -s tests -v
```

Tests verwenden synthetische Providerantworten; sie erzeugen keine Cloud-Ressourcen. Die geprüfte Abdeckung und der aktuelle Live-Stand stehen im zugehörigen Release-Nachweis. Die neutrale Verkaufsdistribution enthält ausschließlich eigenen Code, Dokumentation und Konfigurationsbeispiele; keine Nutzerdaten, Zugangsdaten, Providerdatenbestände oder Capital-AI-internen Zustände. Verkaufsbeschreibung siehe `docs/GUMROAD_DRAFT.md`. Preis und Nachfrage sind Hypothesen; Veröffentlichung ist offen.

