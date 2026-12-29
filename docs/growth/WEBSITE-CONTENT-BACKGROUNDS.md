# Richtlinie: Hintergründe für Website-Inhalte · V1

**Geltung:** Jede Neuanlage eines redaktionellen Inhalts für capital-ai.online – manuell oder automatisiert, unabhängig vom HUB. Das gilt für Berichte, Blog- und Lernbeiträge, Produktbeiträge und redaktionelle Landingpage-Module. Bei Wiederverwendung desselben Inhalts in mehreren Ansichten gilt dieselbe Auswahl. Nicht betroffen sind bestehende Inhalte, globale Seitenhintergründe, Navigation, Checkout, rechtliche Pflichtseiten und inhaltliche Grafiken. Es gibt keine nachträgliche Massenänderung.

1. Bei der Erstellung eine unveränderliche Inhalts-ID mit Namensraum vergeben. Über `assignWebsiteContentBackground` genau eines der fünf gleichgewichteten Motive aus dem versionierten Pool V1 auswählen: Freiheitsstatue/New York, Golden Gate im Nebel, Tokio zur blauen Stunde, Marina Bay bei Nacht und Dolomiten über dem Wolkenmeer.
2. Die pseudozufällige Auswahl ist an die Inhalts-ID gebunden und wird als `backgroundTemplateId` im Entwurf und im veröffentlichten Datensatz gespeichert. Änderungen, Wiederholungen, weitere Ansichten und Seitenaufrufe lösen keine Neuauswahl aus. Für neue Inhaltstypen diese Bindung beim Erstellen implementieren und testen; manuell gepflegte Inhalte schreiben dieselbe ID bei der Erstanlage ins Inhaltsmodell. Kein Zufall in React, kein Cookie und kein Tracking.
3. Nur registrierte, lokal ausgelieferte und per SHA-256 gebundene Bilddateien verwenden. Die vier neuen Motive sind eigens erzeugte KI-Bilder, keine Dokumentarfotografien. Ihre [dateigebundene Website-Nutzungsfreigabe](../licenses/CAPITAL-AI-ORIGINAL-GRAPHIC-LICENSE-1.0.md#vier-cinematic-hintergründe-für-capital-aionline) erweitert nicht die Rechte des bestehenden New-York-Motivs. Nicht als Produktbeleg, echte Aufnahme oder eigenständig zur Weiterlizenzierung freigegeben darstellen. Eine Änderung am Pool erfordert eine neue Regelversion und darf gespeicherte Zuordnungen nicht umsortieren.
4. Motive sind dekorativ, ohne Alternativtext für Screenreader und ohne Animation. Responsive Ausschnitte, dunkle Überlagerung und ein lesbarer statischer Fallback sind Pflicht. Fehlende oder ungültige Zuordnungen nie durch fremde Bild-URLs ersetzen; vor Freigabe eines **neuen** Inhalts korrigieren. Historische Beiträge ohne Zuordnung behalten ihre Darstellung.
5. Die Zuordnung ersetzt keine Artikel-, Quellen-, Grafik-, Rechte- oder Veröffentlichungsfreigabe. Eigene Meilenstein-Grafiken sind weiterhin Pflicht; interne Inhalts-IDs, GitHub-Referenzen und sonstige interne Nachweise werden nicht mit dem Beitrag ausgegeben.

Die gemeinsame Regel ist in der Meilenstein-Erstellung für den News HUB sowie im bestehenden Homepage-Redaktionsentwurf angebunden. Statisch gepflegte Inhaltstypen folgen Punkt 2 bei der Erstanlage; dieser PR führt weder ein universelles CMS noch eine Rückbefüllung ein.

## Neue Motive · GIE im Enterprise Intelligence Framework

Vor der Erstellung den Hauptkontext aus dem bestehenden [Medienrouting](../branding/universe7-media-routing.json) auswählen. GIE lädt die [Konfiguration](../branding/gie-wallpaper.json) und liefert unter `prompt` eine einheitliche Szenenbeschreibung. Das lokale Werkzeug ruft keinen Bilddienst auf und veröffentlicht nichts.

```sh
node scripts/growth/gie-wallpaper.mjs brief PRODUCT_SALES product
node scripts/growth/gie-wallpaper.mjs check motiv.webp
node --test scripts/growth/gie-wallpaper.test.mjs
```

- **Gestaltung** · Ein Hauptmotiv, echte Materialien und nachvollziehbare Schatten. Ruhige dunkle Textfläche links, klare Konturen rechts. Keine Schrift, Marken, Leistungszahlen oder erfundenen Bildschirmansichten im Bild. Bei fehlender Originalansicht ein neutrales Symbolmotiv ohne Behauptung über das Produkt verwenden.
- **Export** · Statisches, deckendes WebP mit einer einfachen VP8- oder VP8L-Bildspur ohne Metadaten. Das Werkzeug prüft Hülle, Abmessungen, Dateigröße und SHA-256. Die endgültige Datei im Browser vollständig dekodieren. Eine bestandene Strukturprüfung allein ist keine Sichtprüfung.
- **Sichtprobe** · Vorschau mit der echten Überschrift bei 360, 393, 412 und 1366 CSS-Pixeln prüfen. Mindestens 4,5 zu 1 Kontrast an der ungünstigsten Textstelle durch dunkle Auflage sichern. Bildausfall testen. Unplausible Geometrie, falsche Reflexionen oder unbelegte Produktdetails führen zum Verwerfen des Entwurfs.
- **Nachweis im PR** · Herkunfts-App, verantwortlicher Agent, Thema, Konfigurationsversion, Motiv-ID, Dateihash, Dekodierung, Ausschnitte, Kontrast, Bildherkunft und Rechtsumfang dokumentieren. Getrennt nachweisen, welche Produktdetails ein freigegebenes Original belegt. Bei offenen Fragen im Entwurf bleiben.
- **Integration** · Vor Aufnahme eines weiteren WebP die neue Poolversion, exakte Dateibindung, lokales Assetregister und zugehörige Tests gemeinsam prüfen. Alle gespeicherten IDs erhalten. Die Konfiguration begründet keine Rechte an weiteren Dateien.

## Automatisierter Template-Pool ohne Binär-Transport (2026-12-29)

Owner-freigegebene Wallpaper werden als Base64-Textquelle unter `assets-src/editorial-backgrounds/*.webp.b64` mit hash-gepinntem `manifest.json` versioniert. `node scripts/growth/materialize-wallpaper-pool.mjs` läuft vor jedem Build, prüft Allowlist-Pfade, Base64, RIFF/WEBP, Größenlimit und SHA-256 und schreibt atomar nach `public/assets/editorial-backgrounds/`. Bericht wählt nur die Template-ID (Pool V2, V1-Zuordnungen unverändert); das Bild lädt als normale statische Datei mit Browser-Cache. Kein externer Provider, kein Hotlink, kein Runtime-Generieren. Rechte bleiben je Eintrag ausgewiesen (`NOT_PROVEN` ist keine Lizenzfreigabe); Merge/Veröffentlichung nur nach Owner-Freigabe und grünen Gates. Rollback: Eintrag aus Pool V2 und Manifest entfernen.
