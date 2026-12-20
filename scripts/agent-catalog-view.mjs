import {
  COMPACT_BUNDLES, COMPACT_BUNDLE_BASE_CENTS, COMPACT_BUNDLE_CURRENCY, COMPACT_COLLECTION,
} from '../shared/compact-bundle-catalog.mjs';

// Explicit projection: no provider links, payment actions, rights or delivery metadata.
// A price here is informational. Only the server can issue an actionable quote.
export function readAgentCatalog(id) {
  const catalog = [...COMPACT_BUNDLES, COMPACT_COLLECTION];
  const selected = id === undefined ? catalog : catalog.filter(item => item.id === id);
  if (id !== undefined && selected.length !== 1) return null;
  return {
    schema: 'cai.compact.discovery.v1',
    mode: 'discovery_only',
    offers: selected.map(item => ({
      id: item.id,
      title: item.title,
      referencePrice: {
        minorUnits: item === COMPACT_COLLECTION ? item.baseCents : COMPACT_BUNDLE_BASE_CENTS,
        currency: COMPACT_BUNDLE_CURRENCY.toUpperCase(),
        binding: false,
      },
      informationUrl: 'https://capital-ai.online/pricing?compact=' + encodeURIComponent(item.id),
    })),
  };
}
