/** Supplemental exercises over existing public vocabulary IDs. No profiling, entitlements, workflow transitions or provider calls. */
import lifecycle from '../contracts/growth/IDEA_TO_REVENUE_LIFECYCLE@1.json' with { type: 'json' };
import vocabulary from './researched-vocabulary.json' with { type: 'json' };

const profiles = Object.freeze({
  'growth-product-lifecycle': ['Starter', 'en-US', 'Product lifecycle', 'PRO-dukt LAIF-sai-kel (Annäherung)',
    'GOV.UK Service Manual: Agile delivery', 'https://www.gov.uk/service-manual/agile-delivery',
    'Welches Nutzerproblem muss belegt sein, bevor du den CAI-Clipboard-Demoablauf ausbaust?',
    'Die Zielgruppe muss denselben Textbaustein regelmäßig wieder suchen. Belege das z. B. mit konkreten beobachteten Abläufen, nicht mit einer vermuteten Zahlungsbereitschaft.',
    ['produktlebenszyklus', 'product lifecycle']],
  'growth-sipoc': ['Starter', 'de-DE', 'S I P O C', 'S–I–P–O–C; hier einzeln gesprochen',
    'ASQ: SIPOC+CM Diagram', 'https://asq.org/quality-resources/sipoc',
    'Grenze einen Demo-Workflow ein: Wer liefert welchen Input, und wer braucht welches Ergebnis?',
    'Beispiel: Entwickler liefert ein synthetisches Snippet; der Ablauf prüft es; die Demo zeigt einen Textentwurf für denselben Entwickler.',
    ['sipoc']],
  'growth-pdca': ['Starter', 'de-DE', 'P D C A', 'P–D–C–A; Buchstaben einzeln',
    'Lean Enterprise Institute: PDCA', 'https://www.lean.org/lexicon-terms/pdca/',
    'Welche Beobachtung entscheidet, ob ein neuer Demo-CTA bleiben soll?',
    'Miss, ob Tester die Demo ohne Hinweis finden und korrekt als Vorschau verstehen. Erst dann beibehalten, nachbessern oder zurücknehmen.',
    ['pdca', 'plan do check act']],
  'growth-value-stream-mapping': ['Elite', 'en-US', 'Value stream mapping', 'WAL-ju striem MÄ-ping (Annäherung)',
    'Lean Enterprise Institute: Value Stream Mapping', 'https://www.lean.org/lexicon-terms/value-stream-mapping/',
    'Welche zwei Zeiten trennst du zwischen Recherche, Demo-Anfrage und Freigabe?',
    'Bearbeitungszeit und Wartezeit getrennt erfassen. Zuerst den tatsächlich beobachteten Ist-Ablauf zeichnen, dann einen Soll-Ablauf.',
    ['wertstromanalyse', 'value stream mapping']],
  'growth-conversion-rate': ['Elite', 'en-US', 'Conversion rate', 'ken-WÖR-schen reit (Annäherung)',
    'GOV.UK Service Manual: Completion rate', 'https://www.gov.uk/service-manual/measuring-success/measuring-completion-rate',
    'Von 25 eingeladenen Testern finden 10 die Demo. Was ist die Rate, und was verrät sie nicht?',
    '10÷25 = 40 % für diese Aufgabe und Gruppe. Das belegt weder Zahlungsbereitschaft noch allgemeine Produktnachfrage.',
    ['conversion rate', 'conversion-rate', 'abschlussquote']],
  'growth-dmaic': ['Enterprise', 'de-DE', 'D M A I C', 'D–M–A–I–C; hier einzeln gesprochen',
    'ASQ: DMAIC', 'https://asq.org/quality-resources/dmaic',
    'Wie gehst du vor, wenn ein bestehender Demo-Workflow wiederholt am selben Übergabepunkt scheitert?',
    'Grenze das Problem ein, miss den bisherigen Ablauf, überprüfe Ursachen, teste eine gezielte Änderung und kontrolliere anschließend, ob der Fehler zurückkehrt.',
    ['dmaic']],
  'server-side-rendering': ['Enterprise', 'en-US', 'Server side rendering', 'SÖR-wer said REN-der-ing (Annäherung)',
    'React: Server React DOM APIs', 'https://react.dev/reference/react-dom/server',
    'Wie weist du für einen Zero-Code-Entwurf nach, dass sein Inhalt serverseitig verfügbar ist?',
    'Lies den rohen HTTP-Body und prüfe Überschrift, Kernaussage und Linkziel. Vergleiche anschließend mit der Browseransicht. Ein Snapshot ist noch kein Beleg für gemeinsame React-Hydration oder Multi-Cloud-Betrieb.',
    ['server side rendering', 'serverseitiges rendering']],
});

const stableIds = Object.keys(profiles);
const terms = new Map(vocabulary.filter(term => stableIds.includes(term.id)).map(term => [term.id, term]));
const canonicalTerms = new Map(lifecycle.terminology.map(term => [term.vocabularyId, term]));
const phases = new Map(lifecycle.phases.map(phase => [phase.id, phase.name]));
const levels = ['Starter', 'Elite', 'Enterprise'];
const normalize = text => typeof text === 'string' && text.length <= 120
  ? text.normalize('NFKC').toLocaleLowerCase('de-DE').replace(/[^\p{L}\p{N}]+/gu, ' ').trim() : '';

export function businessLearningProfile(id) {
  if (typeof id !== 'string' || !Object.hasOwn(profiles, id) || !terms.has(id)) return null;
  const [skill, language, spoken, pronunciation, title, url, question, answer] = profiles[id];
  const phaseIds = canonicalTerms.get(id)?.phases ?? [];
  return Object.freeze({
    id, term: terms.get(id).term, skill, language, spoken, pronunciation, question, answer,
    source: Object.freeze({title, url}),
    phases: Object.freeze(phaseIds.map(phase => Object.freeze({id:phase, name:phases.get(phase)}))),
    href: '/vocabulary/' + id, authorityGranted: false,
  });
}
export function listBusinessLearning() {
  return stableIds.map(businessLearningProfile).filter(Boolean);
}
export function lifecycleLearningNextStep(phase, skill) {
  if (!phases.has(phase) || !levels.includes(skill)) return null;
  const eligible = listBusinessLearning().filter(p => p.phases.some(step => step.id === phase))
    .sort((a,b) => a.phases.length - b.phases.length);
  const exact = eligible.find(p => p.skill === skill);
  if (exact) return exact;
  // Do not infer skill from browsing or silently recommend higher levels.
  return [...eligible].sort((a,b) => levels.indexOf(b.skill) - levels.indexOf(a.skill))
    .find(p => levels.indexOf(p.skill) < levels.indexOf(skill)) ?? null;
}
export function isBusinessLearningRequest(task) {
  return typeof task === 'string' && /^Lernpfad:/iu.test(task.trimStart());
}
export function explicitChatLearning(task) {
  if (typeof task !== 'string' || task.length > 150) return null;
  const match = task.trim().match(/^Lernpfad:\s*([^\n\r]+)$/iu);
  if (!match) return null;
  const requested = normalize(match[1]);
  if (!requested) return null;
  const id = stableIds.find(value => profiles[value][8].some(alias => normalize(alias) === requested));
  return businessLearningProfile(id);
}

export function buildBusinessLearningPrompt(id) {
  const profile = businessLearningProfile(id);
  if (!profile) return null;
  return 'Lernübung: ' + profile.term + ' (Übungsniveau ' + profile.skill + '). '
    + 'Stelle mir diese Frage: ' + profile.question
    + ' Warte auf meine Antwort und gib dann kurzes Feedback. Nur synthetisches Beispiel, keine Tools, keine Ausführung und keine Freigabe.';
}

/** Speak only fixed public terms. Never use a default or remote browser voice. */
export function speakBusinessTerm(id, synthesis, Utterance, onFailure) {
  const profile = businessLearningProfile(id);
  if (!profile || !synthesis || typeof Utterance !== 'function') return false;
  try {
    const desired = profile.language.toLowerCase();
    const voices = synthesis.getVoices().filter(voice => voice.localService === true);
    const voice = voices.find(voice => voice.lang.toLowerCase() === desired)
      ?? voices.find(voice => voice.lang.toLowerCase().split('-')[0] === desired.split('-')[0]);
    if (!voice) return false;
    const utterance = new Utterance(profile.spoken);
    utterance.lang = voice.lang;
    utterance.voice = voice;
    utterance.rate = 0.9;
    if (typeof onFailure === 'function') utterance.onerror = onFailure;
    synthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
