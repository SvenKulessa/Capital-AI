# News HUB: redaktionelle Meilensteine

Der bestehende Merge-Workflow erstellt nach jeweils **20 relevanten Main-Merges**
einen Entwurf. Die Roadmap-Analyse ist davon getrennt. Der News-Entwurf wird
nicht automatisch gemergt, veröffentlicht oder an Social-Kanäle gesendet.

- Start nach dem bisherigen veröffentlichten News-Meilenstein (Merge vom
  20.12.2026). Unvollständige API-Dateilisten und unerwartete Merge-Ereignisse
  brechen den News-Pfad ab. Der verifizierte Dateidiff ist maßgeblich; Titel,
  selbst gesetzte Labels und Reihenfolge der API-Seiten entscheiden nicht über
  die Zählung.
- Quellcode, Nutzungsoberfläche, Runtime, Migrationen oder relevante
  Build-/Betriebslogik zählen. Reine Dependency-Pins, Begleitdateien eines
  Dependency-Updates, Tests/Dokumentation allein und generierter
  Meilenstein-Output zählen nicht. Gemischte Änderungen mit eigenständiger
  Produkt-/Betriebslogik zählen einmal. Die Zuordnung ist bewusst konservativ.
- Jede Ausgabe nimmt die ersten 20 qualifizierten Merges nach dem letzten
  übernommenen Checkpoint. Der Checkpoint wandert erst mit dem News-PR auf
  Main; derselbe Entwurf wird vorher nicht dupliziert.
- Dependency-Nennungen sind vom Zähler getrennt. Eine redaktionelle Prüfung
  dokumentiert in `news-milestone-dependency-review.json` die PR-Nummer,
  den exakten Merge-SHA, `publicInterest` (material/low),
  `securityRelevance` (verified/not-proven) und den Beleg `publicEvidence`
  (öffentliche Hersteller-/Advisory-Quelle). Nur eine SHA-gebundene
  Freigabe mit materiellem öffentlichen Interesse und nachgewiesener
  Sicherheitsrelevanz erzeugt einen öffentlichen Hinweis. Ohne Eintrag keine
  Nennung. Die Webseite erhält nur einen geprüften Standardtext, nicht
  Prüfwerte, URLs, interne Daten oder PR-Nummern.
- GIE liefert den redaktionellen Entwurf aus erlaubten Themen; der vorhandene
  lokale Renderer erzeugt die VIE-Grafik, und SPE prüft/paketiert einen
  Entwurf ohne Publikationsrecht. Das Website-Template wird deterministisch
  aus den bereits zugelassenen fünf Hintergründen ausgewählt. Keine neuen
  Provider oder kostenpflichtigen Worker.
