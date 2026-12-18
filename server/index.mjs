import { createOpenAiStatus } from './openai-provider.mjs';
import { createHistoricalAnalyticsDemo } from './historical-analytics-demo.mjs';
import { canonicalHubTarget, DOCUMENT_ROUTES } from '../shared/hub-routes.mjs';
import { renderLearningLandingFallback as learningLandingFallback } from '../shared/learning-journey.mjs';
import http from 'node:http';
import { createEventsEndpoint } from '../shared/cai-act-events.mjs';
import { createPublicCaiActEndpoint, publicMcpPath } from '../shared/cai-act-public.mjs';
import { createOAuthAdmissionFromEnvironment } from './cai-act-oauth-admission.mjs';
import { createPrivateWorkbenchCatalog } from '../packages/eif-product/cai-act-private-workbench.mjs';
import { BLOG_ARTICLES, blogArticleForPath } from '../shared/blog-articles.mjs';
import { createReadStream } from 'node:fs';
import { readFile, stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assetCatalog, assetValues, quote, health, startStreams } from './market.mjs';
import { createAuth } from './auth.mjs';
import { bindKpiRuntime } from './kpi-to-roi-runtime.mjs';
import { createProfileAvatarUpload } from './profile-avatar-upload.mjs';
import { createProfileProviderAvatar } from './profile-provider-avatar.mjs';
import { startProfileAvatarClamav } from './profile-avatar-clamav.mjs';
import { createOAuthConsent } from './oauth-consent.mjs';
import { createSocialOAuthCallback } from './social-media/oauth-callback.mjs';
import { createSocialXOAuthStart } from './social-media/x-oauth-start.mjs';
import { createYouTubePrivateUpload } from './social-media/youtube-private-upload.mjs';
import { createSocialYouTubeOAuthStart } from './social-media/youtube-oauth-start.mjs';
import { createInstagramFacebookStart } from './social-media/instagram-oauth-start.mjs';
import { createInstagramFacebookExchange } from './social-media/instagram-oauth-exchange.mjs';
import { createInstagramFacebookStatus } from './social-media/instagram-account-status.mjs';
import { createFacebookPageStart } from './social-media/facebook-oauth-start.mjs';
import { createFacebookPageExchange } from './social-media/facebook-oauth-exchange.mjs';
import { createFacebookPageStatus } from './social-media/facebook-account-status.mjs';
import { createSocialYouTubeOAuthExchange } from './social-media/youtube-oauth-exchange.mjs';
import { createSocialYouTubeAccountStatus } from './social-media/youtube-account-status.mjs';
import { createSocialXOAuthExchange } from './social-media/x-oauth-exchange.mjs';
import { createSocialXAccountStatus } from './social-media/x-account-status.mjs';
import { createXPublishAccountStatus } from './social-media/x-publish-account-status.mjs';
import { createSocialOwnerTokenRefresh } from './social-media/owner-token-refresh.mjs';
import { createXArticleTest } from './social-media/x-article-test.mjs';
import { createXMilestonePost } from './social-media/x-milestone-post.mjs';
import { createXUrlContext } from './social-media/x-url-context.mjs';
import { createPrivateMarketCache } from './private-market-cache.mjs';
import { createUserProviderVault } from './user-provider-vault.mjs';
import { createUserAnalysisBindings } from './user-analysis-bindings.mjs';
import { createPrivateProviderQuery } from './private-provider-query.mjs';
import { createRenderOwnerDashboard } from './render-owner-dashboard.mjs';
import { createGrowthEvidenceApi } from './growth-owner-evidence-api.mjs';
import { createGrowthEngineReadback, createGrowthConversionReadback } from './growth-owner-engine-readback.mjs';
import { createGrowthGscReadback } from './growth-gsc-readback.mjs';
import { createGoogleAnalyticsReadback } from './google-analytics-readback.mjs';
import { createEvidenceDashboardReadback } from './evidence-dashboard-readback.mjs';
import { createTinyfishOwnerReadback } from './tinyfish-owner-readback.mjs';
import { createUniswapTrading } from './uniswap-trading.mjs';
import { createKrakenOrderDryRun } from './kraken-order-dry-run.mjs';
import { createTelegram } from './telegram.mjs';
import { createLearningInquiry } from './learning-inquiry.mjs';
import { createLearningSimulator } from './learning-simulator.mjs';
import { createPrivacy } from './privacy.mjs';
import { createLimiter } from './http-security.mjs';
import { SECURITY_HEADERS, contentSecurityPolicyForHtml, strictContentSecurityPolicyForHtml } from './security-headers.mjs';
import { createApiRateGate } from './api-rate-policy.mjs';
import { infrastructure } from './infrastructure.mjs';
import { createScorerProxy } from './scorer-proxy.mjs';
import { serveMtaSts } from './mta-sts.mjs';
import { serveWellKnown } from './well-known.mjs';
import { licenseMetadata } from '../shared/license-metadata.mjs';
import { seoMetadataForPath } from '../shared/seo-metadata.mjs';
import { PUBLIC_SEARCH_FOCUS, GROWTH_PUBLIC_ARTICLE } from '../shared/public-search-focus.mjs';
import { seoContentForPath } from '../shared/seo-content-manifest.mjs';
import { agentDiscoveryDocument, prefersPublicMarkdown } from './seo-agent-discovery.mjs';
import { resolveLocale, localeFromLandingPath, localizedLandingPath, landingAlternatesForPath } from '../shared/locale-policy.mjs';
import { LANGUAGES, messages } from '../src/i18n/messages.ts';
import { sectionMessages } from '../src/i18n/landingSectionCopy.ts';
import {
  isSeoIndexable,
  isSeoPublicImage,
  robotsDirectiveFor,
  seoIndexableStaticPaths,
} from '../shared/seo-indexing-policy.mjs';
import { BILLING_CATALOG } from './billing-catalog.mjs';
import { createVocabularyCheckout } from './vocabulary-checkout.mjs';
import { createBlueprintCommerce } from './blueprint-commerce.mjs';
import { createBlueprintDiskVault } from './blueprint-private-cloud.mjs';
import { createPrivateKnowledgeVault } from './private-knowledge-vault.mjs';
import { createPrivateKnowledgeApi } from './private-knowledge-api.mjs';
import { createFounderAccess } from './founder-access.mjs';
import { createPurchaseReceipt } from './purchase-receipt.mjs';
import { createSubscriptionCheckout } from './subscription-checkout.mjs';
import { createBenchmarkRuns } from './benchmark-runs.mjs';
import { createCadsCommerce } from './cads-commerce.mjs';
import { createAgentOperationsPilot } from './agent-operations-pilot.mjs';
import { createCadsMarketplace } from './cads-marketplace.mjs';
import { createBenchmarkStore } from './benchmark-store.mjs';
import { isBlockedPublicArtifactPath } from './public-artifact-policy.mjs';
import {
  vocabularyMetadata,
  vocabularyMetadataByPath,
  vocabularyTitle,
  vocabularyDescription,
} from '../shared/vocabulary-metadata.mjs';
import { beginRequest, finishRequest, metricsAuthorized, operationalSnapshot, renderPrometheusMetrics, writeAuditEvent } from './observability.mjs';
import { cadsSnapshot } from './cads-observability.mjs';
import { createRepositoryToolCatalog } from './repository-tool-catalog.mjs';
import { createSkillRoutingCatalog } from './skill-routing-catalog.mjs';
import { inspectChatBuddyKeys } from './chat-buddy-keys.mjs';
import { createBuddyGeminiByok } from './buddy-gemini-byok.mjs';
import { createCompanion } from '../shared/vocabulary-companion/gateway.mjs';
import { learnStatus } from './chat-buddy-learn.mjs';

const moduleRoot = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(moduleRoot, '../dist');
const embeddedSourceSha = '__CAPITAL_AI_SOURCE_SHA_UNBOUND__';
const embeddedBuilder = '__CAPITAL_AI_BUILDER_UNBOUND__';
const embeddedRenderGitSha = '__CAPITAL_AI_RENDER_GIT_SHA_UNBOUND__';
const buildIdentity =
  /^[0-9a-f]{40}$/.test(embeddedSourceSha) &&
  embeddedBuilder === 'SvenKulessa/Capital-AI/.github/workflows/build-security.yml'
    ? { bound: true, sourceSha: embeddedSourceSha, builder: embeddedBuilder }
    : { bound: false, sourceSha: null };
// A Render build-argument SHA is separate from GitHub Actions builder identity.
const renderGitBuildIdentity = /^[0-9a-f]{40}$/.test(embeddedRenderGitSha) && !buildIdentity.bound
  ? { sourceSha: embeddedRenderGitSha, evidence: 'RENDER_GIT_BUILD_ARG_UNATTESTED' }
  : { sourceSha: null, evidence: 'NOT_PROVEN' };
const DATA_ARCHITECTURE_EPISODE_3 = '/learning/videos/daten-architektur-kapitel-03.mp4';
const mime = { '.mp4': 'video/mp4', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const headers = SECURITY_HEADERS;
const publicVocabularyEntries = vocabularyMetadata;
const publicVocabularyCount = publicVocabularyEntries.length;
const publicVocabularyMetadata = {
  '/learning': {
    title: 'Finanzwissen lernen: Glossar, Chartmuster & Quiz | Capital-AI',
    description: `Finanzbegriffe und Marktanalyse verständlich lernen: ${publicVocabularyCount} Fachbegriffe, Chartbeispiele und Quizzes. Lerninhalte entdecken und Learning-/Kursanfrage stellen.`,
  },
  '/vocabulary': {
    title: `Capital-AI Vocabulary | ${publicVocabularyCount} Fachbegriffe & Thesaurus`,
    description: `${publicVocabularyCount} konsolidierte Capital-AI Fachbegriffe mit Definitionen und jeweils drei Thesaurus-Begriffen aus Marktanalyse, Scoring, Daten, Plattform, Security, Produkt, Governance und Mobile Runtime.`,
  },
};
function escapeHtml(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}
function escapeXml(text) {
  return escapeHtml(text).replaceAll("'", '&apos;');
}
const OWNER_ONLY_UI_PATHS = new Set(['/control-center', '/control', '/admin', '/roadmap', '/cost-center']);

function normalizedPublicPath(pathname) {
  return pathname.toLowerCase().replace(/\/+$/, '') || '/';
}
const SEO_JSONLD_OPEN = '<script id="capital-ai-seo-jsonld" type="application/ld+json">';
const SEO_JSONLD_CLOSE = '</script>';

function removeSeoJsonLd(html) {
  const start = html.indexOf(SEO_JSONLD_OPEN);
  if (start < 0) return html;
  const end = html.indexOf(SEO_JSONLD_CLOSE, start + SEO_JSONLD_OPEN.length);
  if (end < 0) return html;
  return html.slice(0, start) + html.slice(end + SEO_JSONLD_CLOSE.length);
}

function upsertSeoJsonLd(html, jsonLd) {
  const safeJsonLd = JSON.stringify(jsonLd).replaceAll('<', '\\u003c');
  const script = `${SEO_JSONLD_OPEN}${safeJsonLd}${SEO_JSONLD_CLOSE}`;
  const start = html.indexOf(SEO_JSONLD_OPEN);

  if (start >= 0) {
    const end = html.indexOf(SEO_JSONLD_CLOSE, start + SEO_JSONLD_OPEN.length);
    if (end >= 0) {
      return html.slice(0, start) + script + html.slice(end + SEO_JSONLD_CLOSE.length);
    }
  }
  return html.replace('</head>', `${script}\n  </head>`);
}

function injectSeoMetadata(html, pathname) {
  const metadata = seoMetadataForPath(pathname);
  if (!metadata) return html;

  let body = html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(metadata.title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.description)}$2`)
    .replace(/(<meta name="robots" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.robots)}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.canonical)}$2`)
    .replace(/(<meta property="og:type" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.ogType)}$2`)
    .replace(/(<meta property="og:site_name" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.ogSiteName)}$2`)
    .replace(/(<meta property="og:locale" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.ogLocale)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.description)}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.canonical)}$2`)
    .replace(/(<meta property="og:image" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.ogImage)}$2`)
    .replace(/(<meta property="og:image:alt" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.ogImageAlt)}$2`)
    .replace(/(<meta name="twitter:card" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.twitterCard)}$2`)
    .replace(/(<meta name="twitter:site" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.twitterSite)}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.title)}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.description)}$2`)
    .replace(/(<meta name="twitter:image" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.ogImage)}$2`)
    .replace(/(<meta name="twitter:image:alt" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(metadata.ogImageAlt)}$2`);

  body = metadata.jsonLd ? upsertSeoJsonLd(body, metadata.jsonLd) : removeSeoJsonLd(body);
  return body;
}

function localizedLandingHtml(html, locale) {
  const copy = messages[locale];
  const sections = sectionMessages[locale];
  const languages = LANGUAGES.map(({ code, name }) =>
    `<li><a href="${localizedLandingPath(code)}" lang="${code}" hreflang="${code}"${code === locale ? ' aria-current="page"' : ''}>${escapeHtml(name)}</a></li>`).join('');
  const snapshot = `<main class="localized-landing"><header>
    <p>CAPITAL-AI</p>
    <h1>${escapeHtml(copy.hero1)} ${escapeHtml(copy.hero2)}</h1>
    <p>${escapeHtml(copy.heroDescription)}</p>
    <a href="/learning">${escapeHtml(copy.heroOpenLearning)}</a>
  </header><section>
    <h2>${escapeHtml(copy.pillarAi)}</h2>
    <p>${escapeHtml(sections.hubMarketDescription)}</p>
    <a href="/marketscreener">${escapeHtml(copy.heroAnalysisDemo)}</a>
  </section><nav aria-label="${escapeHtml(copy.language)}"><ul>${languages}</ul></nav>
  <footer><a href="/impressum" hreflang="de">${escapeHtml(copy.imprint)}</a>
    <a href="/datenschutz" hreflang="de">${escapeHtml(copy.privacy)}</a>
    <a href="/agb" hreflang="de">${escapeHtml(copy.terms)}</a>
  </footer></main>`;
  return html
    .replace(/\s*<link rel="alternate" type="text\/markdown" href="\/index\.md"\s*\/?>/, '')
    .replace(/\s*<noscript>[\s\S]*?<\/noscript>/, '')
    .replace('<div id="root"></div>', () => `<div id="root">${snapshot}</div>`);
}

function injectLandingAlternates(html, pathname) {
  const links = landingAlternatesForPath(pathname).map(([language, url]) =>
    `<link rel="alternate" hreflang="${language}" href="${url}">`).join('');
  return links ? html.replace('</head>', () => links + '</head>') : html;
}

function applySeoIndexingPolicy(html, pathname) {
  const directive = robotsDirectiveFor(pathname);
  let body = html.replace(
    /(<meta name="robots" content=")[^"]*("\s*\/?>)/,
    `$1${directive}$2`,
  );

  if (!isSeoIndexable(pathname)) {
    body = body
      .replace(/\s*<link rel="canonical" href="[^"]*"\s*\/?>/g, '')
      .replace(/\s*<meta property="og:url" content="[^"]*"\s*\/?>/g, '');
    body = removeSeoJsonLd(body);
  }
  return body;
}
// This is real public HTML for all clients, not a bot-specific response.
// React createRoot replaces the snapshot when the interactive app mounts.
const PUBLIC_SNAPSHOT_LINKS = Object.freeze([
  ['/', 'Startseite'],
  ['/learning', 'Learning'],
  ['/blog', 'Blog · Wissen & Lernen'],
  ['/vocabulary', 'Vocabulary'],
  ['/faq', 'FAQ'],
  ['/datenprovider-lizenzen', 'Datenrechte'],
  ['/opensource-lizenzen', 'Open-Source-Lizenzen'],
  ['/impressum', 'Impressum'],
  ['/datenschutz', 'Datenschutz'],
  ['/agb', 'AGB'],
]);

function injectPublicSeoSnapshot(html, pathname) {
  // Only the explicit static INDEX allowlist; account and billing pages remain NOINDEX.
  if (!seoIndexableStaticPaths().includes(pathname) || !html.includes('<div id="root"></div>')) return html;
  const metadata = seoMetadataForPath(pathname);
  if (!metadata) return html;
  const links = PUBLIC_SNAPSHOT_LINKS
    .filter(([route]) => route !== pathname && isSeoIndexable(route))
    .map(([route, label]) => `<li><a href="${escapeHtml(route)}">${escapeHtml(label)}</a></li>`)
    .join('');
  const conversionLinks = pathname === '/'
    ? '<p><a href="/pricing">Tarife und Leistungen ansehen</a> · <a href="/login">Anmelden</a></p>'
    : '';
  const article = blogArticleForPath(pathname);
  const focus = pathname === '/' ? PUBLIC_SEARCH_FOCUS.map(item => `<section><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.body)}</p><a href="${item.path}">${escapeHtml(item.label)}</a></section>`).join('') : '';
  const growth = pathname === '/' ? `<section id="growth-intelligence" lang="de"><h2>${escapeHtml(GROWTH_PUBLIC_ARTICLE.title)}</h2><p>${escapeHtml(GROWTH_PUBLIC_ARTICLE.intro)}</p><p>${escapeHtml(GROWTH_PUBLIC_ARTICLE.status)}</p><h3>Intelligence-Pipeline</h3><ol>${GROWTH_PUBLIC_ARTICLE.stages.map(s=>`<li><h4>${escapeHtml(s.title)}</h4><p>${escapeHtml(s.body)}</p><p>${escapeHtml(s.status)}</p></li>`).join('')}</ol>${GROWTH_PUBLIC_ARTICLE.sections.map(s=>`<section><h3>${escapeHtml(s.title)}</h3><p>${escapeHtml(s.body)}</p></section>`).join('')}<h3>Produkte und Entwicklungsperspektiven</h3>${GROWTH_PUBLIC_ARTICLE.products.map(p=>`<section><h4>${escapeHtml(p.title)}</h4><p>${escapeHtml(p.body)}</p>${p.href?`<a href="${escapeHtml(p.href)}">${escapeHtml(p.title)} erkunden</a>`:''}</section>`).join('')}<p>${escapeHtml(GROWTH_PUBLIC_ARTICLE.closing)}</p></section>` : '';
  const editorial = article
    ? `<p>Eigene Redaktion · <time datetime="${escapeHtml(article.date)}">${escapeHtml(article.date)}</time></p><p>${escapeHtml(article.intro)}</p><figure><img src="${escapeHtml(article.image)}" alt="${escapeHtml(article.imageAlt)}" width="1200" height="630" style="max-width:100%;height:auto"><figcaption>Eigene Illustration; keine realen Kursdaten.</figcaption></figure>` + article.sections.map(section => `<section><h2>${escapeHtml(section.title)}</h2><p>${escapeHtml(section.body)}</p></section>`).join('') + `<p>Technische und didaktische Information; keine Anlageberatung.</p><h2>Quellen</h2><ul>` + article.sources.map(source => `<li><a href="${escapeHtml(source.url)}">${escapeHtml(source.label)}</a></li>`).join('') + '</ul><p><a href="/learning/lernimpulse">Weitere Lernimpulse entdecken</a></p>'
    : pathname === '/blog' ? BLOG_ARTICLES.map(item => `<section><h2><a href="${escapeHtml(item.path)}">${escapeHtml(item.title)}</a></h2><p>${escapeHtml(item.description)}</p></section>`).join('') : '';
  const hero = pathname === '/'
    ? `<h1>${escapeHtml(messages.de.hero1)} ${escapeHtml(messages.de.hero2)}</h1><p>${escapeHtml(messages.de.heroDescription)}</p><p><a href="/learning">${escapeHtml(messages.de.heroOpenLearning)}</a></p>`
    : `<h1>${escapeHtml(metadata.title)}</h1><p>${escapeHtml(metadata.description)}</p>`;
  const snapshot =
    '<a href="#capital-ai-public-snapshot" class="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-amber-400 focus:text-black focus:font-bold focus:rounded-xl focus:shadow-2xl focus:outline-none focus:ring-4 focus:ring-amber-500">Zum Hauptinhalt springen</a>' +
    `<main id="capital-ai-public-snapshot" lang="de"><article>` +
    hero +
    `${focus}${growth}${editorial}${conversionLinks}<nav aria-label="Öffentliche Seiten"><ul>${links}</ul></nav>` +
    '</article></main>';
  return html.replace('<div id="root"></div>', `<div id="root">${snapshot}</div>`);
}
// Keep pricing NOINDEX until actual price/checkout/entitlement evidence is accepted.
// Provide an honest HTML-only route for visitors without a working client bundle.
function injectPricingFallback(html, pathname) {
  if (pathname !== '/pricing' || !html.includes('<div id="root"></div>')) return html;
  // Prices mirror src/data/pricingCatalog.ts (PRICING_CATALOG) so the tariff
  // information is readable without JavaScript; checkout stays interactive.
  const fallback = '<main id="capital-ai-pricing-fallback" lang="de"><article>' +
    '<h1>Tarife und Leistungen</h1>' +
    '<p>CAPITAL-AI bietet einen öffentlichen Lernbereich sowie Tarifoptionen für Analysewerkzeuge. ' +
    'Die folgenden Preise stehen im aktuellen Katalog; Verfügbarkeit und Leistungsumfang werden in der interaktiven Tarifansicht geprüft.</p>' +
    '<ul>' +
    '<li>Starter: 7,00 € pro Monat oder 75,60 € pro Jahr</li>' +
    '<li>Pro: 29,00 € pro Monat oder 248,00 € pro Jahr</li>' +
    '<li>Enterprise: 109,00 € pro Monat oder 1.280,00 € pro Jahr</li>' +
    '</ul>' +
    '<p>Ohne JavaScript kann hier kein Kauf abgeschlossen werden. ' +
    'Der Checkout verlangt eine Anmeldung und verfügbare Zahlungsabwicklung; ' +
    'Endpreis und Steuerbehandlung werden vor Zahlung im Checkout angezeigt; ' +
    'ein Besuch dieser Seite ist noch keine Bestellung.</p>' +
    '<nav aria-label="Weiterführende Angebote"><a href="/learning">Learning Portal und Finanzwissen</a>' +
    ' · <a href="/login">Anmelden</a> · <a href="/agb">Nutzungsbedingungen</a></nav>' +
    '</article></main>';
  return html
    .replace('<div id="root"></div>', `<div id="root">${fallback}</div>`)
    .replace(/<title>[^<]*<\/title>/, '<title>Tarife und Leistungen | Capital-AI</title>')
    .replace(/(<meta name="description" content=")[^"]*("\s*\/?>)/,
      '$1Tarifinformationen und Learning-Zugang: Verfügbarkeit, Preise und Checkout-Voraussetzungen prüfen.$2');
}

function injectBlueprintPreview(html, pathname) {
  if (pathname !== '/marketscreener/dokumentation' || !html.includes('<div id="root"></div>')) return html;
  const preview = `<main id="capital-ai-blueprint-preview" lang="de" class="mx-auto max-w-2xl space-y-4 px-4 py-8">
    <h1 class="text-2xl font-bold">Screener-Blueprint · Vorschau</h1>
    <p>Der Blueprint zeigt, wie eine Analyse Datenquellen prüft, Faktoren gewichtet und einen Score nachvollziehbar berechnet.</p>
    <h2 class="text-xl font-semibold">Synthetisches Beispiel</h2>
    <p>Ein Faktor mit 80 von 100 Punkten und einem Gewicht von 50 % trägt 40 Punkte zum Gesamtscore bei.</p>
    <p>Die Vorschau verwendet synthetische Daten. Sie enthält keine Live-Marktdaten und bietet keinen Kauf des Blueprint-Bundles an.</p>
    <a class="inline-flex min-h-11 items-center underline" href="/pricing">Bestehende Angebote vergleichen</a>
  </main>`;
  return html
    .replace('<div id="root"></div>', `<div id="root">${preview}</div>`)
    .replace(/<title>[^<]*<\/title>/, '<title>Screener-Blueprint · Vorschau | Capital-AI</title>');
}

function vocabularyFallback(entry) {
  const thesaurus = entry.thesaurus.map(item => `<li>${escapeHtml(item)}</li>`).join('');
  const lesson = [['Erklärung',entry.detailedExplanation],['Regel / Formel',entry.formulaOrRule],['Synthetisches Praxisbeispiel',entry.practicalExample],['Merksatz',entry.keyTakeaway]].filter(([,text])=>text).map(([title,text])=>`<section><h2>${escapeHtml(title)}</h2><p>${escapeHtml(text)}</p></section>`).join('');
  const sources = entry.sources?.length ? `<section><h2>Fachquellen</h2><ul>${entry.sources.map(source=>`<li><a href="${escapeHtml(source.url)}" rel="noreferrer">${escapeHtml(source.title)}</a></li>`).join('')}</ul></section>` : '';
  return `<main><article><p><a href="/vocabulary">Capital-AI Vocabulary</a></p><h1>${escapeHtml(entry.term)}</h1><p>${escapeHtml(entry.description)}</p><p>Kategorie: ${escapeHtml(entry.category)}</p><h2>Thesaurus</h2><ul>${thesaurus}</ul>${lesson}${sources}<nav aria-label="Weiterlernen"><a href="/learning#learning-methodology">Mathematische Lernbeispiele kostenlos lesen</a> · <a href="/learning?tab=glossar#learning-offer">Learning-Angebot und Voraussetzungen</a></nav></article></main>`;
}
function vocabularyLandingFallback() {
  const links = publicVocabularyEntries
    .map(entry => `<li><a href="${entry.path}">${escapeHtml(entry.term)}</a> – ${escapeHtml(entry.category)}</li>`)
    .join('');
  return `<main><article><h1>Capital-AI Vocabulary</h1><p>${publicVocabularyCount} konsolidierte Fachbegriffe mit Definitionen und jeweils drei Thesaurus-Begriffen.</p><ul>${links}</ul></article></main>`;
}


function injectVocabularySeo(html, pathname) {
  const candidateEntry = vocabularyMetadataByPath.get(pathname);
  const entry = candidateEntry ?? null;
  const landing = publicVocabularyMetadata[pathname];
  if (!entry && !landing) return html;

  const title = entry ? vocabularyTitle(entry) : landing.title;
  const description = entry ? vocabularyDescription(entry) : landing.description;
  const canonicalPath = entry ? entry.path : pathname;
  const canonicalUrl = `https://capital-ai.online${canonicalPath}`;
  let body = html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(description)}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(title)}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(description)}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*("\s*\/?>)/, `$1${canonicalUrl}$2`)
    .replace(/(<meta name="twitter:title" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(title)}$2`)
    .replace(/(<meta name="twitter:description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(description)}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*("\s*\/?>)/, `$1${canonicalUrl}$2`);

  const fallback = entry
    ? vocabularyFallback(entry)
    : pathname === '/vocabulary'
      ? vocabularyLandingFallback()
      : learningLandingFallback(description);
  body = body.replace(
    '<div id="root"></div>',
    `<div id="root">${fallback}</div>`,
  );
  return body;
}
function json(res, status, body) { res.writeHead(status, { ...headers, 'X-Robots-Tag': 'noindex, nofollow', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); }

export function createApp(root = defaultRoot, options = {}) {
  // Render's deployment metadata identifies the source revision, not an OCI attestation.
  const deploymentSha = (options.env || process.env).RENDER_GIT_COMMIT;
  const runtimeIdentity = /^[0-9a-f]{40}$/.test(deploymentSha || '')
    ? { sourceSha: deploymentSha, evidence: 'RENDER_DEPLOYMENT_ENVIRONMENT' }
    : { sourceSha: null, evidence: 'NOT_PROVEN' };
  let inflight = 0;
  const auth = createAuth(options);
  const skillRoutingCatalog = createSkillRoutingCatalog(auth);
  const profileAvatarUpload = createProfileAvatarUpload({ env: options.env || process.env, fetchImpl: options.fetchImpl || fetch, auth, scan: options.profileAvatarScan, transcode: options.profileAvatarTranscode });
  const oauthConsent = createOAuthConsent({ env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch });
  const learningInquiry = createLearningInquiry({ ...options, auth });
  const learningSimulator = createLearningSimulator({ ...options, auth });
  const socialXOAuthStart = createSocialXOAuthStart({
    env: options.env || process.env, auth,
    fetchImpl: options.fetchImpl || fetch,
    store: options.socialOAuthStore || null,
  });
  const socialXPublishOAuthStart = createSocialXOAuthStart({
    env: options.env || process.env, auth, channel: 'X_PUBLISH',
    fetchImpl: options.fetchImpl || fetch,
    store: options.socialPublishOAuthStore || null,
  });
  const youtubePrivateUpload = createYouTubePrivateUpload({ env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch });
  const socialYouTubeOAuthStart = createSocialYouTubeOAuthStart({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
    store: options.socialOAuthStore || null,
  });
  const socialInstagramOAuthStart = createInstagramFacebookStart({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
    store: options.socialOAuthStore || null,
  });
  const socialInstagramAccountStatus = createInstagramFacebookStatus({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const socialFacebookOAuthStart = createFacebookPageStart({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
    store: options.socialOAuthStore || null,
  });
  const socialFacebookAccountStatus = createFacebookPageStatus({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const facebookExchange = createFacebookPageExchange({
    env: options.env || process.env, fetchImpl: options.fetchImpl || fetch,
  });
  const instagramExchange = createInstagramFacebookExchange({
    env: options.env || process.env, fetchImpl: options.fetchImpl || fetch,
  });
  const xExchange = createSocialXOAuthExchange({ env: options.env || process.env, fetchImpl: options.fetchImpl || fetch });
  const xPublishExchange = createSocialXOAuthExchange({
    env: options.env || process.env, fetchImpl: options.fetchImpl || fetch,
    channel: 'X_PUBLISH',
  });
  const youtubeExchange = createSocialYouTubeOAuthExchange({ env: options.env || process.env, fetchImpl: options.fetchImpl || fetch });
  const socialYouTubeAccountStatus = createSocialYouTubeAccountStatus({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const socialXAccountStatus = createSocialXAccountStatus({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const socialXPublishAccountStatus = createXPublishAccountStatus({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const socialOwnerTokenRefresh = createSocialOwnerTokenRefresh({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const xArticleTest = createXArticleTest({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const xMilestonePost = createXMilestonePost({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const xUrlContext = createXUrlContext({
    env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch,
  });
  const socialPublishOAuthCallback = createSocialOAuthCallback({
    env: options.env || process.env, auth,
    fetchImpl: options.fetchImpl || fetch, publishOnly: true,
    store: options.socialPublishOAuthStore || null,
    exchangeCode: options.socialPublishOAuthCodeExchange || xPublishExchange,
  });
  const socialOAuthCallback = createSocialOAuthCallback({
    env: options.env || process.env,
    auth,
    fetchImpl: options.fetchImpl || fetch,
    store: options.socialOAuthStore || null,
    exchangeCode: options.socialOAuthCodeExchange
      || (trusted => trusted.channel === 'YOUTUBE' ? youtubeExchange(trusted)
          : trusted.channel === 'INSTAGRAM' ? instagramExchange(trusted)
           : trusted.channel === 'FACEBOOK' ? facebookExchange(trusted)
          : trusted.channel === 'X' ? xExchange(trusted)
          : Promise.reject(new Error('SOCIAL_OAUTH_CHANNEL_NOT_IMPLEMENTED'))),
  });
  const privateMarketCache = options.privateMarketCache || createPrivateMarketCache({
    env: options.env || process.env, getRedis: () => infrastructure.requireProviderState(),
  });
  const userProviderVault = createUserProviderVault({ ...options, auth, privateMarketCache });
  const userAnalysisBindings = createUserAnalysisBindings({ ...options, auth });
  const privateProviderQuery = createPrivateProviderQuery({ env: options.env || process.env, auth, vault: userProviderVault });
  const renderOwnerDashboard = createRenderOwnerDashboard({ env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch });
  const openAiStatus = createOpenAiStatus({ env: options.env || process.env, authorized: renderOwnerDashboard.authorized });
  const growthEngineReadback = createGrowthEngineReadback({ authorized: renderOwnerDashboard.authorized });
  const growthConversionReadback = createGrowthConversionReadback({ env: options.env || process.env, authorized: renderOwnerDashboard.authorized, readCandidates: options.growthConversionCandidateRead });
  const growthGscReadback = createGrowthGscReadback({ authorized: renderOwnerDashboard.authorized, env: options.env || process.env, fetchImpl: options.fetchImpl || fetch });
  const growthEvidenceApi = createGrowthEvidenceApi({ env: options.env || process.env, auth, authorized: renderOwnerDashboard.authorized });
  const historicalAnalyticsDemo = createHistoricalAnalyticsDemo({ env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch });
  const googleAnalyticsReadback = createGoogleAnalyticsReadback({ env: options.env || process.env, auth });
  const evidenceDashboardReadback = createEvidenceDashboardReadback({ env: options.env || process.env, ga4Readback: googleAnalyticsReadback, fetchImpl: options.fetchImpl || fetch });
  const tinyfishOwnerReadback = createTinyfishOwnerReadback({ env: options.env || process.env, auth, fetchImpl: options.fetchImpl || fetch });
  if (
    (options.env || process.env).MARKET_BROKER_PAUSED === 'false' &&
    ((options.env || process.env).PRIVATE_PROVIDER_BRIDGE_ENABLED === 'true' ||
      (options.env || process.env).PRIVATE_PROVIDER_BRIDGE_PROBE_ENABLED === 'true')
  ) {
    const probeRequestId = 'startup:' + String((options.env || process.env).RENDER_GIT_COMMIT || 'runtime').slice(0, 40);
    void privateProviderQuery.start()
      .then(() => privateProviderQuery.probe(probeRequestId))
      .then(result => writeAuditEvent({
        eventType: 'provider_bridge.readiness',
        result: result.status,
        sourceSha: (options.env || process.env).RENDER_GIT_COMMIT || null,
        latencyMs: result.latencyMs,
      }))
      .catch(error => writeAuditEvent({
        eventType: 'provider_bridge.readiness',
        result: 'NOT_PROVEN',
        sourceSha: (options.env || process.env).RENDER_GIT_COMMIT || null,
        error: String(error?.code || error?.message || 'BRIDGE_PROBE_FAILED').slice(0, 120),
      }));
  }
  const krakenOrderDryRun = createKrakenOrderDryRun({
    env: options.env || process.env,
    fetchImpl: options.fetchImpl || fetch,
    auth,
    vault: userProviderVault,
    audit: writeAuditEvent,
  });
  const uniswapTrading = createUniswapTrading({ env: options.env || process.env, fetchImpl: options.fetchImpl || fetch, auth });
  const telegram = createTelegram({ ...options, auth });
  const privacy = createPrivacy({ ...options, auth });
  // Public batch reads and expensive per-item reads must not starve each other.
  // These remain process-local abuse bounds, not user identity/rate entitlements.
  const marketCatalogLimit = createLimiter(240);
  const marketValuesLimit = createLimiter(240);
  const marketQuoteLimit = createLimiter(120);
  const marketEvidenceLimit = createLimiter(60);
  const runtimeEnv = options.env || process.env;
  const publicCaiAct = createPublicCaiActEndpoint(runtimeEnv);
  let privateWorkbench;
  if (runtimeEnv.CAI_ACT_PRIVATE_WORKBENCH_ENABLED === 'true') {
    try {
      privateWorkbench = createPrivateWorkbenchCatalog({ hosted: true });
    } catch { /* Fail closed without disabling existing OAuth diagnostics. */ }
  }
  const eventsEndpoint = createEventsEndpoint(runtimeEnv, {
    privateWorkbench,
    admitOAuth: createOAuthAdmissionFromEnvironment(runtimeEnv, { fetchImpl: options.fetchImpl || fetch }),
  });
  const apiRateGate = options.apiRateGate || createApiRateGate();
  const repositoryToolCatalog = createRepositoryToolCatalog({ fetchImpl: options.fetchImpl || fetch, env: runtimeEnv });
  const scorerProxy = createScorerProxy({ env: runtimeEnv, fetchImpl: options.fetchImpl || fetch, sourcePolicy: options.sourcePolicy });
  const vocabularyCheckout = createVocabularyCheckout({ env: runtimeEnv, fetchImpl: options.fetchImpl || fetch, auth });
  const privateBlueprintCloud = options.privateBlueprintCloud || createBlueprintDiskVault({ keyHex: runtimeEnv.BLUEPRINT_DISK_ENCRYPTION_KEY });
  const blueprintCommerce = createBlueprintCommerce({ env: runtimeEnv, fetchImpl: options.fetchImpl || fetch, auth, privateCloud: privateBlueprintCloud });
  const knowledgeVault = options.knowledgeVault || createPrivateKnowledgeVault({keyHex:runtimeEnv.BLUEPRINT_DISK_ENCRYPTION_KEY});
  const privateKnowledgeApi = createPrivateKnowledgeApi({auth,vault:knowledgeVault});
  const founderAccess = createFounderAccess({auth,env:runtimeEnv});
  const purchaseReceipt = createPurchaseReceipt({ env: runtimeEnv, fetchImpl: options.fetchImpl || fetch, auth });
  const subscriptionCheckout = createSubscriptionCheckout({ env: runtimeEnv, fetchImpl: options.fetchImpl || fetch, auth });
  const benchmarkStore = options.benchmarkStore ?? createBenchmarkStore({ env: runtimeEnv, fetchImpl: options.fetchImpl || fetch });
  const cadsMarketplace = createCadsMarketplace({
    env: runtimeEnv,
    fetchImpl: options.fetchImpl || fetch,
    audit: writeAuditEvent,
    auth,
  });
  cadsMarketplace.start();
  const benchmarkRuns = createBenchmarkRuns({ env: runtimeEnv, auth, store: benchmarkStore, marketplace: cadsMarketplace });
  const cadsCommerce = createCadsCommerce({ auth, env: runtimeEnv, marketplace: cadsMarketplace });
  const agentOperationsPilot = createAgentOperationsPilot({ auth, env: runtimeEnv });
  const profileProviderAvatar = createProfileProviderAvatar({auth,fetchImpl:options.fetchImpl||fetch});
  const buddyGeminiByok = createBuddyGeminiByok({auth,env:runtimeEnv,fetchImpl:options.fetchImpl||fetch});
  const companion = createCompanion({auth,env:runtimeEnv,send:options.fetchImpl||fetch});
  const server = http.createServer({ maxHeaderSize: 8192, requestTimeout: 10000, headersTimeout: 10000, keepAliveTimeout: 5000 }, async (req, res) => {
  let url;
  const requestContext = beginRequest(req);
  res.setHeader('x-request-id', requestContext.requestId);
  if ((req.url?.length || 0) > 2048) return json(res, 414, { error: 'uri_too_long' });
  try { url = new URL(req.url, 'http://localhost'); } catch { return json(res, 400, { error: 'bad_request' }); }
  res.once('finish', () => finishRequest(req, res, requestContext, url.pathname));
  if (!isSeoIndexable(normalizedPublicPath(url.pathname))) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  // Apply headers to API responses and OIDC redirects alike.
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  if (url.pathname.startsWith('/api/')) {
    const rate = apiRateGate(url.pathname, req.socket.remoteAddress || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return json(res, 429, { error: 'rate_limited' });
    }
  }
  if (eventsEndpoint.metadata(req, res)) return;
  if (url.pathname === '/api/cai-act/mcp') return eventsEndpoint.handle(req, res);
  if (url.pathname === publicMcpPath) return publicCaiAct(req, res);
  if (serveMtaSts(req, res, url)) return;
  if (serveWellKnown(req, res, url)) return;
  if (await learningInquiry.handle(req, res, url, json)) return;
  if (await learningSimulator.handle(req, res, url, json)) return;
  if (await auth.handle(req, res, url, json)) return;
  if (await profileAvatarUpload.handle(req, res, url, json)) return;
  if (await profileProviderAvatar.handle(req, res, url, json)) return;
  if (await oauthConsent.handle(req, res, url)) return;
  if (await socialXOAuthStart.handle(req, res, url, json)) return;
  if (await socialXPublishOAuthStart.handle(req, res, url, json)) return;
    if (await socialInstagramOAuthStart.handle(req, res, url, json)) return;
    if (await socialInstagramAccountStatus.handle(req, res, url, json)) return;
  if (await socialFacebookOAuthStart.handle(req, res, url, json)) return;
  if (await socialFacebookAccountStatus.handle(req, res, url, json)) return;
  if (await youtubePrivateUpload.handle(req, res, url, json)) return;
  if (await socialYouTubeOAuthStart.handle(req, res, url, json)) return;
  if (await socialYouTubeAccountStatus.handle(req, res, url, json)) return;
  if (await socialXAccountStatus.handle(req, res, url, json)) return;
  if (await socialXPublishAccountStatus.handle(req, res, url, json)) return;
  if (await socialOwnerTokenRefresh.handle(req, res, url, json)) return;
  if (await xArticleTest.handle(req, res, url, json)) return;
  if (await xMilestonePost.handle(req, res, url, json)) return;
  if (await xUrlContext.handle(req, res, url, json)) return;
  if (await socialPublishOAuthCallback.handle(req, res, url, json)) return;
  if (await socialOAuthCallback.handle(req, res, url, json)) return;
  if (await companion(req, res, url, json)) return;
  if (await buddyGeminiByok.handle(req, res, url, json)) return;
  if (await userProviderVault.handle(req, res, url, json)) return;
  if (await userAnalysisBindings.handle(req, res, url, json)) return;
  if (await privateProviderQuery.handle(req, res, url, json, requestContext.requestId)) return;
  if (await openAiStatus.handle(req, res, url, json)) return;
  if (await growthEngineReadback.handle(req, res, url, json)) return;
  if (await growthConversionReadback.handle(req, res, url, json)) return;
  if (await growthGscReadback.handle(req, res, url, json)) return;
  if (await growthEvidenceApi.handle(req, res, url, json)) return;
  if (await renderOwnerDashboard.handle(req, res, url, json)) return;
  if (await historicalAnalyticsDemo.handle(req, res, url, json)) return;
  if (await googleAnalyticsReadback.handle(req, res, url, json)) return;
  if (await evidenceDashboardReadback.handle(req, res, url, json)) return;
  if (await tinyfishOwnerReadback.handle(req, res, url, json)) return;
  if (await krakenOrderDryRun.handle(req, res, url, json, requestContext.requestId)) return;
  if (await uniswapTrading.handle(req, res, url, json)) return;
  if (await privacy(req, res, url, json)) return;
  if (await telegram(req, res, url, json)) return;
  if (await vocabularyCheckout.handle(req, res, url, json)) return;
  if (await blueprintCommerce.handle(req, res, url, json)) return;
  if (await privateKnowledgeApi.handle(req, res, url, json)) return;
  if (await founderAccess.handle(req, res, url, json)) return;
  if (await purchaseReceipt.handle(req, res, url, json)) return;
  if (await subscriptionCheckout.handle(req, res, url, json)) return;
  if (await benchmarkRuns.handle(req, res, url, json)) return;
  if (await cadsMarketplace.handle(req, res, url, json)) return;
  if (await cadsCommerce.handle(req, res, url, json)) return;
  if (await agentOperationsPilot.handle(req, res, url, json)) return;
  if (await scorerProxy.handle(req, res, url, json, requestContext.requestId)) return;
  const isChapterThreeAsset = url.pathname === DATA_ARCHITECTURE_EPISODE_3;
  if (req.method !== 'GET' && !(isChapterThreeAsset && req.method === 'HEAD')) {
    res.setHeader('Allow', isChapterThreeAsset ? 'GET, HEAD' : 'GET');
    return json(res, 405, { error: 'method_not_allowed' });
  }
  if (url.pathname === '/healthz') return json(res, 200, { ...health(), buildIdentity, renderGitBuildIdentity, runtimeIdentity });
  if (url.pathname === '/metrics') {
    if (!metricsAuthorized(req)) {
      writeAuditEvent({ eventType: 'observability.metrics.denied', requestId: requestContext.requestId, result: 'DENIED' });
      return json(res, 404, { error: 'not_found' });
    }
    res.writeHead(200, { ...headers, 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(renderPrometheusMetrics());
  }
  if (url.pathname === '/api/internal/cads') {
    if (!metricsAuthorized(req)) {
      writeAuditEvent({ eventType: 'observability.cads.denied', requestId: requestContext.requestId, result: 'DENIED' });
      return json(res, 404, { error: 'not_found' });
    }
    return json(res, 200, {
      schema: 'CAPITAL_AI_CADS_SNAPSHOT@1',
      sourceSha: process.env.RENDER_GIT_COMMIT || null,
      infrastructure: infrastructure.status(),
      operations: cadsSnapshot(),
    });
  }
  if (url.pathname === '/api/profile/skill-routing') {
    return skillRoutingCatalog(req, res, json);
  }
  if (url.pathname === '/api/internal/repository-tools' || url.pathname === '/api/internal/repository-tool-updates') {
    const ownerAllowed = await auth.authorizeIamRole(req, res, 'owner');
    if (!ownerAllowed) {
      writeAuditEvent({ eventType: 'catalog.owner_access.denied', requestId: requestContext.requestId, result: 'DENIED' });
      return json(res, 404, { error: 'not_found' });
    }
    try {
      return json(res, 200, await (url.pathname.endsWith('-updates')
        ? repositoryToolCatalog.updates() : repositoryToolCatalog.snapshot()));
    } catch {
      return json(res, 503, { error: 'repository_catalog_unavailable' });
    }
  }
  if (url.pathname === '/api/internal/provider-bridge') {
    const ownerAllowed = await auth.authorizeIamRole(req, res, 'owner');
    if (!ownerAllowed) {
      writeAuditEvent({ eventType: 'provider_bridge.owner_readiness.denied', requestId: requestContext.requestId, result: 'DENIED' });
      return json(res, 404, { error: 'not_found' });
    }
    let status = privateProviderQuery.status();
    if (status.probeEnabled && status.readiness.status !== 'PROVEN') {
      try {
        await privateProviderQuery.probe('owner:' + requestContext.requestId);
      } catch {
        // Status remains fail-closed and carries the sanitized probe error.
      }
      status = privateProviderQuery.status();
    }
    return json(res, 200, {
      schema: 'CAPITAL_AI_PROVIDER_BRIDGE_READINESS@1',
      sourceSha: process.env.RENDER_GIT_COMMIT || null,
      ...status,
    });
  }
  if (url.pathname === '/api/internal/observability') {
    const ownerAllowed = await auth.authorizeIamRole(req, res, 'owner');
    if (!ownerAllowed) {
      writeAuditEvent({ eventType: 'observability.owner_snapshot.denied', requestId: requestContext.requestId, result: 'DENIED' });
      return json(res, 404, { error: 'not_found' });
    }
    return json(res, 200, {
      ...operationalSnapshot(),
      sourceSha: process.env.RENDER_GIT_COMMIT || null,
      infrastructure: infrastructure.status(),
      cads: cadsSnapshot(),
    });
  }
  if (url.pathname === '/api/market/assets') {
    if (!marketCatalogLimit()) {
      res.setHeader('Retry-After', '60');
      return json(res, 429, { error: 'rate_limited' });
    }
    return json(res, 200, assetCatalog());
  }
  if (url.pathname === '/api/market/quote') {
    if (!marketQuoteLimit()) { res.setHeader('Retry-After', '60'); return json(res, 429, { error: 'rate_limited' }); }
    if (inflight >= 8) { res.setHeader('Retry-After', '5'); return json(res, 429, { error: 'busy' }); }
    inflight++;
    try { const [status, body] = await quote(url.searchParams.get('symbol') || ''); return json(res, status, body); }
    catch { return json(res, 503, { error: 'market_data_unavailable' }); }
    finally { inflight--; }
  }
  if (url.pathname === '/api/market/values') {
    if (!marketValuesLimit()) {
      res.setHeader('Retry-After', '60');
      return json(res, 429, { error: 'rate_limited' });
    }
    const [status, body] = await assetValues();
    if (status === 503) res.setHeader('Retry-After', '300');
    return json(res, status, body);
  }
  if (url.pathname === '/api/market/status') return json(res, 200, health());
  if (url.pathname === '/api/chat-buddy/keys') {
    if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' });
    return json(res, 200, inspectChatBuddyKeys(runtimeEnv));
  }
  if (url.pathname === '/api/chat-buddy/learn') {
    if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' });
    try { return json(res, 200, await learnStatus(process.cwd(), url.searchParams.get('q') || '')); }
    catch { return json(res, 503, { error: 'learn_unavailable' }); }
  }
  if (url.pathname === '/api/billing/catalog') return json(res, 200, BILLING_CATALOG);
  if (url.pathname === '/api/market/evidence') {
    if (!marketEvidenceLimit()) {
      res.setHeader('Retry-After', '60');
      return json(res, 429, { error: 'rate_limited' });
    }
    if (inflight >= 8) return json(res, 429, { error: 'busy' });
    inflight++;
    try { const record = await infrastructure.replay(url.searchParams.get('id') || '');
      return json(res, 200, { evidenceId: url.searchParams.get('id'), fact: record.fact, hashVerified: true }); }
    catch { return json(res, 503, { error: 'evidence_unavailable' }); }
    finally { inflight--; }
  }
  if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not_found' });

  const publicPath = normalizedPublicPath(url.pathname);
  const pathLocale = localeFromLandingPath(publicPath);
  const seoCanonicalPath = pathLocale ? localizedLandingPath(pathLocale) : publicPath;
  const documentRedirect = Object.entries(DOCUMENT_ROUTES).find(([, legacy]) => legacy === publicPath);
  if (documentRedirect) { res.writeHead(301, { Location: documentRedirect[0] + url.search }); res.end(); return; }
  const hubTarget = canonicalHubTarget(url.pathname + url.search);
  if (hubTarget !== url.pathname + url.search) {
    res.writeHead(301,{...headers,Location:hubTarget,'Cache-Control':'no-store'});return res.end();
  }
  if (['/profile/workspace','/profil/workspace','/mein-workspace'].includes(publicPath)) {
    res.writeHead(301,{...headers,Location:'/profile','Cache-Control':'no-store'});return res.end();
  }
  if (['/downloads/capital-ai-byok-presentation.html','/documentation/byok.html'].includes(publicPath)) {
    res.writeHead(301,{...headers,Location:'/dokumentation/byok','Cache-Control':'no-store'});return res.end();
  }
  if (publicPath === '/profile/render-dashboard' && !await renderOwnerDashboard.authorized(req, res)) {
    res.writeHead(404, { ...headers, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  if (OWNER_ONLY_UI_PATHS.has(publicPath) || publicPath.startsWith('/control-center/')) {
    const ownerAllowed = await auth.authorizeIamRole(req, res, 'owner');
    if (!ownerAllowed) {
      res.writeHead(404, { ...headers, 'Cache-Control': 'no-store' });
      res.end();
      return;
    }
  }
  if (isSeoIndexable(publicPath) && url.pathname !== seoCanonicalPath) {
    res.writeHead(301, { ...headers, Location: seoCanonicalPath + url.search, 'Cache-Control': 'no-store' });
    return res.end();
  }
  const markdownPath = publicPath === '/' && prefersPublicMarkdown(req.headers.accept) ? '/index.md' : publicPath;
  const discovery = agentDiscoveryDocument(markdownPath);
  if (discovery) {
    res.writeHead(200, {
      ...headers,
      'Content-Type': discovery.contentType,
      'Cache-Control': 'public, max-age=3600',
      'X-Robots-Tag': 'noindex, nofollow',
      ...(discovery.canonical ? { Link: `<${discovery.canonical}>; rel="canonical"` } : {}),
      Vary: 'Accept',
    });
    return res.end(discovery.body);
  }
  if (publicPath === '/robots.txt') {
    res.writeHead(200, { ...headers, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    return res.end('User-agent: *\nAllow: /\nDisallow: /docs/growth/research/\nDisallow: /generated/\nDisallow: /evidence/\nSitemap: https://capital-ai.online/sitemap.xml\n');
  }
  if (publicPath === '/sitemap-index.xml') {
    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      '<sitemap><loc>https://capital-ai.online/sitemap-main.xml</loc></sitemap></sitemapindex>';
    res.writeHead(200, { ...headers, 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    return res.end(xml);
  }
  if (publicPath === '/sitemap.xml' || publicPath === '/sitemap-main.xml') {
    const paths = [...new Set([...seoIndexableStaticPaths(), ...publicVocabularyEntries.filter(entry => isSeoIndexable(entry.path)).map(entry => entry.path)])];
    const xml = '<?xml version="1.0" encoding="UTF-8"?>' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' +
      paths.map(route => {
        const lastmod = seoContentForPath(route)?.sitemapLastmod;
        const alternates = landingAlternatesForPath(route).map(([language, url]) =>
          `<xhtml:link rel="alternate" hreflang="${language}" href="${url}" />`).join('');
        return `<url><loc>https://capital-ai.online${escapeXml(route)}</loc>${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ''}${alternates}</url>`;
      }).join('') +
      '</urlset>';
    res.writeHead(200, { ...headers, 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
    return res.end(xml);
  }
  // Preserve the existing malformed-URL HTTP contract before artifact admission.
  try { decodeURIComponent(url.pathname); } catch { return json(res, 400, { error: 'bad_request' }); }
  if (isBlockedPublicArtifactPath(publicPath)) {
    res.writeHead(404, { ...headers, 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  if (publicPath.startsWith('/blog/') && !blogArticleForPath(publicPath)) {
    res.writeHead(404, { ...headers, 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
    return res.end('Beitrag nicht gefunden');
  }
  if (publicPath.startsWith('/vocabulary/')) {
    const vocabularyEntry = vocabularyMetadataByPath.get(publicPath);
    if (!vocabularyEntry) {
      res.writeHead(404, { ...headers, 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
      return res.end();
    }
  }

  // Serve canonical legal pages as standalone HTML, independently of React hydration.
  const staticLegalRoute = new Set(['/datenschutz', '/agb', '/impressum']);
  const staticLegalPath = staticLegalRoute.has(publicPath) ? `/${publicPath.slice(1)}/index.html` : (DOCUMENT_ROUTES[publicPath] ?? url.pathname);
  let asset;
  try { asset = path.resolve(root, '.' + decodeURIComponent(staticLegalPath)); } catch { return json(res, 400, { error: 'bad_request' }); }
  if (!asset.startsWith(root + path.sep) && asset !== root) return json(res, 400, { error: 'bad_path' });
  if (path.relative(root, asset).split(path.sep).some(part => part.startsWith('.'))) return json(res, 404, { error: 'not_found' });
  try {
    // Missing legal documents must return 404 rather than silently expose the SPA bootstrap.
    const file = pathLocale ? path.join(root, 'index.html') : staticLegalRoute.has(publicPath) ? asset : await stat(asset).then(s => s.isFile() ? asset : path.join(root, 'index.html')).catch(() =>
      path.extname(asset) || url.pathname.startsWith('/api/') ? asset : path.join(root, 'index.html'));
    const resolved = await realpath(file);
    if (!resolved.startsWith(root + path.sep)) return json(res, 404, { error: 'not_found' });
    const assetStats = await stat(resolved);
    if (assetStats.size > 20 * 1024 * 1024) return json(res, 404, { error: 'not_found' });
    if (isChapterThreeAsset &&
        resolved === asset && assetStats.isFile() && assetStats.size > 0) {
      const size = assetStats.size;
      const videoHeaders = {
        ...headers,
        'Content-Type': 'video/mp4',
        'Cache-Control': 'public, max-age=3600',
        'Accept-Ranges': 'bytes',
      };
      // Ranges apply to GET only. If-Range without a matching validator falls back to the full file.
      const requestedRange = req.method === 'GET' && !req.headers['if-range'] ? req.headers.range : undefined;
      let start = 0;
      let end = size - 1;
      if (requestedRange !== undefined) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(requestedRange);
        if (match && (match[1] || match[2])) {
          start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
          end = match[1] && match[2] ? Math.min(end, Number(match[2])) : end;
        }
        if (!match || (!match[1] && !match[2]) || start > end) {
          res.writeHead(416, { ...videoHeaders, 'Content-Range': `bytes */${size}` });
          return res.end();
        }
      }
      res.writeHead(requestedRange === undefined ? 200 : 206, {
        ...videoHeaders,
        'Content-Length': end - start + 1,
        ...(requestedRange !== undefined ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {}),
      });
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(resolved, { start, end });
      res.once('close', () => stream.destroy());
      stream.once('error', () => res.destroy());
      stream.pipe(res);
      return;
    }
    let body = await readFile(resolved);
    // Lift noindex only after an exact, existing, non-HTML image was read.
    // Missing images, SPA fallbacks and all other artifacts stay fail-closed.
    if (isSeoPublicImage(url.pathname) && resolved === asset &&
        ['.png', '.ico', '.jpg'].includes(path.extname(file))) {
      res.removeHeader('X-Robots-Tag');
    }
    let documentLocale = null;
    // Reuse the outer canonical publicPath; redeclaring here would cause a TDZ in static route resolution.
    if (path.extname(file) === '.html') {
      body = Buffer.from(injectVocabularySeo(body.toString('utf8'), publicPath));
    }
    // License titles are visible to crawlers before client hydration.
    const licensePath = publicPath;
    if (path.extname(file) === '.html' && Object.hasOwn(licenseMetadata, licensePath)) {
      const meta = licenseMetadata[licensePath];
      body = Buffer.from(body.toString('utf8')
        .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(meta.title)}</title>`)
        .replace(/(<meta name="description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(meta.description)}$2`)
        .replace(/(<meta property="og:title" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(meta.title)}$2`)
        .replace(/(<meta property="og:description" content=")[^"]*("\s*\/?>)/, `$1${escapeHtml(meta.description)}$2`)
        .replace(/(<link rel="canonical" href=")[^"]*("\s*\/?>)/, `$1https://capital-ai.online${licensePath}$2`));
    }
    if (path.extname(file) === '.html') {
      if (Object.hasOwn(DOCUMENT_ROUTES, publicPath)) {
        const navigation = '<nav aria-label="Hauptnavigation" style="display:flex;flex-wrap:wrap;gap:1rem;padding:1rem"><a href="/">Capital-AI</a><a href="/dokumentation">Dokumentation</a><a href="/dokumentation/blogs">Blogs</a><a href="/legal">Legal</a></nav>';
        const footer = '<footer style="padding:2rem;text-align:center"><a href="/impressum/">Impressum</a> · <a href="/agb/">AGB</a> · <a href="/datenschutz/">Datenschutz</a> · <a href="/pricing">Preiskatalog</a><p><a href="/?cookie-preferences=1">Cookie-Einstellungen ändern oder Einwilligung widerrufen</a></p></footer>';
        body = Buffer.from(body.toString('utf8').replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, '').replace(/(<body[^>]*>)/i, '$1' + navigation).replace('</body>', footer + '</body>'));
      }
      body = Buffer.from(injectSeoMetadata(body.toString('utf8'), seoCanonicalPath));
      body = Buffer.from(applySeoIndexingPolicy(body.toString('utf8'), publicPath));
      body = Buffer.from(injectPublicSeoSnapshot(body.toString('utf8'), publicPath));
      body = Buffer.from(injectPricingFallback(body.toString('utf8'), publicPath));
      body = Buffer.from(injectBlueprintPreview(body.toString('utf8'), publicPath));
      if (pathLocale) {
        if (!body.includes('<div id="root"></div>')) {
          res.writeHead(404, { 'X-Robots-Tag': 'noindex, nofollow' });
          return res.end();
        }
        body = Buffer.from(localizedLandingHtml(body.toString('utf8'), pathLocale));
      }
      body = Buffer.from(injectLandingAlternates(body.toString('utf8'), publicPath));
      const { locale, source } = (staticLegalRoute.has(publicPath) || publicPath === '/blog' || Boolean(blogArticleForPath(publicPath)) || ((publicPath === '/login' || publicPath === '/kontakt') && !/(?:^|;\s*)capital_ai_locale=/.test(req.headers.cookie || '')))
        ? {locale:'de',source:'document'} // Legal documents are German only; login/contact default to German unless a locale was chosen manually.
        : pathLocale
          ? {locale:pathLocale,source:'path'}
          : resolveLocale({
        cookieHeader: req.headers.cookie,
        countryHeader: req.headers['cf-ipcountry'],
        acceptLanguage: req.headers['accept-language'],
      });
      body = Buffer.from(body.toString('utf8').replace(/<html lang="[^"]*"/, `<html lang="${locale}" data-locale-source="${source}"`));
      documentLocale = locale;
    }
    const documentHeaders = path.extname(file) === '.html'
      ? { ...headers, 'Content-Security-Policy': contentSecurityPolicyForHtml(body.toString('utf8')), 'Content-Security-Policy-Report-Only': strictContentSecurityPolicyForHtml(body.toString('utf8')) }
      : headers;
    // Allow existing HTML emails to embed this one public, static branding PNG.
    const mailLogoHeaders = url.pathname === '/branding/asset-pack/avatars/capital-ai-avatar-120x120.png' &&
      resolved === asset && body.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      ? { 'Cross-Origin-Resource-Policy': 'cross-origin' }
      : {};
    res.writeHead(200, { ...documentHeaders, ...mailLogoHeaders, ...(documentLocale ? { 'Content-Language': documentLocale, 'Vary': 'Accept, CF-IPCountry, Accept-Language, Cookie' } : {}), 'Cache-Control': path.extname(file) === '.html' ? 'no-store' : 'public, max-age=3600', 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404, headers); res.end(); }
});
  server.once('close', eventsEndpoint.close);
  server.maxConnections = 256;
  server.once('close', () => { cadsMarketplace.close(); void privateProviderQuery.close(); });
  bindKpiRuntime(server, { auth, ga4Readback: googleAnalyticsReadback, env: runtimeEnv, fetchImpl: options.fetchImpl || fetch, authority: options.kpiRuntimeAuthority });
  return server;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createApp();
  const stopProfileAvatarClamav = startProfileAvatarClamav();
  await infrastructure.start();
  let unsubscribePubsubProbe = null;
  try { unsubscribePubsubProbe = await infrastructure.subscribeQuotes(() => {}); } catch { /* health remains fail-closed */ }
  const stop = startStreams();
  const reconnect = process.env.MARKET_BROKER_PAUSED === 'false' || infrastructure.cacheOnlyEnabled()
    ? setInterval(() => { if (infrastructure.shouldRetry()) void infrastructure.start(); }, 15000) : null;
  reconnect?.unref();
  server.listen(Number(process.env.PORT || 10000), '0.0.0.0');
  const shutdown = () => {
    if (reconnect) clearInterval(reconnect); stopProfileAvatarClamav(); stop(); server.close(() => { void Promise.resolve(unsubscribePubsubProbe?.()).finally(() => infrastructure.close()).finally(() => process.exit(0)); });
    setTimeout(() => { server.closeAllConnections(); process.exit(1); }, 10000).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}
