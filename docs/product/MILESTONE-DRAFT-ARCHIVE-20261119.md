# CAPITAL-AI – historische Milestone-Entwürfe (Stand 2026-11-19)

Status: **ARCHIVIERTE PR-ENTWÜRFE / NICHT VERÖFFENTLICHT**. Dieses Verzeichnis ist ein schlanker Quellenindex, kein neuer Gate, kein Production-Readback und keine Autorisierung zur Veröffentlichung.

## Konsolidierungsentscheidung

Der aktuelle Hauptbranch `bd1106b0582f8518a0d730d5db3d01e76c4f11ea` enthält die Quell-PRs #761, #772, #791 und #800 bereits. Die nachgelagerten Entwürfe sind abweichende **zeitpunktbezogene** News-/Roadmap-Snapshots. Ihre jeweils generierte `src/data/roadmapMergeReconciliation.json` darf nicht ungeprüft über die neuere Momentaufnahme geschrieben werden. Das neueste Paket wird in PR #801 weitergeführt; frühere Snapshots bleiben über die jeweiligen PR-Dateidiffs erhalten und werden nicht als aktuelle Live-Evidence ausgegeben.

| Historischer Entwurf | Quell-PR (bereits gemergt) | Gesicherte Einordnung | Datei-Evidence |
| --- | --- | --- | --- |
| [#765](https://github.com/SvenKulessa/Capital-AI/pull/765) | [#761](https://github.com/SvenKulessa/Capital-AI/pull/761) | Roadmap-Snapshot bis 761, `mergeCount=610`; keine Runtime-Verifikation | [PR-Diff](https://github.com/SvenKulessa/Capital-AI/pull/765/files) |
| [#781](https://github.com/SvenKulessa/Capital-AI/pull/781) | [#772](https://github.com/SvenKulessa/Capital-AI/pull/772) | Historischer News- und Roadmap-Entwurf bis 772, `mergeCount=620`; nicht veröffentlicht | [PR-Diff](https://github.com/SvenKulessa/Capital-AI/pull/781/files) |
| [#792](https://github.com/SvenKulessa/Capital-AI/pull/792) | [#791](https://github.com/SvenKulessa/Capital-AI/pull/791) | Roadmap-Snapshot bis 791, `mergeCount=630`; keine Runtime-Verifikation | [PR-Diff](https://github.com/SvenKulessa/Capital-AI/pull/792/files) |
| [#801](https://github.com/SvenKulessa/Capital-AI/pull/801) | [#800](https://github.com/SvenKulessa/Capital-AI/pull/800) | Neuer News-/Roadmap-Entwurf bis 800, `mergeCount=640`; **DRAFT_NOT_PUBLISHED** | [PR-Diff](https://github.com/SvenKulessa/Capital-AI/pull/801/files) |

Diese historische Aufstellung bedeutet **nicht**, dass die Entwurfsartikel aus #765/#781/#792 im laufenden News-Archiv veröffentlicht oder technisch migriert wurden. Für die spätere redaktionelle Nutzung einzelner Texte sind Provenance, Quellen- und Medienrechte sowie die geltende Freigabe separat zu prüfen. Bis dahin gilt **NOT_PROVEN**.

## Sicherheits- und Merge-Grenzen

- Die Übernahme des neuesten Pakets #801 setzt normale aktuelle CI-, Security-, Domain-Governance- und Mergeprüfungen voraus.
- Kein Verändern produktiver Datenbanken, OAuth-Berechtigungen oder Secrets; keine Veröffentlichung durch diesen Index.
- Historische PR-/CI-Evidence nicht als Nachweis aktueller Runtime-Wirkung behandeln.

## Nachtrag 2026-12-01 – Milestone-Entwürfe #984 bis #1035

**Status: DRAFT-ARCHIVKANDIDAT / NICHT VERÖFFENTLICHT.** Abgleichs-Main: `54abe6cb4305874ffbf6fa2659917f3e15913d7c`. Dieser Nachtrag ist ein Quellenindex, keine Änderung der aktuellen Roadmap, kein Status-Promotion- oder Freigabebeleg.

| Entwurf | Quell-Meilenstein | Historischer sourceSha | Einordnung |
| --- | --- | --- | --- |
| [#984](https://github.com/SvenKulessa/Capital-AI/pull/984) | #983 | `69066ade5edda20bd64ba2448fa50cdd43aa236c` | historischer kombinierter Entwurf |
| [#989](https://github.com/SvenKulessa/Capital-AI/pull/989) | #986 | `67463c77f095a6607f1f2114e05db4f4d107ed50` | historischer Roadmap-Entwurf |
| [#1015](https://github.com/SvenKulessa/Capital-AI/pull/1015) | #992 | `1953da378e361a1ca1b2148de821a6975f5f0929` | historischer kombinierter Entwurf |
| [#1022](https://github.com/SvenKulessa/Capital-AI/pull/1022) | #988 | `ed67c384281f1e30f8d0e30b6a2faf37819d28e3` | historischer Roadmap-Entwurf |
| [#1035](https://github.com/SvenKulessa/Capital-AI/pull/1035) | #1033 | `c983229673ee6d02a00adbeaaddd978febf8be78` | jüngster geprüfter Entwurf; weiterhin DRAFT |

SHA-gebundener JSON-Abgleich der zentralen Roadmap: Alle fünf Entwürfe enthalten dieselben 113 eindeutigen Paket-IDs mit inhaltlich identischen `packages`-Arrays und identischen `sourceDigests`-Arrays. Das Paket-Array auf dem Abgleichs-Main ist ebenfalls identisch; seine historischen Source-Digests sind nicht identisch. Historische Meilenstein-Metadaten dürfen deshalb nicht zusammengezählt oder als aktuelle Verifikation ausgegeben werden.

Die drei kombinierten Entwürfe enthalten jeweils 20 unterschiedliche PR-Referenzen in ihren News-Artikeln (untereinander keine Überlappung). Ihre Artikel bleiben als getrennte historische Quellen erhalten. Keine Artikel löschen, zusammenführen oder veröffentlichen. Keine PRs durch diesen Nachtrag automatisch schließen.

Der Quellstand von #1035 liegt acht Commits hinter dem Abgleichs-Main. Den bestehenden Generator `scripts/merge-milestone.mjs` für die nächste zulässige, aktuelle Meilenstein-Ermittlung wiederverwenden; weder Merge-Zähler noch aktuelle Evidence manuell erfinden. Die zentralen generierten Dateien `src/data/roadmapMergeReconciliation.json` und `src/data/controlCenterNews.json` bleiben durch diesen Nachtrag unverändert. Bestehende HOLDs und der ursprüngliche Quellenbezug aller Entwürfe bleiben erhalten.
