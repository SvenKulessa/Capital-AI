# CAPITAL-AI – Milestone-Draft-Konsolidierung (2026-12-01)

Status: **DRAFT_ONLY / NICHT VERÖFFENTLICHT**. Fortsetzung der bestehenden [Archivierungsmethode](MILESTONE-DRAFT-ARCHIVE-20261119.md), kein neuer Gate und keine Autorisierung zur Veröffentlichung. Owner-Scope A/B/E: #1035 weiterführen, #1022/#1015/#989/#984 nach erfolgreicher Konsolidierungsprüfung archivieren; #1055 bleibt eigenständiger, nicht zur Schließung freigegebener Draft.

## Konsolidierungsbasis

- Aktueller geprüfter Main: `e6f5543badec1923a54cc09ff337326abe7f9013` (#1054).
- Bestehender Generator `scripts/merge-milestone.mjs` (Blob `905d8a6679a104ee80d2153c8a61b61688786460`) und Planner `scripts/merge-milestone-pr-plan.mjs` (Blob `3a8dcbe9124d14212964319ca80fa3839d7213ce`) unverändert.
- Neuester bereits durch den bestehenden Milestone-Pfad erzeugter Roadmap-Draft [#1055](https://github.com/SvenKulessa/Capital-AI/pull/1055): Head `667dd41ea50c6478e1004a2ffceb27f54deea534`, Quell-Main `3cdf561ba5bfa6ef4ec2e09f769224d4be5355f8`, Quell-PR #1036, mergeCount 830. Unveränderten Blob `21a5b7e309056f596bd75b171869d7dc5139898b` als kanonischen Roadmap-Kandidaten übernehmen. Keine Umdeutung des historischen sourceSha. News bleibt der jüngste 20-PR-Meilenstein #1033 (820).
- Alle sechs geprüften Draft-Snapshots und Main: 113 eindeutige Paketidentitäten, identische vollständige Paketdatensätze; OFFEN 45, GEHALTEN 6, NOT_PROVEN 25, VERIFIED 12, UNGEKLÄRT 25. SOURCE_AND_DOCUMENT_PRESENCE_ONLY; noAutomaticCompletionPromotion=true. Sechs Generator-Quelldateien und 339 lokale Evidence-Pfadreferenzen zwischen #1035-Quell-Main und aktuellem Main ohne Drift der Quelldatei-Blobs bzw. Pfadexistenz; #1055 hat identische sourceDigests. Keine neue Runtime- oder Lizenzfreigabe.

## Historische unveränderte Quellen

| Draft | Head | Historischer sourceSha | Roadmap-Blob | News-Blob |
| --- | --- | --- | --- | --- |
| [#984](https://github.com/SvenKulessa/Capital-AI/pull/984) | `2c7f91402b341069a6199836fd4ce51264680d24` | `69066ade5edda20bd64ba2448fa50cdd43aa236c` | `e8a0647fecac979eb4e095e821d0681554dd31f1` | [`9c92ee8f8e0c75af088ec0fad3475ac1492f6ad1`](https://github.com/SvenKulessa/Capital-AI/blob/2c7f91402b341069a6199836fd4ce51264680d24/src/data/controlCenterNews.json) |
| [#989](https://github.com/SvenKulessa/Capital-AI/pull/989) | `542ce03b79dd31dc0aeb2508b152d2c10fa0b5da` | `67463c77f095a6607f1f2114e05db4f4d107ed50` | `6434b222593466bd3b9a3e08e9faec32ce1951a9` | — |
| [#1015](https://github.com/SvenKulessa/Capital-AI/pull/1015) | `fa2a3133b50ff0f6e7900c7cc710b718ed272db1` | `1953da378e361a1ca1b2148de821a6975f5f0929` | `59b2c41ceb90640fc525c7c8fa750af715139e63` | [`715f9305678f4c00af8e9228e211ca625e5d1809`](https://github.com/SvenKulessa/Capital-AI/blob/fa2a3133b50ff0f6e7900c7cc710b718ed272db1/src/data/controlCenterNews.json) |
| [#1022](https://github.com/SvenKulessa/Capital-AI/pull/1022) | `3c933fe676bde4e0f168b316a393f5cf1a0e0689` | `ed67c384281f1e30f8d0e30b6a2faf37819d28e3` | `dbf3c65198a7937890e7ec27ab82965a45d410ba` | — |
| [#1035](https://github.com/SvenKulessa/Capital-AI/pull/1035) | `b68a5390c9ed202122f9775e6ae016cfe6395ce0` | `c983229673ee6d02a00adbeaaddd978febf8be78` | `e0ead9637107357868a998b53fd489930c04d2f1` | `ccc0cde3213164cc2c9f4c81494db1a936ca0d66` |

Alle historisch geänderten Roadmap-Dokumente und News-Markdown-Entwürfe bleiben im ursprünglichen Pfad byteidentisch erhalten, einschließlich #973 und #955 aus #984. Die alten kanonischen JSON-Snapshots bleiben zusätzlich über die unveränderten PR-Commit-Links erreichbar. Historische News nicht in laufende Veröffentlichungen überführen. `DRAFT_NOT_PUBLISHED`, alle Freigabe- und Statusgrenzen bleiben erhalten.

## Abnahme und Rollback

Konsolidierung erst nach SHA-Readback und bestehenden anwendbaren CI-/Security-/Governance-Prüfungen als abschließend abgenommen melden. Die historischen PRs erst danach ohne Merge schließen; keine Branchlöschung oder Force-Push. #1055 wegen tatsächlicher Überschneidung der kanonischen Roadmap separat koordinieren; kein automatischer Merge oder Schließen. Rollback durch normalen Revert des Konsolidierungscommits, keine Datenbankmigration.
