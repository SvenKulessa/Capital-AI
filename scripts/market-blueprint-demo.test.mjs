import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MARKET_BLUEPRINTS,
  computeBlueprintDemoIndex,
} from '../src/features/home/marketBlueprintDemo.ts';
import { didSyntheticThresholdCross } from '../src/features/home/marketBlueprintRules.ts';
import { DATA_CONCEPTS, STUDIO_BLUEPRINTS } from '../src/data/studioData.ts';
import { buildPublicBlueprintShareUrl, buildPublicBlueprintSocialDraft, readPublicBlueprintShareId } from '../src/contracts/publicBlueprintShare.ts';

test('public blueprint portfolio retains four distinct, explicitly non-live products', () => {
  assert.deepEqual(MARKET_BLUEPRINTS.map(item => item.id), ['ingestion', 'evidence', 'scoring', 'alerts']);
  assert.ok(MARKET_BLUEPRINTS.every(item => item.dataConcept && item.formula && item.outputContract));
  assert.ok(MARKET_BLUEPRINTS.every(item => item.runtime === 'PAUSED' || item.runtime === 'CONCEPT'));
  assert.ok(MARKET_BLUEPRINTS.every(item => item.series.length >= 2 && item.series.every(
    n => Number.isFinite(n) && n >= 0 && n <= 100,
  )));
});

test('demo index is deterministic, normalized and rejects malformed input', () => {
  assert.equal(computeBlueprintDemoIndex(MARKET_BLUEPRINTS[0].factors), 82.7);
  assert.equal(computeBlueprintDemoIndex(MARKET_BLUEPRINTS[0].factors), 82.7);
  for (const blueprint of MARKET_BLUEPRINTS) {
    assert.ok(computeBlueprintDemoIndex(blueprint.factors) >= 0);
    assert.ok(computeBlueprintDemoIndex(blueprint.factors) <= 100);
  }
  assert.throws(() => computeBlueprintDemoIndex([]), /DEMO_FACTORS_MISSING/);
  assert.throws(() => computeBlueprintDemoIndex([{ id: 'x', label: 'x', value: 50, weight: 0.5 }]), /DEMO_WEIGHTS_NOT_NORMALIZED/);
  assert.throws(() => computeBlueprintDemoIndex([{ id: 'x', label: 'x', value: 101, weight: 1 }]), /DEMO_FACTOR_INVALID/);
});

test('synthetic threshold visualization is a pure calculation, not an operational alert', () => {
  const series = MARKET_BLUEPRINTS.find(item => item.id === 'alerts').series;
  assert.equal(didSyntheticThresholdCross(series, 70), true);
  assert.equal(didSyntheticThresholdCross(series, 95), false);
  assert.equal(didSyntheticThresholdCross([80, 85, 92], 70), false, 'already-above is not a crossing');
  assert.equal(didSyntheticThresholdCross([80, 68, 71], 70), true, 'a below-to-above transition crosses');
  assert.equal(didSyntheticThresholdCross([70], 70), false, 'one observation is not enough');
  assert.throws(() => didSyntheticThresholdCross(series, Number.NaN), /DEMO_THRESHOLD_INVALID/);
});

test('public blueprint UI remains in documentation while home focuses on the tour', () => {
  const root = new URL('../src/', import.meta.url);
  const home = readFileSync(new URL('features/home/HomePage.tsx', root), 'utf8');
  const documentation = readFileSync(new URL('features/documentation/BlueprintDocumentationPage.tsx', root), 'utf8');
  const card = readFileSync(new URL('features/home/MarketBlueprintShowcase.tsx', root), 'utf8');
  const fixtures = readFileSync(new URL('features/home/marketBlueprintDemo.ts', root), 'utf8');
  const rules = readFileSync(new URL('features/home/marketBlueprintRules.ts', root), 'utf8');

  assert.doesNotMatch(home, /<MarketBlueprintShowcase/);
  assert.match(home, /Plattform-Tour starten/);
  assert.match(home, /onClick=\{onStartProductTour\}/);
  assert.match(documentation, /<MarketBlueprintShowcase variant="documentation"/);
  assert.match(card, /DEMO · Illustrativer Verlauf/);
  assert.match(card, /Synthetischer Index ohne Einheit/);
  assert.match(card, /Learn Portal entdecken/);
  assert.match(card, /href="\/learning"/);
  assert.match(card, /href="\/pricing"/);
  assert.match(card, /Bestehende Angebote vergleichen/);
  assert.match(card, /Mathematische Zusammensetzung/);
  assert.match(card, /factor.value \* factor.weight/);
  assert.match(card, /Σ \(Faktor × Gewicht\)/);
  assert.match(card, /LEARNING_ORDER = \['scoring', 'ingestion', 'evidence', 'alerts'\]/);
  assert.doesNotMatch(card, /Kraken/);
  assert.match(card, /verifizierten Markt-Score/);
  assert.match(card, /kein API-Key oder Live-Feed/i);
  for (const source of [card, fixtures, rules]) {
    assert.doesNotMatch(source, /\b(?:fetch|WebSocket|setInterval|EventSource)\s*\(/);
    assert.doesNotMatch(source, /\b(?:ScoringEngineService|PriceAlertsProvider|usePriceAlerts|dispatchTelegramPush)\b/);
  }
});


test('Studio exhibits fixture-only demo indices and both hubs use authoritative session for sign-in CTA', () => {
  const root = new URL('../src/', import.meta.url);
  const studio = readFileSync(new URL('features/studio/StudioPage.tsx', root), 'utf8');
  const learning = readFileSync(new URL('features/learning/LearningPortalPage.tsx', root), 'utf8');
  const session = readFileSync(new URL('hooks/useVerifiedSession.ts', root), 'utf8');
  assert.match(studio, /MARKET_BLUEPRINTS\.map/);
  assert.match(studio, /computeBlueprintDemoIndex\(example\.factors\)/);
  assert.match(studio, /DEMO \/ SYNTHETISCH/);
  assert.match(studio, /verifiedSession === 'anonymous'/);
  assert.match(learning, /verifiedSession === 'anonymous'/);
  assert.match(session, /fetch\('\/api\/auth\/session'/);
  assert.match(session, /cache: 'no-store'/);
  assert.match(session, /state, setState/);
  assert.doesNotMatch(session, /localStorage/);
});

test('Google and X sign-in buttons use equally sized icon-only accessible controls', () => {
  const root = new URL('../src/', import.meta.url);
  const login = readFileSync(new URL('features/auth/LoginPage.tsx', root), 'utf8');
  const social = login.split('role="group" aria-label="Social Login"')[1]?.split('onClick={() => void loginWithPasskey()}')[0] || '';
  assert.equal((social.match(/className="h-7 w-7 shrink-0"/g) || []).length, 4);
  for (const key of ['googleRegister', 'googleLogin', 'xRegister', 'xLogin']) {
    assert.match(social, new RegExp('aria-label=\\{tr\\.' + key + '\\}'));
    assert.doesNotMatch(social, new RegExp('<span>\\{tr\\.' + key + '\\}<\\/span>'));
  }
  assert.match(login, /\/api\/auth\/login\/x/);
  assert.match(login, /\/api\/auth\/login\/google/);
});

test('Founder sponsorship and investor relations remain outside pricing and owner-only access', () => {
  const root = new URL('../src/', import.meta.url);
  const founder = readFileSync(new URL('data/founderOffer.ts', root), 'utf8');
  const form = readFileSync(new URL('features/pricing/FounderInquiryForm.tsx', root), 'utf8');
  const pricing = readFileSync(new URL('features/pricing/MonetizationModal.tsx', root), 'utf8');
  const studio = readFileSync(new URL('features/studio/StudioPage.tsx', root), 'utf8');
  assert.match(founder, /Founder-Partner gesucht/);
  assert.match(founder, /Noch keine Founder-Partnerschaft vergeben/);
  assert.match(founder, /confidential_contact_only/);
  assert.match(founder, /grantsAccess: false/);
  assert.match(founder, /checkoutEnabled: false/);
  assert.doesNotMatch(founder, /Bruttopreis|subscription|stripe/i);
  assert.doesNotMatch(pricing, /FOUNDER_OFFER|FounderInquiryForm|capital-founder-offer/);
  assert.match(studio, /activeTab === 'kontakt'/);
  assert.match(studio, /capital-founder-relations/);
  assert.match(studio, /<FounderInquiryForm \/>/);
  assert.match(studio, /<FounderPrivateBlueprintCloud \/>/);
  assert.match(form, /Sponsoring/);
  assert.match(form, /Investor Relations/);
  assert.match(form, /\/api\/public\/founder-inquiry/);
  assert.match(form, /privacyAcknowledged/);
  assert.doesNotMatch(form, /(?:ga4|gtag|trackEvent|localStorage|sessionStorage|stripe\.com)/i);
});

test('public blueprint links are allowlisted and preserve the selected catalog concept', () => {
  assert.equal(STUDIO_BLUEPRINTS.length, 7);
  for (const item of STUDIO_BLUEPRINTS) {
    const url = buildPublicBlueprintShareUrl(item.id);
    assert.ok(url);
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://capital-ai.online');
    assert.equal(parsed.pathname, '/marketscreener/dokumentation');
    assert.equal(parsed.search, '');
    assert.equal(parsed.hash, '#share=' + item.id);
    assert.equal(readPublicBlueprintShareId(parsed.hash), item.id);
  }
});

test('untrusted blueprint fragment, private context, credentials and extra query values fail closed', () => {
  for (const invalid of [
    null, undefined, '', 'PRIVATE_KEY', 'AUTHORITY_PLANE&token=secret',
    '../profile', 'AUTHORITY_PLANE?apiKey=secret', 'authority_plane',
  ]) assert.equal(buildPublicBlueprintShareUrl(invalid), null);

  for (const invalid of [
    null, undefined, '', '#share=', '#share=UNKNOWN', '#share=../profile',
    '#share=AUTHORITY_PLANE&token=secret', '#share=AUTHORITY_PLANE%2Fprofile',
    '#share=AUTHORITY_PLANE?utm_source=x', '#share=authority_plane',
    '#share=AUTHORITY_PLANE#share=HYBRID',
  ]) assert.equal(readPublicBlueprintShareId(invalid), null);

  const documentation = readFileSync(new URL('../src/features/documentation/BlueprintDocumentationPage.tsx', import.meta.url), 'utf8');
  assert.match(documentation, /readPublicBlueprintShareId\(/);
  assert.match(documentation, /sharePublicBlueprint\(/);
  assert.match(documentation, /Konzeptionellen Blueprint teilen/);
  assert.match(documentation, /aria-live="polite"/);
  assert.match(documentation, /clipboard\.writeText\(url\)/);
  assert.doesNotMatch(documentation, /\/api\/social-media\/[^"']*publish/);
});

test('public architecture catalog distinguishes design assumptions from licensed performance and regulatory evidence', () => {
  assert.equal(DATA_CONCEPTS.length, 16);
  assert.equal(STUDIO_BLUEPRINTS.length, 7);
  const publicClaims = [
    ...DATA_CONCEPTS.flatMap(item => [item.details, item.bafinCompliance, item.costImpact]),
    ...STUDIO_BLUEPRINTS.flatMap(item => [item.description, item.primaryUseCase, item.badge, item.costNote]),
  ];
  const disallowed = /BaFin-\s*und\s*MiCA-konforme|BaFin-konforme|garantiert\s+unter|Zero\s+zusätzliche\s+API-Kosten|Vollständige\s+Revisionssicherheit|Eliminiert\s+fatale\s+Fehl-Trades|Fehlerfreie\s+Rekonstruktion|Lückenlose\s+.*Archivierung|Spart\s+(?:bis\s+zu\s+)?\d+%|\b100\s*%\s*reproduzierbare|SLA-Garantien|audit-sicher|Verhindert\s+(?:UI-Stottern|Look-Ahead-Bias)/i;
  for (const claim of publicClaims) {
    assert.doesNotMatch(claim, disallowed, 'unverified product/regulatory claim: ' + claim);
  }
  assert.ok(STUDIO_BLUEPRINTS.every(item => item.badge !== 'ZERO-DOWNTIME' && item.badge !== 'ZERO-WASTE'));
  assert.ok(STUDIO_BLUEPRINTS.every(item => !/Free WebSocket Tiers|freien Börsen-Sockets|FRED API Free Tier/i.test(item.costNote)),
    'external provider free-tier availability does not imply commercial or redistribution rights');
  const authority = STUDIO_BLUEPRINTS.find(item => item.id === 'AUTHORITY_PLANE');
  assert.match(authority.description, /regulatorische Konformität nicht nachgewiesen/);
  assert.match(authority.primaryUseCase, /Compliance-Prüfung offen/);
  const studioData = readFileSync(new URL('../src/data/studioData.ts', import.meta.url), 'utf8');
  assert.match(studioData, /keine verifizierten Ist-Kosten/);
  assert.match(studioData, /kein nachgewiesener Handelsschutz/);
  assert.match(studioData, /keine testierte Revisionssicherheit/);
  const studioUi = readFileSync(new URL('../src/features/studio/StudioPage.tsx', import.meta.url), 'utf8');
  assert.match(studioUi, /ARCHITEKTUR-ENTWÜRFE/);
  assert.match(studioUi, /Keine BaFin-Zertifizierung/);
  assert.match(studioUi, /Latenz · nicht gemessenes Entwurfsziel/);
  assert.doesNotMatch(studioUi, /BaFin-konforme|BaFin Compliance:|Latenz-SLA|VOLLSTÄNDIGE ARCHITEKTUR-SPEZIFIKATION/i);
  // Cover hardcoded Studio copy as well as catalog data, not just schema fields.
  assert.match(studioUi, /SYNTHETISCHES BENCHMARK-LAB/);
  assert.match(studioUi, /Stresstest nicht verfügbar \(Demo\)/);
  assert.match(studioUi, /Valkey 8 als flüchtiger Cache/);
  assert.doesNotMatch(studioUi, /\bNATS\b|JetStream/i);
  assert.match(studioUi, /keine echten Benchmarks/);
  assert.match(studioUi, /Modell-TCO|TCO-Planwert/);
  assert.doesNotMatch(studioUi, /Spart\s+\d+%|Low-Budget Garantie|100% Reproduzierbarkeit|AP-002 Compliant|WORM Compliant|Zero-Risk Regression Verification|Zero dropped frames|28 ms \(Prod\)|\bBaFin Audit\b|Budget-konform \(&lt;35€\)/i);
  assert.doesNotMatch(studioUi, /onClick=\{runStressTest\}/, 'inert stress test must not be clickable');
});


test('X and LinkedIn Blueprint drafts are finite allowlisted public-copy text, never a publish action', () => {
  const allowed = new Set(STUDIO_BLUEPRINTS.map(item => item.id));
  for (const blueprint of STUDIO_BLUEPRINTS) {
    for (const channel of ['X', 'LINKEDIN']) {
      const draft = buildPublicBlueprintSocialDraft(blueprint.id, channel);
      assert.equal(typeof draft, 'string');
      assert.ok(draft.includes(blueprint.name), 'title preserved');
      assert.ok(draft.includes(buildPublicBlueprintShareUrl(blueprint.id)), 'canonical URL preserved');
      assert.ok(draft.length <= (channel === 'X' ? 280 : 1200), 'full disclaimer must fit');
      assert.doesNotMatch(draft, /https:\/\/(?!capital-ai\.online)/);
      assert.doesNotMatch(draft, /(?:secret|token|apiKey|entitlement|private=)/i);
      assert.match(draft, /Keine/);
    }
    assert.equal(allowed.has(blueprint.id), true);
  }
  for (const id of [null, undefined, '', 'UNKNOWN', '../profile', 'TIER_1_4_LIVE?token=secret']) {
    assert.equal(buildPublicBlueprintSocialDraft(id, 'X'), null);
    assert.equal(buildPublicBlueprintSocialDraft(id, 'LINKEDIN'), null);
  }
  for (const channel of [null, undefined, '', 'INSTAGRAM', 'X&post=true', 'x']) {
    assert.equal(buildPublicBlueprintSocialDraft(STUDIO_BLUEPRINTS[0].id, channel), null);
  }

  const ui = readFileSync(new URL('../src/features/documentation/BlueprintDocumentationPage.tsx', import.meta.url), 'utf8');
  assert.match(ui, /copyPublicSocialDraft\('X'\)/);
  assert.match(ui, /copyPublicSocialDraft\('LINKEDIN'\)/);
  assert.match(ui, /clipboard\.writeText\(draft\)/);
  assert.match(ui, /socialDraftFallback/);
  assert.match(ui, /aria-live="polite"/);
  assert.match(ui, /Keine Freigabe oder Veröffentlichung/);
  assert.doesNotMatch(ui, /\/api\/social-media\/[^"'\\s]*publish/);
});
