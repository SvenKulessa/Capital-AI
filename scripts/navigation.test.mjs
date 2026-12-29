import { HUB_ROUTES } from '../shared/hub-routes.mjs';
import { BRAND_COLORS, HUB_BRANDING, NEWS_HUB_BRANDING, ASSET_BRANDING, hubTabAccent, legalPageAccent } from '../shared/hub-branding.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { APP_NAVIGATION_EVENT, navigateAppLocation, readHubTab, resolveNavigationTarget, resolveAppRoute, CONTROL_CENTER_SECTION_IDS } from '../src/utils/appNavigation.ts';
import { messages } from '../src/i18n/messages.ts';

test('all current sideboard tab links retain their hub and tab', () => {
  for (const route of HUB_ROUTES) {
    assert.equal(resolveAppRoute(route.path), route.hub);
    assert.equal(resolveNavigationTarget(route.hub + '?tab=' + route.tab), route.path);
  }
});

test('footer consolidates public license navigation in a dedicated license index', () => {
  const footer = readFileSync(new URL('../src/components/Footer.tsx', import.meta.url), 'utf8');
  assert.match(footer, /path:\s*'\/lizenzen'/);
  assert.doesNotMatch(footer, /href="\/blog"/);
  assert.match(footer, /OPEN_COOKIE_PREFERENCES_EVENT/);
});

test('aliases and trailing slash normalize without losing query or hash', () => {
  assert.equal(resolveNavigationTarget('/STUDIO-HUB/?tab=builder&ref=menu#details'), '/studio?tab=builder&ref=menu#details');
  assert.equal(resolveNavigationTarget('/lernportal?tab=quiz'), '/learning?tab=quiz');
  assert.equal(resolveNavigationTarget('/glossar'), '/vocabulary');
  assert.equal(resolveNavigationTarget('/vocabulary/mobile-pkce?ref=seo#definition'), '/vocabulary/mobile-pkce?ref=seo#definition');
  assert.equal(resolveNavigationTarget('/roadmap?tab=console'), '/control-center?tab=console');
});

test('analysis articles are routed through Learning and legacy Studio and Learning tabs are retired', () => {
  const target = '/learning/analyse-komponenten';
  assert.equal(resolveAppRoute(target), target);
  assert.equal(resolveAppRoute('/architecture-hub'), target);
  assert.equal(resolveAppRoute('/financial-intelligence'), target);
  assert.equal(resolveNavigationTarget('/architecture-hub?tab=explainability'), target);
  assert.equal(resolveNavigationTarget('/studio?tab=intelligence'), '/studio');
  assert.equal(resolveNavigationTarget('/learning?tab=intelligence-catalogs'), '/learning');
  const catalog = readFileSync(new URL('../src/components/HubCatalog.tsx', import.meta.url), 'utf8');
  assert.match(catalog, /id: 'analysis-components', name: 'Analyse Komponenten'/);
  assert.doesNotMatch(catalog, /Financial Intelligence Kataloge|path: '\/architecture-hub'/);
});

test('Market Screener documentation aliases keep the dedicated blueprint documentation hub', () => {
  assert.equal(resolveAppRoute('/marketscreener/dokumentation'), '/marketscreener/dokumentation');
  assert.equal(resolveAppRoute('/MARKET-SCREENER/DOKUMENTATION/'), '/marketscreener/dokumentation');
  assert.equal(resolveAppRoute('/blueprint-dokumentation'), '/marketscreener/dokumentation');
});

test('legacy document links resolve to the license index', () => {
  assert.equal(resolveAppRoute('/dokumentation'), '/lizenzen');
  assert.equal(resolveNavigationTarget('/documentation?ref=hub#byok'), '/lizenzen?ref=hub#byok');
  assert.equal(resolveNavigationTarget('/praesentationen?ref=menu'), '/lizenzen?ref=menu');
});

test('missing or invalid tab selects a safe default', () => {
  const tabs = ['glossar', 'guides', 'quiz'];
  assert.equal(readHubTab('?tab=quiz', tabs, 'glossar'), 'quiz');
  assert.equal(readHubTab('?tab=unknown', tabs, 'glossar'), 'glossar');
  assert.equal(readHubTab('', tabs, 'glossar'), 'glossar');
});

test('same-hub transitions notify subscribers and avoid duplicate history', () => {
  const originalWindow = globalThis.window;
  const browser = new EventTarget();
  let href = new URL('https://capital-ai.local/studio?tab=architecture');
  let pushes = 0;
  let notifications = 0;
  Object.defineProperty(browser, 'location', { get: () => href });
  browser.history = { pushState(_state, _title, target) { pushes++; href = new URL(target, href); } };
  browser.addEventListener(APP_NAVIGATION_EVENT, () => notifications++);
  globalThis.window = browser;
  try {
    assert.equal(navigateAppLocation('/studio?tab=builder#canvas'), '/studio');
    assert.equal(href.pathname, '/studio/builder');
    assert.equal(href.search, '');
    assert.equal(href.hash, '#canvas');
    navigateAppLocation('/studio?tab=builder#canvas');
    assert.equal(pushes, 1);
    assert.equal(notifications, 1);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});

test('license and legal deep links retain their destination and query state', () => {
  for (const route of ['/lizenz', '/datenprovider-lizenzen', '/opensource-lizenzen', '/impressum', '/datenschutz', '/agb']) {
    assert.equal(resolveAppRoute(route), route);
    assert.equal(resolveNavigationTarget(route.toUpperCase() + '/?ref=footer#details'), route + '?ref=footer#details');
  }
  assert.equal(resolveNavigationTarget('/academic-terms?provider=binance'), '/datenprovider-lizenzen?provider=binance');
  assert.equal(resolveAppRoute('/oss'), '/opensource-lizenzen');
  assert.equal(resolveAppRoute('/research'), '/');
  assert.equal(resolveAppRoute('/forschung'), '/');
  assert.equal(resolveAppRoute('/__proto__'), '/');
});


test('vocabulary keeps a dedicated canonical landing route and stable term detail paths', () => {
  assert.equal(resolveAppRoute('/vocabulary'), '/vocabulary');
  assert.equal(resolveAppRoute('/GLOSSAR/'), '/vocabulary');
  assert.equal(resolveAppRoute('/vocabulary/orderbuch/'), '/vocabulary/orderbuch');
  assert.equal(resolveAppRoute('/vocabulary/finance-voc-aidev-0001'), '/vocabulary/finance-voc-aidev-0001');
  assert.equal(resolveAppRoute('/vocabulary/not valid'), '/');
});

test('account routes keep profile, security and key vault as separate pages', () => {
  assert.equal(resolveAppRoute('/profile'), '/profile');
  assert.equal(resolveAppRoute('/security'), '/profile/security');
  assert.equal(resolveAppRoute('/profil/sicherheit'), '/profile/security');
  assert.equal(resolveAppRoute('/key-vault'), '/profile/key-vault');
  assert.equal(resolveAppRoute('/vault'), '/profile/key-vault');
  assert.equal(resolveAppRoute('/profil/workspace'), '/profile');
  assert.equal(resolveAppRoute('/mein-workspace'), '/profile');
  assert.equal(resolveNavigationTarget('/profile/security?ref=account'), '/profile/security?ref=account');
});


test('Control Center navigation is capability-gated to the verified owner session', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url),'utf8');
  assert.match(header, /verifiedOwner\(authSession\)/);
  assert.match(header, /isOwner \? \[\{path: '\/control-center'/);
  assert.doesNotMatch(header, /<HubSidebarDrawer/);
});


test('production navigation does not expose runtime or unsupported MARKET claims', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const studio = readFileSync(new URL('../src/features/studio/StudioPage.tsx', import.meta.url), 'utf8');
  const routes = readFileSync(new URL('../src/app/routing/AppRoutes.tsx', import.meta.url), 'utf8');

  assert.doesNotMatch(header, /LIVE • Sub-45ms|Echtzeit-Feed:|Sub-45ms Latenz|SSL 256-Bit • MiCA/);
  assert.doesNotMatch(header, /sub\.trending/);
  assert.doesNotMatch(studio, /Sub-45ms Active|STUDIO HUB v2\.5/);
  assert.match(routes, /title="Provider-Status"/);
  assert.match(routes, /freigegebene öffentliche Runtime-, Provider- und Health-Evidence/);
  assert.doesNotMatch(routes, /<ProviderStatusDashboard/);
});

test('primary mobile navigation exposes dialog semantics and state', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  assert.match(header, /aria-expanded=\{isMenuOpen\}/);
  assert.match(header, /aria-controls="capital-ai-mobile-navigation"/);
  assert.match(header, /id="capital-ai-mobile-navigation"/);
  assert.match(header, /role="dialog"/);
  assert.match(header, /aria-modal="true"/);
  assert.match(header, /aria-label=\{nav\.main\}/);
  const localized = readFileSync(new URL('../src/i18n/navigationCopy.ts', import.meta.url), 'utf8');
  assert.match(localized, /main:'Hauptnavigation'/);
  assert.match(localized, /main:'Main navigation'/);
});

test('canonical product routes and aliases resolve deterministically', () => {
  const cases = new Map([
    ['/screener', '/marketscreener'],
    ['/market-screener', '/marketscreener'],
    ['/builder', '/pipeline-builder'],
    ['/architektur', '/learning'],
    ['/docs', '/lizenzen'],
    ['/providers', '/provider-status'],
    ['/preise', '/pricing'],
    ['/konto', '/profile'],
    ['/security', '/profile/security'],
    ['/vault', '/profile/key-vault'],
  ]);
  for (const [alias, canonical] of cases) assert.equal(resolveAppRoute(alias), canonical);
});


test('production navigation uses Preiskatalog and clickable canonical breadcrumbs', () => {
  const footer = readFileSync(new URL('../src/components/Footer.tsx', import.meta.url),'utf8');
  const breadcrumbs = readFileSync(new URL('../src/components/RouteBreadcrumbs.tsx', import.meta.url),'utf8');
  assert.match(footer, /t\('pricing'\)/);
  assert.equal(messages.de.pricing, 'Preiskatalog');
  assert.match(breadcrumbs, /aria-current="page"/);
});

test('hub sideboard hides raw URL paths in subpage cards while keeping navigation', () => {
  const panel = readFileSync(new URL('../src/components/HubNavigationPanel.tsx', import.meta.url),'utf8');
  assert.doesNotMatch(panel, />\s*\{\s*page\.path\s*\}\s*</);
  assert.match(panel, /href=\{page.path\}/);
});

test('homepage hub directory shares the canonical catalog and excludes protected routes by default', () => {
  const directory = readFileSync(new URL('../src/components/HomeHubDirectory.tsx', import.meta.url), 'utf8');
  assert.match(directory, /MAIN_HUBS_CONFIG/);
  assert.match(directory, /onNavigate\(hub.mainPath\)/);
  assert.doesNotMatch(directory, /aria-expanded|control-center|hub\.badge/);
});

test('license index omits retired technical presentations', () => {
  const catalog = readFileSync(new URL('../src/components/HubCatalog.tsx', import.meta.url), 'utf8');
  assert.match(catalog, /mainPath: '\/lizenzen'/);
  assert.doesNotMatch(catalog, /\/dokumentation\/|\/documentation\//);
  for (const route of ['/lizenz','/datenprovider-lizenzen','/opensource-lizenzen','/fonts/OFL.txt']) assert.ok(catalog.includes(route));
});


test('Control Center offers dedicated, keyboard-accessible routes and legacy query links', () => {
  const sidebar = readFileSync(new URL('../src/components/HubCatalog.tsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/components/ControlCenterPage.tsx', import.meta.url), 'utf8');
  const appRoutes = readFileSync(new URL('../src/app/routing/AppRoutes.tsx', import.meta.url), 'utf8');
  const destinations = [...sidebar.matchAll(/path: '(\/control-center\/[a-z_]+)'/g)].map((match) => match[1]);
  assert.equal(destinations.length, CONTROL_CENTER_SECTION_IDS.length);
  for (const id of CONTROL_CENTER_SECTION_IDS) {
    const canonical = '/control-center/' + id;
    assert.ok(destinations.includes(canonical), canonical);
    assert.equal(resolveAppRoute(canonical.toUpperCase() + '/'), canonical);
    assert.equal(resolveNavigationTarget('/control-center?tab=' + id), '/control-center?tab=' + id);
  }
  assert.equal(resolveAppRoute('/control-center/unknown'), '/');
  assert.match(appRoutes, /currentRoute\.startsWith\('\/control-center\/'\)/);
  assert.match(page, /HubNavigationPanel/);
  assert.ok(destinations.includes('/control-center/providers'));
  assert.match(page, /activeTab === 'providers' && <OpenAiProviderStatus/);
  assert.doesNotMatch(page, /<select/);
  assert.match(page, /APP_NAVIGATION_EVENT/);
  assert.doesNotMatch(page, /role="tablist"/);
});

test('all dedicated Control Center documents retain owner-only server gating and private SEO', async () => {
  const server = readFileSync(new URL('../server/index.mjs', import.meta.url), 'utf8');
  const { resolveSeoIndexingPolicy } = await import('../shared/seo-indexing-policy.mjs');
  assert.match(server, /OWNER_ONLY_UI_PATHS\.has\(publicPath\) \|\| publicPath\.startsWith\('\/control-center\/'\)/);
  for (const id of CONTROL_CENTER_SECTION_IDS) {
    assert.equal(resolveSeoIndexingPolicy('/control-center/' + id).classification, 'PRIVATE');
  }
});


test('HUB navigation entries use native focusable anchors for keyboard and modified clicks', () => {
  const panel = readFileSync(new URL('../src/components/HubNavigationPanel.tsx', import.meta.url),'utf8');
  assert.match(panel, /<a key=\{page.id\} href=\{page.path\}/);
  assert.match(panel, /event.metaKey/);
  const css = readFileSync(new URL('../src/index.css', import.meta.url),'utf8');
  assert.match(css, /\.hub-tab:focus-visible/);
  assert.match(panel, /aria-current/);
});


test('optional route breadcrumbs do not inflate the synchronous bootstrap chunk', () => {
  const shell = readFileSync(new URL('../src/app/AppShell.tsx', import.meta.url), 'utf8');
  assert.match(shell, /const RouteBreadcrumbs = lazy\(\(\) =>/);
  assert.match(shell, /import\('\.\.\/components\/RouteBreadcrumbs'\)/);
  assert.match(shell, /<Suspense fallback=\{null\}>[\s\S]*?<RouteBreadcrumbs/);
});

test('six non-indexed language roots resolve to the public homepage without exposing private routes', () => {
  for (const code of ['de','en','it','fr','pt','es']) {
    assert.equal(resolveAppRoute('/' + code + '/'), '/');
    assert.equal(resolveAppRoute('/' + code), '/');
    // Internal actions remain canonical (language choice is a client preference).
    assert.equal(resolveNavigationTarget('/' + code + '/'), '/');
  }
  for (const path of ['/en/profile','/fr/login','/it/agb','/pt/control-center']) {
    assert.equal(resolveAppRoute(path), '/');
  }
});

test('language switcher has a keyboard-accessible native select and shareable homepage URL', () => {
  const switcher = readFileSync(new URL('../src/components/LanguageSwitcher.tsx', import.meta.url), 'utf8');
  assert.match(switcher, /<select/);
  assert.match(switcher, /aria-label=\{t\('language'\)\}/);
  assert.match(switcher, /setLocale\(next\)/);
  assert.match(switcher, /window\.history\.replaceState/);
});

test('Notion login is accessible, three provider marks share sizing, and signup requires consent', () => {
  const page = readFileSync(new URL('../src/features/auth/LoginPage.tsx', import.meta.url), 'utf8');
  const dictionary = readFileSync(new URL('../src/i18n/authCopy.ts', import.meta.url), 'utf8');
  const auth = readFileSync(new URL('../server/auth.mjs', import.meta.url), 'utf8');
  assert.match(page, /grid-cols-3 gap-2/);
  assert.match(page, /<NotionBrandMark \/>/);
  assert.match(page, /aria-label=\{tr\.notionLogin\}/);
  assert.match(page, /aria-label=\{tr\.notionRegister\}/);
  assert.match(page, /api\/auth\/login\/notion/);
  assert.match(page, /!termsAccepted \|\| !privacyAcknowledged \|\| busy/);
  assert.match(auth, /'login\/notion'/);
  assert.match(auth, /'google', 'x', 'notion'/);
  for (const key of ['notionLogin', 'notionRegister']) {
    assert.match(dictionary, new RegExp('"' + key + '"'));
    assert.equal([...dictionary.matchAll(new RegExp('"' + key + '":', 'g'))].length, 6);
  }
});

test('JaJa Notion Marketplace work package is roadmap-only and preserves proprietary rights', () => {
  const roadmap = readFileSync(new URL('../src/data/socialContentRoadmap.ts', import.meta.url), 'utf8');
  // The lean Docker CI image intentionally omits documentation artifacts.
  // Verify the shipped roadmap contract and its source reference instead.
  assert.match(roadmap, /CA-PRODUCT-JAJA-NOTION-MARKETPLACE/);
  assert.match(roadmap, /status: 'planning'/);
  assert.match(roadmap, /evidenceState: 'OFFEN'/);
  assert.match(roadmap, /docs\/product\/JAJA-NOTION-MARKETPLACE-WORKPACKAGE-20261015\.md/);
  assert.match(roadmap, /proprietären JaJa-Figur/);
  assert.match(roadmap, /Drittanbieter-Rebranding/);
});

test('sign-in password guidance matches current client-side strength policy', () => {
  const source = readFileSync(new URL('../src/features/auth/LoginPage.tsx', import.meta.url), 'utf8');
  const dictionary = readFileSync(new URL('../src/i18n/authCopy.ts', import.meta.url), 'utf8');
  assert.match(source, /newPasswordMeetsObservedPolicy/);
  assert.match(source, /tr\.passwordRules/);
  assert.match(source, /tr\.resetRules/);
  assert.doesNotMatch(source, /erzwingt keine künstlichen/);
  assert.match(dictionary, /special character/);
});

test('paused price alerts cannot render navigation or run background price checks', () => {
  const flag = readFileSync(new URL('../src/features/alerts/featureFlags.ts', import.meta.url), 'utf8');
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const sidebar = readFileSync(new URL('../src/components/HubCatalog.tsx', import.meta.url), 'utf8');
  const context = readFileSync(new URL('../src/context/PriceAlertsContext.tsx', import.meta.url), 'utf8');
  const overlays = readFileSync(new URL('../src/app/AppOverlays.tsx', import.meta.url), 'utf8');
  const buddy = readFileSync(new URL('../src/components/HeroBuddy.tsx', import.meta.url), 'utf8');

  assert.match(flag, /export const PRICE_ALERTS_ENABLED = false;/);
  assert.doesNotMatch(header, /PRICE ALERTS BELL BUTTON|title="PriceAlerts & Schwellenwerte"/);
  assert.doesNotMatch(readFileSync(new URL('../src/components/HubNavigationPanel.tsx', import.meta.url),'utf8'), /price-alerts/);
  assert.match(overlays, /\{PRICE_ALERTS_ENABLED && \(\s*<PriceAlertsModal/);
  assert.match(buddy, /\.\.\.\(\s*PRICE_ALERTS_ENABLED\s*\?\s*\[\{\s*id:\s*'alerts'\s+as\s+BuddyQuickActionId,\s*label:\s*'Alerts',\s*run:\s*\(\)\s*=>\s*onOpenAlerts\?\.\(\)\s*\}\]\s*:\s*\[\]\s*\)/);
  assert.equal((buddy.match(/id:\s*'alerts'/g) || []).length, 1);
  assert.equal((buddy.match(/onOpenAlerts\?\.\(\)/g) || []).length, 1);
  assert.match(context, /if \(!PRICE_ALERTS_ENABLED\) return \[\];/);
  assert.match(context, /if \(!PRICE_ALERTS_ENABLED\) throw new Error\('PRICE_ALERTS_PAUSED'\)/);
  assert.match(context, /if \(!PRICE_ALERTS_ENABLED\) return;\s*const intervalSec/);
  assert.match(context, /if \(!PRICE_ALERTS_ENABLED\) return;\s*try \{\s*localStorage\.setItem\(STORAGE_ALERTS_KEY/);
});

test('hero uses shared 3D brand scene and shared product disclaimer', () => {
  const hero = readFileSync(new URL('../src/components/Hero.tsx', import.meta.url), 'utf8');
  const globe = readFileSync(new URL('../src/components/BrandGlobe.tsx', import.meta.url), 'utf8');
  assert.match(hero, /<BrandGlobe paused=\{false\}/);
  assert.match(globe, /src=\{BRAND_GLOBE.asset\}/);
  assert.doesNotMatch(hero, /hero-globe-pause|globePaused|Globus pausieren/);
  assert.doesNotMatch(hero, /style=\{\{ background:/);
  assert.doesNotMatch(hero, /hero-universe-orbit\.svg/);
  assert.doesNotMatch(hero, /HeroEarth3D|enableWebGL|WebGLRenderer/);
  assert.match(hero, /ProductDisclaimer/);
});

test('legal overview, contact, mobile hub tabs and global footer use one contact entry', () => {
  for (const route of ['/legal', '/kontakt', '/faq', '/datenschutz', '/agb', '/impressum']) {
    assert.equal(resolveAppRoute(route.toUpperCase() + '/'), route);
  }
  assert.equal(resolveAppRoute('/contact'), '/kontakt');
  assert.equal(resolveAppRoute('/rechtliches'), '/legal');
  assert.equal(resolveNavigationTarget('/legal?ref=footer'), '/legal?ref=footer');
  assert.equal(resolveAppRoute('/founder'), '/founder');
  const founderRouteSource = readFileSync(new URL('../src/app/routing/AppRoutes.tsx', import.meta.url), 'utf8');
  assert.match(founderRouteSource, /currentRoute === '\/founder'/);
  assert.match(founderRouteSource, /<FounderRelationsPage \/>/);
  const viewport = readFileSync(new URL('../src/app/layout/ApplicationViewport.tsx', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/features/home/HomePage.tsx', import.meta.url), 'utf8');
  const footer = readFileSync(new URL('../src/components/Footer.tsx', import.meta.url), 'utf8');
  const legal = readFileSync(new URL('../src/components/LegalAndFaqPages.tsx', import.meta.url), 'utf8');
  const learning = readFileSync(new URL('../src/features/learning/LearningPortalPage.tsx', import.meta.url), 'utf8');
  const studio = readFileSync(new URL('../src/features/studio/StudioPage.tsx', import.meta.url), 'utf8');
  const market = readFileSync(new URL('../src/features/analysis/EnterpriseAnalysisHub.tsx', import.meta.url), 'utf8');
  const form = readFileSync(new URL('../src/components/ContactForm.tsx', import.meta.url), 'utf8');
  assert.match(viewport, /<Footer onNavigate=\{onNavigate\}/);
  assert.doesNotMatch(home, /<Footer /);
  for (const label of ['footer-nav-legal', 'footer-nav-kontakt', 'footer-nav-faq', 'footer-nav-datenschutz', 'footer-nav-agb', 'footer-nav-impressum']) {
    assert.ok(footer.includes(label), label);
  }
  assert.match(legal, /route === '\/kontakt' && <ContactForm \/>/);
  for (const target of ['/datenschutz/', '/agb/', '/impressum/']) assert.ok(legal.includes(`href="${target}"`), target);
  assert.match(learning, /activeTab === 'kontakt' && <ContactForm key=\{courseInquiry \? 'learning' : 'contact'\} purpose=\{courseInquiry \? 'learning' : 'contact'\}/);
  assert.match(studio, /activeTab === 'kontakt' && \(/);
  assert.equal((studio.match(/<ContactForm \/>/g) || []).length, 1, 'Studio must retain one general contact form');
  assert.match(studio, /<FounderInquiryForm \/>/, 'Founder relations has a distinct private inquiry path');
  assert.match(market, /active === 'kontakt' && <ContactForm \/>/);
  assert.doesNotMatch(learning, /<LearningInquiry \/>/);
  assert.match(form, /\/api\/public\/contact/);
  for (const source of [learning, studio, market]) assert.match(source, /HubNavigationPanel/);
});


test('Chart atlas is not embedded or explicitly advertised on the public homepage', () => {
  const home = readFileSync(new URL('../src/features/home/LearningCadsShowcase.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(home, /ChartLessonGraphic|CHART_LESSONS|Chart-Lernatlas|\/learning\/chart-lernatlas/);
  const directory = readFileSync(new URL('../src/components/HomeHubDirectory.tsx', import.meta.url),'utf8');
  assert.match(directory, /'learning'/);
});


test('seven-brand system assigns distinct hub and asset accents without changing semantic status', () => {
  const foundations = Object.values(BRAND_COLORS);
  assert.equal(foundations.length, 7);
  assert.equal(new Set(foundations).size, 7);
  for (const color of [...foundations, ...Object.values(ASSET_BRANDING)]) assert.match(color, /^#[0-9A-F]{6}$/i);
  assert.equal(Object.keys(ASSET_BRANDING).length, 5);
  assert.equal(new Set(Object.values(ASSET_BRANDING)).size, 5);
  const hubAccents = Object.values(HUB_BRANDING).map(hub => hub.color);
  assert.equal(new Set(hubAccents).size, hubAccents.length);
  assert.equal(new Set([...hubAccents, ...Object.values(ASSET_BRANDING)]).size, hubAccents.length + 5);
  for (const hubId of Object.keys(HUB_BRANDING)) {
    assert.equal(hubTabAccent(hubId, 0), HUB_BRANDING[hubId].color);
    assert.equal(new Set(Array.from({ length: 7 }, (_, index) => hubTabAccent(hubId, index))).size, 7);
  }
  const legalPaths = ['/legal', '/faq', '/datenschutz', '/agb', '/impressum', '/kontakt'];
  assert.equal(new Set(legalPaths.map(legalPageAccent)).size, legalPaths.length);
  assert.equal(legalPageAccent('/unknown'), BRAND_COLORS.cyan);
});

test('mobile drawer escapes header stacking context and retains modal keyboard behaviour', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  assert.match(header, /createPortal\(/);
  assert.match(header, /<\/AnimatePresence>, document\.body\)\}/);
  assert.match(header, /z-\[100\]/);
  assert.match(header, /z-\[110\]/);
  assert.match(header, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(header, /event\.key === 'Escape'/);
  assert.match(header, /event\.key !== 'Tab'/);
  assert.match(header, /getElementById\('mobile-menu-btn'\)\?\.focus\(\)/);
  assert.match(header, /id="capital-ai-mobile-navigation"/);
  assert.match(header, /role="dialog"/);
});

test('per-subpage colours survive 50% compact hub and legal navigation', () => {
  const strip = readFileSync(new URL('../src/components/HubNavigationPanel.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const legal = readFileSync(new URL('../src/components/LegalAndFaqPages.tsx', import.meta.url), 'utf8');
  const licensing = readFileSync(new URL('../src/components/LicenseInformationPages.tsx', import.meta.url), 'utf8');
  assert.match(strip, /hubTabAccent\(hubId, index, page.id\)/);
  assert.match(strip, /className="hub-tab-strip"/);
  assert.match(css, /min-height:\s*28px;/);
  assert.match(css, /font-size:\s*\.75rem;/);
  assert.match(css, /padding:\s*\.1875rem \.3125rem;/);
  assert.match(css, /--effective-tab-accent: var\(--tab-accent, var\(--hub-accent\)\)/);
  assert.match(legal, /data-legal-route=\{route\}/);
  assert.match(legal, /legalPageAccent\(item\.path\)/);
  assert.match(licensing, /legalPageAccent\(path\)/);
});


test('requested PRODUCT identities have stable colours and dark-navy documentation glow', async () => {
  assert.equal(HUB_BRANDING.marketscreener.color, BRAND_COLORS.violet);
  assert.equal(HUB_BRANDING.studio.color, BRAND_COLORS.green);
  assert.equal(HUB_BRANDING.learning.color, BRAND_COLORS.gold);
  assert.equal(HUB_BRANDING.documentation.color, BRAND_COLORS.blue);
  assert.equal(HUB_BRANDING['control-center'].color, BRAND_COLORS.rose);
  assert.match(HUB_BRANDING.documentation.glow, /16, 51, 135/);
  assert.equal(hubTabAccent('control-center', 8, 'cost_center'), BRAND_COLORS.rose);
  const catalog = readFileSync(new URL('../src/components/HubCatalog.tsx', import.meta.url), 'utf8');
  assert.match(catalog, /'glow' in brand \? brand.glow/);
});

test('mobile navigation consumes full width with compact, WCAG-sized keyboard accessible chips', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const hub = readFileSync(new URL('../src/components/HubNavigationPanel.tsx', import.meta.url), 'utf8');
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const learning = readFileSync(new URL('../src/features/learning/LearningPortalPage.tsx', import.meta.url), 'utf8');
  const legal = readFileSync(new URL('../src/components/LegalAndFaqPages.tsx', import.meta.url), 'utf8');
  assert.match(css, /\.hub-tab-strip \.hub-tab \{ min-height: 28px; font-size: \.75rem;/);
  assert.match(css, /\.hub-navigation \{ margin-inline: 0; \}/);
  assert.match(css, /\.hub-tab-strip\[data-hub="legal"\]/);
  assert.match(css, /\.hub-tab-edge--right/);
  assert.match(css, /\.hub-tab-strip \{ max-width: 100%; scrollbar-width: none; \}/);
  assert.match(header, /w-full max-w-none sm:w-\[85%\] sm:max-w-\[320px\]/);
  assert.match(hub, /aria-describedby=\{hintId\}/);
  assert.match(hub, /scrollState\.forward/);
  assert.match(hub, /page\.id\)/);
  assert.doesNotMatch(hub, /Weitere Bereiche durch Wischen oder Scrollen/);
  assert.match(learning, /flex min-w-0 flex-wrap items-center/);
  assert.match(legal, /<item\.icon className="h-4 w-4" aria-hidden="true" \/>/);
});


test('all seven navigation accents retain WCAG AA normal-text contrast on dark canvas', () => {
  const luminance = hex => {
    const channels = hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255);
    const linear = channels.map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
  };
  const background = luminance('#071126');
  for (const [name, color] of Object.entries(BRAND_COLORS)) {
    const foreground = luminance(color);
    const contrast = (Math.max(foreground, background) + .05) / (Math.min(foreground, background) + .05);
    assert.ok(contrast >= 4.5, `${name} contrast ${contrast.toFixed(2)}:1 falls below WCAG AA normal text`);
  }
});

test('compact navigation halves chrome spacing but keeps readable typography and usable targets', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/components/HomeHubDirectory.tsx', import.meta.url), 'utf8');
  const legal = readFileSync(new URL('../src/components/LegalAndFaqPages.tsx', import.meta.url), 'utf8');
  const license = readFileSync(new URL('../src/components/LicenseInformationPages.tsx', import.meta.url), 'utf8');
  assert.match(css, /\.hub-tab-strip \{[\s\S]*?gap: \.1875rem;[\s\S]*?padding: \.25rem;/);
  assert.match(css, /\.hub-tab \{[\s\S]*?min-height: 28px;[\s\S]*?font-size: \.75rem;/);
  assert.match(css, /\.hub-tab-strip \.hub-tab svg \{ width: \.75rem; height: \.75rem;/);
  assert.match(css, /\.hub-sidebar-card, \.hub-asset-card, \.hub-subclass-card \{ min-height: 44px; \}/);
  assert.match(header, /primaryLinks = \(\) => primaryRoutes\.map/);
  assert.match(header, /inline-flex min-h-11 items-center rounded-lg/);
  assert.match(header, /hub-asset-card min-h-11/);
  assert.match(header, /hub-subclass-card min-h-11/);
  assert.match(home, /flex min-h-11 items-center gap-3/);
  assert.match(legal, /className="hub-tab-strip w-full max-w-4xl z-10 mt-4"/);
  assert.match(css, /\[data-legal-route\] > nav\.hub-tab-strip \{ margin-top: \.5rem; \}/);
  assert.match(css, /\[data-legal-route\] button\.legal-topic-card \{ padding: \.5rem; \}/);
  assert.match(license, /className="hub-tab-strip flex flex-wrap gap-2 text-sm"/);
  assert.doesNotMatch(css, /\.hub-tab-strip \.hub-tab \{ min-height: 22px;/);
});

test('brand catalog exposes agreed hub names and leaves native responsive keyboard scroll implementation intact', () => {
  const catalog = readFileSync(new URL('../src/components/HubCatalog.tsx',import.meta.url),'utf8');
  const nav = readFileSync(new URL('../src/components/HubNavigationPanel.tsx',import.meta.url),'utf8');
  assert.match(catalog,/name: 'Analytics HUB'/);
  assert.match(catalog,/name: 'Learning HUB'/);
  assert.match(catalog,/name: 'Lizenzen'/);
  assert.match(nav,/ResizeObserver/);
  assert.match(nav,/hub-tab-strip/);
  assert.match(nav,/prefers-reduced-motion/);
  assert.match(nav,/aria-current/);
});


test('signed-in drawer contains all non-duplicated account routes with localized labels', () => {
  const drawer = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../src/features/account/AccountPageShell.tsx', import.meta.url), 'utf8');
  const navigation = readFileSync(new URL('../src/i18n/navigationCopy.ts', import.meta.url), 'utf8');
  for (const [route, label] of [
    ['/profile', 'profile'], ['/profile/security', 'security'],
    ['/profile/rights', 'rights'], ['/profile/subscription', 'subscription'],
    ['/profile/dashboard', 'dashboard'],
  ]) {
    assert.ok(drawer.includes("path: '" + route + "' as const, label: nav." + label), route);
    assert.equal(resolveAppRoute(route), route);
  }
  assert.doesNotMatch(shell, /<nav aria-label=\{tr\.accountSections\}/);
  assert.doesNotMatch(shell, /const items = \[/);
  for (const key of ['rights', 'subscription', 'dashboard']) {
    assert.match(navigation, new RegExp(key + ": string"));
    assert.equal((navigation.match(new RegExp(key + ":'", 'g')) || []).length, 6);
  }
});

test('private dashboard separates unsaved editor text from last acknowledged notes', () => {
  const dashboard = readFileSync(new URL('../src/features/account/PrivateDashboardPage.tsx', import.meta.url), 'utf8');
  for (const tab of ['learning', 'notes']) {
    assert.ok(dashboard.includes("id: '" + tab + "'"), tab);
    assert.ok(dashboard.includes('id="dashboard-' + tab + '"'), tab);
  }
  // The merged notes tab renders acknowledged cards, not the editor draft.
  assert.doesNotMatch(dashboard, /id: 'saved'|id="dashboard-saved"/);
  assert.match(dashboard, /Gespeicherte Notizen/);
  assert.match(dashboard, /setSavedText\(body\.notes\)/);
  assert.match(dashboard, /decodeNoteCards\(savedText\)\.map\(card/);
  assert.doesNotMatch(dashboard, /decodeNoteCards\(text\)/);
  assert.match(dashboard, /value=\{text\}/);
  assert.match(dashboard, /changeNoteCard\(savedText, card\.id,/);
  assert.match(dashboard, /notes: savedText, revision/);
  assert.match(dashboard, /setSavedText\(result\.snapshot\.notes\)/);
  assert.match(dashboard, /setSavedText\(conflict\.serverNotes\)/);
  assert.match(dashboard, /key=\{session\.user!\.id\}/);
  // OCC v2 validates both the server revision and the acknowledged snapshot.
  assert.match(dashboard, /readNotes\(userId, controller\.signal\)/);
  assert.match(dashboard, /setRevision\(body\.revision\)/);
  assert.match(dashboard, /saveNotes\(base, submitted\)/);
  assert.match(dashboard, /result\.kind === 'conflict'/);
  assert.match(dashboard, /NotesConflictPanel/);
});


test('roadmap OSS tooling navigator connects existing skills, live catalog paths and commercially declared candidates without execution', async () => {
  const { ROADMAP_TOOL_WORKSTREAMS, ROADMAP_ORCHESTRATORS, routeRoadmapTools, repoPathsPresent } =
    await import('../src/data/roadmapToolOrchestration.ts');
  const { RoadmapSkillOrchestrationPanel } = await import('../src/components/RoadmapSkillOrchestrationPanel.tsx');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const React = await import('react');
  assert.equal(ROADMAP_TOOL_WORKSTREAMS.length, 5);
  assert.equal(new Set(ROADMAP_TOOL_WORKSTREAMS.map(item => item.id)).size, 5);
  const owners = ['PRODUCT', 'MARKET', 'PLATFORM', 'TRUST', 'GROWTH'];
  for (const stream of ROADMAP_TOOL_WORKSTREAMS) {
    assert.ok(owners.includes(stream.domain));
    assert.ok(stream.skills.length > 0);
    assert.ok(stream.sourcePaths.length >= 2);
    for (const skill of stream.skills) {
      assert.match(skill, /^[a-z0-9-]+$/);
    }
    assert.ok(stream.destination.startsWith('/'));
    assert.ok(routeRoadmapTools(stream.id).candidates.length > 0);
  }
  assert.ok(ROADMAP_ORCHESTRATORS.some(x => x.name.includes('Node.js') && x.mode === 'EXISTING_REPO'));
  for (const candidate of ROADMAP_ORCHESTRATORS) {
    if (candidate.mode === 'CANDIDATE_NOT_INSTALLED') {
      assert.match(candidate.license, /MIT|Apache-2\.0/);
      assert.match(candidate.licenseUrl, /^https:\/\/github.com\//);
    }
  }
  assert.equal(repoPathsPresent(['a','b'], ['a','c']), 1);
  const markup = renderToStaticMarkup(
    React.createElement(RoadmapSkillOrchestrationPanel, { sourceSha: 'a'.repeat(40), entryPaths: ['scripts/growth/pr-merge-social-batch.mjs'], freshness: 'LIVE' }));
  assert.match(markup, /Roadmap.*Skills.*Orchestrierung/);
  assert.match(markup, /LangGraph JS/);
  assert.match(markup, /Temporal TypeScript SDK/);
  assert.match(markup, /Kandidat, nicht installiert/);
  assert.match(markup, /\/studio\?tab=content/);
  assert.doesNotMatch(markup, /type="submit"/);
});


test('mobile account drawer collapses by default and preserves authorized actions', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  assert.match(header, /const \[isDrawerAccountExpanded, setIsDrawerAccountExpanded\] = useState\(false\)/);
  assert.match(header, /id="drawer-account-toggle"/);
  assert.match(header, /aria-expanded=\{isDrawerAccountExpanded\}/);
  assert.match(header, /aria-controls="drawer-account-links"/);
  assert.match(header, /setIsDrawerAccountExpanded\(expanded => !expanded\)/);
  assert.match(header, /id="drawer-account-links"[^>]*hidden=\{!isDrawerAccountExpanded\}/);
  assert.match(header, /setIsDrawerAccountExpanded\(false\);\s*setIsMenuOpen\(true\)/);
  for (const path of [
    '/profile', '/profile/security', '/profile/rights',
    '/profile/subscription', '/profile/dashboard',
  ]) {
    assert.ok(header.includes(`path: '${path}' as const`), `Missing account route: ${path}`);
  }
  assert.match(header, /onClick=\{\(\) => void logout\(\)\}/);
  assert.match(header, /authSession\?\.authenticated \? \(/);
  assert.match(header, /min-h-14 w-full items-center justify-between gap-2 rounded-xl px-2 py-2/);
  assert.match(header, /<nav aria-label=\{nav\.main\}/);
  assert.match(header, /primaryLinks = \(\) => primaryRoutes\.map/);
  assert.match(header, /inline-flex min-h-11 items-center rounded-lg/);
});

test('homepage leads with public intent, trust, approved learning and pricing', () => {
  const homepage = readFileSync(new URL('../src/features/home/HomePage.tsx', import.meta.url), 'utf8');
  const directory = readFileSync(new URL('../src/components/HomeHubDirectory.tsx', import.meta.url), 'utf8');
  const markers = ['<Hero />', '<BundleCompactSection variant="homepage" />', '<SkillSuiteVideoSection />', '<GumroadProductsSection />', '<HomeSearchFocus />', 'id="public-benefits-title"', '<HomeHubDirectory', 'id="public-trust-title"', '<HomeLatestLearning', '<HomeEditorialNews />', '<CommerceEntrySection', 'id="public-final-cta-title"'];
  const offsets = markers.map(marker => homepage.indexOf(marker));
  assert.ok(offsets.every((offset, index) => offset >= 0 && (index === 0 || offset > offsets[index - 1])), String(offsets));
  assert.match(directory, /keine verifizierten Live-Kurse oder Handlungssignale/);
  assert.match(homepage, /href="\/learning"/);
  assert.doesNotMatch(homepage, /href="\/marketscreener\/scorer"/);
  assert.doesNotMatch(homepage, /<CoreModules|<MarketOverview|<SectorAnalysis|<MarketSentiment|<ContentEngine/);
});

test('profile menu shares all five private routes on the right and authenticated drawer', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const menu = header.slice(header.indexOf('id="header-account-navigation"'), header.indexOf('id="header-login-btn"'));
  const drawer = header.slice(header.indexOf('id="drawer-account-toggle"'), header.indexOf('id="drawer-login-btn"'));
  for (const route of ['/profile', '/profile/security', '/profile/rights', '/profile/subscription', '/profile/dashboard']) {
    assert.ok(menu.includes(`path: '${route}' as const`), 'missing desktop route ' + route);
    assert.ok(drawer.includes(`path: '${route}' as const`), 'missing mobile route ' + route);
  }
  assert.match(menu, /onClick=\{\(\) => void logout\(\)\}/);
  assert.match(drawer, /onClick=\{\(\) => void logout\(\)\}/);
  assert.match(header, /const isOwner = verifiedOwner\(authSession\)/);
  assert.match(header, /isOwner \? \[\{path: '\/control-center'/);
  assert.match(header, /<ProfileAvatar url=\{authSession\.user\?\.avatarUrl\}/);
  assert.match(header, /referrerPolicy="no-referrer"/);
  assert.match(header, /primaryLinks = \(\) => primaryRoutes\.map/);
  assert.match(header, /inline-flex min-h-11 items-center rounded-lg/);
  assert.match(header, /drawer-account-toggle/);
});

 test('public site chrome uses the canonical seven Universe colours, not status colours', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const footer = readFileSync(new URL('../src/components/Footer.tsx', import.meta.url), 'utf8');
  assert.equal(Object.keys(BRAND_COLORS).length, 7);
  assert.match(header, /Object\.entries\(BRAND_COLORS\)/);
  assert.match(header, /data-universe-spectrum="header"/);
  assert.match(footer, /Object\.values\(BRAND_COLORS\)/);
});

test('sideboard keeps Profile HUB first and canonical hub names and outline tokens', () => {
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const drawer = header.slice(header.indexOf('id="capital-ai-mobile-navigation"'));
  assert.ok(drawer.indexOf('id="drawer-account-toggle"') < drawer.indexOf('<nav aria-label={nav.main}'));
  assert.match(drawer, />Profile HUB<\/span>/);
  assert.match(header, /HUB_BRANDING\.learning/);
  assert.match(header, /HUB_BRANDING\.marketscreener/);
  assert.match(header, /borderColor: brand.color/);
  assert.match(header, /brand\?\.name \?\? primaryLabels\[index\]/);
  assert.equal(HUB_BRANDING.learning.name, 'Learning HUB');
  assert.equal(HUB_BRANDING.learning.color, BRAND_COLORS.gold);
  assert.equal(HUB_BRANDING.marketscreener.name, 'Analytics HUB');
  assert.equal(HUB_BRANDING.marketscreener.color, BRAND_COLORS.violet);
});


test('analytics overview stays scoped to six analysis processes and labels static examples', () => {
  const article = readFileSync(new URL('../src/features/analysis/AnalyticsHubArticle.tsx', import.meta.url), 'utf8');
  const hub = readFileSync(new URL('../src/features/analysis/EnterpriseAnalysisHub.tsx', import.meta.url), 'utf8');
  assert.match(hub, /active === 'overview' && <AnalyticsHubArticle \/>/);
  for (const label of ['Quellen','Datenqualität','Scoring','Risiko','Evidenz','Marktnews']) assert.ok(article.includes(label));
  assert.doesNotMatch(article, /Learning HUB|Lernpfad|href="\/learning/);
  assert.match(article, /DEMO · Statische Beispieldaten/);
  assert.match(article, /data-analytics-orbit-star/);
  assert.match(article, /AnalyticsProcessFlow key=\{selected\}/);
});

test('Universe view policy and public learning source isolation', async () => {
  const { UNIVERSE_VIEW_BRANDING: policy } = await import('../shared/hub-branding.mjs');
  assert.equal(policy.minimumActiveColors, 2);
  assert.equal(policy.maximumActiveColors, 4);
  assert.deepEqual(policy.pair, ['gold','cyan']);
  assert.equal(policy.globalNebulaSaturation, .94);
  assert.equal(policy.nebulaMaxViewportFraction, .2);
  assert.equal(policy.studioNavigationTarget, '/');
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  assert.match(header, /primaryRoutes = \['\/marketscreener', '\/learning', '\/'/);
  for (const path of ['../src/features/learning/LearningPortalPage.tsx','../shared/learning-journey.mjs','../server/index.mjs']) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /VOCABULARY_SOURCE_PRS|github\.com\/SvenKulessa\/Capital-AI\/pull\//);
  }
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.equal(policy.globalBackground, '/branding/universe/owner-nebula-v4.webp');
  assert.equal(policy.logoBadgeNebulaMaxFraction, .10);
  assert.ok(css.includes(policy.globalBackground));
  assert.match(css, /\.universe-space::before\s*\{[^}]*grayscale\(1\)/);
  assert.match(css, /\.universe-space::after\s*\{[^}]*clip-path: ellipse\(20% 25% at 20% 25%\)/);
  assert.match(css, /forced-colors:active/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});


test('v4 website branding uses exact approved bytes, local URLs and existing public admission', async () => {
  const { WEBSITE_BRANDING_V4: assets } = await import('../shared/hub-branding.mjs');
  const ignore = readFileSync(new URL('../.dockerignore', import.meta.url), 'utf8');
  const docker = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
  const admission = readFileSync(new URL('../server/public-artifact-policy.mjs', import.meta.url), 'utf8');
  assert.equal(Object.keys(assets).length, 3);
  for (const [name, record] of Object.entries(assets)) {
    const bytes = readFileSync(new URL('../public/branding/universe/' + name, import.meta.url));
    assert.equal(bytes.length, record.bytes);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), record.sha256);
    assert.ok(ignore.includes('!public/branding/universe/' + name));
    assert.ok(admission.includes('"branding/universe/' + name + '"'));
  }
  assert.ok(docker.includes('COPY public/branding/universe ./public/branding/universe'));
  assert.ok(readFileSync(new URL('../src/features/analysis/AnalyticsHubArticle.tsx', import.meta.url),'utf8').includes('/branding/universe/analytics-overview-v4.webp'));
  assert.ok(readFileSync(new URL('../src/components/BrandLogo.tsx', import.meta.url),'utf8').includes('/branding/universe/capital-ai-mark-v4.webp'));
  assert.ok(readFileSync(new URL('../src/components/BrandLogo.tsx', import.meta.url),'utf8').includes('/branding/capital-ai-logo.jpg'));
});


test('all admitted no-JS static documents share the pinned v4 canvas without publishing redirected BYOK files', () => {
  const htmlPaths = ["public/agb/index.html","public/datenschutz/index.html","public/impressum/index.html"];
  for (const path of htmlPaths) assert.ok(readFileSync(new URL('../' + path, import.meta.url), 'utf8').includes('href="/branding/universe/static-canvas-v4.css"'), path);
  const css = readFileSync(new URL('../public/branding/universe/static-canvas-v4.css', import.meta.url), 'utf8');
  assert.ok(css.includes('/branding/universe/owner-nebula-v4.webp'));
  assert.match(css, /filter: saturate\(\.94\)/);
  assert.match(css, /forced-colors: active/);
  assert.match(css, /print/);
  const docker = readFileSync(new URL('../Dockerfile', import.meta.url), 'utf8');
  assert.ok(!docker.includes('public/documentation/presentation.css'));
  const ignore = readFileSync(new URL('../.dockerignore', import.meta.url), 'utf8');
  assert.ok(ignore.includes('!public/branding/universe/static-canvas-v4.css'));
  assert.ok(!ignore.includes('!public/documentation/presentation.css'));
  assert.ok(!ignore.includes('!public/documentation/byok.html'));
  assert.ok(!ignore.includes('!public/downloads/capital-ai-byok-presentation.html'));
});


test('public canvas color is bounded', () => {
  for (const path of ['src/index.css','public/branding/universe/static-canvas-v4.css']) {
    const css = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    assert.match(css, /grayscale\(1\)/);
    assert.match(css, /clip-path: ellipse\(20% 25% at 20% 25%\)/);
  }
});


test('News HUB reuses the canonical Social news route and existing Universe branding without publishing drafts', () => {
  assert.equal(NEWS_HUB_BRANDING.path, '/social/news');
  assert.equal(NEWS_HUB_BRANDING.color, BRAND_COLORS.pink);
  assert.equal(NEWS_HUB_BRANDING.color, HUB_BRANDING.social.color);
  assert.equal(resolveNavigationTarget('/social?tab=news'), NEWS_HUB_BRANDING.path);
  assert.equal(resolveAppRoute(NEWS_HUB_BRANDING.path), '/social');
  assert.equal(HUB_ROUTES.find(route => route.path === NEWS_HUB_BRANDING.path)?.title, 'News HUB');
  const header = readFileSync(new URL('../src/components/Header.tsx', import.meta.url), 'utf8');
  const directory = readFileSync(new URL('../src/components/HomeHubDirectory.tsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/features/social/SocialHubPage.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  assert.ok(header.includes("'/marketscreener', '/learning', '/', NEWS_HUB_BRANDING.path"));
  assert.ok(directory.includes('href={NEWS_HUB_BRANDING.path}'));
  assert.ok(page.includes("if (page === 'news') return <NewsHubPage"));
  assert.ok(page.includes("useHubTab(SOCIAL_TABS, 'overview')"));
  assert.ok(header.includes("useHubTab(NEWS_NAV_TABS, 'overview')"));
  assert.ok(page.includes("page === 'licenses'"));
  assert.ok(!page.includes('window.location.pathname.split'));
  assert.ok(!page.includes('<main lang="de" className="hub-universe hub-universe--news'));
  assert.ok(page.includes('<BrandLogo variant="vendor"'));
  assert.ok(page.includes('<AnalyticsNewsOverview />'));
  assert.ok(page.includes('<EditorialNews />'));
  assert.ok(page.includes('BLOG_ARTICLES.filter('));
  assert.ok(page.includes('blogs.map('));
  assert.ok(page.includes('data-news-hub={id}'));
  assert.ok(page.includes('aria-pressed={hub===id}'));
  assert.ok(page.includes('hub-universe--news'));
  assert.ok(css.includes('.hub-universe--news { --hub-rgb: 249 168 212; }'));
  assert.ok(!page.includes('Roadmap.pdf'));
  assert.ok(!page.includes('news-release-pr-'));
  assert.ok(!page.includes('HOME_PUBLIC_DISPLAY_REVIEWS'));
});


test('central news hub retires duplicate news and whale registers while preserving old links', () => {
  assert.equal(resolveNavigationTarget('/marketscreener?tab=newsArchive'), '/social/news#analytics-news-archive');
  assert.equal(resolveNavigationTarget('/marketscreener/news-archiv'), '/social/news#analytics-news-archive');
  assert.equal(resolveNavigationTarget('/learning?tab=news#lesson'), '/social/news#lesson');
  assert.equal(resolveNavigationTarget('/learning/lernimpulse'), '/social/news#public-learning-articles');
  assert.equal(resolveNavigationTarget('/marketscreener?tab=whales'), '/marketscreener/uebersicht');
  assert.equal(resolveNavigationTarget('/marketscreener/whale-radar'), '/marketscreener/uebersicht');
  const catalog=readFileSync(new URL('../src/components/HubCatalog.tsx',import.meta.url),'utf8');
  assert.doesNotMatch(catalog,/\{\s*id:\s*'(newsArchive|whales|news)'/);
  const social=readFileSync(new URL('../src/features/social/SocialHubPage.tsx',import.meta.url),'utf8');
  assert.ok(social.includes('<AnalyticsNewsArchive />'));
  assert.ok(social.includes('<LearningArticles />'));
});

test('retired analytics routes resolve to overview',()=>{for(const path of ['/marketscreener/scorer','/marketscreener/terminal','/marketscreener/krypto','/marketscreener?tab=binance'])assert.equal(resolveNavigationTarget(path),'/marketscreener/uebersicht');});

test('six editorial backgrounds bind exact assets without changing the existing Compact scopes', async () => {
  const { createHash } = await import('node:crypto');
  const { WEBSITE_BACKGROUND_TEMPLATES, resolveWebsiteBackgroundTemplate } = await import('../src/data/websiteBackgroundTemplates.ts');
  assert.equal(WEBSITE_BACKGROUND_TEMPLATES.length, 6);
  for (const template of WEBSITE_BACKGROUND_TEMPLATES) {
    const bytes = template.delivery === 'build-materialized-base64'
      ? Buffer.from(readFileSync(new URL('../assets-src/editorial-backgrounds/wall-street-kurstafel-leinwaende.webp.b64', import.meta.url), 'utf8').replace(/\s/g, ''), 'base64')
      : readFileSync(new URL('../public' + template.imagePath, import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), template.sha256);
    if (template.id !== 'ny-skyline') {
      if (template.rightsStatus === 'NOT_PROVEN') assert.equal(template.license, undefined);
      else { assert.equal(template.license, 'LicenseRef-CapitalAI-Owned'); assert.equal(template.licensedUse, 'CAPITAL-AI_WEBSITE'); }
      assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
      assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
      assert.ok(bytes.length <= 180_000);
    }
  }
  const [candidate] = WEBSITE_BACKGROUND_TEMPLATES;
  assert.equal(candidate.status, 'candidate');
  assert.equal(candidate.decorative, true);
  assert.equal(candidate.sourcePullRequest, 1374);
  assert.equal(createHash('sha256').update(readFileSync(new URL('../public' + candidate.imagePath, import.meta.url))).digest('hex'), candidate.sha256);
  for (const scope of ['homepage', 'analytics', 'studio']) {
    assert.equal(resolveWebsiteBackgroundTemplate(candidate.id, 'bundle-compact:' + scope), candidate);
  }
  assert.equal(resolveWebsiteBackgroundTemplate(candidate.id, 'website:default'), null);
  assert.equal(resolveWebsiteBackgroundTemplate('unknown', 'bundle-compact:homepage'), null);
  const css = readFileSync(new URL('../src/components/BundleCompactSection.css', import.meta.url), 'utf8');
  assert.match(css, /prefers-reduced-motion: reduce/);
  for (const accent of ['cyan', 'gold', 'violet', 'pink', 'green', 'blue', 'rose']) {
    assert.ok(css.includes('var(--universe-' + accent + ')'));
  }
});

test('Compact shows the same Skyline article in the News Hub default and Product filters', () => {
  const news = readFileSync(new URL('../src/features/social/SocialHubPage.tsx', import.meta.url), 'utf8');
  assert.match(news, /hub==='all'\|\|hub===id/);
  assert.match(news, /show\("analytics"\)&&<BundleCompactSection variant="analytics"/);
  assert.match(news, /hub==="studio"&&<BundleCompactSection variant="studio"/);
  const compact = readFileSync(new URL('../src/components/BundleCompactSection.tsx', import.meta.url), 'utf8');
  assert.match(compact, /'section' : 'article'/);
  assert.match(compact, /resolveWebsiteBackgroundTemplate\('ny-skyline'/);
});

test('buddy mode gates nested capture, consumes stale requests, and bounds late greetings', () => {
  const buddy = readFileSync(new URL('../src/components/HeroBuddy.tsx', import.meta.url), 'utf8');
  const notes = readFileSync(new URL('../src/components/BuddyStickyNotes.tsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../src/components/BuddyCapturePanel.tsx', import.meta.url), 'utf8');
  assert.match(buddy, /if \(next\.id !== buddyType\.id\) setCaptureRequest\(0\);/);
  assert.match(buddy, /<BuddyStickyNotes initialText=\{noteSource\} captureAllowed=\{buddyHasModule\(buddyType, 'capture'\)\}\s+captureRequest=\{captureRequest\} onCaptureRequestHandled=\{\(\) => setCaptureRequest\(0\)\}/);
  assert.match(notes, /captureAllowed = true/);
  assert.match(notes, /const next = buddyCaptureRequestState\(captureAllowed, captureRequest\);\s*if \(next !== null\) setCaptureOpen\(next\);\s*if \(captureRequest > 0\) onCaptureRequestHandled\?\.\(\);/);
  assert.match(notes, /\{captureAllowed && <button type="button" onClick=\{\(\)=>setCaptureOpen\(open=>!open\)\}/);
  assert.match(notes, /\{captureAllowed && captureOpen && <BuddyCapturePanel/);
  assert.match(panel, /mounted\.current=false;\s*activeStream\.current\?\.getTracks\(\)\.forEach\(track=>track\.stop\(\)\);/);
  assert.match(panel, /canvas\.toBlob\(blob=>\{\s*if\(!mounted\.current\)return;/);
  assert.match(buddy, /setMessages\(current => appendBuddySessionGreeting\(current,/);
});
