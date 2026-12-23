# Orchester Bundle Kit — Produktvision / Installationsarchitektur

**ORCHESTER_VISION_20261223 · Konzept / CANDIDATE · nicht autorisierend.**  
Ziel: versionierbares B2B-Installations-Kit für nachvollziehbare KI-gestützte
Produktentwicklung und Prozessoptimierung. Dieses Dokument beschreibt Soll,
nicht bestehende Integration, eine Produktfreigabe oder nachgewiesenen Umsatz.
CAPITAL-AI, PocketDefend und TACTIX-AI behalten eigenständige Identitäten,
Daten, Repository-Regeln, Freigaben und Releases.

## 1. Aufgabe und Kontext

- Ein wiederverwendbares Core-Kit mit optionalen fachlichen Packs entwickeln:
  CAPITAL-AI (FinTech-Lerninhalte, News, Markt-/Nischen- und Produktforschung),
  PocketDefend (defensive Mobile Security) und TACTIX-AI (Sports/Gaming-Analytics).
- CAPITAL-AI CAI-ACT / EIF plant; GIE ermittelt fachliche Route und Hypothese.
  TRUST prüft vorhandene Autorisierung vor jeder tatsächlichen Wirkung;
  VIE/SPE erzeugen freigegebene Medien-/Vertriebsartefakte, CAIDS wertet belegte
  Receipts aus. Kein impliziter Chat-zu-Chat-Dispatch.
- Die bestehende [adaptive Produktpipeline](../../contracts/growth/ADAPTIVE_PRODUCT_LIFECYCLE@1.json)
  und das [Research-Receipt-Modell](../../contracts/trust/ORCHESTER_RESEARCH_RECEIPT@1.md)
  sind Startpunkte. Keine neue aus diesen Dokumenten abgeleitete Autorität.

## 2. Installations- und Zielarchitektur

| Bestandteil | Inhalt des späteren Installationsprodukts | Abnahme |
| --- | --- | --- |
| Core | Versionsmanifest, Kompatibilitätsmatrix, Schema für Projekte/Capabilities/Job/Receipt, Aufgaben- und Review-Vorlagen | dokumentierte Schnittstelle, Hash-Prüfung, negative Fixture-Tests |
| Profile/Packs | ausdrücklich auswählbare Projektadapter, eigene Datenquellen/Features, Skills, Prompt-Versionen | Standard OFF; keine fremden Projekte oder Credentials, kein Datentransfer als Default |
| Installer | Preflight für Host, Rechte, Version, Abhängigkeiten, Speicher, Kosten und Lizenzen; Plan/Dry-run; scoped Installation, Upgrade, Uninstall/Rollback | reproduzierbarer Install-/Upgrade-/Entfernungs-Roundtrip; keine automatische Provider-Provisionierung |
| Execution | vorhandene autorisierte interaktive/isolierte Runner; optionaler Dispatcher erst nach Capability-Nachweis | Auftrag/Projekt/Scope/Version gebunden; atomarer Claim, Ablauf, Abbruch, Deduplizierung, Wiederanlauf |
| Evidence | unveränderbare Receipt-Referenzen, Quellrechte, Data/Code/Prompt-Versionen, Messwerte, negative Resultate | Integritäts- und Replay-Prüfung; unbekannte Werte NOT_PROVEN |
| Produktlieferung | Installationshandbuch, synthetische Demo, Lizenz, SBOM, Support-/Upgrade-/Erstattungsbedingungen | signierter bzw. verifizierter Lieferstand, reale Sandbox-Liefer- und Entzugsprüfung |

Vorgeschlagener neutraler Vertrag (kein Laufzeit-Schema):

```yaml
bundle: ORCHESTER_BUNDLE_KIT
version: "[Version]"
project_profile: "[Projekt]"
capabilities: "[Nachweisbare Host-Fähigkeiten]"
optional_packs: "[Explizit ausgewählte Module]"
task_binding: "[Job-ID, Projekt, Scope, Input-/Script-Digest, Runner-ID]"
admission: "[Unabhängig autorisiert, Ablauf, erlaubte Aktionen]"
evidence: "[Receipt-Digest, Quellen-/Lizenzreferenzen, Review]"
limits: "[Zeit, Ressourcen, Versuche, Budget; Zusatzbudget 0 EUR]"
mode: PLAN_ONLY
```

Installation darf nicht als stillschweigende Berechtigungsausweitung
funktionieren. Projektprofil und Nutzerkontext vor jedem Routing prüfen.
Persistenter Zustand nur in einem vorhandenen autorisierten, projektgebundenen
Pfad mit vollständigen Checkpoints und Wiederanlaufnachweis. Ein Modell, Prompt,
Notion-Status, Git-Digest oder Tool-Listing ersetzt keine vertrauenswürdige
Host-/Runner-Identität und keine technische Freigabe. Valkey bleibt Cache.
LangGraph, NATS, Orchester-Autotransport und A2A bleiben deaktiviert.
Keine neue Infrastruktur, keine neue Zeitsteuerung und keine bezahlten
Provider-Aufrufe durch diese Vision. AWS ist ausschließlich ein späterer
optionaler Analyse-/Broadcast-Kandidat des Sport-Packs mit getrenntem Rechte-,
Kosten- und Infrastrukturentscheid; keine Integration ist hier nachgewiesen.

## 3. Wissenschaftlicher, selbstoptimierender Produktkreislauf

Die sieben Phasen der bestehenden adaptiven Produktpipeline beibehalten.
Innerhalb dieses Zyklus jede Hypothese vor der Ausführung registrieren:

1. Quellen erfassen: FinTech-Kurse ([Curriculum], [Zielgruppe]), lizenzierte
   zeitgestempelte Finanzdaten, News, wissenschaftliche Primärquellen und
   Nachfrageindikatoren. Recht, Herkunft, Version, Aktualität und Korrekturen
   prüfen. Ungeklärte Daten bleiben aus der Kundenausgabe ausgeschlossen.
2. Opportunity Discovery: Kundenproblem/Nische, Zielgruppe, Konkurrenz,
   Nutzenhypothese und messbares Erfolgskriterium. GROWTH/MARKET bewerten
   Bedarf, TAM/SAM/SOM, Deckungsbeitrag, Aufwand und Zahlungsbereitschaft;
   unbekannte Werte bleiben als Platzhalter.
3. Hypothese, Baseline, vorab definierte Metriken/Abbruchregeln und
   unabhängige Freigabe registrieren. Isolierte Experimente nur mit
   synthetischen/genehmigten Daten, ohne externe Nebenwirkungen.
4. Zeitgerechtes Backtesting und Holdout (keine Look-ahead-Leakage), Vergleich
   gegen Baseline, Sensitivität, Fehler und Unsicherheit (bei Finanzmodellen
   auch Gebühren, Slippage, Risiko, Datenlücken und Survivorship-Bias).
5. Unabhängige fachliche und technische Review im vorhandenen Scope.
   Messwert, Konfidenz, negative Ergebnisse, Lizenz-/Privacy-Status sowie
   Kosten/Qualität dokumentieren. Prompt-/Skill-/Modell-Änderungen erst als
   versionierten Vorschlag testen; keine Selbstautorisierung oder Änderung
   von Grenzen. Entscheidung CONTINUE/PIVOT/HOLD/STOP.
6. PRODUCT mit zuständigen Fachperspektiven: Architektur, MVP, Tests,
   Nutzbarkeit, Security, verifizierter Lieferumfang und Release.
   Kein Produktiv-Rollout allein aufgrund synthetischer Evidence.
7. GROWTH/SPE und MARKET: kommerzielle Abnahme, Freigabe des Kanalprodukts,
   Kundenfeedback, Support, Nutzwert, Kosten, erneute Hypothesenbildung.
   Vorhandene autorisierte Cadence nutzen; kein neuer Scheduler.

## 4. Optionale Fachprofile und klare Trennung

- CAPITAL-AI: FinTech-Lernen und nachvollziehbare Methodik, K01-/Blueprint-Demo
  als Lern- und Qualitätswerkzeug. Keine live Order, keine Anlageempfehlung,
  keine Renditegarantie, keine nicht lizenzierten Realtime-Feeds. Ergebnisse
  klar als Simulation, Hypothese oder nachweislich beobachtetes Ergebnis
  markieren; Rechte und Finanztransaktionen separat freigeben.
- PocketDefend: Forschung für defensive Smartphone-Erkennung, genehmigte
  isolierte Tests mit synthetischen Fixtures, Fehlalarm-/Erkennungsmetriken
  und Datenschutz, signierte Regelupdates erst nach Prüfung; keine fremden
  Geräte, invasive Überwachung oder automatische VPN-Aktivierung.
- TACTIX-AI: Sport-News, zulässige öffentliche Formindikatoren, zeitgerechte
  Backtests und Feature-Simulationen; Kandidaten für gewichtete
  Player-Scoring-Features, regelkonforme Markt-/Team-Synergien,
  evidenzbasierte Feature-Pitches; kein Eingriff in Spiel, Server oder Markt.
  Real-Sports-Broadcast getrennt als lizenzabhängige Forschungshypothese.

Die Fachprofile sind getrennte Produktideen, keine Erlaubnis zur
Verknüpfung ihrer Systeme, zur Nutzung fremder Geräte oder zum Transfer
privater Daten, Schlüssel und Modellzustände.

## 5. Marketing und kommerzieller Output

- Zielgruppen-Hypothesen [Solo-Unternehmer], [kleine Entwicklungsteams],
  [Business-/Security-Verantwortliche], [Lernende]; Interviews und
  freiwillige Pilot-Nutzung vor Preisentscheidung. Produkt nicht
  als universell autonome 24/7-Lösung oder zertifiziert bewerben.
- Paketstruktur [Core-Edition] + optionale, separat freigegebene Packs.
  Lizenz/Rechte, Versions- und Lieferstatus, Support, Kompatibilität,
  Preis/Steuer, Erstattung und Entzug für jedes Paket prüfen. Bestehende
  Vertriebskanäle Stripe/Gumroad erst nach echter Sandbox-/Lieferabnahme.
  Kein neuer Preis, Listing oder Kauf durch dieses Dokument.
- Agentic Commerce: öffentliche, für Kaufagenten verständliche
  Produktinformationen (stabile ID, Version, Lieferumfang, Lizenz,
  Preis/Steuer im Checkout, klare nächste Aktion). Kaufabschluss nur
  im bestehenden zugelassenen Workflow mit tatsächlicher Zustimmung.
- Cinematic Realistic World 3D-Promo (Entwurf): echte Branding-Assets,
  realistisch gestalteter Arbeitsraum, drei klar getrennte Modulwelten,
  visualisierte Quellen/Hypothesen/Review/Evidence, tatsächliche
  Produktoberfläche nur aus freigegebenen Screens. 45-Sekunden-Querformat
  plus 15-Sekunden-Hochformat, Untertitel, reduzierte Bewegung/Farbkontrast,
  ruhiger CTA „Orchester-Kit kennenlernen“. VIE/SPE-Workflow und
  Rechteprüfung wiederverwenden; keine fremden Marken, echten
  Kundenreferenzen, simulierte Live-Performance oder erfundenen Gewinne.
  Medienkandidaten bleiben [RESEARCH_ONLY](cinematic-media-candidates.json);
  keine Publikations- oder Distributionsfreigabe.
- Erfolg: [qualifizierte Demo-Anfragen], [Abnahmequote], [belegte Conversion],
  [Deckungsbeitrag], [Supportaufwand], [Kundenfeedback]. Keine erfundene
  Nachfrage, Ranking-/Umsatzgarantie oder automatisch ausgelöste Kampagne.

## 6. Aufgabenpakete und Abnahmekriterien

| Priorität | Aufgabe | Federführung / Prüfkriterien | Status |
| --- | --- | --- | --- |
| P0 | Install- und Vertragsdesign | PRODUCT/PLATFORM; TRUST Rechte, Versionsbindung, Isolation, Negativtests | CANDIDATE |
| P0 | Wissenschaftlicher Evidence-Durchlauf | MARKET/PRODUCT; baseline, holdout, Rechte, Deduplizierung, unabhängige Review | CANDIDATE |
| P1 | Ein isolierter Demo-Job mit Recovery | PLATFORM/PRODUCT; vorhandener Host, Claim, Abbruch, Receipt, Reinstall/Rollback, keine Side Effects | CANDIDATE |
| P1 | Verkaufsfähige Dokumentationsdemo | PRODUCT/GROWTH; Paket, Rechte, tatsächliche Lieferung und Entzug | CANDIDATE |
| P2 | Marketingentwurf | GROWTH/SPE/VIE; Marken-/Asset-Nachweis, belegte Claims, freigegebener Kanal | CANDIDATE |

Ergebnisformat je Arbeitspaket: Ziel/Annahme, Projekt, Domain/Skills,
Version/Input-Digest, tatsächlicher Test/Review und Evidence-Referenz,
Kosten, Grenzen/Rechte, Risiko/Rollback, messbares Ergebnis und nächste
zulässige Entscheidung. [Technische Parameter], [Datenquellenrechte],
[Zielgruppe], [Metriken], [Plattformmatrix], [Preis] bleiben bis zur
Validierung explizite Platzhalter.

**Aktueller Stand:** ausschließlich Produktvision. Kein Installationspaket,
keine funktionierende dauerhafte Agenten- oder externe Orchestrierung,
kein bestätigter Markt-/Umsatznachweis, kein AWS-Dienst und kein
werbereifes Rendering aus dieser Dokumentation ableiten. Bestehende
Root-Policy, technische Gates, HOLDs (einschließlich #913) und getrennte
Produktionsfreigaben bleiben unverändert.
