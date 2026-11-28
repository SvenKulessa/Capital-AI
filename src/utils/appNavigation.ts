import { ANALYSIS_DOCUMENTATION } from '../../shared/analysis-documentation.mjs';
import { canonicalHubTarget, hubRouteForPath, DOCUMENT_ROUTES } from '../../shared/hub-routes.mjs';
/** Canonical protected Control Center subpages (kept in sync with the Hub catalog). */
export const CONTROL_CENTER_SECTION_IDS = [
  'roadmap', 'components', 'tools', 'observability', 'news',
  'console', 'cockpit', 'team', 'cost_center', 'system', 'licenses', 'providers',
] as const;

/** Case-insensitive pathname normalization with existing German/English aliases. */
export function resolveAppRoute(rawPath: string): string {
  if (rawPath === '/blueprints') return '/blueprints';
  if (rawPath === '/checkout/confirmation') return '/checkout/confirmation';
  if (!rawPath) return '/';
  const clean = rawPath.trim().toLowerCase().replace(/\/+$/, '') || '/';
  if (clean === '/governance-evidence-sprint' || clean === '/evidence-sprint') return '/governance-evidence-sprint';
  const hubRoute = hubRouteForPath(clean);
  if (hubRoute) return hubRoute.hub;
  if ([ANALYSIS_DOCUMENTATION, '/architecture-hub', '/financial-intelligence'].includes(clean)) return ANALYSIS_DOCUMENTATION;
  // Public landing language URLs resolve to the same SPA home component.
  if (/^\/(?:de|en|it|fr|pt|es)$/.test(clean)) return '/';

  const licenseAliases: Record<string, string> = {
    '/lizenz': '/lizenz', '/license': '/lizenz', '/licenses': '/lizenz', '/design-lizenz': '/lizenz',
    '/datenprovider-lizenzen': '/datenprovider-lizenzen', '/provider-licenses': '/datenprovider-lizenzen',
    '/provider-license': '/datenprovider-lizenzen', '/daten-lizenzen': '/datenprovider-lizenzen',
    '/academic-licenses': '/datenprovider-lizenzen', '/academic-terms': '/datenprovider-lizenzen',
    '/research-licenses': '/datenprovider-lizenzen', '/forschungslizenzen': '/datenprovider-lizenzen',
    '/opensource-lizenzen': '/opensource-lizenzen', '/os-licenses': '/opensource-lizenzen',
    '/oss-licenses': '/opensource-lizenzen', '/open-source': '/opensource-lizenzen', '/oss': '/opensource-lizenzen',
  };
  if (Object.hasOwn(licenseAliases, clean)) return licenseAliases[clean];

  if (clean === '/login' || clean === '/anmelden' || clean === '/signin') {
    return '/login';
  }
  if (clean === '/profile' || clean === '/profil' || clean === '/account' || clean === '/konto') {
    return '/profile';
  }
  if (
    clean === '/profile/security' ||
    clean === '/profil/sicherheit' ||
    clean === '/account/security' ||
    clean === '/security'
  ) {
    return '/profile/security';
  }
  if (
    clean === '/profile/key-vault' ||
    clean === '/profil/key-vault' ||
    clean === '/account/key-vault' ||
    clean === '/key-vault' ||
    clean === '/vault'
  ) {
    return '/profile/key-vault';
  }
  if (clean === '/profile/workspace' || clean === '/profil/workspace' || clean === '/mein-workspace') return '/profile';
  if (clean === '/profile/subscription' || clean === '/profil/abo') return '/profile/subscription';
  if (clean === '/profile/rights') return '/profile/rights';
  if (clean === '/profile/dashboard') return '/profile/dashboard';
  if (clean === '/profile/render-dashboard' || clean === '/profil/privates-dashboard') return '/profile/render-dashboard';
  if (clean === '/legal' || clean === '/rechtliches') return '/legal';
  if (clean === '/kontakt' || clean === '/contact') return '/kontakt';
  if (clean === '/faq' || clean === '/hilfe' || clean === '/questions') {
    return '/faq';
  }
  if (
    clean === '/datenschutz' ||
    clean === '/privacy' ||
    clean === '/privacy-policy' ||
    clean === '/datenschutzerklaerung'
  ) {
    return '/datenschutz';
  }
  if (
    clean === '/agb' ||
    clean === '/terms' ||
    clean === '/nutzungsbedingungen' ||
    clean === '/tos' ||
    clean === '/conditions'
  ) {
    return '/agb';
  }
  if (
    clean === '/impressum' ||
    clean === '/imprint' ||
    clean === '/anbieterkennzeichnung'
  ) {
    return '/impressum';
  }
  if (
    clean === '/learning' ||
    clean === '/learning-portal' ||
    clean === '/lernportal' ||
    clean === '/wissen'
  ) {
    return '/learning';
  }
  if (
    clean === '/vocabulary' ||
    clean === '/glossar' ||
    clean === '/lexikon' ||
    clean === '/market-vocabulary' ||
    clean === '/dictionary'
  ) {
    return '/vocabulary';
  }
  if (/^\/vocabulary\/[a-z0-9][a-z0-9_-]*$/.test(clean)) {
    return clean;
  }
  if (clean === '/agent-race') return '/agent-race';
  if (clean === '/social' || clean === '/social-hub') return '/social';
  if (clean === '/blog' || /^\/blog\/[a-z0-9][a-z0-9-]*$/.test(clean)) return clean;
  if (clean.startsWith('/control-center/')) {
    const section = clean.slice('/control-center/'.length);
    return CONTROL_CENTER_SECTION_IDS.some((id) => id === section) ? clean : '/';
  }
  if (
    clean === '/control-center' ||
    clean === '/control' ||
    clean === '/admin' ||
    clean === '/cost-center' ||
    clean === '/roadmap' ||
    clean === '/management' ||
    clean === '/gf' ||
    clean === '/founder-control'
  ) {
    return '/control-center';
  }
  if (
    clean === '/pricing' ||
    clean === '/preise' ||
    clean === '/tarife' ||
    clean === '/monetarisierung' ||
    clean === '/membership'
  ) {
    return '/pricing';
  }
  if (
    clean === '/whale-radar' ||
    clean === '/whales' ||
    clean === '/smart-money' ||
    clean === '/on-chain' ||
    clean === '/telegram'
  ) {
    return '/whale-radar';
  }
  if (
    clean === '/pipeline-builder' ||
    clean === '/builder' ||
    clean === '/pipeline-konfigurator' ||
    clean === '/data-pipeline' ||
    clean === '/pipeline'
  ) {
    return '/pipeline-builder';
  }
  if (
    clean === '/architecture' ||
    clean === '/architektur' ||
    clean === '/system-architecture' ||
    clean === '/kursdaten' ||
    clean === '/data-feed'
  ) {
    return '/architecture';
  }
  if (
    clean === '/tokenomics' ||
    clean === '/token' ||
    clean === '/cpt' ||
    clean === '/tokenomics-konzept' ||
    clean === '/token-economy'
  ) {
    return '/tokenomics';
  }
  if (clean === '/founder') return '/founder';
  if (
    clean === '/studio' ||
    clean === '/studio-hub' ||
    clean === '/founder-hub' ||
    clean === '/founder-suite' ||
    clean === '/founders' ||
    clean === '/founder-strategie'
  ) {
    return '/studio';
  }
  if (
    clean === '/marketscreener/dokumentation' ||
    clean === '/market-screener/dokumentation' ||
    clean === '/blueprint-dokumentation'
  ) {
    return '/marketscreener/dokumentation';
  }
  if (
    clean === '/dokumentation' ||
    clean === '/documentation' ||
    clean === '/docs' ||
    clean === '/presentations' ||
    clean === '/praesentationen'
  ) {
    return '/dokumentation';
  }
  if (
    clean === '/marketscreener' ||
    clean === '/screener' ||
    clean === '/analyse-tools' ||
    clean === '/market-screener'
  ) {
    return '/marketscreener';
  }
  if (
    clean === '/provider-status' ||
    clean === '/providers' ||
    clean === '/admin/providers' ||
    clean === '/provider-fleet' ||
    clean === '/fleet'
  ) {
    return '/provider-status';
  }
  return '/';
}

export const APP_NAVIGATION_EVENT = 'capital-ai:navigation';

export function readHubTab<T extends string>(search: string, tabs: readonly T[], fallback: T): T {
  const value = new URLSearchParams(search).get('tab');
  return tabs.find(tab => tab === value) ?? fallback;
}

/** Normalize only the pathname; preserve query values and hash exactly. */
export function resolveNavigationTarget(target: string): string {
  const url = new URL(canonicalHubTarget(target), 'https://capital-ai.local');
  const hubRoute = hubRouteForPath(url.pathname);
  if (Object.hasOwn(DOCUMENT_ROUTES,url.pathname)) return url.pathname + url.search + url.hash;
  return (hubRoute ? hubRoute.path : resolveAppRoute(url.pathname)) + url.search + url.hash;
}

/** pushState does not emit popstate, so notify SPA subscribers explicitly. */
export function navigateAppLocation(target: string): string {
  const href = resolveNavigationTarget(target);
  const current = window.location.pathname + window.location.search + window.location.hash;
  if (href !== current) {
    window.history.pushState({}, '', href);
    window.dispatchEvent(new Event(APP_NAVIGATION_EVENT));
  }
  return resolveAppRoute(window.location.pathname);
}
