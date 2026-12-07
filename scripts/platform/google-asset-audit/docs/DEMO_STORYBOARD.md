# Echtes Funktionsvideo — Aufnahme- und Prüfskript

Ziel: Ein Reviewer kann die tatsächlich eingereichte Anwendung und jeden beantragten Scope nachvollziehen. Kein fester Zeitdruck; Lesbarkeit ist wichtiger als ein kurzer Film. Die folgende Szenenfolge ist eine Vorlage, keine Aussage über bereits aufgenommene Funktionen.

| Szene | Sichtbarer Inhalt | Nachweis |
| --- | --- | --- |
| 1 | Tatsächliche App, Name, Domain, Zweck; separate YouTube- und Drive-Clients nennen | Einreichung und Anwendung gehören zusammen |
| 2 | Homepage und Datenschutz: Zugriff, Nutzung, Speicherung, Empfänger, Löschung | Tatsächlich veröffentlichte Angaben statt bloßer Entwürfe |
| 3 | YouTube-Verbindung in der bestehenden App starten; vollständiger Google-Consent in Englisch; öffentliche Client-ID und exakte Scopes abgleichen | youtube.readonly und youtube.upload für diesen Client |
| 4 | Rückkehr zur App, wirklich angebundener Kanal und Status | Tatsächliche Channel-Identität; keine Service-Account-Imitation |
| 5 | Einen bereits genehmigten privaten Testclip über den vorhandenen Uploadpfad verarbeiten; anschließend echten Status und Kanal zeigen | Verwendung von youtube.upload; keine Änderung zu public/unlisted als Nebeneffekt |
| 6 | Acode/Rclone-Desktop-Client getrennt zeigen; dessen Englisch-Consent und drive.readonly; ein bekanntes Testdokument ausschließlich lesen | Verwendung des tatsächlich eingereichten Drive-Scopes |
| 7 | Bestehenden begrenzten Sync-Pfad anhand eines nicht vertraulichen Testartefakts und SHA-256 erklären | Keine Token, privaten Dokumentlisten oder neue öffentliche Drive-Freigabe |
| 8 | Widerruf-/Löschmöglichkeit erklären und einen separaten sicheren Testnachweis zeigen, sofern vorhanden | Keine produktive Verbindung allein für die Aufnahme widerrufen |

Für Capital-AI ist ein Film `rRdMW8Za3Hs`, Titel „CAPITAL-AI Google OAuth Verification Demo“, 3:08 Minuten, vorhanden. Metadaten wurden am 04.12.2026 gelesen; die vollständige inhaltliche Abdeckung ist nicht bestätigt. Bestehendes Material zuerst prüfen, statt es unnötig neu zu produzieren. Ein Film für die App-OAuth-Verifizierung ist etwas anderes als der öffentlich zu vermarktende Lernclip.

Englischer Sprechertext — nur nach tatsächlich gezeigtem Funktionsnachweis verwenden:

> This recording shows the submitted application and its separate Google integrations. The YouTube client requests readonly access to identify the authorized channel and upload access for the demonstrated private test clip. The Drive Desktop client uses readonly access for the demonstrated local read and existing synchronization workflow. Each consent flow and its corresponding feature is shown separately. Credentials and private user content are excluded from this recording.

Appname, öffentliche Client-ID, angeforderte Scopes und echter Ablauf müssen lesbar bleiben. Passwörter, MFA, E-Mail-Adressen, OAuth-Codes, Tokens und Client-Secrets ausblenden. An Stellen mit geheimen Eingaben die Aufnahme pausieren; keine verdeckten Aktionen später als vollständig gezeigte Schritte behaupten. Schnitt darf keine fehlende Funktion simulieren.

Wenn Drive nicht erforderlich oder nicht umgesetzt ist: keine künstliche Drive-Funktion zur Rechtfertigung erfinden. Abhängigkeiten des Desktop-Clients prüfen und den bestehenden Google-Vorgang mit dem korrekten tatsächlichen Scope-Umfang abgleichen. Eine Projekttrennung ist eine mögliche Architekturentscheidung, kein automatisch erforderlicher Schritt und keine stillschweigende Migration.

Google akzeptiert einen zugänglichen Link zum tatsächlichen Demo auf YouTube, Google Drive oder einer anderweitig erreichbaren Datei. Zugriff so eng wie mit dem Review vereinbar halten; vorher ohne Betreiberanmeldung prüfen. Ein `unlisted`-Link ist keine Zugriffskontrolle für vertrauliche Daten. Im bestehenden Review-Vorgang fortfahren; Einreichung und Genehmigung getrennt dokumentieren.
