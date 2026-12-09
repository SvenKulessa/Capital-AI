# Kontodomain-Prüfung — 0.2.0-rc2

## Befund und tatsächlicher Wirkungspfad

CodeQL meldete `py/incomplete-url-substring-sanitization` mit hoher Einstufung.
Die zurückgelesene Annotation nennt die bisherige `endswith`-Prüfung der nativen
Gcloud-Konto-ID. Die Funktion verarbeitet dort eine E-Mail-Identität, keinen
Redirect oder URL-Host. Sie soll Service-Account-Identitäten vom persönlichen
Login-/Importpfad ausschließen. Authentifizierung erfolgt weiterhin über die
native CLI; die Actor-Fingerprint-Bindung bleibt zusätzlich erforderlich.

Die Prüfung des gesamten Strings auf `gserviceaccount.com` war mehrdeutig:

| Eingabe | Bisherige Einordnung | Korrigierte Einordnung |
| --- | --- | --- |
| owner@example.test | Persönlicher Account | Persönlicher Account |
| owner@notgserviceaccount.com | Fälschlich ausgeschlossen | Andere Domain, persönlich zulässig |
| reader@PROJECT.IAM.GSERVICEACCOUNT.COM | Service-Domain nicht erkannt | Ausgeschlossen |
| https://owner@example.test | Formatprüfung ließ den Wert durch | Format ungültig |
| reader@project.iam.gserviceaccount.com | Ausgeschlossen | Ausgeschlossen |

Diese Befunde stammen aus dem Codepfad und synthetischen Testvektoren. Eine
erfolgreiche Live-Ausnutzung wird damit nicht behauptet.

## Korrektur

Die unterstützte native Mailbox-ID wird zuerst vollständig auf ASCII-Format,
genau ein @, begrenzte Länge, zulässigen lokalen Teil und gültige DNS-Labels
geprüft. Danach werden ausschließlich die Domain-Labels kleingeschrieben und
die letzten beiden Labels exakt mit `[gserviceaccount, com]` verglichen. Damit
werden Root- und Subdomains unabhängig von Großschreibung ausgeschlossen.
Lookalike-Domains werden nicht allein wegen eines gemeinsamen String-Suffixes
als Service Accounts klassifiziert. URLs, Ports, Pfade, Steuerzeichen, doppelte
@, leere DNS-Labels und nicht unterstützte Unicode-IDs werden abgelehnt.

Das ursprüngliche native Konto wird nach bestandener Klassifizierung unverändert
an die bestehende Hash-/Actor-Bindung übergeben. Weder ein neuer Scope noch eine
weitere Identität oder ein automatischer Berechtigungsgrant entsteht dadurch.
Ungewöhnliche außerhalb dieses unterstützten ASCII-Formats liegende legitime
Konto-IDs bleiben fail-closed und benötigen eine gezielte Erweiterung.

## Regression und Prozesshärtung

Sieben zusätzliche Tests behandeln Labelgrenzen, Großschreibung, URL-/Port- und
Zeileninjektion, fehlerhafte Labels, Typ-/Längengrenzen, Fingerprint-Erhalt und den
nativen Service-Account-Importpfad. Zwölf synthetische Konto-Vektoren laufen
zusätzlich im lokalen venv-Selbsttest. Die vorherigen 66 Tests bleiben erhalten.

Bei ähnlichen künftigen Befunden wird zuerst der tatsächliche Datentyp und
Verwendungszweck bestimmt: E-Mail-Identität, URL, DNS-Name oder Dateipfad. Danach
folgen strukturelles Parsen, genaue Grenzprüfung und Positiv-/Negativvektoren.
Keine breite Suppression, kein CodeQL-Ausschluss und kein zusätzlicher Required
Check. Die bestehenden Pipeline-Checks prüfen die Änderung am neuen Commit.

Gerätebetrieb, echte Refresh-/Redirect-Integration, Asset-Rechte und Google-
Entscheidung bleiben getrennte Nachweise. Das Format des verschlüsselten Vaults
und seine Schlüsselableitung ändern sich nicht. Zurückrollen kann die Änderung
über den bestehenden PR; dafür keine Credentials widerrufen oder Vaults löschen.
Die v2-Datei bleibt als vorherige Version erhalten; der neue Acode-Runner heißt v3.

Primärquelle:
https://codeql.github.com/codeql-query-help/python/py-incomplete-url-substring-sanitization/
