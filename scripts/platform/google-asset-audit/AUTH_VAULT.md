# Hauptanwendung 0.2 — lokaler Credential-Vault für Acode

Update 0.2.0-rc3: Das isolierte gcloud-Profil wird explizit ausgewählt und direkt
nach dem Import geprüft; Wiederanlauf und Fehlergrenzen: [SESSION_FIX.md](SESSION_FIX.md).
Die Domain-Klassifizierung aus rc2 bleibt erhalten: [SECURITY_FIX.md](SECURITY_FIX.md).
Der neue einzelne Runner heißt `2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_APP_v4.py`.
`doctor` prüft zusätzlich zwölf synthetische Konto-/Domain-Vektoren.

Nach `quit` erfolgt der Wiederanlauf direkt im Terminal, ohne ACOPY:

```sh
/public/.local/share/capital-ai-oci-readonly/venv/bin/python -I -B /public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared/2026-12-04_PLATFORM_CHATGPT_GOOGLE_ASSET_APP_v4.py --require-existing-vault start
```

Die vorhandene Passphrase entsperrt denselben Vault. Der Schalter blockiert bei
fehlendem Vault vor jeder Passphrase-Abfrage oder Neuanlage. Keine Datei löschen,
keine Zugangsdaten in ACOPY kopieren. Der Anbieter darf weiterhin echte erneute
Zustimmung verlangen; ein Konfigurationsfehler beweist keinen Tokenwiderruf.

## Ziel und vorhandene Ressourcen

Der neue Hauptstartpunkt `cai_app.py` ergänzt den bisherigen Audit-Code um einen
lokalen Credential-Vault. Der ausgelieferte einzelne Acode-Runner enthält Audit,
Profil und Vault-Logik in derselben Datei. Er benötigt ausschließlich die bereits
vorhandene venv `/public/.local/share/capital-ai-oci-readonly/venv`, `cryptography`,
`gh` und `gcloud`. Keine Installation, kein neuer Provider, kein OAuth-Client,
kein Service Account, keine Datenbank und kein Scheduler werden dafür angelegt.

Owner-Gerätecheck vom 04.12.2026: Python 3.14; cryptography, gh und gcloud verfügbar;
keyring und secretstorage fehlen. Der Geräte-Readback des bisherigen Launchers
bestätigt den passenden isolierten venv-Interpreter sowie Source ACTION_NEEDED,
Cloud/API/IAM VERIFIED und Assets ACTION_NEEDED. Clipboard-Bridge-ACK ist separat
NOT_PROVEN. Diese Nachweise belegen nicht die neue Vault-Implementierung.

## Ablauf und Grenzen der automatischen Anmeldung

1. `doctor` prüft die tatsächliche venv und einen kernelbelegten tmpfs-Pfad und
   führt sieben synthetische Crypto-/Abgrenzungstests aus. Es werden keine echten
   Credentials gelesen und keine Provideraufrufe ausgelöst.
2. `start` direkt im Terminal aufrufen. Beim ersten Start eine lokale eigene
   Vault-Passphrase mit mindestens 16 Zeichen wählen; das ist kein Google- oder
   GitHub-Passwort. Bestehende eigene CLI-Sitzungen werden möglichst übernommen.
3. Ein Import erfolgt nur für einen einzelnen erkannten Benutzer und Host.
   Mehrere Konten, unbekannte Store-Schemas, externe Keyrings oder zu offene
   Dateirechte führen zum begrenzten nativen Login-Fallback. Gcloud-Konfiguration
   wird minimal neu in tmpfs geschrieben; fremde Auth-/Endpoint-Overrides werden
   nicht übernommen. Quell-Credentialstores bleiben erhalten und liegen außerhalb
   der Verschlüsselung dieses Pakets. Native CLI-Aufrufe können dort ihre eigene
   Sitzung erneuern. Es gibt keine automatische Löschung oder globale Migration.
   Original-CLI und App-Import sollten bei rotierenden Tokens nicht parallel
   verwendet werden: Eine Rotation in einer Kopie kann die andere ungültig machen.
   Der dedizierte native Login im App-Workspace trennt diese Sitzungen; eine neue
   Zustimmung ist dabei je Provider möglich und wird nicht als bereits erfolgt
   behauptet.
4. Die entsperrte Sitzung bleibt im Vordergrund offen. `run` führt das Audit aus,
   `connect github` und `connect google` starten bei Bedarf den nativen Login,
   `quit` verschlüsselt den letzten Zustand und schließt die Sitzung.
5. Gcloud verwendet seine gespeicherten Refresh-Credentials. GitHub verwendet
   seine native gespeicherte Credentialstruktur, einschließlich vorhandener
   Refresh-Metadaten. Bei einem neuen Login wird `--expiring` nur angefragt, wenn
   die bestehende gh-Version diese Option unterstützt. Es gibt keine automatische
   Aktualisierung der CLI und keine Garantie, dass der Provider Refresh-Tokens
   ausstellt. Tokens werden nicht einmalig als GH_TOKEN gecacht.
6. Eindeutiges `invalid_grant`, `refresh_expired` oder HTTP 401 bei den Audit-Reads
   erlaubt pro Provider und Durchlauf höchstens einen nativen Login-Fallback mit
   TTY. MFA, Passkey, neue Zustimmung und Widerruf erfordern tatsächliche Eingaben
   beim Provider. Netzwerkfehler, HTTP 403 oder 429 erzeugen keine Login-Schleife.
   Für die interaktive Anmeldung wird kein Passwort im Script gespeichert,
   wiedergegeben oder an einen Browser-Agenten geschickt.
7. Nach Neustart oder Beenden wird die Vault-Passphrase erneut benötigt. Ohne
   getrennten Android-Keystore/System-Keyring ist eine sichere unbeaufsichtigte
   automatische Entsperrung über Neustarts hinweg nicht nachgewiesen. Die
   Anwendung erfindet keinen Hardware-Keystore und speichert keinen Klartext-
   Masterkey neben dem Vault. In der bereits entsperrten Sitzung ist keine erneute
   Vault-Passphrase nötig.

Die Anwendung automatisiert den zulässigen Refresh und die Weiterverwendung
echter Sitzungen. Sie kann weder eine widerrufene Zustimmung noch MFA oder eine
Google-Prüfentscheidung durch eine eigene Bestätigung ersetzen. YouTube-/Drive-
App-OAuth im Server und der Acode/Rclone-Desktop-Client bleiben getrennte
Credential-Grenzen; deren Tokens werden nicht aus der Webanwendung exportiert.

## Verschlüsselung und Laufzeitspeicher

- PyCA `cryptography`: AES-256-GCM mit 128-Bit-Tag und neuer zufälliger 96-Bit-Nonce
  pro Speicherung. Keine selbst geschriebene Verschlüsselungsprimitive.
- Scrypt: N=32768, r=8, p=1, zufälliges 128-Bit-Salt; Schlüssel nur im Prozess.
  Unbekannte KDF-Parameter werden abgelehnt, nicht aus fremden Daten ausgeführt.
- Repository-ID, Projekt-ID und Projektnummer binden das Vault über authentifizierte
  Zusatzdaten. Veränderte Ziele, falsche Schlüssel und manipulierte Ciphertexte
  werden abgelehnt. Ein altes gültiges Vault lässt sich ohne externen monotonen
  Zähler weiterhin zurückspielen; kryptographischer Rollbackschutz ist NOT_PROVEN.
- Die persistente Datei `credentials.aesgcm` liegt unter dem privaten Appverzeichnis
  `/public/.local/share/capital-ai-asset-audit` mit 0700/0600. Sie enthält nur den
  erlaubten Satz nativer CLI-Sessiondateien und Identitäts-Fingerprints. Keine
  Passwörter, fremden Browser-Cookies, privaten Videos oder Server-Secrets.
- Entschlüsselte CLI-Dateien entstehen ausschließlich unter einem tatsächlich per
  `/proc/self/mountinfo` belegten, verfügbaren tmpfs-Mount. Die Anwendung mountet
  nichts und weicht nicht auf Disk-/tmp aus. Fehlt ein solcher Pfad, bleibt dieser
  Wirkpfad BLOCKED. tmpfs kann je nach Betriebssystem ausgelagert werden; eine
  verschlüsselte Swap-Konfiguration oder Hardware-Isolation wird nicht behauptet.
- Gcloud und gh erhalten eigene flüchtige Konfigurationsverzeichnisse. Die
  Git-Konfiguration liegt ebenfalls dort. `--insecure-storage` wird bei gh nur im
  geprüften tmpfs-Workspace genutzt, damit die CLI ihre nativen Session-Metadaten
  nicht in einen unbekannten persistenten Keyring schreibt. Persistiert wird nur
  der AES-GCM-Ciphertext. Keine Verwendung dieses Flags im normalen Home-Profil.
- Jeder CLI-Aufruf wird von einem verschlüsselten Checkpoint gefolgt. SQLite-
  Stores werden WAL-bewusst über read-only Backup gelesen; die Originalstores
  werden nicht direkt umgeschrieben. Atomic replace und fsync schützen den
  Ciphertext-Write. Ein globaler lokaler App-Lock verhindert parallele Sessions.
- Bei einem Abbruch können noch flüchtige Dateien existieren. Nach neuer
  Passphrase-Entsperrung wird der eindeutig gebundene verwaiste tmpfs-Workspace
  zuerst verschlüsselt gesichert und danach entfernt. Bei fehlgeschlagenem Save
  wird er für Recovery erhalten; die Anwendung behauptet dann kein SEALED.
- Gegen Root, kompromittiertes Acode/CLI, bösartige Prozesse desselben Benutzers,
  manipulierte Bibliotheken und Zugriffe auf den bereits entsperrten Speicher
  bietet diese Prozesslösung keine Hardware-Sicherheitsgrenze. Python garantiert
  kein vollständiges Überschreiben aller Passphrase-/Schlüsselkopien im RAM.

## Aufruf und Evidence

`doctor`, `selftest` und `report` sind nichtinteraktiv und können über das vorhandene
ACOPY laufen. `start` und alle darin nötigen Provideranmeldungen ausschließlich
direkt im Terminal ausführen; stdin und stdout müssen ein TTY sein. Kein Capture
von Passphrase, OAuth-Link, Code, Passwort oder MFA. Die App akzeptiert keine
geheimen CLI-Argumente oder Masterkey-Umgebungsvariable.

Nach `quit` gibt `report` ausschließlich die erlaubten Status-/Reason-Werte aus
dem letzten Auditbericht zurück. Es startet keine zweite Prüfung und gibt keine
Credentials aus. Die native ACOPY-Bridge bleibt unverändert. Ohne deren echten
Android-ACK bleibt der Clipboardstatus NOT_PROVEN.

Die neue Source-Meldung unterscheidet `CLIENT_SCOPE_LITERAL_MISMATCH` von
`EXTERNAL_CLIENT_SOURCE_EVIDENCE_REQUIRED`. Ein externer Acode/Rclone-Client ohne
Repository-Quelldatei wird damit nicht mehr als nachgewiesene Scope-Abweichung
bezeichnet. Fehlende Asset-/Rechtebelege und die Google-Freigabe bleiben offen.

## Tests und Vertriebsstand

Die vorhandene 34-Test-Evidence gilt für die frühere Codefassung. Neu vorbereitet:
Crypto-Roundtrip, Nonce-Wechsel, falsche Passphrase, Cross-Projekt-Bindung,
Manipulation von Header/Ciphertext, Masterkey-Abwesenheit auf Disk, Dateirechte,
Symlink-/Traversal-Abwehr, Mount-Abgrenzung und bereinigter Report. Providerantworten
in diesen Tests sind synthetisch. Crypto-Tests melden bei fehlender bestehender
Bibliothek explizit SKIP; daraus entsteht keine Geräteabnahme.

Der Hauptstart führt einen echten Crypto-Selftest in der tatsächlich ausgewählten
venv aus. Seine Ausführung und der reale Vault-/Refresh-/Redirect-/Recovery-Pfad
müssen durch Geräte-Readback belegt werden. Kein Live-PASS aus Source oder Tests
ableiten. Der Verkauf bleibt ein Release Candidate: kein Google-Zertifikat,
keine garantierte ewige Anmeldung, keine pauschale Datenschutz-/Lizenzfreigabe.

Offizielle Grundlagen (Abruf 04.12.2026):
- https://cryptography.io/en/stable/hazmat/primitives/aead/
- https://docs.cloud.google.com/sdk/docs/authenticate
- https://docs.github.com/en/github-cli/github-cli/authenticating-with-github-cli
- https://blog.github.com/changelog/2026-10-21-github-cli-opt-in-to-expiring-auto-refreshing-oauth-tokens/
- https://keyring.readthedocs.io/en/stable/

TinyFish wurde als Funktionsvergleich betrachtet. Es wird kein TinyFish-Dienst,
kein externer Vault und kein neuer Provider aktiviert. Das lokale Modul nutzt
ausschließlich die vorhandene PyCA-Bibliothek; deren Binaries werden nicht
weiterverteilt. Bestehende Produktlizenz-/Support-/Gumroad-Entwürfe bleiben Entwürfe.

