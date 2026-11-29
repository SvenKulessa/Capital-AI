// First-party neutral preview; no third-party character, media, user data or authority.
export function getRaceMissionPreview() {
  return {
    schema: 'CAPITAL_AI_AGENT_RACE_MISSION_PREVIEW@1',
    id: 'digital-trace-001',
    title: 'Mission 001 – Digitale Spur',
    disclaimer: 'Fiktive Spielmission – keine reale Vermisstenmeldung.',
    state: 'PREVIEW_ONLY',
    hashtags: ['#Agentrunner', '#AgentRace', '#CAPITALAI', '#Gaming', '#AIAgents', '#Universe7'],
    hints: [
      { id: 'signal-a', label: 'Signal A', text: 'Ein Signal erreicht die Station vor dem nächsten Signal.' },
      { id: 'signal-b', label: 'Signal B', text: 'Das einzige Signal, das den Prüfwert 7 trägt.' },
      { id: 'signal-c', label: 'Signal C', text: 'Ein Signal ohne bestätigten Prüfwert.' },
    ],
    route: '/agent-race',
    points: null,
    publicationAllowed: false,
    liveVerified: false,
  };
}

// Explicit public task projection; never an assignment, claim or scoring authority.
export function getRaceTaskPreview() {
  const mission = getRaceMissionPreview();
  return {
    schema: 'CAPITAL_AI_AGENT_RACE_TASK_PREVIEW@1',
    missionId: mission.id,
    state: 'PREVIEW_ONLY',
    tasks: [{ id: 'trace-check-001', title: 'Digitale Spur prüfen', description: 'Wähle in der lokalen Spielvorschau das bestätigte Signal.', route: '/agent-race', state: 'PREVIEW_ONLY' }],
    assignmentAvailable: false,
    submissionAvailable: false,
    points: null,
    publicationAllowed: false,
    liveVerified: false,
  };
}

/** GIE offline naming and mission candidates. No trademark clearance or live demand claim. */
const RACE_WORLDS = [
  [
    "cyravox",
    "CYRAVOX",
    "PRODUCT",
    "cyan",
    "Produkt-Schmiede",
    "Blueprint-Hinweis",
    "Welche Eigenschaft belegt eine funktionierende App?",
    "Reproduzierbarer Funktionstest",
    "Eine schöne Vorschau"
  ],
  [
    "veloris",
    "VELORIS",
    "MARKET",
    "violet",
    "Markt-Observatorium",
    "Daten-Hinweis",
    "Welche Quelle ist für einen Vergleich geeigneter?",
    "Datierte und nachvollziehbare Daten",
    "Eine unbelegte Behauptung"
  ],
  [
    "aurelix",
    "AURELIX",
    "GROWTH",
    "gold",
    "Kreativ-Arena",
    "Story-Hinweis",
    "Welches Signal misst echte Nachfrage besser?",
    "Freiwillige bestätigte Teilnahme",
    "Erfundene Reichweite"
  ],
  [
    "myravia",
    "MYRAVIA",
    "RAG",
    "pink",
    "Wissensarchiv",
    "Quellen-Hinweis",
    "Wie prüfst du eine Wissensantwort?",
    "Originalquelle und Kontext lesen",
    "Nur den Titel lesen"
  ],
  [
    "rubraven",
    "RUBRAVEN",
    "TRUST",
    "rose",
    "Sicherheits-Zitadelle",
    "Schutz-Hinweis",
    "Was gehört niemals in einen öffentlichen Prompt?",
    "Private API-Schlüssel",
    "Ein öffentliches Beispiel"
  ],
  [
    "azuronex",
    "AZURONEX",
    "PLATFORM",
    "blue",
    "Technik-Werft",
    "Architektur-Hinweis",
    "Was sichert einen reproduzierbaren Build?",
    "Gepinnte Abhängigkeiten und Tests",
    "Zufällige Versionswechsel"
  ],
  [
    "veridion",
    "VERIDION",
    "QUALITY",
    "green",
    "Evidence-Akademie",
    "Prüf-Hinweis",
    "Was beweist einen erfolgreichen Test?",
    "Nachvollziehbarer Testlauf",
    "Ein selbst vergebenes PASS"
  ]
];
export function getRaceWorlds(){
 return RACE_WORLDS.map(([id,name,role,color,station,perk,question,correct,wrong],index)=>({
 id,name,role,color,station,perk,question,answers:index%2?[wrong,correct]:[correct,wrong],
 state:'TRAINING_ONLY'
 }));
}
export function getRaceWorldCatalog(){
 return {schema:'CAPITAL_AI_RACE_WORLD_CATALOG@1',brand:'RACE3',worlds:getRaceWorlds(),selection:'GIE_OFFLINE_ROLE_MAPPING',trademark:'REVIEW_REQUIRED',liveDemand:null,providerCalls:0,publicationAllowed:false};
}
export function resolveRaceTraining(previous, planetId, answer){
 const validIds=getRaceWorlds().map(p=>p.id);
 if(!Array.isArray(previous)||previous.length>7||new Set(previous).size!==previous.length||previous.some(id=>!validIds.includes(id)))throw Error('RACE_TRAINING_STATE_INVALID');
 const index=RACE_WORLDS.findIndex(p=>p[0]===planetId);
 if(index<0||!Number.isInteger(answer)||answer<0||answer>1)throw Error('RACE_TRAINING_INPUT_INVALID');
 const correct=answer===index%2;
 const completed=correct&&!previous.includes(planetId)?[...previous,planetId]:[...previous];
 return {completed,trainingScore:completed.length*10,correct,liveScore:null,entitlementGranted:false,publicRankingAllowed:false};
}

// Source-pinned 7UniverseFE sector metadata. CAPITAL-AI owns the canonical color values.
const U7_SECTORS = [
  {
    "role": "PRODUCT",
    "station": "Innovation Station",
    "domain": "Produktentwicklung und Programmierung",
    "color": "cyan"
  },
  {
    "role": "MARKET",
    "station": "Market Intelligence Observatory",
    "domain": "Marktforschung und Intelligence",
    "color": "violet"
  },
  {
    "role": "GROWTH",
    "station": "Growth Arena",
    "domain": "Marketing und Social Media",
    "color": "gold"
  },
  {
    "role": "RAG",
    "station": "Knowledge Nexus",
    "domain": "Wissen und Informationssuche",
    "color": "pink"
  },
  {
    "role": "TRUST",
    "station": "Security Citadel",
    "domain": "Sicherheit und Datenschutz",
    "color": "rose"
  },
  {
    "role": "PLATFORM",
    "station": "Technology Command Center",
    "domain": "Infrastruktur und Automatisierung",
    "color": "blue"
  },
  {
    "role": "QUALITY",
    "station": "Verification Academy",
    "domain": "Prüfungen und Benchmarks",
    "color": "green"
  }
];
export function getUniverse7Sectors(){return U7_SECTORS.map(s=>({...s}));}
export function getRaceDiscoveryMetadata(){return {missionId:'FIND_PIPPI_001',fictional:true,promoCode:'SHW7NR',promoStatus:'DEMO_ONLY',sourceSha:'fe505b54fef8978fc2a93b1ca67822c65fd68207',publicationAllowed:false,points:null};}
