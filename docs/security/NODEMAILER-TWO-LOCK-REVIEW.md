# Nodemailer: Versions- und Lizenznachweis über zwei Installationsbereiche

PR #1081 änderte das Root-Lockfile, PR #1083 das Runtime-Lockfile. Der Docker-Quelltest meldete in #1081 einen nicht geprüften Nodemailer-Registry-Pin und einen alten Lucide-Inventareintrag (Job 144901120489). In #1083 meldete er den alten Nodemailer-Runtime-Inventareintrag (Job 144821689156). Der zweite Fehler ist kein Nachweis zur Lizenz von Sharp/libvips. Beide PRs gebündelt unverändert zu mergen würde diese unterschiedlichen Ursachen vermischen.

Der begrenzte Nachfolgekandidat aktualisiert nur Nodemailer auf 10.6.3 in beiden Manifesten und Lockfiles. Laut [Original-Release](https://github.com/nodemailer/nodemailer/releases/tag/v10.6.3) enthält dieses Patchrelease auch die Korrektur der Anhangsisolierung zwischen Nachrichten. Das ist kein Nachweis eines Vorfalls oder einer Betroffenheit der laufenden Capital-AI-Anwendung. Lucide/Recharts beziehungsweise Sharp/libvips bleiben getrennte fachliche Updates; dieses Paket erweitert weder Providerrechte noch einen Veröffentlichungs-Scope.

## Wartungsfolge
1. Auf Basis des aktuellen Main Root und Runtime einzeln lesen. Der Nodemailer-Pin muss in beiden Bereichen dieselbe exakte Version, offizielle Tarball-URL und Integrität haben.
2. npm-Metadaten gegen SHA-512 der Originalbytes prüfen; SHA-256 des Archivs dokumentieren. LICENSE aus Archiv und Upstream-Tag mit der gespeicherten Notice vergleichen. Lizenzänderungen nicht über eine generelle SPDX-Freigabe umgehen.
3. Beide Manifest-/Lock-Paare, die Inventarzeile und den versionsgebundenen Beleg als einen Diff behandeln. Das vorhandene npm Update Capsule meldet Abweichungen vor npm ci. Nach den vorhandenen Installationen prüft es beide installierten Paketmetadaten und LICENSE-Dateien erneut. Der bestehende Docker Security Gate bleibt unverändert.
4. Normale Main-Synchronisierung, Native Checks, unabhängige Prüfung und bestehende Freigaben separat nutzen. Kein deployEligible, keine SMTP-Aktivierung und kein Registry-Publishing aus dieser Paketevidenz.

Rollback: den zusammengehörigen Kandidaten als Einheit zurücknehmen; nicht nur ein Lockfile zurücksetzen.
