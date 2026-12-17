# Strukturierte Operator-Nachweise

Nur private, bereinigte JSON-Dateien verwenden. Der Operator hasht die echte zugrunde liegende Aufnahme bzw. das echte Google-Schreiben und setzt `supporting_file_sha256`. Das Script verifiziert das behauptete Ereignis nicht anhand des Hashes. Kein Secret und keine vollständige Mail in den Nachweis aufnehmen. Der Zeitstempel muss in UTC oder mit Zeitzone vorliegen, darf nicht in der Zukunft liegen und ist bei Import höchstens 24 Stunden alt.

Console-Beispiel, alle Werte durch tatsächlichen Readback ersetzen:

```json
{
  "project_id": "your-project-id",
  "repo": "YOUR_ORG/YOUR_REPO",
  "evidence_kind": "operator_attestation",
  "observed_at": "ACTUAL_ISO_TIMESTAMP",
  "supporting_file_sha256": "ACTUAL_64_HEX_SHA256",
  "scopes": ["https://www.googleapis.com/auth/youtube.readonly", "https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/drive.readonly"],
  "client_ids": {
    "youtube-server": "ACTUAL_PUBLIC_ID.apps.googleusercontent.com",
    "acode-drive-desktop": "ACTUAL_PUBLIC_ID.apps.googleusercontent.com"
  },
  "branding_matches": true,
  "privacy_recipients_disclosed": true
}
```

Die Scope-Liste muss exakt die Vereinigungsmenge des Profils sein; tatsächliche Abweichungen werden als Befund behandelt, nicht passend geschrieben. YouTube-/Drive-Nachweis verwendet dieselben ersten sechs Felder sowie `client`, `live_feature_demonstrated:true`, `consent_english:true`. YouTube benötigt zusätzlich `channel_id` mit dem tatsächlich gebundenen Kanal aus dem Profil. Nur tatsächlich beobachtete boolesche Werte eintragen.

Review-Nachweis verwendet die ersten sechs Felder sowie `procedure: "oauth"` oder `"youtube_api_audit"` und `decision: "submitted" | "changes_requested" | "approved" | "rejected"`. Die gespeicherte Klassifikation bleibt `OPERATOR_REPORTED_NOT_INDEPENDENTLY_VERIFIED`. Dies ist keine Google-Signatur und schaltet keinen Produktions- oder Verkaufspfad frei.

Der Bericht enthält ausschließlich diese Einordnung, Zeitstempel und Hashreferenzen. Originalnachweise separat geschützt aufbewahren. Nicht in GitHub, Shared oder in die Gumroad-Verkaufsdatei aufnehmen.
