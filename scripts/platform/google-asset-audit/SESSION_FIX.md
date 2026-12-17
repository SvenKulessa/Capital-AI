# Isoliertes Google-Profil — 0.2.0-rc3

## Beobachtung und Befund

Der Owner-Lauf von v3 importierte GitHub und Google verschlüsselt, meldete danach
für Google jedoch `RECONNECT_OR_ACCESS_CHECK_REQUIRED`; Cloud/API/IAM waren
dadurch blockiert. Der ursprüngliche native Cloud/API/IAM-Lauf war erfolgreich.
Es liegen keine unbereinigten Provider-Ausgaben vor. Ein Passwortwechsel oder
ein Tokenwiderruf ist damit nicht als Ursache nachgewiesen.

Der Code schrieb `gcloud/active_config` als `default` mit abschließendem LF und
übernahm die geerbten Selektoren `CLOUDSDK_ACTIVE_CONFIG_NAME`,
`CLOUDSDK_CORE_ACCOUNT` und `CLOUDSDK_CORE_PROJECT` in das isolierte Profil.
Archiviert wird ausschließlich `configurations/config_default`. Ein außerhalb
dieser Kopie ausgewähltes Profil kann darin fehlen; geerbte Eigenschaften
können die aus der Quelldatenbank gewählte Identität übersteuern. Außerdem wurde
Import-Erfolg vor einer Identitätsprüfung der isolierten Kopie ausgegeben.
Die genaue native Ursache auf dem Gerät bleibt bis zum v4-Lauf NOT_PROVEN.

## Korrektur und begrenzte Migration

- Das isolierte CLI-Environment wählt explizit `default`; geerbte Account- und
  Projekt-Overrides werden nur dort entfernt. Der Zugriff auf den ursprünglichen
  Store behält dessen Selektoren zur Erkennung der tatsächlichen Quellidentität.
- Neue Imports schreiben den bloßen Konfigurationsnamen ohne Zeilenumbruch.
  Beim Wiederherstellen werden ausschließlich die bekannten bisherigen Werte
  `default` plus LF/CRLF in der tmpfs-Kopie normalisiert. Kein Neuverschlüsseln mit
  anderer Passphrase, kein Austausch der Actor-Bindung und keine Änderung oder
  Löschung des Original-Stores. Der bestehende Checkpoint speichert die Kopie.
- Die isolierte Identität muss vor Actor-Bindung und Import-Erfolg mit der Quelle
  übereinstimmen. Fehlschläge erhalten nur einen festen Fehlercode im Terminal;
  keine Accountadresse, stderr-, Token- oder Redirect-Ausgabe im Status.
- `--require-existing-vault start` blockiert vor Neuanlage und Passphrase-Abfrage,
  falls der erwartete Vault fehlt. Native Reauth erfolgt weiter nur bei explizit
  erkannter Tokenungültigkeit bzw. per `connect google` im direkten TTY.

## Prüfung und Fortsetzung

Sechs zusätzliche synthetische Regressionen prüfen geerbte Selektoren,
Wiederherstellung beider alter Zeilenenden mit unveränderten Credential-Bytes und
Actor-Bindung, Import/isolierte Identitätsabweichung mit echter synthetischer
SQLite-Datei, fehlenden Vault beim Wiederanlauf sowie bereinigte Fehlercodes ohne
Login-Schleife. Die Tests simulieren CLI-Antworten; native Tokenauffrischung und
Google-Zugriff können sie nicht beweisen. Vorheriger Head `0c8eaaec32051a9cfe7c41b647e6f51740539caa`
hatte 73/73 Tests ohne Skips und erfolgreiche bestehende CI-Checks. Der neue Head
benötigt eigene CI-Evidence; neue Workflow-Dispatches werden nicht angelegt.

Der v3-Gerätecheck bestätigte 7 Crypto- und 12 Identitäts-Selbsttests. Der echte
v3-Lauf bestätigt den Import, meldet jedoch Cloud BLOCKED. v4-Gerätelauf,
erfolgreicher Google-Readback und Refresh bleiben NOT_PROVEN. SOURCE-Nachweise,
Asset-Rechte, Google-Freigabe und Clipboard-ACK bleiben getrennte Aufgaben.

Rollback: Sitzung mit `quit` verschlüsselt schließen und vorherigen versionierten
Runner nutzen. Vault-Schema und KDF bleiben identisch; keine Dateien entfernen.

## Originalquellen

- Google: [Managing configurations](https://docs.cloud.google.com/sdk/docs/configurations)
  dokumentiert `CLOUDSDK_CONFIG` und die explizite Auswahl per
  `CLOUDSDK_ACTIVE_CONFIG_NAME` / `--configuration`.
- Google: [Managing properties](https://docs.cloud.google.com/sdk/docs/properties)
  dokumentiert, dass Environment-Eigenschaften die Konfigurationsdatei übersteuern.

Failure Learning: Ein erfolgreicher Quellzugriff ersetzt keine Prüfung in der
tatsächlich isolierten Laufzeit. Fehlercodes erhalten, aber keine Provider-Rohdaten
exportieren; Konfigurationsfehler vor erneuter Autorisierung eingrenzen.
