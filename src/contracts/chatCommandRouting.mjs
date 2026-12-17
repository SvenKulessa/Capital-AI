// Pure advisory command normalization shared by the existing skill router and copy-only chat prompts.
// This module cannot authorize work, call tools, start LangGraph, or perform a Healthz probe.
import { classifyAdaptiveIntent } from './adaptive-skill-intent.mjs';

export function parseChatCommand(task, config) {
  if (typeof task !== 'string' || task.length > 8192) {
    throw new TypeError('task must be a string of at most 8192 characters');
  }
  const kinds = ['execute', 'resume', 'audit', 'plan', 'healthz'];
  const commandPattern = /^\/[a-z][a-z0-9-]*$/;
  if (config?.schema !== 'CAPITAL_AI_CHAT_COMMAND_ROUTING@1' ||
      config.authority !== 'AGENTS.md' || config.permissionExpansion !== false ||
      !config.commands || Object.keys(config.commands).length !== kinds.length ||
      kinds.some(kind => !Object.hasOwn(config.commands, kind) ||
        typeof config.commands[kind] !== 'string' || !commandPattern.test(config.commands[kind])) ||
      new Set(Object.values(config.commands)).size !== kinds.length ||
      !config.aliases || Array.isArray(config.aliases) || typeof config.aliases !== 'object' ||
      Object.entries(config.aliases).some(([tag, kind]) =>
        !commandPattern.test(tag) || Object.values(config.commands).includes(tag) ||
        !['execute', 'audit', 'focus'].includes(kind))) {
    throw new TypeError('invalid non-authorizing chat command profile');
  }
  const canonical = new Map(kinds.map(kind => [config.commands[kind], kind]));
  const tags = [];
  const unknownTags = [];
  let rest = task.trim();
  // Only an explicit leading, bounded command block is parsed. The original task
  // is never rewritten or executed; quoted mentions and path-like text are not commands.
  const leading = /^(\/[A-Za-z][A-Za-z0-9-]*|SOLO2)(?=$|[ \t\r\n·])/i;
  while (rest) {
    const match = leading.exec(rest);
    if (!match) break;
    const tag = match[1].toLowerCase() === 'solo2' ? config.commands.execute : match[1].toLowerCase();
    if (!canonical.has(tag) && !Object.hasOwn(config.aliases, tag)) {
      if (!tags.length) return null;
      if (!unknownTags.includes(tag)) unknownTags.push(tag);
    } else if (!tags.includes(tag)) {
      tags.push(tag);
    }
    rest = rest.slice(match[0].length).replace(/^[ \t\r\n·]+/, '');
  }
  if (!tags.length) return null;
  const explicit = tags.filter(tag => canonical.has(tag)).map(tag => canonical.get(tag));
  const focusTags = tags.filter(tag => Object.hasOwn(config.aliases, tag));
  // The canonical leading block is the only command selector. The shared
  // lexical classifier can narrow this advisory route, never authorize it.
  const canonicalResume = explicit.includes('resume');
  const canonicalAction = explicit.includes('execute') || focusTags.some(tag => config.aliases[tag] === 'execute');
  const intent = classifyAdaptiveIntent(task, { inputOrigin: 'CURRENT_USER', modeCeiling: 'ACTIVE_CONSERVATIVE', canonicalResume, canonicalAction });
  const unsafeIntent = intent.negationDetected || intent.reasons.includes('AMBIGUOUS_TEXT');
  const narrowReadOnly = ['READ_ONLY_SHADOW','READ_ONLY','LOCAL_ONLY'].includes(intent.advisoryMode);
  // Machine-readable restrictive scope flags may only narrow the advisory route.
  const scopePlan = /(?:^|[·;\r\n])\s*(?:MODE\s*=\s*)?PLAN_ONLY(?=\s*(?:[·;.\r\n]|$))/i.test(rest) || intent.advisoryMode === 'PLAN_ONLY';
  const scopeReadOnly = /(?:^|[·;\r\n])\s*(?:MODE\s*=\s*)?READ_ONLY(?=\s*(?:[·;.\r\n]|$))/i.test(rest) || ((canonicalResume || canonicalAction) && narrowReadOnly);
  const conflict = unknownTags.length > 0 || ((scopePlan || explicit.includes('plan')) && explicit.includes('healthz'));
  // Explicit restrictive modes win. Legacy security/quality aliases are focus
  // within an explicit execution request, and advisory read-only when used alone.
  const kind = conflict ? null
    : scopePlan || explicit.includes('plan') ? 'plan'
    : unsafeIntent ? 'audit'
    : explicit.includes('healthz') ? 'healthz'
    : scopeReadOnly || explicit.includes('audit') ? 'audit'
    : canonicalResume ? 'resume'
    : explicit.includes('execute') || focusTags.some(tag => config.aliases[tag] === 'execute') ? 'execute'
    : 'audit';
  return {
    schema: config.schema,
    authority: 'ADVISORY_ONLY',
    status: conflict || unsafeIntent ? 'REVIEW_REQUIRED' : 'ADVISORY_ROUTE',
    kind,
    canonicalCommand: kind === null ? null : config.commands[kind],
    mode: kind === 'plan' ? 'PLAN_ONLY' : kind === 'execute' || kind === 'resume' ? 'REQUEST_EXECUTION' : 'READ_ONLY',
    tags, focusTags, unknownTags, resumeRequested: canonicalResume && !conflict && !unsafeIntent,
    researchDepth: intent.researchDepth, intentModeCeiling: intent.advisoryMode,
    restrictions: intent.restrictions, requiresRuntimeRevalidation: true,
    permissionExpansion: false,
    executionStarted: false,
    runtimeActivation: 'NOT_PROVEN'
  };
}
