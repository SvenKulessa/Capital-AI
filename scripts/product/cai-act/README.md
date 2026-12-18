# CAI-ACT · lokale Testpakete

Vom Repository-Stamm mit Node 24 oder neuer und ImageMagick 7 bauen. Der Build gibt ein neues temporäres Verzeichnis aus. Der zweite Befehl startet die dort erzeugten lokalen Server im Test. Nur direkt aus eigenem Build verwenden.

```sh
out="$(node scripts/product/cai-act/platforms.mjs)"
node scripts/product/cai-act/verify.mjs "$out"
```

- **App** mit `node local.mjs` im App-Ordner starten und im selben Gerät über `http://127.0.0.1:47831/` öffnen. Die PWA enthält keine Benutzerkonten. Für eine private HTTPS-Bereitstellung genügen die sechs statischen Dateien ohne Startskripte. Keine öffentliche Freischaltung in diesem Build.
- **Browser** als entpackte Chromium-Erweiterung laden. Sie öffnet die lokale App in einem Tab und erhält keine Leserechte für andere Webseiten.
- **plugins/cai-vie** plant ein Storyboard als MediaProjectV2. **plugins/cai-spe** prüft es, ermöglicht eine Szenenumbenennung und liefert eine Schnittliste mit Exportplan. Beide sind lokale Agent Plugins für Hosts mit MCP über stdio. Die Konfiguration in .agents/plugins dient dem privaten Test. Kein Medienrendering und keine Veröffentlichung.
- Im eigenständigen Browser ist der Folgeprompt zum Kopieren verfügbar. Die Übergabe an einen Chat erfordert die separate, vom Host initialisierte private Workbench und einen unterstützten Nachrichtenkanal.
- Nur Testdaten verwenden. Projektspeicher, Browserprofil und lokale Lerndateien getrennt behandeln. Lerndateien sind Klartext. Weder Vertriebsfreigabe noch Zahlungsaktivierung sind Teil der Testpakete.
