/**
 * Modularer Buddy-Typ für den website-integrierten JaJa Buddy.
 *
 * Ein BuddyType bündelt Persona, Module, Skills und Schnellaktionen als
 * typisierte, erweiterbare Definition. Neue Typen werden als zusätzliche
 * Definition in eine Registry aufgenommen, ohne HeroBuddy umzubauen.
 * Unbekannte oder fehlende IDs fallen rückwärtskompatibel auf JaJa zurück.
 * Die JaJa-Prägung bleibt Capital-AI; Modi sind keine neuen Figuren und
 * keine Lizenz an Dritte.
 */

export type BuddyModuleId =
  | 'chat'
  | 'notes'
  | 'capture'
  | 'settings'
  | 'next-steps'
  | 'quick-actions';

export type BuddySkillId =
  | 'explain'
  | 'vocabulary'
  | 'analysis'
  | 'navigation'
  | 'account'
  | 'pricing';

export type BuddyQuickActionId =
  | 'pricing'
  | 'vocabulary'
  | 'analysis'
  | 'whale-radar'
  | 'alerts'
  | 'login'
  | 'notes';

export type BuddyPersona = Readonly<{
  name: string;
  role: string;
  greeting: string;
  disclaimer: string;
}>;

export type BuddyModule = Readonly<{
  id: BuddyModuleId;
  label: string;
}>;

export type BuddySkill = Readonly<{
  id: BuddySkillId;
  label: string;
  /** Normalisierte Stichwörter für die lokale Intent-Erkennung. */
  keywords: readonly string[];
  /** Optionale Schnellaktion, die als Tipp angeboten wird (nie Auto-Navigation). */
  quickActionId?: BuddyQuickActionId;
  hint: string;
}>;

export type BuddyTypeDefinition = Readonly<{
  id: string;
  label: string;
  description: string;
  persona: BuddyPersona;
  modules: readonly BuddyModule[];
  skills: readonly BuddySkill[];
  quickActionIds: readonly BuddyQuickActionId[];
}>;

export type BuddyTypeRegistry = Readonly<{
  defaultType: BuddyTypeDefinition;
  types: readonly BuddyTypeDefinition[];
  resolve: (id?: string | null) => BuddyTypeDefinition;
  has: (id?: string | null) => boolean;
}>;

const DISCLAIMER = 'JaJa erklärt Zusammenhänge. Keine Anlageberatung.';

const ALL_MODULES: readonly BuddyModule[] = [
  { id: 'chat', label: 'Chat' },
  { id: 'notes', label: 'Notizen' },
  { id: 'capture', label: 'Screenshot & Markierung' },
  { id: 'settings', label: 'Einstellungen' },
  { id: 'next-steps', label: 'Nächste Schritte' },
  { id: 'quick-actions', label: 'Schnellaktionen' },
];

const SKILLS: Record<BuddySkillId, BuddySkill> = {
  explain: {
    id: 'explain',
    label: 'Erklären',
    keywords: ['erklaer', 'was ist', 'was bedeutet', 'warum', 'zins', 'bewertung', 'risiko'],
    hint: 'Ich erkläre den Zusammenhang lokal und ohne Kauf- oder Verkaufsempfehlung.',
  },
  vocabulary: {
    id: 'vocabulary',
    label: 'Vocabulary',
    keywords: ['vokabel', 'vocabulary', 'begriff', 'karteikarte', 'lernen', 'quiz'],
    quickActionId: 'vocabulary',
    hint: 'Tipp: Über „Vocabulary“ unten trainierst du den Begriff direkt weiter.',
  },
  analysis: {
    id: 'analysis',
    label: 'Analyse',
    keywords: ['analyse', 'chart', 'screener', 'signal', 'aktie', 'markt'],
    quickActionId: 'analysis',
    hint: 'Tipp: Über „Analyse“ unten öffnest du die passende Auswertung.',
  },
  navigation: {
    id: 'navigation',
    label: 'Navigation',
    keywords: ['wo finde', 'navigation', 'seite', 'oeffnen', 'öffnen', 'hin'],
    hint: 'Tipp: Die Schnellaktionen unten führen direkt zum passenden Modul.',
  },
  account: {
    id: 'account',
    label: 'Konto',
    keywords: ['login', 'konto', 'anmelden', 'profil', 'passwort'],
    quickActionId: 'login',
    hint: 'Tipp: Über „Login“ unten kommst du zu deinem Konto.',
  },
  pricing: {
    id: 'pricing',
    label: 'Tarife',
    keywords: ['preis', 'tarif', 'kosten', 'abo', 'kaufen', 'paket'],
    quickActionId: 'pricing',
    hint: 'Tipp: Über „Tarife“ unten siehst du Preise und Leistungen.',
  },
};

function modules(...ids: BuddyModuleId[]): readonly BuddyModule[] {
  return ALL_MODULES.filter((module) => ids.includes(module.id));
}

function skills(...ids: BuddySkillId[]): readonly BuddySkill[] {
  return ids.map((id) => SKILLS[id]);
}

export const JAJA_BUDDY_TYPE: BuddyTypeDefinition = {
  id: 'jaja',
  label: 'JaJa',
  description: 'Standard-Buddy für Erklärung, Navigation und Plattformhilfe.',
  persona: {
    name: 'JaJa',
    role: 'Chat Buddy',
    greeting:
      'Ja ja. Ich bin JaJa, der Chat Buddy. Ich erkläre Zins, Bewertung und Risiko, ohne Kauf oder Verkauf.',
    disclaimer: DISCLAIMER,
  },
  modules: ALL_MODULES,
  skills: skills('explain', 'vocabulary', 'analysis', 'navigation', 'account', 'pricing'),
  quickActionIds: ['pricing', 'vocabulary', 'analysis', 'whale-radar', 'alerts', 'login', 'notes'],
};

export const JAJA_LEARNING_BUDDY_TYPE: BuddyTypeDefinition = {
  id: 'jaja-lernen',
  label: 'JaJa Lernen',
  description: 'Lern-Modus: Begriffe, Vocabulary und nächste Lernschritte im Fokus.',
  persona: {
    name: 'JaJa',
    role: 'Lern-Buddy',
    greeting:
      'Ja ja. Ich bin JaJa im Lern-Modus. Frag mich nach einem Begriff, ich erkläre ihn und zeige den nächsten Lernschritt.',
    disclaimer: DISCLAIMER,
  },
  modules: modules('chat', 'notes', 'settings', 'next-steps', 'quick-actions'),
  skills: skills('vocabulary', 'explain', 'analysis'),
  quickActionIds: ['vocabulary', 'analysis', 'notes'],
};

export const JAJA_NAVIGATION_BUDDY_TYPE: BuddyTypeDefinition = {
  id: 'jaja-navigation',
  label: 'JaJa Navigation',
  description: 'Navigations-Modus: schnell zum passenden Modul, Konto oder Tarif.',
  persona: {
    name: 'JaJa',
    role: 'Navigations-Buddy',
    greeting:
      'Ja ja. Ich bin JaJa im Navigations-Modus. Sag mir, was du suchst, ich zeige den kürzesten Weg.',
    disclaimer: DISCLAIMER,
  },
  modules: modules('chat', 'settings', 'quick-actions'),
  skills: skills('navigation', 'account', 'pricing', 'vocabulary', 'analysis'),
  quickActionIds: ['pricing', 'vocabulary', 'analysis', 'whale-radar', 'alerts', 'login'],
};

export const BUILTIN_BUDDY_TYPES: readonly BuddyTypeDefinition[] = [
  JAJA_BUDDY_TYPE,
  JAJA_LEARNING_BUDDY_TYPE,
  JAJA_NAVIGATION_BUDDY_TYPE,
];

export const DEFAULT_BUDDY_TYPE_ID = JAJA_BUDDY_TYPE.id;
export const HERO_BUDDY_TYPE_KEY = 'capital_ai_hero_buddy_type_v1';

/**
 * Baut eine Registry und validiert sie fail-fast: doppelte Typ-IDs,
 * doppelte Modul-/Skill-IDs je Typ und leere Definitionen sind Fehler,
 * damit fehlerhafte Erweiterungen nicht still in der UI landen.
 */
export function createBuddyTypeRegistry(
  definitions: readonly BuddyTypeDefinition[] = BUILTIN_BUDDY_TYPES,
  defaultTypeId: string = DEFAULT_BUDDY_TYPE_ID,
): BuddyTypeRegistry {
  if (!definitions.length) throw new Error('BUDDY_TYPE_REGISTRY_EMPTY');
  const byId = new Map<string, BuddyTypeDefinition>();
  for (const definition of definitions) {
    const id = definition.id.trim().toLowerCase();
    if (!id || id !== definition.id) throw new Error(`BUDDY_TYPE_ID_INVALID:${definition.id}`);
    if (byId.has(id)) throw new Error(`BUDDY_TYPE_ID_DUPLICATE:${id}`);
    if (!definition.modules.length) throw new Error(`BUDDY_TYPE_MODULES_EMPTY:${id}`);
    if (!definition.skills.length) throw new Error(`BUDDY_TYPE_SKILLS_EMPTY:${id}`);
    const moduleIds = new Set(definition.modules.map((module) => module.id));
    if (moduleIds.size !== definition.modules.length) {
      throw new Error(`BUDDY_TYPE_MODULE_DUPLICATE:${id}`);
    }
    const skillIds = new Set(definition.skills.map((skill) => skill.id));
    if (skillIds.size !== definition.skills.length) {
      throw new Error(`BUDDY_TYPE_SKILL_DUPLICATE:${id}`);
    }
    byId.set(id, definition);
  }
  const defaultType = byId.get(defaultTypeId) ?? definitions[0];
  return {
    defaultType,
    types: [...definitions],
    resolve: (id) => (id ? byId.get(id.trim().toLowerCase()) ?? defaultType : defaultType),
    has: (id) => Boolean(id && byId.has(id.trim().toLowerCase())),
  };
}

export const buddyTypeRegistry = createBuddyTypeRegistry();

export function resolveBuddyType(id?: string | null): BuddyTypeDefinition {
  return buddyTypeRegistry.resolve(id);
}

export function buddyHasModule(type: BuddyTypeDefinition, moduleId: BuddyModuleId): boolean {
  return type.modules.some((module) => module.id === moduleId);
}

/** Normalisiert Eingaben für Intent-Matching: klein, ohne Umlaute/Sonderzeichen. */
export function normalizeBuddyInput(input: string): string {
  return input
    .toLowerCase()
    .replaceAll('ä', 'ae')
    .replaceAll('ö', 'oe')
    .replaceAll('ü', 'ue')
    .replaceAll('ß', 'ss')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type BuddySkillMatch = Readonly<{
  skill: BuddySkill;
  score: number;
}>;

/**
 * Lokale Intent-Erkennung ohne Modellaufruf: zählt Keyword-Treffer je Skill
 * des aktiven Typs. Kein Treffer = null, die lokale Antwort bleibt unverändert.
 */
export function matchBuddySkill(
  type: BuddyTypeDefinition,
  input: string,
): BuddySkillMatch | null {
  const normalized = ` ${normalizeBuddyInput(input)} `;
  if (normalized.trim().length < 2) return null;
  let best: BuddySkillMatch | null = null;
  for (const skill of type.skills) {
    let score = 0;
    for (const keyword of skill.keywords) {
      const needle = normalizeBuddyInput(keyword);
      if (needle && normalized.includes(needle)) score += needle.includes(' ') ? 2 : 1;
    }
    if (score > 0 && (!best || score > best.score)) best = { skill, score };
  }
  return best;
}

/** Hängt den Skill-Tipp nur an, wenn er nicht schon in der Antwort steht. */
export function withBuddySkillHint(answer: string, match: BuddySkillMatch | null): string {
  if (!match || answer.includes(match.skill.hint)) return answer;
  return `${answer}\n${match.skill.hint}`;
}

/** The notes editor may open a requested capture only when its mode permits it. */
export function buddyCaptureRequestState(allowed: boolean, request: number): boolean | null {
  return !allowed ? false : request > 0 ? true : null;
}

export const MAX_BUDDY_MESSAGES = 50;

/** A delayed session greeting must replace the placeholder within the same history cap. */
export function appendBuddySessionGreeting<T extends { id: string }>(current: readonly T[], greeting: T): T[] {
  return [...current.filter(message => message.id !== 'welcome').slice(-(MAX_BUDDY_MESSAGES - 1)), greeting];
}
