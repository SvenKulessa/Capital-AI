# CAPITAL-AI · Bring Your Own Key (BYOK)

Stand: 15.12.2026 · Architektur- und Produktdokumentation, keine Zertifizierung.

## Private Provider-Verbindungen

Binance unterstützt private Kontoverbindungen; Massive unterstützt private Marktdaten nach ausdrücklicher Einwilligung und nachgewiesenen Tarifrechten. Die produktive Verfügbarkeit hängt von den geltenden serverseitigen Freigaben ab.

## Sicherheitsgrenzen

- Authentifizierte, same-origin Aufnahme und Löschung eigener Verbindungen.
- Serverseitige Credential-Verifikation und verschlüsselter privater Vault; keine Secret-Rückgabe an den Browser.
- Private Kontodaten und Marktdaten sind keine öffentliche Datenlizenz. Keine automatische Redistribution, öffentliche Anzeige oder Freigabe für Scoring.
- Funding, Transfers und Withdrawals sind gesperrt. Live-Ausführung bleibt deaktiviert.
- Historische Verbindungen können über autorisierte Löschpfade entfernt werden.
