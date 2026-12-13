import { hubRouteForPath, DOCUMENT_ROUTES } from './hub-routes.mjs';
import { blogArticleForPath } from './blog-articles.mjs';
import { publicLearningVideoSchemas } from './seo-video.mjs';
import { seoContentForPath } from './seo-content-manifest.mjs';
import {
  VOCABULARY_PUBLIC_COUNT,
  vocabularyMetadataByPath,
} from './vocabulary-metadata.mjs';

const OG_LOCALES = Object.freeze({ de: 'de_DE', en: 'en_US', it: 'it_IT', fr: 'fr_FR', pt: 'pt_PT', es: 'es_ES' });

export const SEO_SITE_ORIGIN = 'https://capital-ai.online';
export const SEO_SOCIAL_IMAGE = `${SEO_SITE_ORIGIN}/branding/asset-pack/social/open-graph-1200x630.jpg`;

function websiteSchema() {
  return {
    '@type': 'WebSite',
    '@id': `${SEO_SITE_ORIGIN}/#website`,
    url: `${SEO_SITE_ORIGIN}/`,
    name: 'Capital-AI',
    inLanguage: 'de',
    publisher: { '@id': `${SEO_SITE_ORIGIN}/#project` },
  };
}

function projectSchema() {
  return {
    '@type': ['Organization', 'Project'],
    '@id': `${SEO_SITE_ORIGIN}/#project`,
    name: 'Capital-AI',
    description: 'Finanzwissen im Learning Hub lernen, Blueprints für Datenkonzepte erkunden und Screener-Scoring verstehen: mit nachvollziehbaren Methoden und Demo-Beispielen.',
    url: `${SEO_SITE_ORIGIN}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${SEO_SITE_ORIGIN}/branding/asset-pack/avatars/capital-ai-avatar-512x512.png`,
      width: 512,
      height: 512,
    },
  };
}

function primarySchema(entry) {
  const common = {
    '@id': `${entry.canonical}#primary`,
    url: entry.canonical,
    name: entry.title,
    description: entry.description,
    inLanguage: entry.language,
  };

  if (entry.structuredDataType === 'BlogPosting') {
    const article = blogArticleForPath(entry.path);
    return { ...common, '@type': 'BlogPosting', headline: article.title, datePublished: article.date, dateModified: article.date, author: { '@type': 'Organization', name: 'CAPITAL AI' }, isPartOf: { '@id': `${SEO_SITE_ORIGIN}/#website` } };
  }

  if (entry.structuredDataType === 'WebApplication') {
    return {
      ...common,
      '@type': 'WebApplication',
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Web',
      image: SEO_SOCIAL_IMAGE,
      isPartOf: { '@id': `${SEO_SITE_ORIGIN}/#website` },
    };
  }

  if (entry.structuredDataType === 'CollectionPage') {
    return { ...common, '@type': 'CollectionPage', isPartOf: { '@id': `${SEO_SITE_ORIGIN}/#website` }, hasPart: { '@type': 'WebPage', '@id': `${entry.canonical}#learning-methodology`, name: 'Sechs kostenlose Lernschritte zur Marktanalyse' } };
  }

  if (entry.structuredDataType === 'DefinedTermSet') {
    return {
      ...common,
      '@type': 'DefinedTermSet',
      numberOfItems: VOCABULARY_PUBLIC_COUNT,
      isPartOf: { '@id': `${SEO_SITE_ORIGIN}/#website` },
    };
  }

  if (entry.structuredDataType === 'DefinedTerm') {
    const term = vocabularyMetadataByPath.get(entry.path);
    return {
      ...common,
      '@type': 'DefinedTerm',
      alternateName: term?.thesaurus || [],
      termCode: term?.id || entry.slug,
      inDefinedTermSet: `${SEO_SITE_ORIGIN}/vocabulary`,
      isPartOf: { '@id': `${SEO_SITE_ORIGIN}/#website` },
    };
  }

  return {
    ...common,
    '@type': 'WebPage',
    dateModified: entry.updatedAt,
    isPartOf: { '@id': `${SEO_SITE_ORIGIN}/#website` },
    about: { '@id': `${SEO_SITE_ORIGIN}/#project` },
  };
}

export function seoJsonLdForPath(pathname) {
  if (Object.hasOwn(ROUTE_METADATA, pathname.replace(/\/+$/, '') || '/')) return null;
  const documentRoute = DOCUMENT_ROUTES[pathname.replace(/\/+$/, '')];
  const hubRoute = hubRouteForPath(pathname) ?? (documentRoute ? {title: ({'/dokumentation/pipeline-architekturen':'Pipeline-Architekturen','/dokumentation/preiskatalog':'Preiskatalog','/dokumentation/domains':'Domains','/dokumentation/oss-market':'OSS Market Architektur'})[pathname],path:pathname} : null);
  if (hubRoute) return Object.freeze({title:`${hubRoute.title} | CAPITAL-AI`,description:`${hubRoute.title} im CAPITAL-AI Hub.`,canonical:SEO_SITE_ORIGIN+hubRoute.path,robots:'noindex, follow',language:'de',ogType:'website',ogSiteName:'Capital-AI',ogLocale:'de_DE',ogImage:SEO_SOCIAL_IMAGE,ogImageAlt:'Capital-AI',twitterCard:'summary_large_image',twitterSite:'@CapitalAIOnline',jsonLd:{'@context':'https://schema.org','@type':'WebPage',url:SEO_SITE_ORIGIN+hubRoute.path,name:hubRoute.title}});
  const entry = seoContentForPath(pathname);
  if (!entry) return null;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      websiteSchema(),
      projectSchema(),
      primarySchema(entry),
      ...(entry.path === '/learning' ? publicLearningVideoSchemas() : []),
    ],
  };
}

// Title/description for important public routes that are deliberately NOINDEX
// (see seo-indexing-policy.mjs). They still need their own title/description
// instead of the homepage defaults; robots stays noindex and no JSON-LD
// promotion is added for them.
const ROUTE_METADATA = Object.freeze({
  '/marketscreener': { title: 'Analyse-Demo: Daten prüfen und Bewertungen nachvollziehen | Capital-AI', description: 'Synthetische Analyse-Demo: Datenqualität prüfen, Faktoren vergleichen und verstehen, wie nachvollziehbare Bewertungen entstehen. Keine Live-Kurse, keine Handelssignale.' },
  '/marketscreener/scorer': { title: 'Scoring-Methodik: gewichteter Score Schritt für Schritt | Capital-AI', description: 'Methodik-Demo mit Faktoren, Gewichten und Beiträgen: So entsteht ein erklärbarer Score. Synthetisches Beispiel, kein Ranking und kein Handelssignal.' },
  '/studio/blueprints': { title: 'Digitale Blueprints: Daten- und Analysemethoden | Capital-AI', description: 'Blueprints dokumentieren Daten- und Analysemethoden verständlich. Verkauf noch nicht freigeschaltet; Vormerkung über Kontakt möglich.' },
  '/blueprints': { title: 'Blueprints: Architekturkonzepte für Screener-Komponenten | Capital-AI', description: 'Versionierte Blueprint-Dokumente zu Screener-Komponenten und Datenkonzepten. Kein ausführbarer Produktionscode, keine Marktdatenrechte.' },
  '/pricing': { title: 'Tarife und Leistungen | Capital-AI', description: 'Tarifinformationen und Learning-Zugang: Starter, Pro und Enterprise mit Preisen, Verfügbarkeit und Checkout-Voraussetzungen prüfen.' },
  '/login': { title: 'Anmelden | Capital-AI', description: 'Bei Capital-AI anmelden mit Passkey, Google oder E-Mail und Passwort, optional mit TOTP-Authenticator über eine geschützte Sitzung.' },
  '/kontakt': { title: 'Kontakt | Capital-AI', description: 'Kontakt zu Capital-AI: Fragen zu Learning Hub, Blueprints, Tarifen und Datenschutz stellen.' },
});

export function seoMetadataForPath(pathname) {
  const routeMeta = ROUTE_METADATA[pathname.replace(/\/+$/, '') || '/'];
  if (routeMeta) {
    return Object.freeze({
      title: routeMeta.title,
      description: routeMeta.description,
      canonical: SEO_SITE_ORIGIN + (pathname.replace(/\/+$/, '') || '/'),
      robots: 'noindex, follow',
      language: 'de',
      ogType: 'website',
      ogSiteName: 'Capital-AI',
      ogLocale: 'de_DE',
      ogImage: SEO_SOCIAL_IMAGE,
      ogImageAlt: 'Capital-AI.online — Globus in Blau und Gold',
      twitterCard: 'summary_large_image',
      twitterSite: '@CapitalAIOnline',
      jsonLd: null,
    });
  }

  const documentRoute = DOCUMENT_ROUTES[pathname.replace(/\/+$/, '')];
  const hubRoute = hubRouteForPath(pathname) ?? (documentRoute ? {title: ({'/dokumentation/pipeline-architekturen':'Pipeline-Architekturen','/dokumentation/preiskatalog':'Preiskatalog','/dokumentation/domains':'Domains','/dokumentation/oss-market':'OSS Market Architektur'})[pathname],path:pathname} : null);
  if (hubRoute) return Object.freeze({title:`${hubRoute.title} | CAPITAL-AI`,description:`${hubRoute.title} im CAPITAL-AI Hub.`,canonical:SEO_SITE_ORIGIN+hubRoute.path,robots:'noindex, follow',language:'de',ogType:'website',ogSiteName:'Capital-AI',ogLocale:'de_DE',ogImage:SEO_SOCIAL_IMAGE,ogImageAlt:'Capital-AI',twitterCard:'summary_large_image',twitterSite:'@CapitalAIOnline',jsonLd:{'@context':'https://schema.org','@type':'WebPage',url:SEO_SITE_ORIGIN+hubRoute.path,name:hubRoute.title}});
  const entry = seoContentForPath(pathname);
  if (!entry) return null;

  return Object.freeze({
    title: entry.title,
    description: entry.description,
    canonical: entry.canonical,
    robots: entry.robots,
    language: entry.language,
    ogType: ['research', 'article'].includes(entry.contentType) ? 'article' : 'website',
    ogSiteName: 'Capital-AI',
    ogLocale: OG_LOCALES[entry.language],
    ogImage: SEO_SOCIAL_IMAGE,
    ogImageAlt: entry.language === 'de' ? 'Capital-AI.online — Globus in Blau und Gold' : 'Capital-AI',
    twitterCard: 'summary_large_image',
    twitterSite: '@CapitalAIOnline',
    jsonLd: seoJsonLdForPath(pathname),
  });
}
