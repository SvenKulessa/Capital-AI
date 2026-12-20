// Fixed first-party product identities. Payment admission and prices are checked server-side.
export const COMPACT_BUNDLE_BASE_CENTS = 4900;
export const COMPACT_BUNDLE_CURRENCY = 'eur';
export const COMPACT_BUNDLE_TAX_CODE = 'txcd_10302000';

export const COMPACT_BUNDLES = Object.freeze([
  { id: 'A', title: 'Kontrolle, Ausführung & Ranking-Kern', components: '1, 2, 3, 4, 5, 11, 12, 15, 47, 50', href: 'https://kulessa.gumroad.com/l/bjbuo', accent: 'cyan' },
  { id: 'B', title: 'Marktstruktur, Relative Stärke & Rotation', components: '6, 7, 8, 9, 10, 13, 14, 16, 17, 18', href: 'https://kulessa.gumroad.com/l/kwfjds', accent: 'gold' },
  { id: 'C', title: 'Makro, News & Katalysatoren', components: '19, 20, 21, 22, 23, 24, 29, 30, 31, 32', href: 'https://kulessa.gumroad.com/l/zuwzbk', accent: 'violet' },
  { id: 'D', title: 'Sentiment, Narrative & Crowd-Verhalten', components: '25, 26, 27, 28, 33, 34, 35, 36, 37, 48', href: 'https://kulessa.gumroad.com/l/yhtnvo', accent: 'pink' },
  { id: 'E', title: 'Fundamentals, Schätzungen & Positionierung', components: '38, 39, 40, 41, 42, 43, 44, 45, 46, 49', href: 'https://kulessa.gumroad.com/l/zzvid', accent: 'green' },
].map(bundle => Object.freeze(bundle)));

export const COMPACT_COLLECTION = Object.freeze({
  id: 'gesamt', title: 'Gesamtpaket A–E Compact', baseCents: 24900,
  href: 'https://kulessa.gumroad.com/l/cutbwg',
});

// Navigation only. The first-party review route must enforce all server-side
// purchase gates again and may not start a checkout or charge from a GET.
export function readCompactStripeReview(readiness, id) {
  if (readiness?.live !== true || readiness?.purchaseProtocol !== 'compact-review-v1' ||
      (id !== COMPACT_COLLECTION.id && !COMPACT_BUNDLES.some(bundle => bundle.id === id)) ||
      !Array.isArray(readiness.stripeReviewOffers)) return null;
  const offers = readiness.stripeReviewOffers.filter(offer => offer?.id === id);
  const review = '/checkout/compact/review?bundle=' + id;
  return offers.length === 1 && offers[0].ready === true && offers[0].href === review ? review : null;
}

// This selects a displayed offer, never a provider price or a checkout action.
export function readCompactOfferSelection(search) {
  const values = new URLSearchParams(search).getAll('compact');
  if (values.length !== 1) return null;
  return values[0] === COMPACT_COLLECTION.id || COMPACT_BUNDLES.some(bundle => bundle.id === values[0]) ? values[0] : null;
}

// Explicit projection: no provider links, payment actions, rights or delivery metadata.
// A price here is informational. Only the server can issue an actionable quote.
export function readAgentCatalog(id) {
  const catalog = [...COMPACT_BUNDLES, COMPACT_COLLECTION];
  const ids = ['A', 'B', 'C', 'D', 'E', 'gesamt'];
  if (catalog.length !== ids.length || catalog.some((item, index) => item.id !== ids[index]) ||
      catalog.some(item => typeof item.title !== 'string' || !item.title.trim()) ||
      [COMPACT_BUNDLE_BASE_CENTS, COMPACT_COLLECTION.baseCents].some(value => !Number.isSafeInteger(value) || value <= 0) ||
      COMPACT_BUNDLE_CURRENCY !== 'eur') return null;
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
