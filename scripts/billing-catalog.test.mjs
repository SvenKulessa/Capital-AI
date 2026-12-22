import { COMPACT_BUNDLES, COMPACT_COLLECTION, readCompactOfferSelection, readCompactStripeReview } from '../shared/compact-bundle-catalog.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { BILLING_CATALOG } from '../server/billing-catalog.mjs';
import '../server/compact-bundle-checkout.test.mjs';
import '../server/compact-release-admission.test.mjs';
import '../server/compact-private-delivery.test.mjs';

test('public billing IDs and version match the frontend projection', () => {
  const frontend = readFileSync(new URL('../src/data/pricingCatalog.ts', import.meta.url), 'utf8');
  assert.ok(frontend.includes(`'${BILLING_CATALOG.version}'`));
  assert.equal(BILLING_CATALOG.currency, 'eur');
  const frontendIds = [...frontend.matchAll(/(?:productId|priceId): '([^']+)'/g)].map(match => match[1]).sort();
  const backendIds = [
    ...Object.values(BILLING_CATALOG.tiers).flatMap(tier => Object.values(tier)),
    BILLING_CATALOG.addons.vocabulary.productId,
    BILLING_CATALOG.addons.vocabulary.priceId,
  ].sort();
  assert.deepEqual(frontendIds, backendIds);
  assert.equal(new Set(backendIds).size, 11);
});

test('catalog exposes only version, currency and public product/price identifiers', () => {
  assert.deepEqual(Object.keys(BILLING_CATALOG).sort(), ['addons', 'currency', 'tiers', 'version']);
  for (const tier of Object.values(BILLING_CATALOG.tiers)) {
    assert.deepEqual(Object.keys(tier).sort(), ['annualPriceId', 'monthlyPriceId', 'productId']);
    assert.match(tier.productId, /^prod_[A-Za-z0-9]+$/);
    assert.match(tier.monthlyPriceId, /^price_[A-Za-z0-9]+$/);
    assert.match(tier.annualPriceId, /^price_[A-Za-z0-9]+$/);
  }
  assert.deepEqual(Object.keys(BILLING_CATALOG.addons.vocabulary).sort(), [
    'amountCents', 'priceId', 'productId', 'taxBehavior',
  ]);
  assert.match(BILLING_CATALOG.addons.vocabulary.productId, /^prod_[A-Za-z0-9]+$/);
  assert.match(BILLING_CATALOG.addons.vocabulary.priceId, /^price_[A-Za-z0-9]+$/);
  assert.equal(BILLING_CATALOG.addons.vocabulary.amountCents, 1900);
  assert.equal(BILLING_CATALOG.addons.vocabulary.taxBehavior, 'inclusive');
  assert.equal('includedIn' in BILLING_CATALOG.addons.vocabulary, false);
});


test('production pricing surface only renders catalog-backed products and standalone Vocabulary', () => {
  const pricing = readFileSync(new URL('../src/features/pricing/MonetizationModal.tsx', import.meta.url), 'utf8');

  assert.match(pricing, /PRICING_CATALOG\.starter\.label/);
  assert.match(pricing, /PRICING_CATALOG\.pro\.label/);
  assert.match(pricing, /PRICING_CATALOG\.enterprise\.label/);
  assert.match(pricing, /Zusatzprodukte/);
  assert.match(pricing, /Separater Lernzugang/);
  assert.match(pricing, /nicht Bestandteil von Starter,[\s\S]*Pro oder Enterprise/);

  assert.doesNotMatch(pricing, /In Pro &amp; Enterprise inklusive/);
  assert.doesNotMatch(pricing, /B2B &amp; Data API|Ertrags-Simulator|Strategie &amp; Compliance/);
  assert.doesNotMatch(pricing, /499 € \/ Mo\.|1\.499 € \/ Mo\.|2\.499 € \/ Mo\./);
  assert.doesNotMatch(pricing, /CPA Neukunden-Provision|Trading-Fee Revenue-Share/);
  assert.doesNotMatch(pricing, /Stripe Price|VOCABULARY_PRICE\.priceId/);
  assert.doesNotMatch(pricing, /Alpha Elite|Trader &amp; Pro/);
});

test('production pricing dialog exposes keyboard and modal semantics', () => {
  const pricing = readFileSync(new URL('../src/features/pricing/MonetizationModal.tsx', import.meta.url), 'utf8');

  assert.match(pricing, /role="dialog"/);
  assert.match(pricing, /aria-modal="true"/);
  assert.match(pricing, /aria-labelledby="pricing-dialog-title"/);
  assert.match(pricing, /aria-label="Preisliste schließen"/);
  assert.match(pricing, /role="switch"/);
  assert.match(pricing, /aria-checked=\{billingCycle === 'annual'\}/);
  assert.match(pricing, /event\.key === 'Escape'/);
  assert.match(pricing, /event\.key !== 'Tab'/);
  assert.match(pricing, /closeButtonRef\.current\?\.focus\(\)/);
});


test('additional products catalog exposes only currently available add-ons', () => {
  const catalog = readFileSync(new URL('../src/data/additionalProductsCatalog.ts', import.meta.url), 'utf8');
  const pricing = readFileSync(new URL('../src/features/pricing/MonetizationModal.tsx', import.meta.url), 'utf8');

  assert.match(catalog, /id: 'market-vocabulary'/);
  assert.match(catalog, /state: 'available'/);
  assert.match(catalog, /badgeLicense: 'LicenseRef-CAPITAL-AI-VOCABULARY-BADGE-CUSTOMER-1\.0'/);
  assert.match(pricing, /Starter · Pro · Enterprise/);
  assert.match(pricing, /Zusatzprodukte/);
  assert.doesNotMatch(pricing, /<CadsTierEntitlementPanel|CADS Benchmark Engine enthalten|GitHub Check · enforced/);
  assert.match(pricing, /ADDITIONAL_PRODUCTS_CATALOG\.map/);
  assert.match(pricing, /<LearningPurchase/);
  assert.doesNotMatch(catalog, /data-api|white-label|cpt-|token|nft/i);
});


test('pricing uses licensed badges and server-authorized subscription checkout state', () => {
  const pricing = readFileSync(new URL('../src/features/pricing/MonetizationModal.tsx', import.meta.url), 'utf8');

  assert.match(pricing, /\/branding\/badges\/starter\.svg/);
  assert.match(pricing, /\/branding\/badges\/pro\.svg/);
  assert.match(pricing, /\/branding\/badges\/enterprise\.svg/);
  assert.match(pricing, /\/branding\/badges\/vocabulary\.svg/);
  assert.match(pricing, /\/branding\/badges\/data-pipeline-blueprint\.svg/);
  assert.match(pricing, /einschließlich Quant-Begriffen/);
  assert.match(pricing, /serverseitig berechtigte Lernzugang/);
  assert.match(pricing, /if \(authenticated === false\)/);
  const commerceState = readFileSync(new URL('../src/features/pricing/commerceState.ts', import.meta.url), 'utf8');
  assert.match(commerceState, /\/api\/billing\/subscriptions\/readiness/);
  assert.match(pricing, /\/api\/billing\/subscriptions\/checkout/);
  assert.match(pricing, /if \(!subscriptionCheckoutEnabled\)/);
  assert.match(pricing, /Es wurde keine Zahlung gestartet/);
  assert.match(pricing, /target\.hostname !== 'checkout\.stripe\.com'/);
  assert.match(pricing, /pointer-events-none select-none opacity-45/);
});

test('profile uses verified account and learning access while CADS promotion is paused', () => {
  const profile = readFileSync(new URL('../src/components/ProfilePage.tsx', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/features/account/AccountPageShell.tsx', import.meta.url), 'utf8');
  const learning = readFileSync(new URL('../src/features/learning/LearningEntitlementBadge.tsx', import.meta.url), 'utf8');
  assert.match(profile, /session.account\?\.available/);
  assert.match(shell, /\/api\/auth\/session/);
  assert.match(shell, /credentials: 'same-origin'/);
  assert.match(shell, /cache: 'no-store'/);
  assert.match(learning, /\/api\/billing\/vocabulary\/access/);
  assert.match(learning, /quantProEntitled === true/);
  assert.doesNotMatch(profile, /CadsTierEntitlementPanel|price_1UMA4/);
});

test('Analytics HUB and pricing show the same external download without a billing grant', () => {
  const offer = readFileSync(new URL('../src/components/ScreenerBlueprintOffer.tsx', import.meta.url), 'utf8');
  const overview = readFileSync(new URL('../src/features/analysis/AnalyticsHubArticle.tsx', import.meta.url), 'utf8');
  const pricing = readFileSync(new URL('../src/features/pricing/MonetizationModal.tsx', import.meta.url), 'utf8');
  for (const surface of [overview, pricing]) {
    assert.equal(surface.match(/<ScreenerBlueprintOffer \/>/g)?.length, 1);
  }
  assert.match(pricing, /activeTab !== 'cai-act' && <ScreenerBlueprintOffer/);
  assert.deepEqual([...offer.matchAll(/href="([^"]+)"/g)].map(match => match[1]), ['https://kulessa.gumroad.com/l/qkmrri']);
  for (const label of ['PAKET 01', '29 € einmalig', 'synthetischen Beispielen', 'ohne Abo', 'Keine Live-Daten', 'Auf Gumroad kaufen']) {
    assert.ok(offer.includes(label), label);
  }
  assert.match(offer, /target="_blank"\s+rel="noopener noreferrer"/);
  assert.match(offer, /focus-visible:outline/);
  assert.doesNotMatch(offer, /fetch\(|onClick|\.zip\b|\/api\/|stripe|token=|priceId/i);
});

test('same Compact catalog powers the five homepage and pricing offers', async () => {
  const { COMPACT_BUNDLES, COMPACT_BUNDLE_BASE_CENTS } = await import('../shared/compact-bundle-catalog.mjs');
  assert.equal(COMPACT_BUNDLE_BASE_CENTS, 4900);
  assert.deepEqual(COMPACT_BUNDLES.map(product => product.id), ['A', 'B', 'C', 'D', 'E']);
  assert.equal(new Set(COMPACT_BUNDLES.map(product => product.href)).size, 5);
  for (const path of ['../src/components/BundleCompactSection.tsx', '../src/features/pricing/CompactBundleOffers.tsx']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /COMPACT_BUNDLES\.map/);
    assert.match(source, /<CompactBundleBadge/);
  }
  const pricing = readFileSync(new URL('../src/features/pricing/MonetizationModal.tsx', import.meta.url), 'utf8');
  assert.match(pricing, /<CompactBundleOffers \/>/);
});

test('Docker admits only the named Skyline asset and ships the Compact server dependencies', () => {
  const ignore = readFileSync(new URL('../.dockerignore', import.meta.url), 'utf8');
  const dockerfile = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
  for (const artifact of ['public/assets/ny-skyline-hell.jpg', 'server/compact-bundle-checkout.mjs',
    'server/compact-bundle-checkout.test.mjs', 'shared/compact-bundle-catalog.mjs']) {
    assert.ok(ignore.split('\n').includes('!' + artifact), artifact);
  }
  assert.ok(dockerfile.includes('COPY public/assets/ny-skyline-hell.jpg ./public/assets/ny-skyline-hell.jpg'));
  const [build, runtime] = dockerfile.split('FROM crypto-base AS runtime\n');
  assert.match(build, /COPY [^\n]*server\/compact-bundle-checkout\.mjs/);
  assert.match(runtime, /COPY [^\n]*server\/compact-bundle-checkout\.mjs/);
  assert.doesNotMatch(runtime, /COPY [^\n]*server\/compact-bundle-checkout\.test\.mjs/);
});

test('Compact database draft adds a service-only, account-bound 168-hour trial without changing paid tiers', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261219075400_compact_commerce_entitlements.sql', import.meta.url), 'utf8');
  assert.match(sql, /create unique index compact_trial_once_per_account on private\.compact_commerce_grants \(user_id\) where kind = 'trial'/);
  assert.match(sql, /expires_at - starts_at = interval '168 hours'/);
  assert.match(sql, /g\.expires_at is null or g\.expires_at > now\(\)/);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /from public, anon, authenticated, service_role;/i);
  assert.match(sql, /create table private\.compact_commerce_revocations/);
  assert.match(sql, /cs_live_/);
  assert.doesNotMatch(sql, /cs_test_/);
  assert.doesNotMatch(sql, /update public\.subscriptions/i);
});

test('Compact sales links route only to a known catalog card, never directly to checkout', async () => {
  const { COMPACT_BUNDLES, readCompactOfferSelection } = await import('../shared/compact-bundle-catalog.mjs');
  for (const { id } of COMPACT_BUNDLES) assert.equal(readCompactOfferSelection('?compact=' + id), id);
  for (const bad of ['', '?compact=F', '?compact=A&compact=B', '?compact=https%3A%2F%2Fexample.com', '?compact=price_123']) {
    assert.equal(readCompactOfferSelection(bad), null);
  }
  const article = readFileSync(new URL('../src/components/BundleCompactSection.tsx', import.meta.url), 'utf8');
  assert.match(article, /\/pricing\?compact=/);
  assert.doesNotMatch(article, /checkout\.stripe|startCheckout/);
});

const approved=(id,href='/checkout/compact/review?bundle='+id)=>({
  live:true,purchaseProtocol:'compact-review-v1',stripeReviewOffers:[{id,href,ready:true}]
});
test('existing readiness, sandbox, incomplete responses cannot show a Stripe purchase link',()=>{
  for (const r of [null,{}, {live:false,test:true},{live:true}, {...approved('A'), live:false}, {...approved('A'),purchaseProtocol:'old'},
                   {...approved('A'),stripeReviewOffers:[{id:'A',ready:false}] }]) {
    assert.equal(readCompactStripeReview(r,'A'),null);
  }
});
test('readiness must approve each individual offer including the independent collection',()=>{
  for (const {id} of [...COMPACT_BUNDLES,COMPACT_COLLECTION]) {
    assert.equal(readCompactOfferSelection('?compact='+id),id);
    assert.equal(readCompactStripeReview(approved(id),id),'/checkout/compact/review?bundle='+id);
  }
  assert.equal(readCompactOfferSelection('?compact=gesamt&compact=A'),null);
  assert.equal(readCompactStripeReview(approved('gesamt'),'A'),null);
  assert.equal(readCompactStripeReview(approved('F'),'F'),null);
});
test('duplicates, external URLs, checkout sessions and additional URL parameters fail closed',()=>{
  for(const href of ['//example.com','https://checkout.stripe.com/c/pay/cs_live_fake','/checkout/compact/review?bundle=B',
                        '/checkout/compact/review?bundle=A&next=other','/checkout/compact/review?bundle=A#other']) {
    assert.equal(readCompactStripeReview(approved('A',href),'A'),null);
  }
  const r=approved('A');r.stripeReviewOffers.push({...r.stripeReviewOffers[0]});
  assert.equal(readCompactStripeReview(r,'A'),null);
});
test('pricing card keeps Gumroad, isolates owner sandbox and never embeds a Stripe payment link',()=>{
  const ui=readFileSync(new URL('../src/features/pricing/CompactBundleOffers.tsx',import.meta.url),'utf8');
  assert.match(ui,/href=\{COMPACT_COLLECTION\.href\}/);
  assert.match(ui,/href=\{review\}/);
  assert.match(ui,/data\?\.live === false && data\?\.test === true/);
  assert.doesNotMatch(ui,/https:\/\/buy\.stripe\.com|cs_live_/);
  assert.equal(COMPACT_COLLECTION.baseCents,24900);
});

test('collection card separates the German Gumroad gross price from its variable-tax base', () => {
  const ui=readFileSync(new URL('../src/features/pricing/CompactBundleOffers.tsx',import.meta.url),'utf8');
  assert.match(ui,/inkl\. USt\. im Gumroad-Checkout für Deutschland \(bei 19 % USt\.\)/);
  assert.match(ui,/Gumroad-Grundpreis: 209,24 €/);
  assert.match(ui,/Endpreis variiert je nach Käuferland und Steuern/);
  assert.equal(20924+Math.round(20924*19/100),COMPACT_COLLECTION.baseCents);
});
