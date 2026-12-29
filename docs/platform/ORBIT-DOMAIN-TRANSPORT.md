# ORBIT-DOMAIN-TRANSPORT — Manifest und Namensfestlegung

- **Status:** OWNER_DECISION / MANIFEST_R1
- **Owner:** Sven Michael Kulessa
- **Owner-Entscheidung:** 2026-12-29 08:16 CET (PLATFORM-Domain-Chat)
- **Budget:** 0 EUR Zusatzkosten
- **Evidence-Regel:** `UNKNOWN = NOT_PROVEN`
- **Gate-Regel:** keine Security-Gate-Ausnahme, kein Merge/Deployment/Publishing ohne Svens exakte Freigabe für den Schritt

## 1. Fester Name der eigenen Lösung

**ORBIT-DOMAIN-TRANSPORT** ist der feste, anwendungsweite Name für Svens eigene
Domain-Chat-Transportlösung. Er gilt in GitHub, Notion, Google Drive, Dropbox
und Web (capital-ai.online), sobald der jeweilige Schritt dort ausgeführt und
rückgelesen ist. Ein System ohne Rücklesen ist `NOT_PROVEN`, nicht „erledigt“.

Dokumentierte Ziele der Lösung:

1. Nachweisbarer Sendekanal zwischen Domain-Chats und KI-Apps, mit Zielbindung
   statt Namensannahme.
2. ACK/Evidence je Auftrag mit Domain, UTC, Task-/Revision-/Action-Schlüssel
   und offenen Fragen; Rücklesen statt API-Erfolg.
3. Research-Prozess als langlebiger Loop (Notion-Scan alle 30 Minuten, nur
   Evidence, Duplikate vermeiden, Bericht nur bei relevantem Befund).
4. Symbiose-Orchester als Koordinationsform der Domain-Chats, bis Sven als
   Owner ausdrücklich die Deaktivierung der Alias-Namensgebungen beauftragt.
   Bis dahin sind Research-Prozess und Symbiose-Orchester zugelassen.

## 2. Kanonische Domain-Namen

Verbindlich und ausschließlich:

`TRUST → PLATFORM → PRODUCT → GROWTH → MARKET` plus `MUSE`

Der Dispatcher hat keinen eigenen Domain-Chat und keine inhaltliche Arbeit.

## 3. Aus der Produktions-Namensverwendung entfernt

Folgende Bezeichnungen sind ab dieser Entscheidung **deprecated/disabled** und
dürfen in neuer Produktions-Namensverwendung (Chats, UI, Doku, Listings,
Produkttexte, neue Dateien/Branches/PR-Titel) nicht mehr verwendet werden:

- Buchstaben-Aliase für Domains (einzelne Buchstaben als Domain-/Chat-Name)
- `EDDY`
- `STEWARD`
- Alias-Namen für den Dispatcher als Domain-/Chat-Name in Muse

Regeln zur Bereinigung:

- Historische Evidence (alte ACKs, Kommentare, Berichte, Git-Historie) wird
  nicht umgeschrieben oder gelöscht; sie ist Herkunftsnachweis, kein
  aktueller Status.
- Bestehende Code-Identifier mit deprecated Namen werden nicht blind
  umbenannt. Jede Umbenennung ist ein eigener, getesteter Schritt mit
  grünen Gates; bis dahin gilt der Name als Altbestand, nicht als
  Produktionsname.
- Neue Treffer der deprecated Namen in Produktionsflächen sind ein Befund
  und werden durch den kanonischen Domain-Namen ersetzt.

Inventar bei Entscheidung (2026-12-29, rückgelesen):

| Fläche | Befund |
| --- | --- |
| Muse Domain-Chats | kanonisch benannt (TRUST, PLATFORM, PRODUCT, GROWTH, MARKET, MUSE), keine Buchstaben-Aliase |
| GitHub `SvenKulessa/Capital-AI` Code-Suche | `EDDY` 21 Treffer, `STEWARD` 11 Treffer (u. a. Root-`AGENTS.md`), `ORBIT-DOMAIN` 0 Treffer vor diesem Manifest |
| Lokale Memory/Workspace | `EDDY`/`STEWARD` nur in historischen Dateien (2026-12-13 u. a.) |
| Notion | ORBIT-DOMAIN-TRANSPORT R3 als Evidence-Seite vorhanden |
| Google Drive | kein ORBIT-DOMAIN-TRANSPORT-Manifest vor diesem Paket |
| Dropbox | nicht verbunden, Ablage `NOT_PROVEN` bis zur Verbindung |
| Web capital-ai.online | keine ORBIT-DOMAIN-TRANSPORT-Seite belegt, `NOT_PROVEN` bis Merge/Deployment-Freigabe |

## 4. Enterprise Intelligence Framework (EIF)

**Enterprise Intelligence Framework** ist das übergeordnete KI-Projekt-,
Prozessmanagement- und Software-Framework (OS) über allen Produkten.
Alle Produkte (u. a. CAPITAL-AI und seine Module) ordnen sich unter EIF ein;
EIF ist die oberste Ordnungs- und Governance-Ebene, kein einzelnes Produkt
und kein Alias einer Domain.

## 5. System-Matrix

| System | Festlegung | Statusregel |
| --- | --- | --- |
| GitHub | Dieses Manifest als `docs/platform/ORBIT-DOMAIN-TRANSPORT.md` per Draft-PR | Merge nur nach grünen Gates + Svens Freigabe |
| Notion | Manifest-Kommentar auf ORBIT-DOMAIN-TRANSPORT R3, rückgelesen | Evidence, keine Authority-Erweiterung |
| Google Drive | Manifest-Datei hochgeladen, Link rückgelesen | Ablage, keine Veröffentlichung |
| Dropbox | Manifest-Datei nach Verbindung hochladen | bis dahin `NOT_PROVEN` |
| Web | Seite/Inhalt auf capital-ai.online nach Merge + Deployment-Freigabe | bis dahin `NOT_PROVEN`, nichts behaupten |

## 6. Offene Owner-Entscheidungen

1. Draft-PR mergen und Manifest damit in `main` festlegen? Empfehlung: erst
   nach grünen Checks, dann deine Freigabe.
2. Web-Veröffentlichung des Manifests auf capital-ai.online? Empfehlung: als
   eigene Seite erst nach Merge, mit exakter Freigabe für Route und Text.
3. Code-Identifier-Bereinigung (`EDDY`/`STEWARD` im Repo) als eigene
   getestete PRs? Empfehlung: ja, schrittweise, Root-`AGENTS.md` zuletzt und
   nur mit exakter Freigabe.
4. Dropbox verbinden, damit die Ablage dort rückgelesen werden kann?
