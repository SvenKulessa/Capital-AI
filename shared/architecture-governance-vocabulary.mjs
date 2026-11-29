/** Shared, publicly readable learning definitions. No protected entitlement payload or live-provider state. */
// Domain taxonomy and skill tiers are projected by src/data/vocabularyData.ts.
export const ARCHITECTURE_GOVERNANCE_VOCABULARY = Object.freeze([
  {
    "id": "learning-governance-as-code",
    "term": "Governance as Code",
    "category": "DELIVERY_GOVERNANCE",
    "categoryLabel": "Delivery & Governance",
    "level": "Fortgeschritten",
    "shortDefinition": "Governance-Vorgaben werden als versionierte, prüfbare Regeln und automatisierte Entscheidungen in Entwicklungs- und Betriebsabläufe übertragen.",
    "detailedExplanation": "Umfasst mehr als einzelne Verbote: Zuständigkeiten, Nachweise, Risikoentscheidungen und nachvollziehbare Freigabegrenzen können technisch beschrieben und geprüft werden. Code ersetzt weder anwendbares Recht noch menschliche Verantwortung.",
    "formulaOrRule": "Governance-Regel + überprüfbarer Input → begründete Entscheidung und Evidence.",
    "practicalExample": "Eine CI-Prüfung meldet für eine geplante Veröffentlichung fehlende Nachweise, ohne zusätzliche Produktrechte zu erteilen.",
    "keyTakeaway": "Governance as Code macht Regeln reproduzierbar, nicht automatisch rechtlich verbindlich.",
    "searchTags": [
      "Governance as Code",
      "programmierbare Governance",
      "Governance-Automatisierung",
      "regelbasierte Steuerung",
      "gac",
      "governance"
    ],
    "thesaurus": [
      "programmierbare Governance",
      "Governance-Automatisierung",
      "regelbasierte Steuerung"
    ],
    "sources": [
      {
        "title": "HashiCorp – Policy as Code",
        "url": "https://developer.hashicorp.com/sentinel/docs/concepts/policy-as-code"
      }
    ]
  },
  {
    "id": "learning-policy-as-code",
    "term": "Policy as Code",
    "category": "SECURITY_COMPLIANCE",
    "categoryLabel": "Security & Compliance",
    "level": "Fortgeschritten",
    "shortDefinition": "Sicherheits- oder Betriebsrichtlinien werden als maschinenlesbarer, versionierbarer und testbarer Code formuliert.",
    "detailedExplanation": "Deklarative Regeln können Eingaben wie Deployments, Berechtigungen oder Infrastrukturpläne bewerten. Eine Policy-Engine trifft Entscheidungen; die Anwendung muss die Ablehnung weiterhin zuverlässig durchsetzen.",
    "formulaOrRule": "Policy(Input) → allow / deny / begründetes Ergebnis.",
    "practicalExample": "Ein Deployment-Test blockiert eine Ressource mit unzulässiger öffentlicher Freigabe, bevor sie provisioniert wird.",
    "keyTakeaway": "Eine Policy-Entscheidung ist nur wirksam, wenn ihre Durchsetzung gesichert ist.",
    "searchTags": [
      "Policy as Code",
      "PaC",
      "Richtlinie als Code",
      "Policy-Automatisierung",
      "rego",
      "policy"
    ],
    "thesaurus": [
      "PaC",
      "Richtlinie als Code",
      "Policy-Automatisierung"
    ],
    "sources": [
      {
        "title": "Open Policy Agent",
        "url": "https://www.openpolicyagent.org/docs"
      }
    ]
  },
  {
    "id": "learning-rego",
    "term": "Rego",
    "category": "SECURITY_COMPLIANCE",
    "categoryLabel": "Security & Compliance",
    "level": "Fortgeschritten",
    "shortDefinition": "Deklarative Policy-Sprache des Open Policy Agent (OPA) zur Auswertung strukturierter Eingaben.",
    "detailedExplanation": "Rego-Regeln beschreiben Bedingungen für Erlaubnis, Verbot oder Validierung über JSON-artige Daten. Die Sprache wird bei der Policy-Auswertung verwendet und ist kein universeller Authentifizierungsmechanismus.",
    "formulaOrRule": "Eingabedaten + Rego-Regel → Policy-Entscheidung.",
    "practicalExample": "Eine Rego-Regel erlaubt nur Deployments, deren Container-Images aus einer freigegebenen Registry stammen.",
    "keyTakeaway": "Rego beschreibt Entscheidungen; Integration und Enforcement bleiben gesonderte Aufgaben.",
    "searchTags": [
      "Rego",
      "OPA-Policy-Sprache",
      "Rego Policy Language",
      "regelbasierte Policy-Abfrage",
      "opa"
    ],
    "thesaurus": [
      "OPA-Policy-Sprache",
      "Rego Policy Language",
      "regelbasierte Policy-Abfrage"
    ],
    "sources": [
      {
        "title": "Open Policy Agent",
        "url": "https://www.openpolicyagent.org/docs"
      }
    ]
  },
  {
    "id": "learning-abac",
    "term": "Attribute-Based Access Control (ABAC)",
    "category": "SECURITY_COMPLIANCE",
    "categoryLabel": "Security & Compliance",
    "level": "Fortgeschritten",
    "shortDefinition": "Zugriffsentscheidungen beruhen auf Attributen von Subjekt, Ressource, Aktion und Umgebung.",
    "detailedExplanation": "Im Gegensatz zur ausschließlichen Rollenprüfung kann ABAC beispielsweise Tenant-ID, Ressourcenbesitz und Kontext gleichzeitig auswerten. Die Regeln müssen serverseitig durchgesetzt werden.",
    "formulaOrRule": "allow ⇔ Subjekt-, Ressourcen-, Aktions- und Kontextattribute erfüllen die Policy.",
    "practicalExample": "Eine Notiz darf nur gelesen werden, wenn die authentifizierte Tenant-ID mit der Ressource übereinstimmt.",
    "keyTakeaway": "ABAC ist feingranular, verlangt aber klare Attributherkunft und sichere Durchsetzung.",
    "searchTags": [
      "Attribute-Based Access Control (ABAC)",
      "attributbasierte Zugriffskontrolle",
      "Attribute-Based Authorization",
      "kontextbasierte Autorisierung",
      "tenant",
      "authz"
    ],
    "thesaurus": [
      "attributbasierte Zugriffskontrolle",
      "Attribute-Based Authorization",
      "kontextbasierte Autorisierung"
    ],
    "sources": [
      {
        "title": "Open Policy Agent",
        "url": "https://www.openpolicyagent.org/docs"
      }
    ]
  },
  {
    "id": "learning-kappa-architecture",
    "term": "Kappa-Architektur",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Datenarchitektur mit einem einheitlichen Stream-Verarbeitungspfad über ein dauerhaftes, wiederabspielbares Ereignisprotokoll.",
    "detailedExplanation": "Historische Neubewertungen erfolgen durch Replay des unveränderlichen Logs statt durch eine zweite Batch-Codebasis. Das setzt ausreichend lange Aufbewahrung, geordnete Events und replayfähige Verarbeiter voraus.",
    "formulaOrRule": "Event-Log → Stream-Verarbeitung → materialisierte Sicht; Neuberechnung durch Replay.",
    "practicalExample": "Eine synthetische Kursereignisfolge wird mit einer korrigierten Transformationsregel erneut eingespielt und eine neue Auswertung erzeugt.",
    "keyTakeaway": "Kappa reduziert doppelte Batch-/Stream-Logik, benötigt aber verlässliches Replay.",
    "searchTags": [
      "Kappa-Architektur",
      "Kappa Architecture",
      "Stream-only Architecture",
      "Single-Stream-Architektur",
      "stream",
      "replay"
    ],
    "thesaurus": [
      "Kappa Architecture",
      "Stream-only Architecture",
      "Single-Stream-Architektur"
    ],
    "sources": [
      {
        "title": "Microsoft Architecture Center – Kappa",
        "url": "https://github.com/microsoftdocs/architecture-center/blob/main/docs/databases/guide/big-data-architectures.md"
      }
    ]
  },
  {
    "id": "learning-lambda-architecture",
    "term": "Lambda-Architektur",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Big-Data-Architektur, die historische Batch-Berechnung und schnelle Stream-Verarbeitung getrennt kombiniert.",
    "detailedExplanation": "Ein Batch-Layer erzeugt umfassende historische Sichtweisen; ein Speed-Layer ergänzt zeitnahe Daten. Das kann Flexibilität schaffen, aber doppelte fachliche Logik und Wartungskosten verursachen.",
    "formulaOrRule": "Batch-Layer + Speed-Layer → zusammengeführte Abfrageansicht.",
    "practicalExample": "Ein Bericht kombiniert nächtlich gerechnete Historie mit den seitdem eintreffenden synthetischen Ereignissen.",
    "keyTakeaway": "Lambda und Kappa sind alternative Verarbeitungsmuster, keine KI-Agentenframeworks.",
    "searchTags": [
      "Lambda-Architektur",
      "Lambda Architecture",
      "Batch-and-Speed-Architektur",
      "Dual-Path-Processing",
      "batch",
      "stream"
    ],
    "thesaurus": [
      "Lambda Architecture",
      "Batch-and-Speed-Architektur",
      "Dual-Path-Processing"
    ],
    "sources": [
      {
        "title": "Microsoft Architecture Center – Kappa",
        "url": "https://github.com/microsoftdocs/architecture-center/blob/main/docs/databases/guide/big-data-architectures.md"
      }
    ]
  },
  {
    "id": "learning-event-sourcing",
    "term": "Event Sourcing",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Anwendungszustand wird aus einer unveränderlichen Folge fachlicher Ereignisse rekonstruiert.",
    "detailedExplanation": "Statt ausschließlich den letzten Zustand zu speichern, werden Zustandsänderungen als Ereignisse festgehalten. Projektionen und Snapshots beschleunigen das Lesen; Löschung und Datenschutz erfordern ein geeignetes Konzept.",
    "formulaOrRule": "aktueller Zustand = fold(Ereignisse, Anfangszustand).",
    "practicalExample": "Ein hypothetisches Lernkonto rekonstruiert Fortschritt aus Ereignissen wie LektionGestartet und LektionAbgeschlossen.",
    "keyTakeaway": "Ein Ereignislog unterstützt Nachvollziehbarkeit, ist aber nicht automatisch ein Audit- oder Backup-Ersatz.",
    "searchTags": [
      "Event Sourcing",
      "ereignisbasierte Zustandsspeicherung",
      "Event-Log-Persistenz",
      "ereignisgetriebene Persistenz",
      "event log",
      "replay"
    ],
    "thesaurus": [
      "ereignisbasierte Zustandsspeicherung",
      "Event-Log-Persistenz",
      "ereignisgetriebene Persistenz"
    ],
    "sources": [
      {
        "title": "Microsoft Architecture Center – Kappa",
        "url": "https://github.com/microsoftdocs/architecture-center/blob/main/docs/databases/guide/big-data-architectures.md"
      }
    ]
  },
  {
    "id": "learning-change-data-capture",
    "term": "Change Data Capture (CDC)",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Erfassung von Datenbankänderungen als Folge von Insert-, Update- oder Delete-Ereignissen.",
    "detailedExplanation": "CDC kann Änderungen aus Transaktionslogs oder vergleichbaren Quellen an nachgelagerte Verbraucher übertragen. Reihenfolge, Schemawechsel, Duplikate und Datenschutz müssen berücksichtigt werden.",
    "formulaOrRule": "Datenbankänderung → Änderungsereignis → berechtigte Downstream-Projektion.",
    "practicalExample": "Eine Kundenstatusänderung aktualisiert eine separate Reporting-Sicht, ohne Volltabellen ständig abzurufen.",
    "keyTakeaway": "CDC überträgt Änderungen, nicht automatisch deren fachliche Bedeutung oder Nutzungsrechte.",
    "searchTags": [
      "Change Data Capture (CDC)",
      "Änderungsdatenerfassung",
      "Database Change Feed",
      "Change Stream",
      "postgres",
      "data"
    ],
    "thesaurus": [
      "Änderungsdatenerfassung",
      "Database Change Feed",
      "Change Stream"
    ],
    "sources": [
      {
        "title": "Debezium – Change Data Capture",
        "url": "https://debezium.io/documentation/"
      }
    ]
  },
  {
    "id": "learning-materialized-view",
    "term": "Materialisierte Sicht",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Gespeichertes Abfrageergebnis, das für schnelle Zugriffe berechnet und später aktualisiert wird.",
    "detailedExplanation": "Im Unterschied zu einer gewöhnlichen View werden Ergebnisse physisch vorgehalten. Bei Event-Streams entstehen solche Projektionen fortlaufend oder durch erneute Berechnung; ihre Aktualität muss kenntlich sein.",
    "formulaOrRule": "Quelle + Transformationsregel → persistierte Leseprojektion.",
    "practicalExample": "Ein Reporting-Dashboard liest vorberechnete Tagesaggregationen statt jede Transaktion neu zu summieren.",
    "keyTakeaway": "Schnelle Abfragen benötigen eine dokumentierte Aktualisierungs- und Konsistenzregel.",
    "searchTags": [
      "Materialisierte Sicht",
      "Materialized View",
      "vorberechnete Sicht",
      "persistierte Projektion",
      "projection",
      "analytics"
    ],
    "thesaurus": [
      "Materialized View",
      "vorberechnete Sicht",
      "persistierte Projektion"
    ],
    "sources": [
      {
        "title": "Microsoft Architecture Center – Kappa",
        "url": "https://github.com/microsoftdocs/architecture-center/blob/main/docs/databases/guide/big-data-architectures.md"
      }
    ]
  },
  {
    "id": "learning-backpressure",
    "term": "Backpressure",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Mechanismus, der Datenproduzenten bei überlasteten Verbrauchern drosselt oder die Annahme begrenzt.",
    "detailedExplanation": "Wenn Producer schneller liefern als Consumer verarbeiten können, wachsen Warteschlangen. Backpressure, begrenzte Puffer und klare Überlaststrategien verhindern unkontrollierte Ressourcenbindung.",
    "formulaOrRule": "Eingangsrate > Verarbeitungsrate → drosseln, puffern oder definiert zurückweisen.",
    "practicalExample": "Ein Import-Worker limitiert die Zahl zeitgleicher Aufgaben, während eine langsame Datenbank aufholt.",
    "keyTakeaway": "Ohne Überlastkontrolle wird ein schneller Stream zum Speicher- und Verfügbarkeitsrisiko.",
    "searchTags": [
      "Backpressure",
      "Rückstaukontrolle",
      "Flusskontrolle",
      "Überlaststeuerung",
      "queue",
      "stream"
    ],
    "thesaurus": [
      "Rückstaukontrolle",
      "Flusskontrolle",
      "Überlaststeuerung"
    ],
    "sources": [
      {
        "title": "Microsoft Architecture Center – Kappa",
        "url": "https://github.com/microsoftdocs/architecture-center/blob/main/docs/databases/guide/big-data-architectures.md"
      }
    ]
  },
  {
    "id": "learning-data-contract",
    "term": "Datenvertrag (Data Contract)",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Verbindlich beschriebenes Schema samt Semantik, Qualität, Aktualität und Verantwortlichkeiten für ausgetauschte Daten.",
    "detailedExplanation": "Ein Datenvertrag spezifiziert unter anderem Feldtypen, Einheit, Zeitpunkt, Nullverhalten und gegebenenfalls Rechte. Änderungen sollten versioniert und gegen Consumer-Kompatibilität geprüft werden.",
    "formulaOrRule": "Schema + Semantik + Qualitätsregeln + Version → prüfbare Datenübergabe.",
    "practicalExample": "Ein synthetischer QuoteFact verlangt Symbol, Währung, Event-Zeit und dokumentierte Quellenberechtigung.",
    "keyTakeaway": "Ein gültiges JSON-Schema allein beweist noch keine Datenqualität oder Weitergaberechte.",
    "searchTags": [
      "Datenvertrag (Data Contract)",
      "Data Contract",
      "Schnittstellen-Datenvertrag",
      "Schema-Vertrag",
      "dq",
      "schema"
    ],
    "thesaurus": [
      "Data Contract",
      "Schnittstellen-Datenvertrag",
      "Schema-Vertrag"
    ],
    "sources": [
      {
        "title": "Microsoft Architecture Center – Kappa",
        "url": "https://github.com/microsoftdocs/architecture-center/blob/main/docs/databases/guide/big-data-architectures.md"
      }
    ]
  },
  {
    "id": "learning-data-lineage",
    "term": "Data Lineage",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Nachvollziehbare Verarbeitungskette von einer Datenquelle über Transformationen bis zur Verwendung in einem Ergebnis.",
    "detailedExplanation": "Lineage dokumentiert Herkunft, Zeitbezug, Regeln und Verarbeitungsschritte. Für Scoring müssen tatsächliche Datenquellen von lediglich konfigurierten Provider-Abhängigkeiten getrennt werden.",
    "formulaOrRule": "Source → Transformation(en) → Feature → Ergebnis + Provenance.",
    "practicalExample": "Eine Demo-Score-Erklärung verknüpft einen Faktor mit der verwendeten synthetischen Beobachtung und Transformationsversion.",
    "keyTakeaway": "Lineage beschreibt tatsächliche Verarbeitung, nicht bloß eine geplante Datenpipeline.",
    "searchTags": [
      "Data Lineage",
      "Daten-Abstammung",
      "Datenverarbeitungskette",
      "Herkunftslinie",
      "provenance",
      "evidence"
    ],
    "thesaurus": [
      "Daten-Abstammung",
      "Datenverarbeitungskette",
      "Herkunftslinie"
    ],
    "sources": [
      {
        "title": "Microsoft Architecture Center – Kappa",
        "url": "https://github.com/microsoftdocs/architecture-center/blob/main/docs/databases/guide/big-data-architectures.md"
      }
    ]
  },
  {
    "id": "learning-langgraph-architecture",
    "term": "LangGraph-Architektur",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Fortgeschritten",
    "shortDefinition": "Zustandsbasierte Orchestrierung von KI-Agenten als Graph aus State, Nodes und Edges.",
    "detailedExplanation": "LangGraph modelliert Aufgaben als Zustandsgraph; Knoten führen Logik aus, Kanten steuern Übergänge, bei Bedarf bedingt oder zyklisch. Optionales Checkpointing ermöglicht Unterbrechung und Wiederaufnahme. Es ist kein Ersatz für Zugriffsrechte oder Governance.",
    "formulaOrRule": "State + Nodes + Edges → kontrollierter Workflow.",
    "practicalExample": "Ein Content-Agent prüft einen Entwurf, fordert bei unklarem Rechtebeleg eine menschliche Entscheidung und führt danach nur zulässige Schritte aus.",
    "keyTakeaway": "LangGraph steuert Agentenabläufe; Kappa-Architektur verarbeitet Ereignisdatenströme.",
    "searchTags": [
      "LangGraph-Architektur",
      "LangGraph",
      "LangGraph Framework",
      "Stateful Agent Graph",
      "land graph",
      "agent orchestrierung"
    ],
    "thesaurus": [
      "LangGraph",
      "LangGraph Framework",
      "Stateful Agent Graph"
    ],
    "sources": [
      {
        "title": "LangGraph – Graph API",
        "url": "https://langchain-ai.github.io/langgraph/concepts/low_level/"
      }
    ]
  },
  {
    "id": "learning-stategraph",
    "term": "StateGraph",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Fortgeschritten",
    "shortDefinition": "Graph-Modell, in dem Agentenknoten einen gemeinsamen typisierten Zustand lesen und aktualisieren.",
    "detailedExplanation": "Der Zustand bildet die gemeinsame Arbeitsgrundlage; Nodes berechnen Updates und bedingte Edges wählen Folgeknoten. Ein StateGraph ist eine Ablaufmodellierung, keine autonome Genehmigung für Tool-Aufrufe.",
    "formulaOrRule": "State(t+1) = Update(State(t), Node-Ausgabe).",
    "practicalExample": "Ein Recherche-Node schreibt geprüfte Quellen in den gemeinsamen Status; ein Review-Node wählt den nächsten Schritt.",
    "keyTakeaway": "Expliziter Zustand macht Agentenpfade prüfbarer und wiederholbar.",
    "searchTags": [
      "StateGraph",
      "State Graph",
      "Zustandsgraph",
      "Agenten-Zustandsmodell",
      "nodes",
      "edges"
    ],
    "thesaurus": [
      "State Graph",
      "Zustandsgraph",
      "Agenten-Zustandsmodell"
    ],
    "sources": [
      {
        "title": "LangGraph – Graph API",
        "url": "https://langchain-ai.github.io/langgraph/concepts/low_level/"
      }
    ]
  },
  {
    "id": "learning-checkpointing",
    "term": "Checkpointing",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Speichern eines konsistenten Zwischenzustands, damit eine Verarbeitung nach Unterbrechung fortgesetzt werden kann.",
    "detailedExplanation": "Ein Checkpoint hält z. B. Agent-State, Verarbeitungsschritt und Thread-Kontext fest. Er reduziert Wiederholungsaufwand, ersetzt aber keine Berechtigungsprüfung, vollständige Sicherung oder Idempotenz.",
    "formulaOrRule": "Checkpoint(State, Schritt) → persistierter Wiederaufnahmepunkt.",
    "practicalExample": "Nach einem unterbrochenen redaktionellen Review lädt ein Agent seinen gesicherten Stand und setzt den Workflow kontrolliert fort.",
    "keyTakeaway": "Checkpointing ist Wiederaufnahmefähigkeit, nicht automatische Fehlerfreiheit.",
    "searchTags": [
      "Checkpointing",
      "Zustandssicherung",
      "Wiederaufnahmepunkt",
      "Checkpoint-Persistenz",
      "resume",
      "thread"
    ],
    "thesaurus": [
      "Zustandssicherung",
      "Wiederaufnahmepunkt",
      "Checkpoint-Persistenz"
    ],
    "sources": [
      {
        "title": "LangGraph – Checkpointers",
        "url": "https://github.com/langchain-ai/docs/blob/main/src/oss/langgraph/checkpointers.mdx"
      }
    ]
  },
  {
    "id": "learning-human-in-the-loop",
    "term": "Human-in-the-Loop (HITL)",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Fortgeschritten",
    "shortDefinition": "Workflow-Muster, in dem Menschen definierte Entscheidungen, Korrekturen oder Freigaben übernehmen.",
    "detailedExplanation": "Ein Prozess wird an einer fachlich begründeten Stelle unterbrochen und nach expliziter Rückmeldung fortgesetzt. HITL darf nicht als beliebiges zusätzliches Governance-Gate ohne Grund eingeführt werden.",
    "formulaOrRule": "Agentenvorschlag → menschliche Prüfung → autorisierte Fortsetzung.",
    "practicalExample": "Ein Entwurf mit unklaren Nutzungsrechten bleibt bis zur Prüfung unveröffentlicht.",
    "keyTakeaway": "Menschliche Kontrolle ist ein definierter Eingriffspunkt, keine pauschale Automatisierungssperre.",
    "searchTags": [
      "Human-in-the-Loop (HITL)",
      "Human Review",
      "Mensch-in-der-Schleife",
      "Human Oversight",
      "agent",
      "approval"
    ],
    "thesaurus": [
      "Human Review",
      "Mensch-in-der-Schleife",
      "Human Oversight"
    ],
    "sources": [
      {
        "title": "LangGraph – Checkpointers",
        "url": "https://github.com/langchain-ai/docs/blob/main/src/oss/langgraph/checkpointers.mdx"
      }
    ]
  },
  {
    "id": "learning-occ-v2",
    "term": "OCC v2 (Optimistic Concurrency Control)",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Versioniertes Verfahren für konfliktfreie konkurrierende Änderungen durch atomaren Vergleich einer erwarteten Revision.",
    "detailedExplanation": "Bei optimistischer Nebenläufigkeitskontrolle liest ein Client Zustand plus Revision. Ein Schreibvorgang ist nur erfolgreich, wenn die erwartete Revision noch aktuell ist. OCC v2 benennt hier den projektspezifischen Revisionsvertrag für private Notizen, keinen universellen Industriestandard; PR #548 ist gesondert zu verifizieren.",
    "formulaOrRule": "UPDATE nur wenn stored_revision = expected_revision; danach revision := revision + 1.",
    "practicalExample": "Zwei Geräte lesen Revision 7. Das erste schreibt Revision 8; das zweite erhält einen Konflikt statt die Änderung zu überschreiben.",
    "keyTakeaway": "OCC v2 verhindert Lost Updates nur bei serverseitig atomarem Vergleich und Update.",
    "searchTags": [
      "OCC v2 (Optimistic Concurrency Control)",
      "Optimistische Nebenläufigkeitskontrolle",
      "Optimistic Concurrency Control",
      "Revisionsbasierte Schreibkontrolle",
      "occ",
      "revision",
      "notes"
    ],
    "thesaurus": [
      "Optimistische Nebenläufigkeitskontrolle",
      "Optimistic Concurrency Control",
      "Revisionsbasierte Schreibkontrolle"
    ],
    "sources": [
      {
        "title": "Capital-AI – OCC-v2-Implementierung",
        "url": "https://github.com/SvenKulessa/Capital-AI/pull/548"
      }
    ]
  },
  {
    "id": "learning-compare-and-swap",
    "term": "Compare-and-Swap (CAS)",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Atomare Operation, die einen Wert nur ändert, wenn sein aktueller Zustand dem erwarteten Wert entspricht.",
    "detailedExplanation": "CAS vereint Vergleich und Schreiben ohne Zeitfenster dazwischen. Bei Versionsspalten wird dieselbe Idee als bedingtes Update genutzt; ein separates vorheriges Lesen reicht nicht.",
    "formulaOrRule": "CAS(expected, new) = Erfolg genau dann, wenn current = expected.",
    "practicalExample": "Ein privater Notizdatensatz wird nur bei Revision 12 aktualisiert; bei Revision 13 schlägt der Schreibversuch fehl.",
    "keyTakeaway": "Vergleich und Mutation müssen in einer atomaren Transaktion stattfinden.",
    "searchTags": [
      "Compare-and-Swap (CAS)",
      "CAS",
      "atomarer Vergleichstausch",
      "Compare and Set",
      "atomic update",
      "revision"
    ],
    "thesaurus": [
      "CAS",
      "atomarer Vergleichstausch",
      "Compare and Set"
    ],
    "sources": [
      {
        "title": "Capital-AI – OCC-v2-Implementierung",
        "url": "https://github.com/SvenKulessa/Capital-AI/pull/548"
      }
    ]
  },
  {
    "id": "learning-revision-token",
    "term": "Revisions-Token",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Versionskennung einer Ressource, die Schreibvorbedingungen bei konkurrierenden Updates prüfbar macht.",
    "detailedExplanation": "Eine Revision kann als Zähler oder opaker Token übermittelt werden. Der Server vergleicht sie vor der Mutation. Fehlt eine verpflichtende Schreibvorbedingung, ist je nach API-Vertrag eine Ablehnung wie HTTP 428 sinnvoll.",
    "formulaOrRule": "If-Match / expectedRevision = aktuelle Version erforderlich.",
    "practicalExample": "Das Smartphone sendet beim Speichern expectedRevision=15; der Server lehnt ältere Versionsstände ab.",
    "keyTakeaway": "Ohne vertrauenswürdige serverseitige Revisionsprüfung schützt ein Token nicht vor Überschreiben.",
    "searchTags": [
      "Revisions-Token",
      "Versionstoken",
      "Concurrency Token",
      "Optimistic Lock Version",
      "etag",
      "if-match",
      "428"
    ],
    "thesaurus": [
      "Versionstoken",
      "Concurrency Token",
      "Optimistic Lock Version"
    ],
    "sources": [
      {
        "title": "MDN – HTTP 409 Conflict",
        "url": "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/409"
      }
    ]
  },
  {
    "id": "learning-lost-update",
    "term": "Lost Update",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Nebenläufigkeitsfehler, bei dem eine spätere Änderung eine zwischenzeitlich gespeicherte Änderung unbemerkt überschreibt.",
    "detailedExplanation": "Zwei Clients lesen denselben Ausgangszustand und speichern anschließend unterschiedliche Änderungen. Ohne Konflikterkennung geht eine Änderung verloren. Revision/CAS und eine geeignete Konfliktauflösung verhindern stille Datenverluste.",
    "formulaOrRule": "Zwei Writes auf gleicher Ausgangsrevision → Konflikt statt stilles Überschreiben.",
    "practicalExample": "Tablet und Smartphone ändern gleichzeitig denselben Notiztext. Das spätere Speichern muss einen Konflikt melden.",
    "keyTakeaway": "Konfliktmeldungen schützen nur, wenn der Client die Situation sauber auflöst.",
    "searchTags": [
      "Lost Update",
      "Verlorenes Update",
      "stilles Überschreiben",
      "Write-Write-Konflikt",
      "concurrency",
      "conflict"
    ],
    "thesaurus": [
      "Verlorenes Update",
      "stilles Überschreiben",
      "Write-Write-Konflikt"
    ],
    "sources": [
      {
        "title": "MDN – HTTP 409 Conflict",
        "url": "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/409"
      }
    ]
  },
  {
    "id": "learning-subshell",
    "term": "Subshell",
    "category": "MOBILE_RUNTIME",
    "categoryLabel": "Mobile & Runtime",
    "level": "Fortgeschritten",
    "shortDefinition": "Untergeordnete Shell-Ausführungsumgebung mit einem weitgehend getrennten Shell-Zustand.",
    "detailedExplanation": "Eine Subshell übernimmt einen Ausgangszustand der aufrufenden Shell. Änderungen an Variablen oder Arbeitsverzeichnis wirken nicht automatisch auf die Eltern-Shell zurück. Dateisystem und Berechtigungen können jedoch gemeinsam genutzt werden; eine Subshell ist keine Sicherheits-Sandbox.",
    "formulaOrRule": "( Befehle ) → getrennte Shell-Umgebung; Exit-Code an die aufrufende Shell.",
    "practicalExample": "Ein Diagnoseblock wechselt temporär das Arbeitsverzeichnis. Nach dem Block bleibt das Arbeitsverzeichnis der aufrufenden Shell unverändert.",
    "keyTakeaway": "Shell-Zustand zu isolieren ist nicht dasselbe wie Dateien, Rechte oder Netzwerkzugriffe zu isolieren.",
    "searchTags": [
      "Subshell",
      "Untershell",
      "untergeordnete Shell",
      "Shell-Unterumgebung",
      "Parent Shell",
      "Prozessisolation"
    ],
    "thesaurus": [
      "Untershell",
      "untergeordnete Shell",
      "Shell-Unterumgebung"
    ],
    "sources": [
      {
        "title": "GNU Bash Reference Manual – Command Execution Environment",
        "url": "https://www.gnu.org/software/bash/manual/html_node/Command-Execution-Environment.html"
      }
    ]
  },
  {
    "id": "learning-probe",
    "term": "Probe",
    "category": "MOBILE_RUNTIME",
    "categoryLabel": "Mobile & Runtime",
    "level": "Fortgeschritten",
    "shortDefinition": "Gezielter diagnostischer Test, der einen bestimmten Systemzustand oder eine Funktion überprüft.",
    "detailedExplanation": "Eine Probe liefert anhand einer definierten Prüfung ein beobachtbares Ergebnis, beispielsweise einen Exit-Code. In einer Runtime kann sie Version, Erreichbarkeit oder Funktionsfähigkeit untersuchen. Liveness-, Readiness- und Startup-Probes beantworten unterschiedliche Betriebsfragen; eine fehlgeschlagene Probe beweist nicht automatisch die Fehlerursache. Ob die Prüfung Nebenwirkungen hat, hängt von ihrer Implementierung ab.",
    "formulaOrRule": "Prüfziel + begrenzte Testaktion + Ergebnisbewertung → nachvollziehbarer Status.",
    "practicalExample": "Eine Offline-Probe ruft die Version und das globale Inventar eines Paketmanagers ab, ohne Pakete zu installieren.",
    "keyTakeaway": "Eine Probe misst einen konkreten Zustand; sie ist keine automatische Reparatur und kein vollständiger Sicherheitsnachweis.",
    "searchTags": [
      "Probe",
      "Prüfsonde",
      "Diagnoseprüfung",
      "Funktionsprüfung",
      "Health Check",
      "Liveness",
      "Readiness",
      "Startup Probe"
    ],
    "thesaurus": [
      "Prüfsonde",
      "Diagnoseprüfung",
      "Funktionsprüfung"
    ],
    "sources": [
      {
        "title": "Kubernetes – Liveness, Readiness, and Startup Probes",
        "url": "https://kubernetes.io/docs/concepts/workloads/pods/probes/"
      }
    ]
  },
  {
    "id": "learning-rust-tokio-bridge",
    "term": "Rust-Bridge mit Tokio",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Asynchrone Integrationsschicht in Rust, die Netzwerk-, Daten- und Modellaufrufe über die Tokio-Runtime koordiniert.",
    "detailedExplanation": "Tokio stellt asynchrone Tasks, Netzwerk-I/O, Timer und Synchronisationsbausteine bereit. Eine Rust-Bridge kann Android/JNI, HTTP-APIs und Backend-Worker verbinden, muss jedoch blockierende und CPU-intensive Arbeit aus dem Async-Executor heraushalten. Sie ist ein Architekturbaustein, kein automatischer Sicherheits- oder Performance-Nachweis.",
    "formulaOrRule": "I/O-gebundene Arbeit → Tokio-Task; blockierende Arbeit → spawn_blocking; CPU-Parallelität → begrenzter separater Pool.",
    "practicalExample": "PocketDefend ruft über eine schmale JNI-Schnittstelle einen Rust-Kern auf, der mehrere HTTP-Prüfungen mit begrenzter Tokio-Parallelität ausführt.",
    "keyTakeaway": "Tokio-Tasks sind leichtgewichtige Futures und nicht automatisch eigene Betriebssystem-Threads.",
    "searchTags": ["Rust-Bridge mit Tokio", "Tokio Bridge", "async Rust", "PocketDefend", "JNI", "Rust Runtime"],
    "thesaurus": ["Tokio Bridge", "asynchrone Rust-Integrationsschicht", "Rust Runtime Bridge"],
    "sources": [{"title": "Tokio – Tutorial", "url": "https://tokio.rs/tokio/tutorial"}]
  },
  {
    "id": "learning-pocketdefend-android-rust-core",
    "term": "PocketDefend Android-Rust-Kern",
    "category": "MOBILE_RUNTIME",
    "categoryLabel": "Mobile & Runtime",
    "level": "Fortgeschritten",
    "shortDefinition": "Geplanter nativer Rust-Kern der PocketDefend-App, der sicherheitskritische oder gemeinsam nutzbare Logik hinter einer kleinen Android-Schnittstelle kapselt.",
    "detailedExplanation": "Rust-Code wird für Android-ABIs kompiliert und typischerweise als native Bibliothek über JNI oder eine generierte FFI-Schicht eingebunden. Android-Lebenszyklus, Berechtigungen, Keystore, UI und Plattform-APIs bleiben auf der Android-Seite. Der Begriff beschreibt die Zielarchitektur und belegt keine bereits produktiv aktivierte Bridge.",
    "formulaOrRule": "Kotlin/Android API ↔ kleine FFI-Grenze ↔ Rust-Kern; keine Secrets oder langlebigen Raw-Pointer über die Grenze.",
    "practicalExample": "Eine synthetische Dateiprüfung übergibt Bytes und Metadaten an Rust und erhält ein typisiertes Ergebnis statt eines internen Speichervektors zurück.",
    "keyTakeaway": "Eine schmale, getestete FFI-Grenze ist wichtiger als möglichst viel Android-Code nach Rust zu verschieben.",
    "searchTags": ["PocketDefend-App Android", "Android Rust core", "PocketDefend Rust", "JNI", "NDK", "mobile security"],
    "thesaurus": ["PocketDefend Rust-Kern", "Android Native Core", "Mobile Rust Core"],
    "sources": [{"title": "Android Developers – Android NDK", "url": "https://developer.android.com/ndk"}]
  },
  {
    "id": "learning-cargo-ndk",
    "term": "cargo-ndk",
    "category": "MOBILE_RUNTIME",
    "categoryLabel": "Mobile & Runtime",
    "level": "Fortgeschritten",
    "shortDefinition": "Cargo-Erweiterung zum Cross-Compilieren von Rust-Bibliotheken für Android-NDK-Ziele und zum Erzeugen einer jniLibs-kompatiblen Ausgabe.",
    "detailedExplanation": "cargo-ndk konfiguriert Android-Targets, Clang-Toolchain und Ausgabepfade für native Bibliotheken. Version 4.1.2 ist der bei der redaktionellen Prüfung aktuelle crates.io/docs.rs-Stand; Projekt-Lockdatei und NDK-Kompatibilität bleiben maßgeblich. Das Werkzeug wird auf einem Host ausgeführt und ist nicht selbst die App-Laufzeit.",
    "formulaOrRule": "Rust-Target + Android API-Level + NDK-Toolchain → ABI-spezifische .so-Datei.",
    "practicalExample": "Ein Release-Build erzeugt arm64-v8a und x86_64 Bibliotheken in der von Gradle erwarteten jniLibs-Struktur.",
    "keyTakeaway": "cargo-ndk vereinfacht den Build, ersetzt aber keine ABI-, Geräte- und JNI-Tests.",
    "searchTags": ["cargo-ndk", "cargo ndk", "Android Rust", "jniLibs", "arm64-v8a", "NDK"],
    "thesaurus": ["Cargo Android NDK", "Rust-Android-Buildwerkzeug", "NDK-Cross-Compilation"],
    "sources": [{"title": "docs.rs – cargo-ndk 4.1.2", "url": "https://docs.rs/crate/cargo-ndk/4.1.2"}]
  },
  {
    "id": "learning-android-rust-jni",
    "term": "Android-Rust-Integration",
    "category": "MOBILE_RUNTIME",
    "categoryLabel": "Mobile & Runtime",
    "level": "Fortgeschritten",
    "shortDefinition": "Einbindung nativer Rust-Bibliotheken in eine Android-App über NDK, JNI oder eine geprüfte FFI-Codegenerierung.",
    "detailedExplanation": "Android bietet kein einzelnes offizielles Produkt namens android-rust. Gemeint ist eine Toolchain aus Rust-Android-Targets, Android NDK, Build-Integration und JNI/FFI. Auswahl und Versionen müssen reproduzierbar gepinnt werden; Community-Werkzeuge benötigen eine eigene Supply-Chain-Prüfung.",
    "formulaOrRule": "Stabile Datentypen + definierte Ownership + Fehlerabbildung + ABI-Tests = belastbare FFI-Grenze.",
    "practicalExample": "Kotlin übergibt einen Byte-Buffer an eine Rust-Funktion und mappt deren Fehler-Enum in einen zugänglichen App-Status.",
    "keyTakeaway": "Android-Rust ist ein Integrationsmuster, kein einzelnes offizielles SDK.",
    "searchTags": ["android-rust", "Android Rust Integration", "JNI Rust", "FFI", "NDK", "Kotlin Rust"],
    "thesaurus": ["Rust für Android", "JNI-Rust-Brücke", "Android Native Rust"],
    "sources": [{"title": "Android Developers – JNI tips", "url": "https://developer.android.com/training/articles/perf-jni"}]
  },
  {
    "id": "learning-valkey-8-persistence",
    "term": "Valkey 8 Persistenz",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Dauerhafte Valkey-Speicherung über RDB-Snapshots, Append Only File (AOF) oder eine Kombination beider Verfahren.",
    "detailedExplanation": "Valkey 8 kann Daten auf Disk rekonstruierbar halten, wenn Persistenz und ein dauerhaftes Volume tatsächlich aktiviert sind. RDB erzeugt Punkt-in-Zeit-Snapshots, AOF protokolliert Schreiboperationen. Eine flüchtige oder persistenceMode=off Instanz bleibt trotz Valkey-Version kein dauerhafter Store; Backup, Replikation und Restore-Tests sind getrennte Anforderungen.",
    "formulaOrRule": "Persistenz = aktivierte RDB/AOF-Konfiguration + dauerhafte Disk + getesteter Restore.",
    "practicalExample": "Eine Valkey-Instanz aktiviert AOF und prüft nach kontrolliertem Neustart, ob ein synthetischer Datensatz rekonstruiert wird.",
    "keyTakeaway": "Valkey 8 ist nur dann Persistent Storage, wenn Konfiguration und Infrastruktur die Dauerhaftigkeit tatsächlich liefern.",
    "searchTags": ["Valkey 8 persistent storage", "Valkey persistence", "RDB", "AOF", "Append Only File", "durable storage"],
    "thesaurus": ["Valkey-Dauerhaftigkeit", "RDB/AOF-Persistenz", "persistenter Key-Value-Store"],
    "sources": [{"title": "Valkey – Persistence", "url": "https://valkey.io/topics/persistence/"}]
  },
  {
    "id": "learning-valkey-vector-search",
    "term": "Valkey Vector Search",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Offizielles Valkey-Search-Modul für Vektorindizes und KNN- oder Hybridabfragen über Valkey-Daten.",
    "detailedExplanation": "Valkey Search unterstützt FLAT- und HNSW-Indizes sowie Vektor- und Hybridabfragen. Das offizielle Modul ist laut Valkey ab Version 8.1.1 kompatibel; die pauschale Bezeichnung Valkey 8 darf daher nicht als Funktionsnachweis für jede 8.0-Instanz verstanden werden. Persistenz, Modulinstallation, Speicherbedarf und Recall müssen separat geprüft werden.",
    "formulaOrRule": "Embedding + Index (FLAT oder HNSW) + Distanzmetrik → K nächste Kandidaten.",
    "practicalExample": "Ein RAG-Prototyp filtert zunächst nach Tenant und Dokumentstatus und führt anschließend eine COSINE-KNN-Suche aus.",
    "keyTakeaway": "Vector Search benötigt Valkey 8.1.1+ mit installiertem Search-Modul; ein normaler Valkey-Cache reicht nicht.",
    "searchTags": ["Valkey Vector Store", "Valkey Search", "HNSW", "KNN", "vector search", "Valkey 8.1.1"],
    "thesaurus": ["Valkey-Vektorsuche", "Valkey Search Module", "Valkey-KNN-Index"],
    "sources": [{"title": "Valkey – Introducing Vector Search", "url": "https://valkey.io/blog/introducing-valkey-search/"}]
  },
  {
    "id": "learning-langgraph-rust-worker",
    "term": "LangGraph Worker mit Rust-Backend",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Architekturmuster, bei dem ein LangGraph-Zustandsgraph typisierte, begrenzte Aufgaben an einen separaten Rust-Worker übergibt.",
    "detailedExplanation": "LangGraph modelliert Zustände, Knoten und Übergänge. Ein Rust-Worker kann rechen- oder I/O-intensive Schritte über eine stabile Queue-, RPC- oder FFI-Grenze ausführen. Das macht LangGraph selbst nicht zu Rust-Threads und überträgt keine Graph-Berechtigungen automatisch an den Worker.",
    "formulaOrRule": "Graph-Knoten → versionierter Task-Contract → Rust-Worker → typisiertes Resultat → Graphzustand.",
    "practicalExample": "Ein Retrieval-Knoten sendet Query, Tenant-ID und Limits an einen Rust-Worker und übernimmt nur validierte Treffer-IDs zurück.",
    "keyTakeaway": "Orchestrierung und Ausführung bleiben getrennte Vertrauens- und Fehlerdomänen.",
    "searchTags": ["LangGraph Worker Rust", "LangGraph Rust worker", "Agent Runner", "task contract", "Rust backend", "state graph"],
    "thesaurus": ["Rust-LangGraph-Worker", "Graph-Worker-Brücke", "Rust-Ausführungsbackend"],
    "sources": [{"title": "LangGraph – Overview", "url": "https://docs.langchain.com/oss/python/langgraph/overview"}]
  },
  {
    "id": "learning-agent-runner-rust-tasks",
    "term": "Agent Runner als Rust-Tasks",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Agentenlaufzeit, die begrenzte parallele Arbeit als asynchrone Rust-Tasks und nur bei Bedarf als echte Threads ausführt.",
    "detailedExplanation": "Tokio plant Futures auf einem Runtime-Pool; CPU-intensive Inferenz oder native Bibliotheken brauchen gegebenenfalls spawn_blocking, Rayon, Prozesse oder einen externen Modellserver. Direkte Modellaufrufe sind nur mit passendem Client, Modellrecht, Ressourcenbudget, Timeouts und Abbruchlogik belastbar.",
    "formulaOrRule": "Bounded queue + timeout + cancellation + idempotency + resource limit → kontrollierter Agentenlauf.",
    "practicalExample": "Der Runner begrenzt gleichzeitige Retrieval-Anfragen auf acht und führt eine lokale CPU-Transformation in einem separaten Blocking-Pool aus.",
    "keyTakeaway": "Rust-Tasks, Threads und Modellprozesse sind unterschiedliche Ausführungsformen.",
    "searchTags": ["Agent Runner Rust Threads", "Rust agent runner", "Tokio tasks", "Jamba model call", "bounded concurrency", "agent runtime"],
    "thesaurus": ["Rust-Agentenlaufzeit", "Tokio Agent Runner", "begrenzter Agenten-Executor"],
    "sources": [{"title": "Tokio – CPU-bound tasks and blocking code", "url": "https://docs.rs/tokio/latest/tokio/task/fn.spawn_blocking.html"}]
  },
  {
    "id": "learning-jamba-mamba-retriever",
    "term": "Jamba-Mamba-Retriever",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Quant / Pro",
    "shortDefinition": "Geplanter Retriever oder Reranker auf Basis eines hybriden Jamba-Modells mit Attention-, Mamba-SSM- und Mixture-of-Experts-Komponenten.",
    "detailedExplanation": "Jamba 1.5 Mini und Large dokumentieren einen effektiven Kontext von 256K Tokens, nicht eine bestätigte Million Tokens. Ein langer Kontext ersetzt keine Vektorsuche, Quellenfilterung oder Reranking-Evaluation. Modellgewicht-, Hosting- und Output-Lizenzen sowie GPU-/Latenzkosten müssen versionsbezogen geprüft werden.",
    "formulaOrRule": "Retriever-Kandidaten → berechtigter Kontext → optionales Jamba-Reranking → belegte Top-k-Treffer.",
    "practicalExample": "Ein synthetischer Test vergleicht Valkey-KNN allein mit KNN plus Jamba-Reranking anhand Recall@k und Quellenpräzision.",
    "keyTakeaway": "Für Jamba 1.5 sind 256K Tokens belegt; 1 Mio. Tokens bleiben ohne konkrete Modellquelle NOT_PROVEN.",
    "searchTags": ["Jamba Mamba Retriever", "Jamba 1.5", "256K context", "Mamba SSM", "RAG reranker", "long context"],
    "thesaurus": ["Jamba-Retriever", "Mamba-Hybrid-Reranker", "Jamba-RAG-Modell"],
    "sources": [{"title": "AI21 – Jamba 1.5 model family", "url": "https://www.ai21.com/blog/announcing-jamba-model-family/"}]
  },
  {
    "id": "learning-supabase-valkey-rag",
    "term": "Supabase-Valkey-RAG",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Quant / Pro",
    "shortDefinition": "RAG-Architektur, in der Supabase autoritative Dokument- und Berechtigungsdaten hält und Valkey Search schnelle Vektorkandidaten bereitstellt.",
    "detailedExplanation": "Supabase/Postgres eignet sich für tenant-isolierte Metadaten, RLS, Dokumentzustand und dauerhafte Evidence. Valkey kann als schneller rekonstruierbarer Vektorindex dienen, sofern Search-Modul und Persistenzanforderungen erfüllt sind. Der Abruf muss Tenant-, Rechte-, Freshness- und Prompt-Injection-Filter vor dem Modellkontext anwenden.",
    "formulaOrRule": "RLS-berechtigte Dokumente ∩ Valkey-KNN-Kandidaten → validierter RAG-Kontext.",
    "practicalExample": "Eine Anfrage erhält nur Treffer, deren Supabase-Dokumentzeile dem Nutzer zugänglich ist; fremde Tenant-IDs werden vor dem Reranking verworfen.",
    "keyTakeaway": "Der Vector Store darf die autoritative Berechtigungsprüfung nicht ersetzen.",
    "searchTags": ["RAG Supabase Valkey 8", "Supabase vector store", "Valkey vector store", "RLS RAG", "tenant isolation", "retrieval"],
    "thesaurus": ["Supabase-Valkey-Retrieval", "RLS-gesichertes RAG", "hybrider RAG-Speicher"],
    "sources": [{"title": "Supabase – Row Level Security", "url": "https://supabase.com/docs/guides/database/postgres/row-level-security"}, {"title": "Valkey Search – Queries", "url": "https://valkey.io/topics/search-query/"}]
  },
  {
    "id": "learning-supabase-rust-integration",
    "term": "Supabase-Rust-Integration",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Zugriff aus Rust auf Supabase über Postgres-Treiber, PostgREST/HTTP oder Community-Rust-Bibliotheken.",
    "detailedExplanation": "Supabase führt derzeit keinen vollständig offiziell unterstützten Rust-Gesamtclient auf. postgrest-rs und auth-rs sind Community-Bausteine; auth-rs bezeichnet sich als Beta. Eine sogenannte Supabase Rust Gen muss deshalb als Community-/Generatorlösung mit Versions-, Maintainer- und Supply-Chain-Prüfung behandelt werden.",
    "formulaOrRule": "Offizieller REST-/Postgres-Vertrag + geprüfter Rust-Client + RLS/Least Privilege → zulässiger Zugriff.",
    "practicalExample": "Ein serverseitiger Rust-Worker nutzt einen begrenzten PostgREST-Client und gibt niemals den Service-Role-Key an Android weiter.",
    "keyTakeaway": "Community-Rust-Clients sind nicht automatisch offiziell unterstützt oder produktionsreif.",
    "searchTags": ["Supabase Rust Gen", "Supabase Rust", "postgrest-rs", "auth-rs", "Rust client", "RLS"],
    "thesaurus": ["Rust-Supabase-Client", "PostgREST-Rust-Anbindung", "Supabase-Rust-Bridge"],
    "sources": [{"title": "Supabase – Client Libraries", "url": "https://supabase.com/docs/guides/api/rest/client-libs"}]
  },
  {
    "id": "learning-x-oauth2-rust-bridge",
    "term": "X API OAuth 2.0 über Rust",
    "category": "SECURITY_COMPLIANCE",
    "categoryLabel": "Security & Compliance",
    "level": "Fortgeschritten",
    "shortDefinition": "Serverseitige X-API-Anbindung mit OAuth 2.0, PKCE/State-Prüfung und asynchronem HTTP-Client wie reqwest.",
    "detailedExplanation": "Die Rust-Bridge kann Authorization Code, Token-Austausch und API-Aufrufe koordinieren. Supabase Auth kann die Anwendungsidentität liefern, ersetzt aber nicht die X-Providerautorisierung. Tokens bleiben serverseitig und nutzergebunden; Redirects, State, PKCE, Scopes, Refresh, Widerruf und Kostenlimits müssen fail-closed behandelt werden.",
    "formulaOrRule": "App-Session + OAuth-State + PKCE + minimaler Scope → nutzergebundener Provider-Token.",
    "practicalExample": "Ein Nutzer autorisiert read-only X-Zugriff; die Bridge speichert den Token verschlüsselt und lehnt einen Callback mit falschem State ab.",
    "keyTakeaway": "Supabase-Login und X-OAuth sind zwei getrennte Vertrauensketten.",
    "searchTags": ["Social API X OAuth 2 Rust", "X API OAuth 2", "reqwest", "Supabase Auth", "PKCE", "OAuth state"],
    "thesaurus": ["X-OAuth-Rust-Bridge", "Rust Social API Client", "PKCE-gesicherte X-Anbindung"],
    "sources": [{"title": "oauth2 crate – Security warning and async clients", "url": "https://docs.rs/oauth2/latest/oauth2/"}]
  },
  {
    "id": "learning-growth-visual-intelligence-rust",
    "term": "Growth & Visual Intelligence in Rust",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Direkte serverseitige Integration von Growth- und Visual-Intelligence-APIs in eine Rust-Bridge ohne JavaScript-Laufzeit.",
    "detailedExplanation": "Rust kann REST-, Streaming- und Datei-APIs direkt über HTTP/JSON ansprechen. Kein JavaScript ist technisch erforderlich, sofern Authentifizierung, Schemas, Retry, Kosten- und Rechteprüfung in Rust implementiert sind. Anbieter-SDKs können dennoch nur für andere Sprachen offiziell verfügbar sein.",
    "formulaOrRule": "Provider-OpenAPI/REST + reqwest + serde + Timeouts + typisierte Fehler → Rust-Adapter.",
    "practicalExample": "Ein Worker sendet ein freigegebenes Bild an eine Visual-API, validiert MIME-Typ und Antwortschema und speichert nur ein erlaubtes Ergebnismanifest.",
    "keyTakeaway": "JavaScript-frei bedeutet nicht SDK-, Kosten- oder Rechte-frei.",
    "searchTags": ["Growth Intelligence Rust Bridge", "Visual Intelligence API Rust", "no JavaScript", "reqwest serde", "Rust API adapter", "Growth API"],
    "thesaurus": ["Rust-Intelligence-Adapter", "native Growth API Bridge", "Visual-API-Rust-Client"],
    "sources": [{"title": "reqwest – Rust HTTP Client", "url": "https://docs.rs/reqwest/latest/reqwest/"}]
  },
  {
    "id": "learning-hero-buddy-grok-imagine",
    "term": "Hero Buddy mit Grok Imagine",
    "category": "PRODUCT_UX",
    "categoryLabel": "Produkt & UX",
    "level": "Fortgeschritten",
    "shortDefinition": "Geplanter visueller Hero-Buddy-Workflow, der lokale Assets oder die kostenpflichtige Grok-Imagine-API zur Bild- und Videogenerierung nutzen kann.",
    "detailedExplanation": "Grok Imagine unterstützt Bildgenerierung/-bearbeitung und asynchrone Videogenerierung. Ein lokaler Pfad benötigt dagegen geeignete Modellgewichte, Hardware und Rechte. Medienprovenienz, Moderation, Markenfreigabe, Nutzerzustimmung und Kosten bleiben unabhängig vom Aufrufort erforderlich; Repository-Inhalte belegen keinen aktiven API-Zugang.",
    "formulaOrRule": "Freigegebener Input + Modellversion + Prompt + Output-Hash + Rechtebeleg → nachvollziehbares Buddy-Asset.",
    "practicalExample": "Ein Entwurf erzeugt eine 9:16-Buddy-Animation, speichert Modell-ID und Hash und veröffentlicht sie erst nach separater Medienfreigabe.",
    "keyTakeaway": "Lokal oder Render beschreibt den Ausführungsort, nicht automatisch Datenschutz, Rechte oder Kostenfreiheit.",
    "searchTags": ["Visual Intelligence API Hero Buddy", "Grok Imagine", "Hero Buddy", "Render image generation", "local visual model", "media provenance"],
    "thesaurus": ["Grok-Imagine-Buddy", "visueller Hero-Assistent", "Buddy-Medienpipeline"],
    "sources": [{"title": "xAI – Grok Imagine API", "url": "https://x.ai/api/imagine"}]
  },
  {
    "id": "learning-drive-dropbox-rust",
    "term": "Drive/Dropbox-Integration über Rust",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Rust-Adapter für Google Drive und Dropbox über deren offizielle HTTP-APIs, OAuth-Verträge und typisierte Request-/Response-Modelle.",
    "detailedExplanation": "Google Drive und Dropbox dokumentieren keine offiziell unterstützten Rust-SDKs in ihren aktuellen SDK-Listen. Rust kann die offiziellen REST-APIs mit reqwest ansprechen oder Community-Crates verwenden, die separat auf Maintainer, Version, Lizenz und Supply Chain geprüft werden müssen. Provider-OAuth, Scopes und Rate Limits bleiben maßgeblich.",
    "formulaOrRule": "Offizielle REST-API + OAuth + minimaler Scope + idempotenter Upload + Readback → belastbare Dateiintegration.",
    "practicalExample": "Ein Create-only-Upload prüft danach Datei-ID, Parent, Größe und Inhalts-Hash; bei unklarem Ergebnis wird nicht blind wiederholt.",
    "keyTakeaway": "Offizielle APIs sind verfügbar, offizielle Rust-Client-Crates derzeit jedoch nicht belegt.",
    "searchTags": ["Drive Dropbox Rust Bridge", "Google Drive API Rust", "Dropbox SDK Rust", "reqwest OAuth", "file integration", "client crates"],
    "thesaurus": ["Rust-Datei-Connector", "Drive/Dropbox-Rust-Adapter", "Rust-Cloud-Storage-Bridge"],
    "sources": [{"title": "Google Drive – Client libraries", "url": "https://developers.google.com/workspace/drive/api/guides/downloads"}, {"title": "Dropbox – SDKs", "url": "https://docs.dropboxapi.com/dropbox-api/docs/get-started/welcome"}]
  },
  {
    "id": "learning-tokio-async-io",
    "term": "Tokio Async-I/O Best Practices",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Regeln für zuverlässige asynchrone Rust-I/O mit begrenzter Nebenläufigkeit, Backpressure, Abbruch und klarer Trennung blockierender Arbeit.",
    "detailedExplanation": "Tokio eignet sich besonders für I/O-gebundene Anwendungen. Zuverlässige Systeme verwenden bounded Channels, Timeouts, Cancellation, strukturierte Task-Lebenszyklen und vermeiden blockierende APIs im Async-Executor. Unbegrenzte Queues können Speicher erschöpfen; CPU-Parallelität benötigt einen anderen Ausführungspfad.",
    "formulaOrRule": "bounded concurrency + backpressure + timeout + cancellation + observability.",
    "practicalExample": "Ein API-Worker nutzt einen mpsc-Kanal mit fester Kapazität und lehnt neue Aufgaben kontrolliert ab, statt unbeschränkt Speicher zu belegen.",
    "keyTakeaway": "Async-I/O skaliert nur zuverlässig, wenn Warteschlangen und Ressourcen begrenzt sind.",
    "searchTags": ["Tokio Tutorial", "Asynchronous I/O Best Practices", "bounded channel", "backpressure", "async Rust", "cancellation"],
    "thesaurus": ["Tokio-I/O-Muster", "asynchrone Rust-Praxis", "begrenzte Async-Nebenläufigkeit"],
    "sources": [{"title": "Tokio – Channels", "url": "https://tokio.rs/tokio/tutorial/channels"}, {"title": "Tokio – I/O", "url": "https://tokio.rs/tokio/tutorial/io"}]
  },
  {
    "id": "learning-linux-io-uring",
    "term": "Linux io_uring",
    "category": "MOBILE_RUNTIME",
    "categoryLabel": "Mobile & Runtime",
    "level": "Quant / Pro",
    "shortDefinition": "Linux-Kernel-I/O-Schnittstelle mit gemeinsam genutzten Submission- und Completion-Ringen für asynchrone Operationen.",
    "detailedExplanation": "io_uring kann Systemaufrufe und Datenkopien für unterstützte I/O-Pfade reduzieren. Nutzen und Sicherheitsprofil hängen von Kernelversion, Operation, Treiber, Bibliothek und Lastprofil ab. Tokio verwendet auf Linux nicht pauschal für jede Operation io_uring; eine Integration muss gezielt gewählt und benchmarkgetestet werden.",
    "formulaOrRule": "Submission Queue Entry → Kernel-I/O → Completion Queue Entry.",
    "practicalExample": "Ein Linux-Worker vergleicht einen synthetischen Datei-I/O-Workload mit und ohne io_uring bei gleicher Kernel- und Hardwarekonfiguration.",
    "keyTakeaway": "io_uring ist eine Kernel-Schnittstelle, kein automatischer Beschleuniger für jede Tokio-Anwendung.",
    "searchTags": ["Linux Kernel io_uring Dokumentation", "io_uring", "SQE", "CQE", "async IO", "liburing"],
    "thesaurus": ["Linux Ring-I/O", "Submission/Completion-Ring", "Kernel-Async-I/O"],
    "sources": [{"title": "Linux Kernel – io_uring", "url": "https://docs.kernel.org/io_uring/"}]
  },
  {
    "id": "learning-ddia",
    "term": "Designing Data-Intensive Applications (DDIA)",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Martin Kleppmanns Fachbuch über zuverlässige, skalierbare und wartbare Datensysteme, einschließlich Caching, Replikation, Batch- und Stream-Verarbeitung.",
    "detailedExplanation": "DDIA ordnet Datenmodelle, Speicher- und Abrufsysteme, Replikation, Partitionierung, Transaktionen, verteilte Konsistenz sowie Batch- und Stream-Verarbeitung ein. Das Buch liefert Denkmodelle und Trade-offs, aber keine versionsspezifische Implementierungsfreigabe für eine konkrete Plattform.",
    "formulaOrRule": "Anforderung → Datenmodell → Konsistenz-/Latenz-/Fehlertoleranz-Trade-off → überprüfbare Architektur.",
    "practicalExample": "Ein Team entscheidet, ob Valkey nur rekonstruierbarer Hot State bleibt oder ob dauerhafte Evidence in Postgres/Log gespeichert werden muss.",
    "keyTakeaway": "Datenarchitektur ist eine Abwägung überprüfbarer Eigenschaften, kein Produktnamenvergleich.",
    "searchTags": ["Martin Kleppmann Designing Data-Intensive Applications", "DDIA", "caching replication", "batch processing", "stream processing", "data systems"],
    "thesaurus": ["DDIA", "Datenintensive Anwendungen", "Kleppmann-Datenarchitektur"],
    "sources": [{"title": "Designing Data-Intensive Applications", "url": "https://dataintensive.net/"}]
  },
  {
    "id": "learning-dom-access",
    "term": "DOM-Zugriff",
    "category": "PRODUCT_UX",
    "categoryLabel": "Produkt & UX",
    "level": "Fortgeschritten",
    "shortDefinition": "Lesen oder Verändern der Document Object Model-Struktur einer Webseite über Browser-APIs.",
    "detailedExplanation": "DOM-Zugriffe betreffen Elemente, Attribute, Events, Fokus und Layout. In React sollten deklarative Komponenten und Refs gezielten direkten Manipulationen vorgezogen werden. Server-, Rust- und Worker-Code besitzen ohne Browser-/WebView-Grenze keinen direkten DOM-Zugriff.",
    "formulaOrRule": "Semantischer Zustand → deklaratives UI; direkter DOM-Zugriff nur für klar begrenzte Browser-Interop.",
    "practicalExample": "Eine Komponente setzt nach einem Validierungsfehler den Fokus über eine Ref auf das erste fehlerhafte Feld.",
    "keyTakeaway": "DOM-Zugriff ist eine Browserfähigkeit und muss Accessibility, Lifecycle und XSS-Grenzen respektieren.",
    "searchTags": ["DOM-Zugriffe", "Document Object Model", "browser DOM", "React ref", "WebView", "accessibility focus"],
    "thesaurus": ["DOM-Manipulation", "Browser-Dokumentzugriff", "Document-Object-Model-Zugriff"],
    "sources": [{"title": "MDN – Document Object Model", "url": "https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model"}]
  },
  {
    "id": "learning-multi-agent-development",
    "term": "Multi-Agent Development",
    "category": "DELIVERY_GOVERNANCE",
    "categoryLabel": "Delivery & Governance",
    "level": "Fortgeschritten",
    "shortDefinition": "Softwareentwicklung, bei der mehrere KI-Agenten oder Modelle wie Grok und Claude klar abgegrenzte Aufgaben unter einem gemeinsamen Quell-, Test- und Merge-Vertrag bearbeiten.",
    "detailedExplanation": "Parallelität kann Recherche, Implementierung und Review beschleunigen, erhöht aber Konflikt-, Kosten- und Prompt-Injection-Risiken. Ergebnisse sind Vorschläge oder Änderungen, keine Autorität. Gemeinsamer Main-Stand, Dateieigentum, deterministische Tests und SHA-gebundene Integration verhindern widersprüchliche Arbeit.",
    "formulaOrRule": "Disjunkte Tasks + gemeinsame Verträge + unabhängige Tests + kontrollierte Integration.",
    "practicalExample": "Ein Agent ergänzt Definitionen, während ein anderer ausschließlich Tests prüft; nur der integrierte Branch bestimmt das Ergebnis.",
    "keyTakeaway": "Mehr Agenten ersetzen weder eindeutige Zuständigkeit noch reproduzierbare Evidence.",
    "searchTags": ["Multi-Agent Dev Grok Claude", "multi-agent development", "parallel agents", "AI coding agents", "merge conflicts", "agent governance"],
    "thesaurus": ["Mehragenten-Entwicklung", "parallele KI-Entwicklung", "Agenten-Kollaboration"],
    "sources": [{"title": "GitHub – About pull request reviews", "url": "https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/about-pull-request-reviews"}]
  },
  {
    "id": "learning-pr-governance",
    "term": "PR-Governance",
    "category": "DELIVERY_GOVERNANCE",
    "categoryLabel": "Delivery & Governance",
    "level": "Fortgeschritten",
    "shortDefinition": "Versionierte Regeln für Pull-Request-Scope, Reviews, Checks, Konfliktbehandlung, Merge-Methode und nachvollziehbare Evidence.",
    "detailedExplanation": "PR-Governance verbindet technische Schutzregeln mit einem transparenten Änderungsprozess. Sie sollte reale Risiken abdecken, ohne künstliche Gates zu erzeugen. Statuschecks, Review-Threads, aktuelle Basis und erwarteter Head-SHA schützen vor unbeabsichtigten oder veralteten Merges.",
    "formulaOrRule": "aktueller Head + erforderliche Checks + konfliktfreier Diff + Trust-Boundary-Prüfung → zulässige Mergeentscheidung.",
    "practicalExample": "Vor einem Squash-Merge wird geprüft, dass Docker Security Gate und Domain Governance zum exakten Head erfolgreich sind.",
    "keyTakeaway": "Ein grüner Check belegt seinen Scope, nicht automatisch Rechte, Betrieb oder Produktfreigabe.",
    "searchTags": ["PR-Governance", "pull request governance", "branch protection", "ruleset", "expected head SHA", "merge checks"],
    "thesaurus": ["Pull-Request-Steuerung", "Merge-Governance", "Änderungsfreigabevertrag"],
    "sources": [{"title": "GitHub – About rulesets", "url": "https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets"}]
  },
  {
    "id": "learning-self-healing-systems",
    "term": "Selbstheilende Systeme",
    "category": "PLATFORM_ARCHITECTURE",
    "categoryLabel": "Plattform & Architektur",
    "level": "Fortgeschritten",
    "shortDefinition": "Systeme, die erkannte, bekannte Fehlerklassen innerhalb enger Grenzen automatisch isolieren, neu starten, zurückrollen oder reparieren.",
    "detailedExplanation": "Self-Healing benötigt verlässliche Beobachtung, typisierte Fehler, begrenzte Wiederholungen, idempotente Aktionen, sichere Rollbacks und terminale Stopps. Unbekannte Fehler, Auth-/Rechteprobleme und Datenintegritätsrisiken dürfen nicht durch endlose Retries verdeckt werden.",
    "formulaOrRule": "Beobachtung → klassifizierter Fehler → begrenzte sichere Aktion → unabhängiger Readback → Erfolg oder terminaler Stopp.",
    "practicalExample": "Ein Worker startet bei einem Timeout höchstens zweimal neu, stoppt aber sofort bei Signatur- oder Berechtigungsfehlern.",
    "keyTakeaway": "Selbstheilung ist kontrollierte Recovery, nicht autonome Selbstautorisierung.",
    "searchTags": ["selbstheilende Systeme", "self-healing systems", "bounded retry", "rollback", "observability", "error recovery"],
    "thesaurus": ["automatisierte Recovery", "begrenzte Selbstreparatur", "resiliente Wiederherstellung"],
    "sources": [{"title": "Kubernetes – Self-healing", "url": "https://kubernetes.io/docs/concepts/overview/working-with-objects/finalizers/"}]
  },
  {
    "id": "learning-structured-scene-reasoning",
    "term": "Structured Scene Reasoning (SSR)",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Quant / Pro",
    "shortDefinition": "Räumliches Schlussfolgern über explizite Szenenstrukturen, Beziehungen und 2D-/3D-Repräsentationen statt ausschließlich freie Bildbeschreibung.",
    "detailedExplanation": "Structured Scene Reasoning erzeugt oder nutzt strukturierte Gerüste wie Scene Graphs, lokale Relationstripel und metrische Verankerungen. Der Begriff ist von Semantic State Reading zu unterscheiden, das ebenfalls SSR abgekürzt wird, aber Diffusion-Transformer betrifft.",
    "formulaOrRule": "visuelle Merkmale + räumliche Struktur → Scene Graph / Relationstripel → begründete räumliche Antwort.",
    "practicalExample": "Ein Modell beschreibt nicht nur Tisch und Stuhl, sondern deren relative Position, Distanz und Orientierung in einer 3D-Szene.",
    "keyTakeaway": "SSR ist mehrdeutig; Structured Scene Reasoning und Semantic State Reading müssen klar getrennt werden.",
    "searchTags": ["Structured Scene Reasoning", "Structured Scene Reasoning SSR", "spatial intelligence", "scene graph", "2D 3D alignment", "spatial reasoning", "MLLM"],
    "thesaurus": ["strukturiertes Szenenverständnis", "Scene-Graph-Reasoning", "räumliches Strukturdenken"],
    "sources": [{"title": "arXiv:2603.00409", "url": "https://arxiv.org/abs/2603.00409"}]
  },
  {
    "id": "learning-benchlm",
    "term": "BenchLM.ai",
    "category": "DATA_EVIDENCE",
    "categoryLabel": "Daten & Evidence",
    "level": "Fortgeschritten",
    "shortDefinition": "Unabhängige Benchmark-Publikation, die öffentlich berichtete Modellresultate, Quellen und Unsicherheitslabels zu einer Vergleichsansicht zusammenführt.",
    "detailedExplanation": "BenchLM führt nach eigener Methodik fremde öffentliche Tests zusammen und betreibt keine eigenen privaten Modell-Evaluierungen. Rankings dienen als Shortlist und ersetzen keine aufgabenspezifischen Tests. Der Datenexport ist CC BY-NC 4.0; kommerzielle Wiederverwendung oder Redistribution benötigt laut Anbieter eine gesonderte Lizenz.",
    "formulaOrRule": "öffentliche Benchmarkquellen + Evidenzlabel + Unsicherheitsintervall → Vergleichshinweis, nicht Produktfreigabe.",
    "practicalExample": "Ein Team nutzt BenchLM zur Vorauswahl und testet zwei Modelle anschließend mit eigenen RAG- und Tool-Use-Fällen.",
    "keyTakeaway": "Aggregierte Rankings sind Orientierung; Quelle, Methodik, Aktualität und Lizenz bleiben prüfpflichtig.",
    "searchTags": ["BenchLM.ai", "BenchLM", "LLM benchmark", "model leaderboard", "benchmark evidence", "model selection"],
    "thesaurus": ["BenchLM-Leaderboard", "LLM-Benchmark-Aggregator", "Modellvergleichsindex"],
    "sources": [{"title": "BenchLM – Methodology", "url": "https://benchlm.ai/methodology"}, {"title": "BenchLM – Data & Embed License", "url": "https://benchlm.ai/embed"}]
  },
  {
    "id": "learning-semantic-state-reading",
    "term": "Semantic State Reading (SSR)",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Quant / Pro",
    "shortDefinition": "Diffusion-Transformer-Verfahren, das Bild-Latents sowie globale und lokale semantische Zustände gemeinsam modelliert und während des Denoisings wiederholt liest.",
    "detailedExplanation": "Das Paper arXiv:2611.34279 koppelt einen globalen CLS-Zustand mit kompakten Patch-Zuständen. Lokale Zustände werden mit Bildtokens fusioniert, während der globale Zustand in Transformer-Blöcke injiziert wird. Es handelt sich um ein aktuelles Forschungs-Preprint und nicht um dasselbe SSR wie Structured Scene Reasoning.",
    "formulaOrRule": "Bild-Latent + globaler semantischer Zustand + lokaler Patch-Zustand → gemeinsames Denoising.",
    "practicalExample": "Ein Forschungsmodell verändert bei gleichem Klassenlabel durch Eingriffe in die semantische Trajektorie die Bildanordnung.",
    "keyTakeaway": "Semantic State Reading ist ein Diffusionsverfahren; seine Ergebnisse müssen als Preprint-Evidence eingeordnet werden.",
    "searchTags": ["Semantic State Reading", "Semantic State Reading Diffusion Transformer", "SSR DiT", "joint image semantic diffusion", "CLS state", "patch state", "arXiv 2611.34279"],
    "thesaurus": ["semantisches Zustandslesen", "SSR-Diffusionsverfahren", "global-lokales DiT-Reading"],
    "sources": [{"title": "arXiv:2611.34279", "url": "https://arxiv.org/abs/2611.34279"}]
  },
  {
    "id": "learning-mamba-ssm-variants",
    "term": "Mamba- und SSM-Varianten",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Quant / Pro",
    "shortDefinition": "Sequenzmodelle auf Basis selektiver State-Space-Modelle sowie hybride Varianten, die SSM- und Attention-Schichten kombinieren.",
    "detailedExplanation": "Mamba verarbeitet Sequenzen mit eingabeabhängigen Zustandsübergängen und linearer Skalierung in der Sequenzlänge. Varianten unterscheiden sich in Scan-Algorithmus, Zustandsdimension, Vision-/Multimodal-Anpassung und Hybridisierung. Jamba kombiniert Mamba- und Attention-Layer mit Mixture of Experts und ist daher keine reine Mamba-Architektur.",
    "formulaOrRule": "h_t = A(x_t)h_(t-1) + B(x_t)x_t; y_t = C(x_t)h_t, architekturspezifisch diskretisiert.",
    "practicalExample": "Ein Benchmark vergleicht Attention-only, Mamba-only und Hybridmodell bei gleicher Datenmenge, Qualität, Latenz und Speichergrenze.",
    "keyTakeaway": "SSM ist eine Modellfamilie; konkrete Leistung hängt von Variante, Training und Evaluation ab.",
    "searchTags": ["Mamba SSM variants", "Selective State Space Model", "Jamba", "hybrid transformer mamba", "state space model", "sequence model"],
    "thesaurus": ["selektive Zustandsraummodelle", "Mamba-Modelle", "SSM-Hybridarchitekturen"],
    "sources": [{"title": "Mamba: Linear-Time Sequence Modeling", "url": "https://arxiv.org/abs/2312.00752"}, {"title": "AI21 – Jamba 1.5 Research", "url": "https://www.ai21.com/research/jamba-1-5-hybrid-transformer-mamba-models-at-scale/"}]
  },
  {
    "id": "learning-agent-iam",
    "term": "Agent-IAM",
    "category": "SECURITY_COMPLIANCE",
    "categoryLabel": "Security & Compliance",
    "level": "Fortgeschritten",
    "shortDefinition": "Identity and Access Management für KI-Agenten, ihre Workloads, Tools, Delegationen und kurzlebigen Berechtigungen.",
    "detailedExplanation": "Agent-IAM behandelt Agenten nicht als pauschal vertrauenswürdige Benutzer. Es bindet jede Aktion an Workload-Identität, Nutzerdelegation, Tool-Scope, Zweck, Laufzeit und nachvollziehbare Evidence. Kurzlebige Tokens, Least Privilege und Policy-Enforcement begrenzen Missbrauch und Prompt-Injection-Folgen.",
    "formulaOrRule": "Agentenidentität + delegierter Nutzer + erlaubtes Tool + Scope + Zeitfenster + Policy → Entscheidung.",
    "practicalExample": "Ein Rechercheagent erhält read-only Zugriff auf einen freigegebenen Dokumentordner, aber keine Upload- oder Löschberechtigung.",
    "keyTakeaway": "Ein Agent darf nur die konkret delegierte Identität und Berechtigung ausüben.",
    "searchTags": ["Agent-IAM", "AI agent identity", "workload identity", "tool authorization", "delegation", "least privilege"],
    "thesaurus": ["Agenten-Identitätsmanagement", "KI-Workload-IAM", "Agentenautorisierung"],
    "sources": [{"title": "NIST – Zero Trust Architecture", "url": "https://csrc.nist.gov/pubs/sp/800/207/final"}]
  },
  {
    "id": "learning-supply-chain-provenance",
    "term": "Supply-Chain-Provenance",
    "category": "SECURITY_COMPLIANCE",
    "categoryLabel": "Security & Compliance",
    "level": "Fortgeschritten",
    "shortDefinition": "Nachweisbare Herkunft und Integrität von Quellcode, Abhängigkeiten, Build-Schritten und ausgelieferten Artefakten.",
    "detailedExplanation": "Provenance verbindet Source-Revision, Builder-Identität, Parameter, Abhängigkeiten und Artefakt-Digest. Signaturen und Attestations erhöhen Prüfbarkeit, ersetzen aber keine Schwachstellen-, Lizenz- oder Laufzeitprüfung. SLSA beschreibt abgestufte Anforderungen für Builds und Herkunftsnachweise.",
    "formulaOrRule": "Source-SHA + reproduzierbarer Build + vertrauenswürdiger Builder + Artefakt-Digest + Attestation.",
    "practicalExample": "Eine Android-.so-Datei wird dem Cargo.lock, NDK-Image, Commit-SHA und SHA-256 des Release-Artefakts zugeordnet.",
    "keyTakeaway": "Provenance zeigt, woher ein Artefakt stammt; sie beweist nicht automatisch, dass es fehlerfrei ist.",
    "searchTags": ["Supply-Chain-Provenance", "SLSA", "SBOM", "build provenance", "artifact attestation", "software supply chain"],
    "thesaurus": ["Software-Herkunftsnachweis", "Build-Provenance", "Artefakt-Attestation"],
    "sources": [{"title": "SLSA – Build Track", "url": "https://slsa.dev/spec/v1.1/levels"}]
  },
  {
    "id": "learning-ssr-paper-2603-00409",
    "term": "SSR-Paper arXiv:2603.00409",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Quant / Pro",
    "shortDefinition": "Preprint „SSR: Pushing the Limit of Spatial Intelligence with Structured Scene Reasoning“, eingereicht am 28. Februar 2026.",
    "detailedExplanation": "Das Paper verbindet vorab ausgerichtete 2D-Visual-Semantik mit 3D-Geometrie durch leichte Cross-Modal-Addition und Token-Interleaving. Es erzeugt Scene-Graph-Strukturen als lokale Relationstripel und berichtet für ein 7B-Modell 73,9 auf VSI-Bench. Der Preprint nennt diese SSR-Architektur; Grok 4.6 oder Grok 4.20 sind keine ausgewiesene Basis des Papers.",
    "formulaOrRule": "2D-Semantik + 3D-Merkmale + lokale Relationstripel → strukturiertes räumliches Gerüst.",
    "practicalExample": "Eine Literaturkarte trennt Paper-Methodik, berichtete Benchmarkwerte und spätere mögliche SSR-Anwendungen mit anderen Modellen.",
    "keyTakeaway": "Paper-Evidence und spätere Produktintegration dürfen nicht vermischt werden.",
    "searchTags": ["SSR Paper 2603.00409", "arXiv 2603.00409", "Structured Scene Reasoning paper", "VSI-Bench 73.9", "7B spatial model", "scene graph"],
    "thesaurus": ["SSR-2603.00409", "Structured-Scene-Reasoning-Paper", "SSR-Spatial-Intelligence-Preprint"],
    "sources": [{"title": "arXiv:2603.00409", "url": "https://arxiv.org/abs/2603.00409"}]
  },
  {
    "id": "learning-grok-4-model-line",
    "term": "Grok 4.6 und Grok 4.20",
    "category": "AI_MODELS",
    "categoryLabel": "KI & Scoring-Modelle",
    "level": "Fortgeschritten",
    "shortDefinition": "Zwei veröffentlichte xAI-Modellstände mit unterschiedlichen Einsatzprofilen: Grok 4.6 für langlaufende agentische Arbeit und Grok 4.20 mit Single-/Multi-Agent-Modi.",
    "detailedExplanation": "xAI beschreibt Grok 4.6 als Modell für agentisches Coding, Knowledge Work und visuelle/interactive Projekte. Die Grok-4.20-Systemkarte bewertet Single-Agent- und Multi-Agent-Varianten und weist zugleich auf Grenzen und Risiken hin. Diese Modelle sind mögliche SSR-Anwendungsbausteine, aber keine Grundlage des Papers arXiv:2603.00409. Aktuelle Modellverfügbarkeit, Preise und Ablösung müssen vor Nutzung erneut geprüft werden.",
    "formulaOrRule": "Modell-ID + Systemkarte + API-Fähigkeit + Kosten/Rechte + aufgabenspezifische Evaluation → Auswahl.",
    "practicalExample": "Ein Team vergleicht einen visuellen Agenten-Workflow mit beiden Modellständen, ohne Anbieterbenchmarks als eigene Qualitätsmessung auszugeben.",
    "keyTakeaway": "Modellmarketing, Systemkarte, API-Verfügbarkeit und eigene Evaluation sind getrennte Evidence-Ebenen.",
    "searchTags": ["Grok 4.6", "Grok 4.20", "xAI Grok model family", "multi-agent Grok", "agentic model", "xAI system card"],
    "thesaurus": ["Grok-4-Modellreihe", "xAI-Agentenmodelle", "Grok-4.6/4.20"],
    "sources": [{"title": "xAI – Introducing Grok 4.6", "url": "https://x.ai/news/grok-4-6"}, {"title": "xAI – Grok 4.20 System Card", "url": "https://data.x.ai/2026-04-07-grok-4-20-model-card.pdf"}]
  }
]);
