/**
 * Website background candidates are opt-in. Candidate admission is not a
 * site-wide default, publishing right, or licence for unrelated use.
 */
export const WEBSITE_BACKGROUND_TEMPLATES = [
  {
    id: 'ny-skyline',
    status: 'candidate',
    imagePath: '/assets/ny-skyline-hell.jpg',
    sha256: '1c41fcedc9e324b9a43959bd2cc8b069e26e1c122c3cb469e544fee79582afe0',
    sourcePullRequest: 1374,
    scope: ['bundle-compact:homepage', 'bundle-compact:analytics', 'bundle-compact:studio'],
    decorative: true,
  },
] as const;

export function resolveWebsiteBackgroundTemplate(id: string, scope: string) {
  return WEBSITE_BACKGROUND_TEMPLATES.find(candidate =>
    candidate.id === id && candidate.scope.some(allowed => allowed === scope)
  ) ?? null;
}
