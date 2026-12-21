import { resolveWebsiteContentBackground, type WebsiteContentBackgroundId } from './websiteBackgroundTemplates.ts';

// Public News HUB boundary: fixed editorial vocabulary, calendar day and an optional allowlisted backdrop.
// Untrusted PR text, IDs, paths, URLs, author names and metadata never enter this projection.
export const TOPICS = {
  compact: { label: 'Klarere Angebotsübersicht', color: '#67e8f9', detail: 'Die Compact-Übersicht bündelt zusammengehörige PDF-Angebote. Eine vorbereitete Kaufoption ist noch kein freigeschalteter Checkout.' },
  guidance: { label: 'Geführte Arbeitsabläufe', color: '#c4b5fd', detail: 'Die Entwicklung konzentriert sich auf eine übersichtlichere Workbench und nachvollziehbare nächste Schritte.' },
  learning: { label: 'Lernen mit Beispielen', color: '#f9a8d4', detail: 'Lerninhalte erläutern Datenpipelines und Prüfschritte anhand konkreter Beispiele.' },
  resilience: { label: 'Wiederanlauf und Wartung', color: '#fcd34d', detail: 'Bei der technischen Weiterentwicklung stehen überprüfbare Wiederanläufe und weniger Altkomponenten im Fokus.' },
  overview: { label: 'Pflege und Verbesserungen', color: '#86efac', detail: 'Die jüngste Entwicklungsrunde bündelt Pflegearbeiten. Sie ist keine Zusage produktiver Verfügbarkeit.' },
} as const;

export type MilestoneTopic = keyof typeof TOPICS;
export type PublicMilestone = { edition: string; topics: MilestoneTopic[]; backgroundTemplateId?: WebsiteContentBackgroundId; dependencyNote?: 'verified-security-maintenance' };
export const MILESTONE_GRAPHIC = '/learning/editorial/news-milestone.svg';

export function readPublicMilestone(input: unknown): PublicMilestone | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { edition, topics, backgroundTemplateId, dependencyNote } = input as Partial<PublicMilestone>;
  const hasBackground = Object.hasOwn(input, 'backgroundTemplateId');
  const hasDependencyNote = Object.hasOwn(input, 'dependencyNote');
  const fields = ['edition','topics', ...(hasBackground ? ['backgroundTemplateId'] : []),
    ...(hasDependencyNote ? ['dependencyNote'] : [])].sort().join(',');
  if (Object.keys(input).sort().join(',') !== fields ||
      (hasDependencyNote && dependencyNote !== 'verified-security-maintenance') ||
      (hasBackground && !resolveWebsiteContentBackground(backgroundTemplateId)) ||
      typeof edition !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(edition) ||
      !Number.isFinite(Date.parse(edition)) || new Date(edition).toISOString().slice(0, 10) !== edition ||
      !Array.isArray(topics) || topics.length === 0 || topics.length > 4 ||
      topics.some(key => typeof key !== 'string' || !Object.hasOwn(TOPICS, key)) ||
      new Set(topics).size !== topics.length) return null;
  return { edition, topics: [...topics], ...(backgroundTemplateId ? { backgroundTemplateId } : {}), ...(dependencyNote ? { dependencyNote } : {}) };
}
