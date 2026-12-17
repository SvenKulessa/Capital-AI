# Meine fünf Fächer

Dupliziere die Seite und importiere karten.csv als Datenbank „Karten“. Lege die Ansichten „Heute“, „Fächer“ und „Wörterbuch“ an. Blende Deutsch und Erklärung in „Heute“ aus. Öffne eine Karte erst nach deiner Antwort.

| Feld | Notion-Typ | Einstellung |
|---|---|---|
| Begriff | Titel | Englisch |
| Deutsch, Erklärung, Quelle | Text | Kurzbedeutung, Beispiel und Herkunft |
| Deck | Auswahl | z. B. Technik, FinTech |
| Fach | Zahl | 1 bis 5, Vorlage mit Startwert 1 |
| Geübt | Datum | Uhrzeit einschalten, bei neuen Karten leer |
| Fällig | Formel | siehe unten |
| Heute | Formel | siehe unten |

**Fällig**
~~~text
if(empty(prop("Geübt")), now(), dateAdd(prop("Geübt"), pow(2, min(5, max(1, prop("Fach"))) - 1) * 24, "hours"))
~~~

**Heute**
~~~text
empty(prop("Geübt")) or prop("Fällig") <= now()
~~~

„Heute“ nach Heute = wahr filtern und Fällig aufsteigend sortieren. „Fächer“ nach Fach gruppieren. „Wörterbuch“ nach Begriff sortieren. Fällig und richtig → Fach um eins erhöhen, maximal 5, Geübt auf jetzt. Falsch → Fach 1 und Geübt auf jetzt. Vorzeitig richtig → beides unverändert.

Unter /embed die Ziel-URL https://capital-ai.online/vocabulary/bubble/embed einfügen. Die Vorschau enthält Beispielkarten. „Fälligkeit aus der Cloud abrufen“ öffnet den Trainer. Nach Bestätigung übermittelt er ausschließlich die aktuelle Anzahl fälliger Karten an die Vorschau. Die Funktion benötigt ein erlaubtes Popup mit intakter Fensterverbindung. Im eingebetteten Trainer führt „Mit eigenen Karten üben“ zur angemeldeten Cloud im eigenen Fenster. Falls Notion das Einbetten blockiert, als Lesezeichen https://capital-ai.online/vocabulary/bubble verwenden. Die Notion-Tabelle bleibt manuell. Es gibt keinen bidirektionalen Datenbankabgleich. Keine Zugangsdaten in Notion eintragen.
