# CAI-ACT privater Workbench (lokaler Kandidat)

Der private Workbench steht neben dem bisherigen CAI-ACT-Pfad. Er registriert **einen** lokalen MCP-Startwerkzeug-Eintrag, keine öffentliche HTTP-Route und keine zusätzlichen Providerrechte. Der bestehende ChatGPT-Eintrag, der öffentliche MCP-Katalog und die Website bleiben unverändert. Im neuen Workbench ist kein M365-Werkzeug oder -Reiter enthalten.

- **Prompt Intelligence:** Formular mit editierbarem Prompt-Entwurf und Pflichtfeldprüfung. Freitext wird nur im lokalen Widget gehalten, nie in einen MCP-Aufruf, Browser-Speicher oder einen Provider übertragen. Die Prüfung misst Vollständigkeit, keine inhaltliche Qualität.
- **Enterprise Blueprint:** nutzt den bestehenden Enterprise-Blueprint-Generator und seinen festen Quellstand für drei Architekturprofile. Der lokale Entwurf verbindet Ziel, Scope, Nachweisreferenz, Abnahmekriterium und Rückweg. Der Katalog-Snapshot belegt keine aktuelle Runtime oder kommerzielle Freigabe.
- **Action Intelligence (Evidence First):** legt einen lokalen Plan mit Nachweisprüfung zuerst an. Fehlende Angaben blockieren die Planung. Bearbeitete Eingaben verwerfen vorherige Entwürfe. Eingegebene Referenzen bleiben ungeprüft; nachgelagerte Schritte sind keine Ausführung, Freigabe oder Zustellung.
- **Update Manager:** verwendet die bestehende Reconciliation. Stdio liefert den lokal berechneten UI-, Tool-Schema- und Katalog-SHA256. Ohne zugelassene Release-/CI-, Render- und separat geprüfte ChatGPT-Host-Evidence bleibt der Status `RELEASE_NOT_PROVEN`, nie `CURRENT`. Keine automatische Aktualisierung oder Änderung der installierten Verbindung.
- **Enterprise Scorer:** führt die bestehende, SHA256-gepinnte Capital-AI-Lernmethodik mit synthetischen Eingaben aus. Ein Gesamtwert erscheint nur bei allen Faktoren. Fehlende Werte werden nicht zu null. Keine Live-Kurse, Anlageempfehlung oder Ranking-Freigabe.
- **Oberfläche:** freigegebenes, SHA256-gepinntes CAI-ACT-Icon; HTML-Ressource mit eigenem SHA256 und geschlossener CSP. Der MCP Apps- und ChatGPT-Kompatibilitätsverweis zeigen auf dieselbe Ressource.

Lokal mit Node 24 (oder einer Node-Version mit `node:module.stripTypeScriptTypes`):

```sh
node --test packages/eif-product/cai-act-private-workbench.test.mjs
node packages/eif-product/cai-act-private-workbench.mjs --local-private-preview
```

Stdio-Host: initialisieren, `notifications/initialized`, Werkzeug `cai_act_open_private_workbench` ohne Argumente öffnen. Das ist **keine** Remote-Host-Anbindung. Vor einem ChatGPT-Wechsel müssen ein zugelassener authentifizierter Private-Host-Pfad sowie echte Einbettung und Navigation separat abgenommen werden. Keine neue Installation, kein Austausch des bestehenden MCP-Endpunkts oder Deployment aus diesem PR.

## Optional: hosted private ChatGPT connection

The rendered app can also be offered through the existing protected CAI-ACT MCP transport. The public planning endpoint is unchanged. The hosted catalog is disabled unless `CAI_ACT_PRIVATE_WORKBENCH_ENABLED=true`. The admitted Supabase subject must match the existing `CAPITAL_AI_RENDER_OWNER_USER_ID`; the normal issuer, audience, registered client, session, scope and fresh consent checks remain mandatory. No change to OAuth grants or automatic execution is made by this feature.

Keep the flag off through CI and deployment evidence checks. Verify the non-owner and anonymous paths remain closed. Use a private ChatGPT app with its supported OAuth flow and the exact registered redirect; never use the public endpoint or a tunnel for this catalog. Read deployment independently from ChatGPT host evidence. The Update Manager does not assert CURRENT without independent release, deployment and host evidence.

Rollback: turn off the feature flag and confirm the hosted catalog no longer advertises the tool or its resource. The existing diagnostic connection and public planning tools are unaffected.

## Prozessplanung mit Wiederaufnahme · E01

In der privaten Workbench kann die IT-Serviceleitung einen wiederkehrenden Vorgang vorbereiten, Zuständigkeiten zuordnen und offene Fragen für die nächste Besprechung sichern. Die vier vorhandenen Schritte aus Action Intelligence bleiben in ihrer Reihenfolge erhalten. Ein Vermerk dokumentiert eine Nutzerangabe. Auch bei vier Einträgen ist eine Prüfung erforderlich. Die Workbench erteilt keine Freigabe und sendet nichts an ein Modell.

1. **Beispiel laden** öffnet einen synthetischen Supportprozess. Für einen eigenen Vorgang zuerst Ziel, Format und Grenzen eingeben. Den Prompt erstellen, zum Blueprint wechseln und Umfang, Nachweisreferenz, Abnahme und Rückweg eintragen.
2. **Weiter zum Prozess** zeigt die erste offene Prüfung. Pro Schritt Rolle und Vermerk eingeben. Eine offene Frage als Blocker festhalten. Über **Blocker bearbeiten** den Eintrag korrigieren. Änderungen an den Planungsgrundlagen verwerfen bisherige Vermerke. Vorher sichern.
3. **Projekt sichern oder öffnen** ausklappen. Eine eigene, lange, zufällige Passphrase wählen. **Stand verschlüsseln** erzeugt einen temporären Code. Die Datei selbst sichern oder den vollständigen Code kopieren und getrennt von der Passphrase aufbewahren. Einen laufenden Vermerk vorher übernehmen. Keine Zugangsdaten, Kundendaten oder vertraulichen Fälle verwenden.
4. Zum Fortsetzen die eigene Datei auswählen oder den Code einfügen, die Passphrase eingeben und **Stand öffnen** wählen. Bestehende Eingaben erst nach Prüfung ersetzen. Die Wiederaufnahme unterstützt auch unvollständige Entwürfe. Der Code trägt keinen Identitätsnachweis. Ein älterer Stand kann erneut geöffnet werden.
5. Unter **Übergabe für den Chat** den Entwurf prüfen und bei Bedarf manuell übernehmen. **Prozess leeren** entfernt die lokalen Prozessfelder nach Bestätigung. Eigene Dateien und Zwischenablage separat verwalten.

### Grenzen und Abnahme

Das Format CAI-ACT-1 enthält nur Promptfelder, Skill-IDs, übernommene Referenz, Blueprint-Eingaben und gespeicherte Vermerke. Favoriten, adaptive Sitzungsdaten und Scorer sind ausgenommen. Der Browser verwendet Web Crypto mit PBKDF2-SHA-256 (600 000 Iterationen, 16 Byte Zufallssalz) und AES-256-GCM (12 Byte zufälliger IV, Formatkennung als authentifizierte Zusatzdaten). Ohne Web Crypto bleiben die Sicherungsfunktionen gesperrt. Es gibt keine automatische Ablage, Wiederherstellung verlorener Passphrasen, Versionssynchronisierung oder serverseitige Integritätsbestätigung. Bei gesperrtem Download kann der markierte Projektcode manuell gesichert werden.

Die internen Tests verwenden das ausgelieferte Widget. Neben dem vorhandenen Node-Test mit installierten Projektabhängigkeiten prüft `node --import tsx scripts/qa/cai-act-private-workbench-browser.mjs` den Kontextwechsel, die Wiederaufnahme nach einem Blocker, Fehleingaben, konkurrierende Änderungen und das Zurücksetzen. Für die Android-Abnahme den Beispielvorgang nach Schritt 2 schließen, erneut öffnen und das Ergebnis mit dem ursprünglichen Stand vergleichen. Prüfkriterien sind lesbare Beschriftungen, Fokus mit TalkBack, bedienbare Tastatur und Wiederaufnahme ohne Verlust oder erteilte Freigabe. Host-Downloads und das konkrete Gerät separat prüfen.

Produktannahme für einen späteren Pilotversuch ist eine kürzere Übergabe ohne erneute Eingabe. Bei freiwilligen Tests Zeit, fehlende Einträge und Fehlversuche manuell mit dem bisherigen Ablauf vergleichen. Der private Test belegt weder Kundenzugriff noch Nachfrage oder Zahlungsbereitschaft. Die kommerziellen Grenzen aus CAI_ACT_COMMERCIAL_PRODUCT@1 bleiben bestehen. Rücknahme durch Revert des Produkt-Commits. Vorher private Teststände separat sichern, da ältere Workbench-Versionen das Format nicht öffnen.

## Prozesspilot E02 · Persistent Mode

Der private Build **0.3.0+pilot.2** ergänzt die manuelle Projektdatei aus E01. Die folgenden Speicheroptionen aktualisieren die Beschreibung der ursprünglichen, flüchtigen Workbench oben. Produktionszugang, Einzelinhaber, OAuth, MCP-Werkzeuge und Ausführungsrechte ändern sich nicht.

### Pilot in fünf Minuten

1. **Weitere Praxisbeispiele → IT-Änderung** öffnen. Im dritten Prüfschritt fehlt eine Spalte im Monatsbericht. **Blocker bearbeiten** wählen und eine Rückfrage beginnen. Die Beispiele enthalten ausschließlich erfundene Angaben.
2. Unter **Persistent Mode** einen freien Platz wählen und eine eigene lange, zufällige Passphrase zweimal eingeben. **Automatisches Speichern starten** wählen. Nur auf einem privaten Gerät testen. Die Meldung „verschlüsselt gespeichert“ abwarten.
3. **Sichern und schließen** wählen. Im selben Browserkontext Platz und Passphrase angeben und **Projekt fortsetzen** wählen. Ein offener Vermerk bleibt ein Entwurf. Die Person, die den Prozess bearbeitet, entscheidet, ob sie den Vermerk übernimmt oder erneut einen Blocker festhält.
4. **Übergabeprotokoll für das Team** prüfen. Es enthält Ziel, Grenzen, Stand, Rollen, übernommene Vermerke, offene Schritte, Nachweisreferenz, Abnahme und Rückweg. Der Textdownload ist unverschlüsselt. Vor Weitergabe prüfen. Falls der Host Downloads sperrt, den Text manuell markieren und kopieren. Es gibt keinen automatischen Versand.
5. Für den Wechsel auf ein anderes Gerät den Vermerk übernehmen und eine **Projektdatei** mit separater Passphrase sichern. Im Zielkontext die Datei öffnen. Zum Entfernen der lokalen Kopie den Platz öffnen und **Platz löschen → Endgültig löschen** wählen. Der offene Entwurf bleibt in der Sitzung. Danach mit **Prozess leeren** entfernen. Exportierte Dateien separat löschen.

### Speichergrenzen und Fehlerbilder

- Die Workbench startet ohne Speicherzugriff. Erst die ausdrückliche Auswahl von Start oder Fortsetzen greift auf einen der drei Plätze im aktuellen Browserkontext zu. Keine Kundendaten, Geheimnisse oder personenbezogenen Fallangaben verwenden. Die Passphrase lässt sich nicht wiederherstellen.
- Im lokalen Speicher liegt je Platz nur der verschlüsselte Entwurf mit zufälligem Salz und IV. Die unverschlüsselte Platznummer und die Länge sind sichtbar. Das Format CAI-ACT-D1 bindet die Platznummer als authentifizierte Zusatzdaten. Es umfasst die Felder der Projektdatei und die noch nicht übernommenen Eingaben des aktuellen Schritts. Die Schlüsselableitung folgt E01. Ein nicht exportierbarer Schlüssel im Arbeitsspeicher wird bis zum Schließen für diesen Platz verwendet. Jeder Schreibvorgang nutzt einen neuen zufälligen IV. Die portable Datei bleibt CAI-ACT-1. Keine automatische Übernahme von Favoriten, Scorer oder adaptivem Sitzungskontext.
- Die Automatik wartet nach einer Änderung 350 ms und vergleicht unter einem exklusiven Web Lock den letzten verschlüsselten Stand. Erst nach Rücklesen erscheint die Speicherbestätigung. Bei Konflikt, Speichermangel oder verweigertem Zugriff den noch offenen Entwurf als Datei sichern. Die Prüfung deckt konkurrierende kooperierende Fenster ab. Sie verhindert weder das Löschen von Browserdaten noch das Zurückspielen einer älteren gültigen Kopie.
- Das Einbetten, ein privater Browser, die Gerätebereinigung oder ein Hostwechsel können den Zugriff einschränken. Der lokale Stand ist ein Komfortspeicher. Die eigene verschlüsselte Datei ist die portable Sicherung. Ohne Web Locks bleibt die Dateifunktion verfügbar, sofern Web Crypto funktioniert. Ein abruptes Schließen vor Bestätigung kann die letzte Eingabe verlieren. Keine Synchronisation, Serverablage oder Freigabe.
- Vor einem Rollback eigene Projektdateien exportieren und benutzte Plätze löschen. Ein Revert entfernt nur die Funktion. Bereits abgelegte verschlüsselte Browserdaten werden dadurch nicht entfernt.

### Produktprüfung

Der Prozesspilot richtet sich an IT-Serviceleitungen und kleine Beratungsteams. Die Pilotfrage lautet, ob eine andere Person anhand des Protokolls den offenen Punkt, die Rolle und den Rückweg schneller findet als im bisherigen Besprechungsprotokoll. Beide Varianten mit vergleichbaren fiktiven Fällen in wechselnder Reihenfolge testen. Zeit bis zur korrekten Antwort, fehlende Angaben, Wiederaufnahmefehler und Supportminuten freiwillig und ohne Namen erfassen. Ein aus einer Testeingabe abgeleiteter Freigabestatus wäre ein Abbruchgrund.

Der erste Angebotsentwurf ist eine externe Einführung mit Anleitung und Übungen. Umfang und Preis sind zu validieren. Weder Pluginzugang noch Rechte an der Software werden zugesagt. Kostenmodell je Einführung mit tatsächlicher Arbeitszeit, Support, Zahlungsgebühren und Erstattungen abgleichen. Keine Verkaufsaufforderung, Zahlungsfunktion, Telemetrie, neue Datenbank oder laufende Ressource im Widget. Die bestehende Bewertung CAI_ACT_COMMERCIAL_PRODUCT@1 erteilt keine Freigabe. Kundenbetrieb setzt eigene Nachweise für Rechte, Zugriffstrennung, Datenschutz, Support, Abrechnung und Plattformprüfung voraus.

Technische Referenzen für die Abgrenzung von lokalem und dauerhaftem Zustand sowie die Trennung von Plugin und Vertrieb sind die [OpenAI-Dokumentation zur Oberfläche](https://developers.openai.com/plugins/build/chatgpt-ui) und die [Plugin-Richtlinien](https://developers.openai.com/plugins/plugin-guidelines) (geprüft am 18.12.2026).
