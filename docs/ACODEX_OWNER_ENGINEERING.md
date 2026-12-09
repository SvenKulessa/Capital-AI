# AcodeX: getrennter Owner-Engineering-Starter

Der Starter `scripts/growth-agent/acodex_owner_worker.py` ersetzt die Abhängigkeit
von Agent007 durch eine ausdrücklich gestartete Owner-Engineering-Sitzung. Er
verwendet den bestehenden `run_reviewed_pr.py`-Einstieg, LangGraph und den
Checkpoint-Speicher `/var/lib/capital-ai-agent`. Er registriert keinen Dienst und
keinen Scheduler. Agent007 bleibt ausgeschlossen. Linux-UID 0 und die logische
Spielidentität Agent007 sind unterschiedliche Dinge; es wird kein Benutzerkonto
angelegt oder dessen Rechte geändert.

## Lokaler Start in AcodeX

In einem separaten, sauberen Checkout des geprüften PR1099-Commits arbeiten;
bestehende Änderungen nicht überschreiben. Eine bereits eingerichtete Python-
venv verwenden. Keine Paketinstallation durch diesen Starter. `EXPECTED_SHA`
steht für den vollständig geprüften Commit, nicht für einen beweglichen Branch:

```sh
python -B scripts/growth-agent/acodex_owner_worker.py --expected-head "$EXPECTED_SHA" --prepare
```

Das erstellt ausschließlich fehlende private Verzeichnisse mit Modus 0700.
Vorhandene Locks, Checkpoints, Berechtigungen und Freigaben bleiben erhalten.
Unsichere oder fremde Verzeichnisse und Symlinks werden zurückgewiesen. Bei
fehlenden tatsächlichen Dateisystemrechten: BLOCKED, kein sudo oder chmod.
`LOCAL_PERMISSIONS_VERIFIED` belegt lokale Rechte, keinen laufenden Dienst.

Ein lesender Einzelzyklus über den vorhandenen Runner kann anschließend mit
einem geeigneten offenen, nicht als Draft markierten PR gestartet werden:

```sh
python -B scripts/growth-agent/acodex_owner_worker.py --expected-head "$EXPECTED_SHA" --run-readonly PR_NUMMER
```

Die bestehende gespeicherte `gh`-Sitzung für `SvenKulessa` muss verfügbar sein.
Der Starter wählt dieses Konto ausdrücklich mit `--user` und, wenn vorhanden,
`--no-refresh`. Stabile GH-CLI-Versionen 2.40.x bis 2.102.x ohne dieses Flag
werden anhand der Hilfe und Versionsausgabe erkannt: Diese Versionen haben
noch keinen automatischen Token-Refresh. Moderne Versionen ohne das Flag,
unbekannte und Vorab-Builds werden vor dem Token-Lesen zurückgewiesen. Ein
fehlgeschlagener Token-Aufruf wird nicht mit weniger Schutzoptionen wiederholt.
Der Starter
prüft tatsächliches Konto, Repository-ID und Leserecht und gibt den Token
ausschließlich im Prozess-Environment an den vorhandenen Runner weiter.
Geerbte Provider-Tokens, Konfigurationsüberschreibungen und Spiel-Credentials
werden nicht übernommen. Es erfolgt kein Login, Token-Refresh, Merge oder
Provider-Schreibaufruf. Checkpoints dieses lesenden Laufs werden lokal im
bestehenden Speicher persistiert. Der Prozess endet nach dem Einzelzyklus.

PR1099 bleibt Draft und ist deshalb selbst kein geeigneter erfolgreicher
End-to-End-Test für diesen CLI-Zyklus. Seine Host-Bindung und mutierende
Executor-Anbindung werden durch diesen Starter nicht automatisch freigeschaltet.
Ein neuer Workername beweist keine ausgeschlossene parallele Runtime und keine
Einbindung sämtlicher externer Writer. Host-Readiness und laufende AcodeX-
Ausführung bleiben bis zum echten lokalen Readback NOT_PROVEN.

Rollback: den Einzelprozess beenden; Quelländerungen über Git zurücknehmen.
Vorhandene State-Dateien oder Locks nicht löschen.
