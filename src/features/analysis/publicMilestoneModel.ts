import { readPublicMilestone, TOPICS } from '../../data/milestoneNews.ts';

// Public-only editorial projection. No API, personal data or progress estimates.
export function projectPublicMilestone(input: unknown) {
  if (input === null || typeof input !== 'object' ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(input))) return null;
  const keys = Reflect.ownKeys(input);
  const fields = ['edition', 'topics', 'backgroundTemplateId', 'dependencyNote'];
  if (keys.some(key => typeof key !== 'string' || !fields.includes(key) ||
      !Object.getOwnPropertyDescriptor(input, key)?.enumerable ||
      !Object.hasOwn(Object.getOwnPropertyDescriptor(input, key)!, 'value'))) return null;
  if (!Object.hasOwn(input, 'edition') || !Object.hasOwn(input, 'topics')) return null;
  const clean: Record<string, unknown> = Object.create(null);
  for (const key of keys) clean[key as string] = Object.getOwnPropertyDescriptor(input, key)!.value;
  const topics = clean.topics;
  if (!Array.isArray(topics) || Object.getPrototypeOf(topics) !== Array.prototype ||
      topics.length < 1 || topics.length > 4 ||
      Reflect.ownKeys(topics).length !== topics.length + 1) return null;
  for (let i = 0; i < topics.length; i++) {
    const field = Object.getOwnPropertyDescriptor(topics, String(i));
    if (!field?.enumerable || !Object.hasOwn(field, 'value') ||
        typeof field.value !== 'string' || !Object.hasOwn(TOPICS, field.value)) return null;
  }
  clean.topics = [...topics];
  const record = readPublicMilestone(clean);
  if (!record) return null;
  return {
    edition: record.edition,
    cards: record.topics.map(topic => ({
      label: TOPICS[topic].label,
      detail: TOPICS[topic].detail,
      color: TOPICS[topic].color,
    })),
    securityMaintenance: record.dependencyNote === 'verified-security-maintenance',
  };
}
