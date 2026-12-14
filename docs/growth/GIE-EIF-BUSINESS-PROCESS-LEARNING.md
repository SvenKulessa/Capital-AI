# GIE / EIF · Geschäftsprozesse verstehen und anwenden
**Version:** 1.0.0-candidate · **Basis:** `66384b2ae30c8340d149cc934bddf61e7c34d997` · **Planet 06: Wissen & Lernen**

## Quellen lesen, Methode wechseln
Kostenfrei lesbar heißt nicht, dass die Quelle frei weiterveröffentlicht werden darf. Verlinkte Originale nicht kopieren; deutsche Erklärungen und synthetische Übungen sind eigenständig verfasst. Kein Konto, Kurskauf oder Zertifikat erforderlich.

| Material | Gelernte Unterscheidung | Konkreter Einsatz im GIE-/EIF-Ablauf |
| --- | --- | --- |
| [GOV.UK Service Manual: Discovery](https://www.gov.uk/service-manual/agile-delivery/how-the-discovery-phase-works) | Erst Nutzerproblem und Bedarf prüfen, nicht schon die Lösung voraussetzen. | P1: InputIntelligence-Demo erst nach beobachtetem Wiederholungsproblem ausbauen. Interne P1–P7-Phasen werden dadurch nicht ersetzt. |
| [ASQ: SIPOC+CM](https://asq.org/quality-resources/sipoc/) | Eingänge, Prozessgrenze, Ergebnisse und Empfänger isolieren. | P2/P3: synthetisches Snippet rein, nur Vorschau raus. Kein Zugriff auf Clipboard, kein Fremdtransfer. |
| [OMG: BPMN 2.0.2](https://www.omg.org/spec/BPMN/2.0.2/) | Ereignis, Aktivität und Entscheidung sind unterschiedliche Elemente. | Modell: Start → Snippet wählen → prüfen → Berechtigung vorliegend? → zulässige Vorschau oder Stop. Nur konzeptionelles Beispiel; kein ausführbarer Workflow. |
| [Lean Enterprise Institute: Value Stream Mapping](https://www.lean.org/lexicon-terms/value-stream-mapping/) | Ist-Ablauf vor Soll-Ablauf; Warte- und Bearbeitungszeit getrennt denken. | P3/P7: Wartezeit zwischen Einrichtung, Demo und Review erfassen, keine Laufzeitwerte erfinden. |
| [Lean Enterprise Institute: PDCA](https://www.lean.org/lexicon-terms/pdca/) und [ASQ: DMAIC](https://asq.org/quality-resources/dmaic) | PDCA für einen kleinen Verbesserungszyklus; DMAIC für ein wiederkehrendes, messbares Problem im bestehenden Ablauf. | P5/P7: beim T1-CTA eine Variante prüfen; bei wiederkehrendem Ausfall zuerst Baseline und Ursache klären, nicht neu bauen. |
| [Scrum Guide](https://scrumguides.org/scrum-guide.html) | Review prüft das Arbeitsergebnis, Retrospektive den Arbeitsprozess; nicht austauschen. | Keine zusätzliche Freigabestufe. Arbeitsergebnis und Prozessverbesserung getrennt dokumentieren. |
| [GOV.UK: Completion rate](https://www.gov.uk/service-manual/measuring-success/measuring-completion-rate) | Messwert braucht passende Grundgesamtheit, Start und Ende. | Demo erreicht → gelernt/verstanden → freiwillig Interesse signalisiert. Das sind getrennte Ereignisse. Eine Übungsantwort ist weder Lead noch Umsatz. |
| [React: Server-HTML](https://react.dev/reference/react-dom/server) und [Microsoft Learn: Maker-Governance](https://learn.microsoft.com/en-us/power-platform/guidance/adoption/govern-at-scale) | SSR ist eine Rendering-Eigenschaft. Citizen Development ist ein Arbeitsmodell mit Verantwortlichkeit, kein Recht zur Veröffentlichung. | Validierte Eingabe → kontrollierte Vorlage → SSR-Test → erlaubte Vorschau. Kein Nachweis für produktive Hydration oder Multi-Cloud-Fähigkeit. |

## Anschluss statt Parallelstruktur
```text
Kanonische Vocabulary-ID → öffentliches Lernprofil → Glossar / Karteikarte
                                         └─ manuell im Web-Chat: Lernpfad: PDCA
P1–P7 + freiwillig gewähltes Übungsniveau → passende Praxisfrage
GIE-Lifecycle-Receipt oder EIF-Readback → separate Empfehlung, keine Statusänderung
```
- Sieben vorhandene IDs werden wiederverwendet, keine neue Begriffs- oder SEO-Liste. `shared/business-process-learning.mjs` ergänzt Begriffe um Frage, Beispielantwort, freie Zusatzquelle und Aussprache. Im bestehenden Karten-Renderer erscheint es auch für den Karteikasten. Die vorhandenen fünf Gastkarten, der vollständige freigeschaltete Karteikasten und die Zugriffsprüfungen bleiben unverändert. Im öffentlichen Glossar ist die Übungsfrage ein aufklappbarer Selbsttest, kein neuer Zugangsweg zum vollständigen Deck.
- **Übungsniveau**, nicht Profiling: Starter (Begriff anwenden), Elite (Mess-/Ablaufvergleich), Enterprise (nachweisbare Architektur oder Ursachenprüfung). Vorhandene Skill-Kennzeichnung des Begriffs und Billing-Tiers bleiben getrennt. Unbekannte Wahl gibt keine Empfehlung aus; eine fehlende Stufe kann höchstens auf ein niedrigeres Niveau zurückfallen.
- **GIE**: `evaluateLifecycleLearning(input, phase, skill)` liefert den unveränderten Lifecycle-Beleg separat von einer Empfehlung. Die Lifecycle-Zuordnung stammt aus `contracts/growth/IDEA_TO_REVENUE_LIFECYCLE@1.json`. Keine Änderung an Score, Rechten, Revenue oder HOLD.
- **EIF**: `suggestHandoffLearning(raw, phase, skill)` nutzt den vorhandenen Parser, erhält den exakten SHA256 des Rohbelegs und gibt nur Lernempfehlung plus Status aus. Weder der Rohbeleg noch interne Kundendaten gehen an einen Chat oder Anbieter.
- **Web-Chat**: Explizites `Lernpfad: PDCA` oder `Lernpfad: Server-Side Rendering` zeigt Aufgabe, Glossarlink und Kopieraktion. Kürzel SSR allein bleibt absichtlich mehrdeutig. Keine automatische Chatnachricht, Profilanalyse, Tool-Ausführung oder Weiterleitung. Hier im Dot kann dieselbe Frage als Gespräch begonnen werden.
- **Aussprache**: lesbare, als Annäherung gekennzeichnete Hinweise und Browserstimme auf Klick, nur bei `localService === true` und passender Sprache. Ohne lokale Stimme bleibt der Text nutzbar. Keine Mikrofonaufnahme, Speicherung oder externe Aussprachebewertung. [MDN: localService](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService).

## InputIntelligence · SSR Citizen Zero Code Multi Cloud
Begriffsklärung für den eigenen Architekturentwurf:
1. **Citizen Zero Code** ist das Ziel für den Bedienweg. Fachanwender wählen einen begrenzten, typisierten Entwurf; sie geben weder Code noch Credentials ein. Die Plattform erzwingt Rechte, Validierung und Freigabe. Die Browser-Vorschau verarbeitet ausschließlich festes Lehrmaterial.
2. **SSR** heißt hier ausdrücklich Server-Side Rendering, nicht die anderen SSR-Begriffe des Repos. Auf aktueller Basis belegt: serverseitiger Snapshot für erlaubte Routen und Client-`createRoot`. Für gemeinsames React-SSR fehlt der Nachweis. Abnahme: gleicher Begriff, Inhalt und Link im rohen HTTP-Body und im Browser; ohne Browser-JS bleibt die Kernlektion lesbar.
3. **Multi-Cloud** ist ein späteres Portabilitätsziel, kein Betriebsergebnis. Zuerst dasselbe Manifest, dieselben Prüfsummen, denselben Fallback und dieselbe Berechtigungsentscheidung in zwei getrennten, autorisierten Zielumgebungen belegen. Keine Provider anbinden, keine Daten umziehen, keine Kosten freigeben. [NIST: Cloud-Modelle und Begriffe](https://csrc.nist.gov/pubs/sp/800/145/final).
4. **Conversion** hier zuerst Lernfortschritt: Übungsfrage bearbeitet → Beispiel verglichen → auf Wunsch nächste Lektion. Geschäftsconversion separat, nur mit passenden Rechten und echten Messdaten; kein Kauf oder Outreach aus einem Lernereignis.

## Abnahme und Rollback
`node --test scripts/growth/{business-process-learning,adaptive-product-lifecycle}.test.mjs packages/eif-product/handoff.test.mjs`.
Für vollständige Webabnahme auf autorisiertem Checkout: Glossar-Deep-Link, Gast- und Entitlement-Pfad, Karte aufdecken, Voice vorhanden/nicht vorhanden, Tastatur, 320/390 px, HTTP vor JavaScript, Chat mit gültigem/ungültigem Kommando; bestehende erforderliche Checks wiederverwenden. Build-/Browser-/Produktionsbelege sind getrennt. Rückweg: nur den Patch zurücknehmen; kanonische Daten, Rechte, Receipts und SEO-Index bleiben unverändert. Keine Migration und kein neues Runtime-Gate.
