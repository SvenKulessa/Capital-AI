# GHCR als künftige Render-Quelle

Dieser Nachfolger von [#913](https://github.com/SvenKulessa/Capital-AI/pull/913)
nutzt den vorhandenen Prüf- und Release-Workflow. `render.yaml` bleibt Git-basiert.
Kein Image-Upload, keine öffentliche Paketfreigabe und keine Render-Umschaltung
sind Teil dieses PR. Alte Quell- und Lizenznachweise bleiben historische Belege.

## Was vorbereitet ist

- Der Offline-Preflight vergleicht den erwarteten Main-Commit mit dem laufenden
  Git-Deployment und prüft Metadaten von privatem Registry-Zugang und bestehender
  5-GB-Disk an `/var/data`. Metadata bestätigt weder Pull noch Recovery.
- Die Image-Konfigurationsvorschau akzeptiert nur den Digest der vorgesehenen GHCR-
  Adresse. Sie referenziert den vorhandenen Render-Zugang per Name, enthält keine
  Secret-Werte und setzt die geprüften Schalter unverändert: Valkey nur als Cache,
  kein NATS, kein Pub/Sub, keine Marktdaten-Ingestion und keine privaten Provider.
  Die Vorschau lässt Disk und Domain absichtlich aus. Sie ist kein vollständiger
  Blueprint und darf nicht angewendet werden.
- Ein PR-Merge gibt weder Verteilungsrechte noch einen Rollout frei. CI-Belege
  für Image-Konfiguration und Git-Commit sind kein Registry-Manifest oder
  Betriebsnachweis.

## Zulässige Reihenfolge

1. **Nur Build und Prüfung:** den vorhandenen `Docker Build Sicherheit`-Workflow
   bei Bedarf auf dem exakt gelesenen Main-SHA mit `expected_source_sha` und
   `prepare_candidate=true` ausführen; `publish_candidate=false` lassen.
   Das Ergebnis ist ein Build-Beleg, kein veröffentlichter Kandidat.
2. **Rechte zum exakten Kandidaten klären:** Runtime-Bestand, NOTICE, anwendbare
   Quellcode-Angebote und Empfängerkreis belastbar dokumentieren. Den alten
   Rechtebeleg, den Basisimage-Digest oder alte Quellarchive nicht auf einen
   neuen Commit übertragen. Erst bei verifizierter Rechteentscheidung und
   separater Publikationsfreigabe den bestehenden
   [signierten Owner-Beleg](GHCR-DETACHED-RIGHTS-RECEIPT.md) für genau
   diesen Main-Commit verwenden. Keine Zugangsdaten in Tags, PRs oder Logs.
3. **Privaten Kandidaten prüfen:** über den vorhandenen manuellen Workflow,
   nicht über einen neuen Publisher. Paket-Sichtbarkeit prüfen; den tatsächlichen
   `linux/amd64`-Manifest-Digest, die Image-Konfiguration, den erneuten Scan,
   SBOM und Attestations-Subjekt abgleichen. Eine Render-Credential im Dashboard
   ist kein erfolgreicher privater Pull.
4. **Render-Umschaltung separat planen:** vor einer Änderung den von Render für
   den konkreten Dienst unterstützten Migrationsweg verifizieren. Bestehende
   Disk, Verschlüsselung, Domain, Konfiguration, Kosten und Rückweg bewahren.
   Keine neue leere Disk als Ersatz. Backup und Wiederherstellung vorab prüfen,
   einschließlich Downtime mit Persistent Disk. Den vorherigen Git-Deploy und
   beim späteren Image-Betrieb den letzten zulässigen Digest vorhalten.
5. **Nach einer separat freigegebenen Umschaltung:** Live-Image-Digest aus
   Render, Git-SHA der Runtime und `/healthz` unabhängig abgleichen. Bei
   Abweichungen nicht weiter aktivieren. Historische Deployments bleiben
   keine Belege für eine neue Runtime.

Referenz: [Render: Prebuilt Docker Image](https://render.com/docs/deploying-an-image)
und [Render: Persistent Disks](https://render.com/docs/disks).
