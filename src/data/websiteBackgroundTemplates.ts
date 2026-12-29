/**
 * Website-only decorative assets. The legacy Compact surfaces keep their
 * assigned design. The new-content pool is versioned independently.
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
    origin: 'existing-website-template',
  },
  {
    id: 'dolomiten-wolkenmeer',
    status: 'candidate',
    imagePath: '/assets/editorial-backgrounds/dolomiten-wolkenmeer.webp',
    sha256: 'c50f6807ffd9df010218f9aa617202635a1697b49d5f773af73a9968f2d3523c',
    origin: 'ai-generated-for-capital-ai',
    license: 'LicenseRef-CapitalAI-Owned',
    licensedUse: 'CAPITAL-AI_WEBSITE',
    scope: [],
    decorative: true,
  },
  {
    id: 'golden-gate-nebel',
    status: 'candidate',
    imagePath: '/assets/editorial-backgrounds/golden-gate-nebel.webp',
    sha256: '470c2207a141990bb7e16a3e503a43f0085c23ace9595778e8fe49493a53e492',
    origin: 'ai-generated-for-capital-ai',
    license: 'LicenseRef-CapitalAI-Owned',
    licensedUse: 'CAPITAL-AI_WEBSITE',
    scope: [],
    decorative: true,
  },
  {
    id: 'marina-bay-nacht',
    status: 'candidate',
    imagePath: '/assets/editorial-backgrounds/marina-bay-nacht.webp',
    sha256: 'aac52be22356ee28f13fa923259c3fa541cb553060667cf4450a6d28a3092e30',
    origin: 'ai-generated-for-capital-ai',
    license: 'LicenseRef-CapitalAI-Owned',
    licensedUse: 'CAPITAL-AI_WEBSITE',
    scope: [],
    decorative: true,
  },
  {
    id: 'tokio-blaue-stunde',
    status: 'candidate',
    imagePath: '/assets/editorial-backgrounds/tokio-blaue-stunde.webp',
    sha256: '52f8e0c412b13e0f26cbaf6920cbc5a89c3db8de3de630d76d53dc2161317807',
    origin: 'ai-generated-for-capital-ai',
    license: 'LicenseRef-CapitalAI-Owned',
    licensedUse: 'CAPITAL-AI_WEBSITE',
    scope: [],
    decorative: true,
  },
  {
    id: 'wall-street-kurstafel',
    status: 'candidate',
    imagePath: '/assets/editorial-backgrounds/wall-street-kurstafel-leinwaende.webp',
    sha256: 'b7e0901920dbba4606c4d660952119ded7c58b2d726484ab571629a7c76ef2a8',
    origin: 'ai-generated-for-capital-ai',
    rightsStatus: 'NOT_PROVEN',
    delivery: 'build-materialized-base64',
    scope: [],
    decorative: true,
  },
] as const;

export const WEBSITE_CONTENT_BACKGROUND_POOL_V1 = [
  'ny-skyline', 'golden-gate-nebel', 'tokio-blaue-stunde', 'marina-bay-nacht', 'dolomiten-wolkenmeer',
] as const;
export type WebsiteContentBackgroundId = typeof WEBSITE_CONTENT_BACKGROUND_POOL_V1[number];
// V2 appends without reassigning V1 articles (hash-modulo stability).
export const WEBSITE_CONTENT_BACKGROUND_POOL_V2 = [
  ...WEBSITE_CONTENT_BACKGROUND_POOL_V1, 'wall-street-kurstafel',
] as const;
export function resolveWebsiteContentBackgroundV2(id: unknown) {
  return WEBSITE_BACKGROUND_TEMPLATES.find(candidate =>
    candidate.id === id && WEBSITE_CONTENT_BACKGROUND_POOL_V2.some(allowed => allowed === id)
  ) ?? null;
}

export function resolveWebsiteContentBackground(id: unknown) {
  return WEBSITE_BACKGROUND_TEMPLATES.find(candidate =>
    candidate.id === id && WEBSITE_CONTENT_BACKGROUND_POOL_V1.some(allowed => allowed === id)
  ) ?? null;
}

export function resolveWebsiteBackgroundTemplate(id: string, scope: string) {
  return WEBSITE_BACKGROUND_TEMPLATES.find(candidate =>
    candidate.id === id && candidate.scope.some(allowed => allowed === scope)
  ) ?? null;
}
