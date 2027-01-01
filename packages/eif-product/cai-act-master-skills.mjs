export const masterSkills = Object.freeze([{"id":"security","domain":"TRUST","name":"Security Intelligence","keywords":["CVE","security","sicherheit","threat"],"instruction":"Inventarisiere Angriffsfläche und Versionen; korreliere Schwachstellen mit tatsächlicher Exposition; priorisiere Fixes und prüfe Negativfälle.","example":"CVE in Container prüfen","availability":"PLANNING_ONLY"},{"id":"governance","domain":"TRUST","name":"Governance Intelligence","keywords":["governance","merge","autorisierung","policy"],"instruction":"Lies geltende Regeln; prüfe Scope, Identität und Freigabe; dokumentiere HOLDs vor Mutation.","example":"Merge Admission prüfen","availability":"PLANNING_ONLY"},{"id":"evidence","domain":"TRUST","name":"Evidence Intelligence","keywords":["evidence","sha","readback","nachweis"],"instruction":"Binde Nachweise an Quelle, Revision und Zeitpunkt; trenne Beobachtung von Behauptung; markiere Lücken.","example":"Deployment-SHA korrelieren","availability":"PLANNING_ONLY"},{"id":"quality","domain":"TRUST","name":"Quality Intelligence","keywords":["test","regression","qa","accessibility"],"instruction":"Definiere Abnahmekriterien; prüfe positive und negative Fälle; melde tatsächliche Ergebnisse.","example":"Mobile Regression prüfen","availability":"PLANNING_ONLY"},{"id":"legal","domain":"TRUST","name":"Legal Intelligence","keywords":["legal","lizenz","datenschutz","recht"],"instruction":"Bestimme Rechtsraum und Quellen; prüfe Lizenzbedingungen; kennzeichne Unsicherheit und Beratungsbedarf.","example":"OSS-Lizenz prüfen","availability":"PLANNING_ONLY"},{"id":"engineering","domain":"PLATFORM","name":"Software Engineering","keywords":["code","implement","software","git","bug"],"instruction":"Reproduziere Fehler; begrenze Patch; prüfe Tests und Rückweg vor Commit.","example":"Bug reparieren","availability":"PLANNING_ONLY"},{"id":"cloud","domain":"PLATFORM","name":"Cloud Infrastructure","keywords":["render","docker","cloud","deploy","network"],"instruction":"Ermittle Runtime und Konfiguration; plane minimalen reversiblen Patch; prüfe Health und Kosten.","example":"Docker Build optimieren","availability":"PLANNING_ONLY"},{"id":"database","domain":"PLATFORM","name":"Database Intelligence","keywords":["supabase","postgres","sql","database"],"instruction":"Prüfe Schema, Rechte und Transaktionen; teste Migration isoliert; sichere Rückweg.","example":"RPC absichern","availability":"PLANNING_ONLY"},{"id":"mcp","domain":"PLATFORM","name":"MCP & API Intelligence","keywords":["mcp","oauth","api","host"],"instruction":"Prüfe dokumentierte Verträge, Schemas und Scopes; teste Fehlerfälle ohne Rechteausweitung.","example":"MCP Resource prüfen","availability":"PLANNING_ONLY"},{"id":"operations","domain":"PLATFORM","name":"Operations Intelligence","keywords":["monitor","recovery","ci","operations"],"instruction":"Korreliere Logs und Revision; lokalisiere Fehler; verifiziere Wiederherstellung.","example":"CI Fehler analysieren","availability":"PLANNING_ONLY"},{"id":"automation","domain":"PLATFORM","name":"Automation Intelligence","keywords":["automation","schedule","workflow","orchestration"],"instruction":"Definiere Trigger, Idempotenz und Stop; prüfe Autorisierung und Kosten.","example":"Workflow planen","availability":"PLANNING_ONLY"},{"id":"prompt","domain":"PRODUCT","name":"Prompt Intelligence","keywords":["prompt","reflection","skill"],"instruction":"Trenne Ziel, Kontext und Grenzen; wähle passende Fähigkeiten; verbessere Prompt anhand belegter Ergebnisse.","example":"Resume-Prompt optimieren","availability":"PLANNING_ONLY"},{"id":"blueprint","domain":"PRODUCT","name":"Enterprise Blueprint","keywords":["architecture","blueprint","architektur"],"instruction":"Erfasse Anforderungen und Abhängigkeiten; vergleiche Alternativen; dokumentiere Entscheidung und Abnahme.","example":"Systementwurf erstellen","availability":"PLANNING_ONLY"},{"id":"scorer","domain":"PRODUCT","name":"Enterprise Scorer","keywords":["score","kpi","bewertung"],"instruction":"Definiere Skala und Gewichtung; prüfe Datenabdeckung; unterlasse unbelegte Gesamtwerte.","example":"Qualität bewerten","availability":"PLANNING_ONLY"},{"id":"product","domain":"PRODUCT","name":"Product Intelligence","keywords":["product","roadmap","produkt"],"instruction":"Priorisiere Nutzerbedarf und Wirkung; definiere kleinsten testbaren Slice; prüfe Erfolgskriterien.","example":"Roadmap priorisieren","availability":"PLANNING_ONLY"},{"id":"design","domain":"PRODUCT","name":"Design Intelligence","keywords":["figma","design","ux","motion"],"instruction":"Erfasse Nutzerfluss und Designsystem; entwirf zugängliche Varianten; prüfe mobile Darstellung.","example":"UI entwerfen","availability":"PLANNING_ONLY"},{"id":"web","domain":"PRODUCT","name":"Web Intelligence","keywords":["website","web","frontend"],"instruction":"Prüfe Struktur, Navigation und Performance; implementiere zugängliche Änderungen; teste Browser.","example":"Website verbessern","availability":"PLANNING_ONLY"},{"id":"data","domain":"PRODUCT","name":"Data Intelligence","keywords":["data","analytics","chart","daten"],"instruction":"Prüfe Herkunft und Datenqualität; berechne reproduzierbar; visualisiere Unsicherheit.","example":"Kennzahlen analysieren","availability":"PLANNING_ONLY"},{"id":"knowledge","domain":"PRODUCT","name":"Knowledge Intelligence","keywords":["notion","knowledge","wiki","wissen"],"instruction":"Ordne Quellen; trenne Fakten und Entscheidungen; dokumentiere nachvollziehbar.","example":"Engineering Wiki erstellen","availability":"PLANNING_ONLY"},{"id":"learning","domain":"PRODUCT","name":"Learning Intelligence","keywords":["learning","vocabulary","lernen"],"instruction":"Ermittle Lernziel; erkläre mit Beispiel; prüfe Verständnis und passe Schwierigkeit an.","example":"Architektur lernen","availability":"PLANNING_ONLY"},{"id":"update","domain":"PRODUCT","name":"Update Intelligence","keywords":["update","release","version","catalog"],"instruction":"Vergleiche Versionen und Quellen; prüfe Kompatibilität; trenne Release von Runtime.","example":"Release abnehmen","availability":"PLANNING_ONLY"},{"id":"market","domain":"MARKET","name":"Market Intelligence","keywords":["market","research","competitor","markt"],"instruction":"Definiere Markt und Segment; trianguliere Quellen; kennzeichne Hypothesen.","example":"Wettbewerb analysieren","availability":"PLANNING_ONLY"},{"id":"sales","domain":"MARKET","name":"Sales Intelligence","keywords":["sales","crm","lead","pipeline"],"instruction":"Qualifiziere Bedarf und Evidenz; priorisiere Chancen; entwirf nächste Aktion ohne Versand.","example":"Pipeline prüfen","availability":"PLANNING_ONLY"},{"id":"monetization","domain":"GROWTH","name":"Monetization Intelligence","keywords":["stripe","billing","pricing","gumroad"],"instruction":"Prüfe Angebot, Preis und Entitlement; trenne Test und Live; keine Zahlung ohne Freigabe.","example":"Produktpreis planen","availability":"PLANNING_ONLY"},{"id":"marketing","domain":"GROWTH","name":"Marketing Intelligence","keywords":["marketing","campaign","ads","conversion"],"instruction":"Definiere Zielgruppe und Messung; entwirf Kampagne; prüfe Kosten und Freigabe.","example":"Kampagne entwerfen","availability":"PLANNING_ONLY"},{"id":"seo","domain":"GROWTH","name":"SEO & AI Visibility","keywords":["seo","keyword","visibility"],"instruction":"Prüfe Indexierung und Suchintention; priorisiere belegte Verbesserungen; messe Wirkung.","example":"SEO Audit","availability":"PLANNING_ONLY"},{"id":"media","domain":"GROWTH","name":"Media Intelligence","keywords":["youtube","video","media","social"],"instruction":"Plane Format und Story; prüfe Asset-Rechte; entwirf ohne automatische Veröffentlichung.","example":"Shorts planen","availability":"PLANNING_ONLY"},{"id":"finance","domain":"MARKET","name":"Financial Intelligence","keywords":["finance","accounting","budget","finanz"],"instruction":"Prüfe Annahmen und Einheiten; berechne Szenarien; kennzeichne Risiken.","example":"Budget modellieren","availability":"PLANNING_ONLY"},{"id":"document","domain":"WORKSPACE","name":"Document Intelligence","keywords":["pdf","document","presentation","template"],"instruction":"Bestimme Zielgruppe und Format; strukturiere Inhalt; prüfe Layout und Vollständigkeit.","example":"Bericht erstellen","availability":"PLANNING_ONLY"},{"id":"workspace","domain":"WORKSPACE","name":"Workspace Intelligence","keywords":["drive","dropbox","sheets","file","workspace"],"instruction":"Identifiziere Ziel und Rechte; erhalte vorhandene Daten; verifiziere Änderungen per Readback.","example":"Datei ablegen","availability":"PLANNING_ONLY"}].map(s=>Object.freeze({...s,keywords:Object.freeze(s.keywords)})));
// Keep helpers inside this function: the private Workbench serializes it into its client bundle.
export function routeMasterSkills(input, options = {}) {
  const tokenize = value => value.normalize('NFKC').toLowerCase().replace(/ß/g, 'ss')
    .normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu) ?? [];
  const synonyms = {
    security: ['bedrohungsmodell', 'threat model', 'schwachstelle', 'vulnerability', 'angriffsfläche', 'security audit'],
    governance: ['merge admission', 'freigaberegeln', 'approval policy', 'approval gates'],
    evidence: ['deployment sha', 'belegkette', 'proof of deployment', 'verify release identity'],
    quality: ['browser testen', 'browser tests', 'mobile ansicht testen', 'abnahmetest', 'regression tests', 'barrierefreiheit prüfen', 'acceptance criteria'],
    legal: ['nutzungsrechte', 'lizenzbedingungen', 'license terms', 'copyright'],
    engineering: ['ci reparieren', 'fehlgeschlagene checks', 'fix failing checks', 'review kommentare', 'fehlerbehebung', 'fix a bug', 'debug build', 'quellcode ändern'],
    cloud: ['auf render bereitstellen', 'container build', 'hosting', 'deployment infrastructure', 'container image'],
    database: ['rpc', 'datenbank', 'query permissions', 'database migration'],
    mcp: ['chatgpt app', 'chatgpt plugin', 'tool schema', 'connector scopes', 'modellkontextprotokoll', 'oauth scopes'],
    operations: ['betrieb', 'production incident', 'observability', 'logs'],
    automation: ['zeitgesteuert', 'scheduled job', 'wiederkehrend', 'recurring job'],
    prompt: ['anweisung umformulieren', 'rewrite instructions', 'prompt verbessern', 'arbeitsanweisung schärfen'],
    blueprint: ['systementwurf', 'architekturentscheidung', 'system design', 'technical architecture'],
    scorer: ['qualität bewerten', 'bewertungsraster', 'weighted rubric', 'scorecard'],
    product: ['funktionsumfang', 'feature priorities', 'feature backlog', 'nutzerbedarf'],
    design: ['ui', 'oberfläche', 'interface design', 'interaction design'],
    web: ['startseite', 'landing page', 'webseite', 'web performance'],
    data: ['kennzahlen', 'dataset', 'datenqualität', 'data analysis'],
    knowledge: ['openai dokumentation', 'openai documentation', 'wissensbasis', 'handbuch', 'knowledge base', 'internal documentation'],
    learning: ['lernen', 'lernziel', 'study plan', 'teach me', 'architektur lernen'],
    update: ['versionsabgleich', 'verify updates', 'compatibility update', 'versionswechsel'],
    market: ['wettbewerb', 'zielmarkt', 'market size', 'market research'],
    sales: ['verkaufsgespräch', 'leads', 'qualify leads', 'sales pipeline'],
    monetization: ['produktpreis', 'preismodell', 'paid plan', 'subscription pricing'],
    marketing: ['kampagne', 'werbetext', 'campaign planning', 'market a launch'],
    seo: ['suchmaschine', 'suchintention', 'search ranking', 'search indexing'],
    media: ['shorts', 'videodreh', 'storyboard', 'video script'],
    finance: ['kostenrechnung', 'cashflow', 'cost estimate', 'financial forecast'],
    document: ['bericht', 'präsentation', 'report', 'export a report'],
    workspace: ['datei', 'ordner', 'organize files', 'shared folder'],
  };
  const allowed = skill => !Array.isArray(options?.domains) || options.domains.includes(skill.domain);
  const makeResult = (primary, supporting = []) => ({
    primary, supporting, mandatory: ['security', 'governance', 'evidence'],
    execution: 'NOT_EXECUTED', authorityGranted: false,
  });
  // An explicit choice wins, but an unknown identifier cannot become a skill.
  if (typeof options?.primarySkillId === 'string') {
    return makeResult(masterSkills.some(s => allowed(s) && s.id === options.primarySkillId) ? options.primarySkillId : null);
  }
  if (typeof input !== 'string' || input.length > 8192) return makeResult(null);
  // Curated identifiers from github.com/openai/skills/skills/.curated.
  // Local recommendations only. No installation, discovery or provider calls.
  const catalog = {
    'aspnet-core': 'engineering',
    'chatgpt-apps': 'mcp',
    'cli-creator': 'engineering',
    'cloudflare-deploy': 'cloud',
    'define-goal': 'prompt',
    'figma': 'design',
    'figma-code-connect-components': 'design',
    'figma-create-design-system-rules': 'design',
    'figma-create-new-file': 'design',
    'figma-generate-design': 'design',
    'figma-generate-library': 'design',
    'figma-implement-design': 'engineering',
    'figma-use': 'design',
    'gh-address-comments': 'engineering',
    'gh-fix-ci': 'engineering',
    'hatch-pet': 'design',
    'jupyter-notebook': 'data',
    'linear': 'workspace',
    'migrate-to-codex': 'engineering',
    'netlify-deploy': 'cloud',
    'notion-knowledge-capture': 'knowledge',
    'notion-meeting-intelligence': 'workspace',
    'notion-research-documentation': 'knowledge',
    'notion-spec-to-implementation': 'engineering',
    'openai-docs': 'knowledge',
    'pdf': 'document',
    'playwright': 'quality',
    'playwright-interactive': 'quality',
    'render-deploy': 'cloud',
    'screenshot': 'quality',
    'security-best-practices': 'security',
    'security-ownership-map': 'security',
    'security-threat-model': 'security',
    'sentry': 'operations',
    'speech': 'media',
    'transcribe': 'media',
    'vercel-deploy': 'cloud',
    'winui-app': 'engineering',
    'yeet': 'engineering',
  };
  const request = input.normalize('NFKC').trim().toLowerCase();
  // Only an explicit leading $skill or an exact catalog name selects a route.
  const name = request.startsWith('$') ? request.slice(1).split(/\s/, 1)[0] : request;
  if (request.startsWith('$') || Object.hasOwn(catalog, name)) {
    const id = Object.hasOwn(catalog, name) ? catalog[name] : null;
    return makeResult(masterSkills.some(s => s.id === id && allowed(s)) ? id : null);
  }
  const words = tokenize(input);
  const singles = new Set(words);
  const phrase = ' ' + words.join(' ') + ' ';
  const ranked = masterSkills.filter(allowed).map(skill => {
    let score = 0;
    const terms = new Set([...skill.keywords, ...(synonyms[skill.id] ?? [])]
      .map(value => tokenize(value).join(' ')).filter(Boolean));
    for (const term of terms) {
      if (term.includes(' ')) score += phrase.includes(' ' + term + ' ') ? 3 : 0;
      else if (singles.has(term)) score += 1;
    }
    return { id: skill.id, score };
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
  // No guess on a tie: callers can ask for or preserve an explicit choice.
  if (!ranked.length || ranked[0].score === ranked[1]?.score) return makeResult(null);
  return makeResult(ranked[0].id, ranked.slice(1, 3).map(item => item.id));
}
