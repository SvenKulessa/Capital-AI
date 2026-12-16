# Single-Owner: Rückbauinventar der bisherigen Orchester-Architektur

Stand: 2026-12-15. Nicht autorisierende Evidence zu AGENTS.md / PR1302.
Baseline Main: `e8bfb1c0c11ae03b9f5abf6284a1bb65d45c311e`. Vollständige Git-Tree-Abfrage, gezielte Quelltextprüfung; keine vollständige Runtime-Abhängigkeitsanalyse.

Owner-Angabe: ein ChatGPT-Plus-Konto, keine separaten Entwicklungsmandanten. Keine Tenant-Administration für interne Chats. Authentifizierung, tatsächliche Providerrechte, PR-Schutz, Kunden-/Produktisolation und Default Deny bleiben erforderlich.

## Inventar

| Pfad | Beobachtung / Rückbauentscheidung |
|---|---|
| `shared/cai-act-events.mjs` (3029f958) | Enthält optionale Enrollment-, Events-, Binding- und Statuspfade. Exklusive Altpfade zur Entfernung prüfen; gemeinsame Auth-/Discovery-Funktion nicht ungeprüft entfernen. |
| `server/index.mjs` (70edd6b0) | Komponiert Events-Endpoint und OAuth-Admission, registriert /api/cai-act/mcp. Selektiven Rückbau der Altpfade planen; andere Serverrouten schützen. |
| `server/cai-act-oauth-admission.mjs` (dccd76fd) | OAuth-Authentifizierung getrennt von Autorisierung; keine pauschale Entfernung. Tatsächliche Verbraucher und exklusiven Binding-Reader prüfen. |
| `shared/cai-act-role-binding.mjs`, `server/cai-act-role-binding.test.mjs` | Alte Ed25519-Role-Binding-Architektur; isolierte Evidence erhalten, produktive Registrierung nicht zulassen. |
| `packages/benchmark-core/cai-act-private-host-adapter.mjs`, `cai-act-receipt-intelligence.mjs` im selben Verzeichnis | Inaktive Kandidaten / Originalvalidatoren; nicht pauschal löschen. PR1300 unverändert erhalten. |
| `packages/benchmark-core/orchester-{host-recovery,receiver-preflight,role-recovery,role-recovery-cli,role-recovery-storage}.mjs` | Alte Recovery-/Registry-Kandidaten; tatsächliche produktive Verbraucher vor Entfernung nachweisen. |
| `packages/orchester-site/worker/index.js` (a02c9795), Dashboard/Tests im gleichen Paket | Stateless Companion, kein Zustellbroker; manuelle/advisory Nutzung prüfen, veraltete Transportdarstellung korrigieren, nicht automatisch löschen. |
| `supabase/migrations/20261213211500_cai_act_oauth_connection.sql` (8e2a992c) | OAuth-Binding-Reader und Access-Token-Hook; historische Migration erhalten. Aktive Hook-/Client-Verbraucher und Recovery vor einer gesonderten Rückbaumigration prüfen. |
| `shared/cai-act-public.mjs` (a25223da), Public-Plugin-Manifeste | Öffentliche Planungsfunktion ohne Tenant-Zugriff oder Transport; schützen. |
| `docs/platform/CAI-ACT-OAUTH-CONNECTION.md`, `CAI-ACT-ROLE-BINDING.md`, `ORCHESTER-ROLE-RECOVERY.md` | Historische Aktivierungsanleitungen nicht mehr als Ausführungsauftrag verwenden; Root-Regel maßgeblich. |
| `contracts/growth/CAI_ACT_COMMERCIAL_TRANSPORT@1.json`, Starterkit-/Commercial-Transport-Dokumente | Fachhistorie; keine produktive Freigabe. Kundenbedarf und Produktgrenzen getrennt prüfen. |
| `render.yaml` | Keine CAI_ACT-/ORCHESTER-Flag-Zeilen im geprüften Stand. Keine Aussage über alle Provider-Konfigurationen ableiten. |

## Runtime-Evidence und Grenzen

Vorheriger authentifizierter MCP-Readback: authorityGranted=false, transportAllowed=false, CAI_ACT_ENABLED=false, OAuth binding=false; Bootstrap/Admission/MCP2 Discovery/Conversation Probe aktiv. Runtime-SHA 796963bf1c35a6c9cc45a7cab629b0ee9dfc9805 (gemeldet und zuvor mit Render korreliert). Kein Live-Nachweis der physischen Entfernung. Keine Rohdaten, Secrets oder personenbezogene Chat-Inhalte erheben.

## Abfolge

1. Tatsächliche Import-/Call-Sites, produktive Tool-Registrierung, exklusiven Speicher und Provider-Abhängigkeiten prüfen.
2. Exklusive Altpfade im autorisierten PR entfernen, Negativtests gegen Alt-Flags, Enrollment und Dispatch. Bestehende Authentifizierung/Produktgrenzen erhalten.
3. Bestehende CI und autorisierten Main-/Deployment-Pfad nutzen; Runtime-Katalog und Ablehnung erneut nachweisen.
4. Exklusive Betriebsressourcen erst nach bestätigter Nutzungstrennung, Recovery und tatsächlicher Löschautorisierung entfernen. Keine automatische Reaktivierung durch Rollback.
5. Zukünftiges Orchester ausschließlich neue Planung bei explizitem Owner-Auftrag. Keine neue Implementierung oder Migration in diesem Inventar-PR.

Status: POLICY_AND_SOURCE_INVENTORY_CANDIDATE. Vollständige produktive Entfernung NOT_PROVEN. Zusatzbudget 0 EUR.
