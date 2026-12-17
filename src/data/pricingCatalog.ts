export const STRIPE_CATALOG_VERSION = '2026-10-04-vocabulary' as const;

export type BillingCycle = 'monthly' | 'annual';
export type PaidTier = 'starter' | 'pro' | 'enterprise';

export const NEWS_DESIGN_OFFER = {
  label: 'FinTech News Design Studio',
  pricing: 'Preis auf Anfrage',
  salesMode: 'INQUIRY_ONLY',
  deliverables: 'Artikelvorlage, eigene Infografik, Alt-Text und nachvollziehbare Bildherkunft.',
} as const;

export const PRICING_CATALOG = {
  starter: {
    label: 'Starter',
    productId: 'prod_VMtsmoPBqTHdww',
    monthly: { priceId: 'price_1UMA4qPKr4joNbEcvJXFWw45', amountCents: 700 },
    annual: { priceId: 'price_1UMA4wPKr4joNbEc1tgkxagi', amountCents: 7560 },
  },
  pro: {
    label: 'Pro',
    productId: 'prod_VMtsNeuSad0Dvx',
    monthly: { priceId: 'price_1UMA4yPKr4joNbEckWSj3cJE', amountCents: 2900 },
    annual: { priceId: 'price_1UMA50PKr4joNbEcrj0Lm79I', amountCents: 24800 },
  },
  enterprise: {
    label: 'Enterprise',
    productId: 'prod_VMtsvVRz0nORcx',
    monthly: { priceId: 'price_1UMA51PKr4joNbEcbtWNCcCc', amountCents: 10900 },
    annual: { priceId: 'price_1UMA53PKr4joNbEc3E3XyzgG', amountCents: 128000 },
  },
} as const;

// Historical EUR 19 Stripe receipt catalog. Current purchase/display authority is VOCABULARY_OFFER.
export const VOCABULARY_PRICE = {
  label: 'Market Vocabulary',
  productId: 'prod_VNTsrtlf2ZL8ja',
  priceId: 'price_1UMiuIPKr4joNbEclpn8AwFW',
  amountCents: 1900,
  taxBehavior: 'inclusive',
} as const;

export function annualDiscountPercent(tier: PaidTier) {
  const item = PRICING_CATALOG[tier];
  const fullYear = item.monthly.amountCents * 12;
  return Math.round((1 - item.annual.amountCents / fullYear) * 1000) / 10;
}

export function displayPriceEur(cents: number) {
  return (cents / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Non-sale hypotheses; deliberately outside the production Stripe catalog.
export const CAI_ACT_PRICING_CANDIDATE = {
  status: 'HYPOTHESIS_NOT_FOR_SALE',
  checkoutEnabled: false,
  tiers: [
    { id: 'FREE', label: 'Free', monthlyCents: 0, annualCents: 0, features: ['Prompt Intelligence', 'Basis-Skills'] },
    { id: 'PROFESSIONAL', label: 'Professional', monthlyCents: 1990, annualCents: 19900, features: ['Adaptive Prompt Intelligence', 'Master Skills', 'Enterprise Blueprint', 'Enterprise Scorer'] },
    { id: 'BUSINESS', label: 'Business', monthlyCents: 3990, annualCents: 39900, features: ['Professional-Funktionen', 'Analytics HUB', 'Erweiterte Evidence-Funktionen'] },
  ],
} as const;
