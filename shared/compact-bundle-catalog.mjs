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

// This selects a displayed offer, never a provider price or a checkout action.
export function readCompactOfferSelection(search) {
  const values = new URLSearchParams(search).getAll('compact');
  if (values.length !== 1) return null;
  return COMPACT_BUNDLES.some(bundle => bundle.id === values[0]) ? values[0] : null;
}
