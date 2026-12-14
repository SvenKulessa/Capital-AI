# Wann ist ein Release live?

![Sieben farbige Umlaufbahnen neben der Leitfrage des Roadbooks](Titelbild.png)

Der redaktionelle Prototyp der 80-Tage-Roadmap übersetzt einen konkreten Befund in eine Diskussion. PR #1082 ist gemergt und sein CI-Image geprüft. Beim letzten dokumentierten Produktions-Readback wies der Proxy den Verbindungsaufbau zurück. Welchen dieser Zustände würdest du im News Hub als Schlagzeile verwenden?

| Medium | Verwendung |
| --- | --- |
| [Roadbook](Roadmap.pdf) | Acht Seiten mit sechs Versuchen, Abnahmekriterien und klickbaren GitHub-Belegen |
| [Panorama](Panorama.html) | HTML herunterladen und im Browser öffnen. Etappe und Publikationsformat wählen, Titel und Text direkt bearbeiten. Bearbeitungen gelten für die aktuelle Ansicht. |
| [Lifecycle-Film](Lifecycle.mp4) | Stumme 24-Sekunden-Vorschau eines geplanten Ablaufs vom Ticker-Eingang bis zur Redaktion |
| [News Hub](News-Hub.png) · [Meilenstein](Meilenstein.png) · [Katalog](Katalog.png) | Drei Bildvorlagen für die redaktionelle Diskussion |
| [Podcast](Konferenz.md) | Konferenzmanuskript mit fünf fiktiven Fachrollen aus der Fintech-Entwicklung |

Die sieben Farben folgen den [Social Render Tokens](../../../public/branding/asset-pack/meta/social-render-tokens.json). Das Orbitdiagramm ist eine eigenständige redaktionelle Illustration. Die sechs Zeitfenster sind Planung relativ zum Projektstart. Das Diskussionsbeispiel zur Rendite verwendet angenommene Werte.

## Google Cloud Audio

Der vorhandene private EU-Neural2-Adapter unterstützt zwei deutsche Stimmen. Alle fünf Rollen werden mit Namen angesagt. Die Sprecherwechsel lassen sich einzeln gegen den bestehenden Request-Vertrag validieren und für die private Synthese vorbereiten. Aus dem Repository-Stamm:

```bash
request_dir=$(mktemp -d)
node docs/growth/universe7-roadmap/podcast-requests.mjs "$request_dir"
node scripts/media/private-neural2-voiceover.mjs --dry-run --request "$request_dir/01.json"
```

Der lokale Probelauf erzeugte 22 valide Requests. Der Cloud-Preflight meldete `SOCIAL_NEURAL2_PRIVATE_DISABLED`. Die vorhandene [Neural2-Anleitung](../GOOGLE-NEURAL2-PRIVATE-SOCIAL-TTS-20261009.md) beschreibt den privaten Projektzugang, den aktuellen Kontingentnachweis und die Hörprüfung vor einer späteren Verwendung.

**Frage für die Meilenstein-Diskussion:** Soll der News Hub „live“ erst nach einer von außen gelesenen Runtime-SHA anzeigen? Welcher Nachweis müsste hinzukommen, damit eine Entwicklerin, ein Betreiber und eine Redakteurin dieselbe Meldung verantworten können?
