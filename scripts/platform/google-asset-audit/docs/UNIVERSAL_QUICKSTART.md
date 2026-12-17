# Google Asset Audit Kit 0.1.0 — neutraler Release Candidate

Technische Vorbereitung für Google-OAuth-/YouTube-Prüfungen mit einem bestehenden GitHub-Repository und Google-Cloud-Projekt. Enthält eigenen Python-Quellcode, konfigurierbare Prüfungen, einen begrenzten Admin-Adapter, Aufgaben-/Prüfprotokolle, Medien-Hashes und ein Drehbuch für eine echte Funktionsaufnahme.

**Status:** Mit synthetischen Antworten getestet. Ein realer Geräte-/Kundenpilot und externe Google-Abnahme sind keine durch diese Tests belegten Produkteigenschaften. Keine Garantie einer Google-Genehmigung, Rechtsfreigabe oder wirtschaftlichen Wirkung. Der Verkäufer muss vor Veröffentlichung Lizenz und tatsächliche Support-/Verkäuferangaben festlegen.

## Inbetriebnahme

Voraussetzungen: Python 3.10+ auf Linux/Alpine/macOS, `gh`, `gcloud`; optional `ffprobe`. Windows: WSL. Es werden keine Drittanbieter-Binaries mitgeliefert und keine Pakete automatisch installiert. CLI-Werkzeuge nur aus ihren offiziellen Quellen beziehen. Vorhandene Installationen und Anmeldungen verwenden.

1. `MANIFEST.sha256` prüfen und Quellcode lesen.
2. `profiles/example.json` privat kopieren. Eigene Repo-ID, Cloud-Projekt-ID/-Nummer, Operator und tatsächliche OAuth-Client-/Scope-Zuordnung eintragen. Platzhalter sind keine Ressourcen. Keine Client-Secrets, Tokens oder Passwörter in die Konfiguration aufnehmen.
3. Beide CLIs direkt mit den vorhandenen Betreiberrechten anmelden. Interaktive Logins, Tokens und MFA niemals in Clipboard-/ACOPY-Logs erfassen.
4. Im privaten Benutzerkontext starten:

```sh
python3 -I -B asset_audit.py --config /private/path/profile.json run
python3 -I -B asset_audit.py --config /private/path/profile.json status
```

Für vorhandenes ACOPY kann der nichtinteraktive Aufruf mit `acopy python3 -I -B ... run` erfolgen. Das Paket installiert kein Clipboard-Plugin, startet keine zweite Drive-Synchronisation und legt keinen Scheduler an.

Der private Zustandsordner liegt standardmäßig unter `.local/state/google-asset-audit` im Benutzerverzeichnis. Mit `--state-dir /private/path/state` explizit setzen. Das Ziel muss 0700 und im eigenen Besitz sein. Pro Konfiguration ein eigener Ordner; geänderte Konfiguration darf alte Evidence nicht übernehmen. Keine Rohdaten/Logs im Repository oder im zum Weiterverkauf bestimmten ZIP ablegen.

## Ergebnisse und Bedeutung

| Ausgabe | Aussage |
| --- | --- |
| TODO.md | Tatsächliche Teilprüfungen und noch erforderliche externe Schritte |
| report.json | Maschinell lesbare Ergebnisse; provider_approval bleibt NOT_PROVEN |
| logic.mmd | Entscheidungsbaum zur Bearbeitung und Wiederaufnahme |
| reviewer_en_DRAFT.md | Bearbeitbare Einreichungsvorlage mit den tatsächlich konfigurierten Clients/Scopes |
| events.jsonl | Bereinigte, hashverkettete Ereignisse und CLI-Exit-Codes; keine unabhängige digitale Signatur |

`source` liest die angegebenen Dateien an einem konkreten Branch-SHA und prüft Git-Blobs. Es inventarisiert Scope-Literale; dynamische Runtime-Requests müssen separat beobachtet werden. `cloud` bindet Projekt-ID und Projektnummer. `services` prüft YouTube-/Drive-API-Aktivierung. `iam` betrachtet genau den konfigurierten Service Account und dessen Projektbindung als Service Usage Viewer; Organisation, Gruppen und Custom Roles werden damit nicht vollständig analysiert. `assets` prüft echte lokale Bytes und referenzierte Rechte-Hashes, keine rechtliche Urheberschaft.

Fehlende Rechte oder CLIs werden als Blocker protokolliert; unabhängige Arbeit läuft weiter. Rohantworten und Secrets werden nicht ausgegeben. Vorhandene Tokens bleiben in den jeweiligen CLI-Speichern.

## Begrenzte administrative Reparaturen

Standard: keine Käufer-Freigabe enthalten. Nur tatsächlich beauftragte Operationen in `authorization` dokumentieren, `owner_authorized:true` setzen und die konkrete Owner-Evidenz benennen. Mögliche Operationen: `services.enable`, `service_account.ensure`, `iam.viewer.bind`.

Zusätzlich `admin_account_sha256` auf den SHA-256 der exakten aktiven Gcloud-Konto-ID setzen. Konto lokal ermitteln und privat halten; der Hash bindet die gewählte Identität, er beweist keinen Auftrag. Danach:

```sh
python3 -I -B asset_audit.py --config /private/path/profile.json --state-dir /private/path/state admin --apply
```

Nur die zwei fest erlaubten APIs, der im Profil eindeutig benannte Account und `roles/serviceusage.serviceUsageViewer` am gebundenen Projekt sind veränderbar. Keine Owner-/Editorrolle, menschlichen Adminnutzer, OAuth-Clients, neuen Projekte, Schlüssel, Billingaktivierung oder Produktivdatenbankänderung. Bestehende bedingte IAM-Bindungen werden nicht erweitert. Bei unbekanntem Zustand oder nicht lesbarem IAM erfolgt keine Anlage auf Verdacht. Die ausführende Identität braucht die real erforderlichen Rechte; das Script beschafft sich keine eigenen Rechte.

Ein Intent wird vor einem Schreibversuch dauerhaft gespeichert. Unklare Antworten oder Abbrüche erfordern Readback/Reconciliation; kein automatischer erneuter Request. Lauf mit identischem Profil und Zustandsverzeichnis fortsetzen. Rückbau nur nach Abhängigkeitsprüfung für konkret neu angelegte Ressourcen; keine pauschale Löschung oder API-Deaktivierung.

Die neutrale Edition startet keinen GitHub-Workflow. `dispatch-readback` bleibt ohne ausdrücklich gebundenen eigenen Adapter blockiert. Die normalen gh-api-/gcloud-Prüfungen brauchen keinen neuen Workflow und keine CI-Minuten.

## Demo und Belege

Siehe `docs/DEMO_STORYBOARD.md` und `docs/RECEIPTS.md`. Nur tatsächlich aufgenommene Abläufe einreichen. Ein erzeugter Film oder eine Mock-Oberfläche ersetzt keinen echten Consent-/Funktionsnachweis. Google-OAuth und YouTube-API-Compliance-Audit sind getrennte Verfahren. Eine Auftragsfreigabe des Betreibers ersetzt weder Nutzerzustimmung noch Google-Entscheidung.

```sh
python3 -I -B asset_audit.py --config /private/path/profile.json demo-check --file /private/path/demo.mp4
python3 -I -B asset_audit.py --config /private/path/profile.json record --kind console --file /private/path/receipt.json
```

Video-Check: Container, Video-Stream, Dauer und Hash; sichtbarer Inhalt bleibt zu prüfen. Importierte Belege sind Operator-Aussagen und werden niemals automatisch zu einer unabhängig verifizierten Google-Genehmigung aufgewertet. Aktuelle offizielle Anforderungen stehen in `docs/SOURCES.md`.

Exit: 0 ausgewählte Aktion lokal erledigt, 10 weitere Schritte nötig, 20 blockiert, 30 unklare Schreibwirkung, 130 unterbrochen. Kein Code bedeutet eine Google-Zulassung. Das Toolkit ist eine manuell aufgerufene Aufgabenliste mit Adapterfunktionen, kein dauerhaft laufender Agentendienst.

## Tests

```sh
python3 -B -m unittest discover -s tests -v
```

Die Tests verwenden synthetische Antworten und kosten keine Cloud-Aufrufe. Testnachweis im Release-Paket gilt nur für den gelieferten Code. Versionsbezogene Provideränderungen, Geräteabnahme, individuelle Datenschutz-/Rechtefragen und eine echte Einreichung bleiben gesonderte Schritte.
