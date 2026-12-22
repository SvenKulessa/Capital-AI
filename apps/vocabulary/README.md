# Vocabulary · Release-Kandidat 1.0

Persönliche EN→DE-Lernkarten für Menschen, die beim Lesen Fachbegriffe nachschlagen. Lokaler Einstieg ohne Konto. **Pro für einmalig 1,99 €** ist ein separates, noch nicht veröffentlichtes Angebot. Die Preisliste des Learning Portal, dessen Spiel, Badges, verdiente Karten, Quant-Inhalte und Stripe-Rechte bleiben getrennt. Es werden keine Bestandskarten migriert. Der gemeinsame Kern stammt aus dem vorhandenen Spiel.

## Was gehört wohin?

| Bereich | Repository-Pfad | Vertrag |
|---|---|---|
| EIF | shared/vocabulary-companion/core.mjs | 1, 2, 4, 8, 16 Tage ab letzter Wertung, in UTC-Millisekunden. Neue persönliche Karte sofort fällig. Richtig im fälligen Fach steigt auf, Fehler zurück in Fach 1, vorzeitig richtig hält den Termin. |
| Web | shared/vocabulary-companion/trainer.mjs | Custom Element cai-trainer, Shadow DOM, optional minimierbar. Gerätelokale Karten getrennt von Cloud-Karten. |
| Server | server/index.mjs und shared/vocabulary-companion/gateway.mjs | Bestehendes createApp, Standard aus. Kein eigenes Hosting, kein zusätzlicher Prozess. |
| Daten | supabase/migration-candidates/20261211211000_vocabulary_companion.sql | Auth, service_role-RPC, RLS ohne Client-Policies, Vault, private persönliche Karten, atomare Revisionen. |
| Kauf | supabase/functions/vocabulary-license/ | Verifizierer für genau einen Seller und ein Produkt. Kein öffentlicher Webhook als Nachweis. |
| Browser | apps/vocabulary/extension/ | Gemeinsames MV3-Manifest. Generator passt Background und Gecko-Metadaten an. Popup, aktiver Tab und geschlossene Shadow Root. |
| Android | apps/vocabulary/android/ | Compose, lokale App-Daten, Kotlin-Parität, Direct nutzt dieselbe serverseitige Review-Funktion. |
| GPT, Notion | apps/vocabulary/gpt/ und notion/ | Privater Bearer-Schlüssel für zwei Aktionen. CSV, Formeln und eingeschränkte Notion-Vorschau. |
| Phase 2 | shared/vocabulary-companion/interpreter.mjs | Exakter System-Prompt, JSON-Schema und unabhängige Antwortprüfung. |
| GIE und VIE | apps/vocabulary/launch/, package.py, android/fastlane/ | Gemeinsame strukturierte Texte, Changelog, Funnel und Social-Copy. Neuer Vektor aus zwei Karten, kein proprietäres Badge. |

## Phase 1 · Vom Freeze zum Listing

| Schritt | Abnahme und Stoppbedingung |
|---|---|
| 1 · EIF – Freeze | Vollständigen Commit festhalten. Tests unten ausführen. Docker Security Gate und Domain Governance am PR-Head prüfen. Freigabe und Merge durch D. |
| 2 · EIF – Rechte | Freie Lizenz für Android-Quellen, Symbol und Metadaten durch Rechteinhaber festlegen. Vollständigen Abhängigkeitsbaum samt Lizenzen und Build-Werkzeugen prüfen. F-Droid-Rezept bleibt bis dahin deaktiviert. Keine proprietären Badges importieren. |
| 3 · EIF – Daten | Isolierte Supabase-Umgebung mit Vault, bestätigten Testkonten, Restore-Test und Freigabe. Kandidat prüfen, erst dann anwenden. Anon, fremde UID, abgelaufene Schlüssel, konkurrierende Reviews, Kontolöschung und verschlüsselte Secrets verifizieren. |
| 4 · EIF – Verkauf | Dediziertes Einmalkauf-Produkt, Preis 1,99 EUR, Menge 1, Lizenzschlüssel aktiv, keine Test-, Gratis-, Bundle-, Abo- oder Rabattvarianten. Endpreis, Steuern, Support, Datenschutz, Widerruf, Erstattungen und Anbietergebühren prüfen. Testbelege, Refund und Chargeback in isolierter Prüfung durchspielen. |
| 5 · VIE – Clients | Signierte Direct-APK und getrennte FOSS-Ausgabe auf Android 8/10/14/15 testen. Overlay erlauben, verweigern und entziehen. Auswahl, Teilen, Dienst-Stopp, Rotation und Kontowechsel prüfen. Chrome und Firefox installiert testen, insbesondere Dateneinwilligung, CSP, eingeschränkte Tabs und API-Zugriff. |
| 6 · GIE – Inhalte | Copy und Store-Metadaten aus einem Stand generieren. Nur tatsächlich freigeschaltete Clients bewerben. Notion-Seite duplizieren, Formeln und Embed testen. Privaten GPT mit Testkonto importieren und Widerruf testen. Keine gemeinsamen API-Keys. |
| 7 · Release | Nach Freigabe nur aus main via bestehendem Render-Pfad. Build-SHA und Header zurücklesen. Webtrainer prüfen, dann separat freigegebene Listings und signierte Downloads veröffentlichen. Käuferpfad bis zum zweiten Gerät und Rückerstattung prüfen. Erst dann Social-Copy nutzen. |
| 8 · Betrieb | Fehlerraten und Limits nur über bestehende freigegebene Auswertung prüfen. Keine neue Telemetrie. Support benötigt Kaufreferenz, niemals Lizenz oder Provider-Key. |

**Verkaufsgrenze.** Der Kauf erteilt ein persönliches Nutzungsrecht für den Cloud-Dienst. Lizenztext und Leistungsdauer vor Veröffentlichung verbindlich festlegen. Die FOSS-Ausgabe ist unabhängig davon lokal nutzbar. Gumroad-Gebühren und eventuelle Zahlungsgebühren verringern den Erlös bei 1,99 € erheblich. Netto pro Kauf aus dem realen Abrechnungsbeleg nach allen Gebühren, Steuern, Rückerstattungen und Betriebskosten bestimmen. Keine Kalkulation mit angenommenen Wechselkursen. Chrome nur mit vorhandenem Entwicklerkonto, sonst keine Registrierung im Nullbudget. Supabase- und Render-Kontingente vor Aktivierung prüfen.

**Messplan bei späterem Opt-in.** Für eine freigegebene Wochenkohorte zählen jeweils eindeutige Nutzer mit erster Karte je Trainerstart, fälliger Wiederholung in sieben Tagen je erster Karte und bestätigtem Kauf je Checkout. Aktivierungen je bestätigter Sale-ID und Erstattungen je Sale-ID nach 30 Tagen getrennt ausrechnen. Nur Quellsysteme mit Zustimmung verbinden. Keine Texte, Mails oder Schlüssel im CRM. Aktuell keine Messwerte.

## Smartphone und CI

Aus dem Repository-Root. Der mobile Maintainer kann die Befehle in einem vorhandenen Linux-CI- oder Acode-X-Terminal ausführen. Android-Hostwerkzeuge müssen zur CPU passen. Ein ARM-Telefon kann den Linux-x86-Build fernsteuern. Den versions- und SHA256-gebundenen Gradle-Wrapper (8.11.1), JDK 17 (oder 21 lokal), API 35, Build Tools 35.0.0 und apkanalyzer im PATH verwenden. Kein neuer CI-Runner erforderlich.

Für Kotlin-CodeQL ist ein echter Android-Build Voraussetzung. Der isolierte Workflow `.github/workflows/android-vocabulary-build.yml` führt diesen Build auf einem GitHub-hosted Runner mit JDK 17 und SDK 35 aus; er veröffentlicht keine APK und ändert keine CodeQL-Konfiguration oder Required Checks. Der Wrapper und die Distribution entsprechen den [offiziellen Prüfsummen](https://gradle.org/release-checksums/); der Wrapper stammt aus dem [Gradle-Release v8.11.1](https://github.com/gradle/gradle/tree/v8.11.1), Apache-2.0.

Ein erfolgreicher Android-Build ist noch kein bestätigter CodeQL-Scan. Vor der anschließenden Default-Setup-Neukonfiguration beziehungsweise koordinierten Advanced-Setup-Migration die bestehende GitHub-Konfiguration prüfen und die vier bisherigen Sprachen erhalten. Die vollständige Abnahme erfordert echte Kotlin-Scanergebnisse, ohne Lücke oder Umgehung des aktiven Rulesets. Siehe [CodeQL Kotlin Build-Erfordernis](https://docs.github.com/en/code-security/reference/code-scanning/troubleshoot-analysis-errors/kotlin-detected-in-no-build).

~~~sh
sh apps/vocabulary/tests/verify.sh
python3 apps/vocabulary/package.py
web-ext lint --source-dir apps/vocabulary/build/firefox
node apps/vocabulary/tests/browser.cjs
node apps/vocabulary/tests/database.mjs
sh apps/vocabulary/android/release.sh
~~~

Node 24+, Python 3, Inkscape, zlib, sha256sum. Für den Browsertest die vorhandenen Runtime-Dependencies aus deploy/runtime mit npm ci installieren und Playwright mit Chromium bereitstellen. Optional CHROMIUM auf eine ausführbare Datei setzen. WEB_FIXTURE=1 prüft die Popup-Oberfläche und injizierte Bubble in einer isolierten Seite mit Storage-Testadapter. Ohne diese Variable wird eine echte entpackte Chromium-Erweiterung erwartet. Der Datenbanktest nutzt ausschließlich eine flüchtige PostgreSQL-Instanz mit nachgebildeten Vault-Funktionen. Zusätzliche Testtools in einem separaten Wegwerfverzeichnis installieren, kein Eintrag in der produktiven Abhängigkeitsliste.

~~~sh
npm install --prefix apps/vocabulary/tests --ignore-scripts --no-save --no-package-lock @electric-sql/pglite@0.3.14 @apidevtools/swagger-parser@12.1.0 playwright@1.62.1 web-ext@10.10.0
export PATH="$PWD/apps/vocabulary/tests/node_modules/.bin:$PATH"
node -e "require('./apps/vocabulary/tests/node_modules/@apidevtools/swagger-parser').validate('apps/vocabulary/gpt/openapi.yaml').then(api=>console.log(api.info.title))"
node apps/vocabulary/tests/parity.mjs > apps/vocabulary/build/Parity.kt
kotlinc apps/vocabulary/android/app/src/main/java/online/capitalai/vocabulary/Leitner.kt apps/vocabulary/build/Parity.kt -include-runtime -d apps/vocabulary/build/parity.jar
java -jar apps/vocabulary/build/parity.jar
~~~

Ausgaben unter apps/vocabulary/build einschließlich chrome.zip, firefox.zip, PNG-Icons, Copy und nach Browserlauf Screenshots. ZIP-Einträge haben feste Reihenfolge und Zeitstempel. Für Reproduzierbarkeit gleiche Toolversionen verwenden. APK auf zwei sauberen Systemen aus demselben Commit bauen, Hashes vergleichen und Abweichungen vor Auslieferung erklären. Der vorhandene Gradle-Lock erfasst die FOSS-Release-Laufzeit. Vor Freeze beide Varianten vollständig sperren und Artefakt-Prüfsummen kontrollieren.

Nur auf dem autorisierten Signierhost und mit bereits vorhandenem Keystore außerhalb des Repositorys. Passwörter interaktiv, keine Kommandozeilenwerte. Die eigene Distribution verwendet ausschließlich die Direct-Variante. F-Droid baut selbst aus geprüftem Quellstand.

~~~sh
cd apps/vocabulary/android
apk=app/build/outputs/apk/direct/release/app-direct-release-unsigned.apk
zipalign -c -P 16 4 "$apk"
apksigner sign --ks "$VOCABULARY_KEYSTORE" --out ../build/Vocabulary-1.0.0.apk "$apk"
apksigner verify --verbose --print-certs ../build/Vocabulary-1.0.0.apk
sha256sum ../build/Vocabulary-1.0.0.apk
~~~

## Konto, Berechtigungen und Supabase

1. Im Web-Trainer https://capital-ai.online/vocabulary/bubble mit derselben bestätigten E-Mail wie beim Kauf anmelden. Die Cookie-API nutzt die vorhandene Supabase- und MFA-Prüfung sowie Same-Origin. Alle Ziele hier sind geplante Routen bis zur Freigabe.
2. POST /api/vocabulary/v1/activate übergibt die Lizenz privat im Body. Render prüft die Sitzung und ruft die Edge Function mit einem dedizierten zufälligen Dienstschlüssel von mindestens 40 Zeichen auf. Der Verifizierer ruft die Gumroad License API mit increment_uses_count=false auf. Produkt-ID und Händler-ID sind fest. Die bestätigte Adresse muss übereinstimmen. Der positive Betrag ist eine Plausibilitätsprüfung. Die 1,99 € werden über den dedizierten Store-Artikel gesteuert. Vertragsabgleich der tatsächlichen Währung und Betragsfelder ist vor Live obligatorisch.
3. Nur der Server darf die private RPC aufrufen. Sie bindet eine Sale-ID eindeutig an eine Konto-ID, speichert die Lizenz in Vault und erneuert die Prüfung nach 15 Minuten beim nächsten Zugriff. Kein Scheduler. Rückerstattung, Sperre oder Chargeback wirken spätestens bei dieser Prüfung. Bei Ausfall ab dann keine Freischaltung. Ein Ping allein bewirkt nichts. Keine technische Sofortsperre innerhalb des 15-Minuten-Fensters. Maximal sechs Prüfversuche in zehn Minuten je Konto.
4. Über issue gibt es bis zu zehn Geräteschlüssel und einen Schlüssel für den privaten GPT. Nur der Hash bleibt in der Datenbank. Nach 30 Tagen endet der Zugriff, revoke widerruft alle. Geräte dürfen listen, anlegen, bewerten und mit ausdrücklicher Zustimmung erklären. GPT darf listen und anlegen. Keine Benutzer-ID aus der Anfrage entscheidet über den Mandanten. Der Webclient bindet Schreibvorgänge nach dem Laden an das ursprüngliche Konto. Lokale Kartensätze sind gerätebezogen, unverschlüsselt und nicht für vertrauliche Daten geeignet. Cloud- und lokale Decks werden bewusst getrennt, kein automatisches Hochladen oder Offline-Merge.
5. Karten mit gleicher Vorderseite im selben Deck werden bei identischem Inhalt wiedererkannt. Bei abweichendem Inhalt oder veralteter Revision gilt HTTP 409. Liste über Cursor mit 50 Einträgen je Seite. Es gibt keine feste Zahl an Decks. Vor einer Zusage unbegrenzter Kapazität Last und Speichergrenzen prüfen.

**Konfiguration ohne Secret-Werte**. Render nutzt SUPABASE_URL und SUPABASE_SECRET_KEY bzw. SUPABASE_SERVICE_ROLE_KEY. VOCABULARY_BRIDGE_SECRET muss auf Render und in der Edge Function identisch sein. Die Edge Function benötigt ferner VOCABULARY_PRODUCT_ID und VOCABULARY_SELLER_ID. Keiner dieser Werte gehört ins Frontend. Bei eigens autorisierter Installation der isolierten Testumgebung gilt der folgende CLI-Pfad. Die Edge Function prüft den separaten Dienstschlüssel selbst, da er kein Supabase-User-JWT ist. Die SQL-Datei liegt außerhalb automatisch angewendeter Migrationen.

~~~sh
psql -X -v ON_ERROR_STOP=1 -f supabase/migration-candidates/20261211211000_vocabulary_companion.sql
supabase functions deploy vocabulary-license --project-ref "$STAGING_PROJECT_REF" --no-verify-jwt
~~~

Die Datenbankverbindung ausschließlich über ein vorher verifiziertes Testprofil konfigurieren. VOCABULARY_CHECKOUT_URL ist optional und akzeptiert nur einen geprüften direkten Produktlink unter https://SHOP.gumroad.com/l/SLUG ohne Trackingparameter. Erst nach Store-Abnahme konfigurieren. VOCABULARY_COMPANION=true schaltet den neuen Webpfad frei. VOCABULARY_INTERPRETER bleibt zunächst aus. Bei Fehlern zuerst beide Flags deaktivieren, alte Webversion wiederherstellen und Zugänge widerrufen. Vor jeder Datenbankänderung geprüften Restore-Punkt anlegen. Keine Daten oder Vault-Einträge beim Rollback blind löschen.

## Phase 2 · Separater Rollout

Erst nach Phase 1 und Freigabe VOCABULARY_INTERPRETER=true setzen. OpenAI-Schlüssel über connect an die private Vault-Verbindung binden, mit forget entfernen. Jeder Text wird angezeigt und nur per explizitem Senden übertragen. Kein unsichtbarer Clipboard-Listener. Android über ACTION_PROCESS_TEXT, ACTION_SEND oder bewusstes Einfügen bei Fokus. Ohne aktive Bubble öffnet die App einen Dialog. Die Bubble erfordert Start in der sichtbaren App, Overlay-Recht und Benachrichtigungsfreigabe. Nutzer oder Betriebssystem können den Dienst beenden. Im Browser wird nur auf Anforderung im aktiven Tab injiziert. Im isolierten Erweiterungsfenster wird der Zugriff bestätigt.

Pro Nutzer höchstens 12 Inferenzversuche je UTC-Tag, 1200 Eingabezeichen, vier Quellbegriffe, 950 Ausgabetoken, 10 Sekunden Provider-Timeout, kein automatischer Retry, kein gemeinsamer Cache. Das ist keine Garantie kostenloser Inferenz. Die Antwortstruktur ist streng, die Formulierung kann variieren. Originalausschnitte, zusätzliche Felder, Länge und Duplikate werden kontrolliert. Für die Abnahme je Domäne einfache, mehrdeutige und manipulative Beispiele mit menschlicher Prüfung der Bedeutung, Zahlen und B1-Lesbarkeit verwenden. Kalt- und Warmstart getrennt messen. Kein erfundener Latenzwert.

~~~sh
node --input-type=module -e "import {SYSTEM,schema} from './shared/vocabulary-companion/interpreter.mjs'; console.log(SYSTEM, JSON.stringify(schema,null,2))"
~~~

## Screenshots und Veröffentlichung

| Motiv | Arbeitsformat | Abnahme |
|---|---|---|
| Gumroad-Cover | 1280 × 720 PNG | launch/cover.html mit tatsächlicher Webkarte aus dem Browsertest, Preis und Free-Hinweis |
| Browser | 1280 × 800 und 640 × 400 | Installiertes Popup und bewusst aktivierte Bubble im Beispiel-Tab aufnehmen. Keine privaten Tabs. |
| Android | 1080 × 1920 PNG, Hochformat | Start, Fälligkeit, aufgeklappte Karte, Bubble und Stopp über adb exec-out screencap -p erfassen. Nur echte FOSS-Oberflächen nach android/fastlane/metadata/android/de-DE/images/phoneScreenshots übernehmen. |
| Notion | 1600 × 1000 PNG | Duplizierte Ansicht Heute mit Testdaten. Kein Kundenkonto. |
| Social | 1080 × 1920, 9∶16 | Skript aus shorts.md oder tiktok.md, lesbare Untertitel. KI erst nach Freigabe. |

Bestehende Farbtokens Cyan #67E8F9 und Gold #F9BF21, Status immer als Text. Store-Formate vor Einreichung erneut abgleichen. Keine automatisch veröffentlichten Inhalte.

## Primärquellen

[Android Clipboard](https://developer.android.com/about/versions/10/privacy/changes#clipboard-data) · [Foreground Services](https://developer.android.com/develop/background-work/services/fgs/service-types#special-use) · [Firefox](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) · [Chrome](https://developer.chrome.com/docs/webstore/register) · [Gumroad-API und Testvertrag](https://github.com/antiwork/gumroad/blob/main/spec/controllers/api/v2/licenses_controller_spec.rb) · [Gebühren](https://gumroad.com/pricing) · [Vault](https://supabase.com/docs/guides/database/vault) · [GPT Actions](https://developers.openai.com/api/docs/actions/authentication) · [F-Droid](https://f-droid.org/docs/Inclusion_Policy/) · [Notion](https://www.notion.com/help/embed-and-connect-other-apps).

### Local completion E04 (candidate)
Web tabs coordinate all local add/review mutations with the existing origin's Web Locks API; unavailable locks fail closed. Extension popup and injected bubble send bounded add/review commands to the existing background context, whose single promise queue performs read/validate/write on the existing personal storage key. No direct UI writes. The card stores a local revision and only its last completion receipt; same receipt is a no-op, conflicting or older revision rejects. No durable historical receipt ledger, cloud sync, game authority or telemetry. Demo stays in memory. T01–T08 are native Node test definitions including injected queue/lock adapters; installed extension, cross-tab real browser concurrency, worker restart and Android parity remain separate release checks. No new scheduler or knowledge base.
