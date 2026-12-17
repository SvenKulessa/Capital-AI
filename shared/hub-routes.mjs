import { ANALYSIS_DOCUMENTATION } from './analysis-documentation.mjs';

/** Canonical clean subpage URLs shared by browser navigation and HTTP redirects. */
const definitions = {
 '/learning': {glossar:['glossar','Glossar'],flashcards:['karteikasten','Vocabulary - System'],guides:['methodik','Analyse-Methodik'],patterns:['chart-lernatlas','Chart-Lernatlas'],videos:['videos','Lernvideos'],quiz:['quiz','Tagesquiz'],quizzes:['quizzes','Quizzes & Portfolio-Risiko'],kontakt:['kontakt','Kontakt'],simulator:['simulator','Portfolio-Simulator']},
 '/social': {overview:['uebersicht','Übersicht'],studio:['studio','Content Studio'],news:['news','News HUB'],licenses:['lizenzen','Lizenzen']},
 '/studio': {architecture:['architektur','Pipeline-Architektur'],content:['content','Content Studio'],blueprints:['blueprints','Blueprints'],builder:['builder','Pipeline Builder'],advisor:['berater','Produktberater'],providers:['provider','Data & Providers'],analytics:['analyse','Analytics & Scoring'],benchmark:['benchmark','Benchmark Lab'],console:['konfigurator','Konfigurator'],kontakt:['kontakt','Kontakt']},
 '/marketscreener': {overview:['uebersicht','Übersicht'],components:['analysekomponenten','50 Analysekomponenten'],sentiment:['sentiment','Sentiment'],kontakt:['kontakt','Kontakt']},
 '/dokumentation': {blogs:['blogs','Blogs'],byok:['byok','BYOK Dokumentation – PENDING']},
};
export const HUB_ROUTES = Object.freeze(Object.entries(definitions).flatMap(([hub,tabs])=>Object.entries(tabs).map(([tab,[slug,title]])=>Object.freeze({hub,tab,path:`${hub}/${slug}`,title}))));
export function hubRouteForPath(pathname){const clean=pathname.toLowerCase().replace(/\/+$/,'');return HUB_ROUTES.find(route=>route.path===clean)??null;}
export function canonicalHubTarget(target){const url=new URL(target,'https://capital-ai.online');const tab=url.searchParams.get('tab');const clean=url.pathname.toLowerCase().replace(/\/+$/,'');
if (url.hash==='#learning-offer' && (clean==='/learning/glossar' || (clean==='/learning' && tab==='glossar'))) { url.pathname='/learning'; url.searchParams.delete('tab'); return url.pathname+url.search+url.hash; }
if ((clean==='/learning' && tab==='news') || clean==='/learning/lernimpulse' || (clean==='/marketscreener' && tab==='newsArchive') || clean==='/marketscreener/news-archiv') { const archive=clean.startsWith('/marketscreener'); url.pathname='/social/news'; url.searchParams.delete('tab'); return url.pathname+url.search+(url.hash || (archive?'#analytics-news-archive':'#public-learning-articles')); }
if ((clean==='/marketscreener' && ['scorer','terminal','binance'].includes(tab)) || ['/marketscreener/scorer','/marketscreener/terminal','/marketscreener/krypto','/marketscreener/binance'].includes(clean)) { url.pathname='/marketscreener/uebersicht'; url.searchParams.delete('tab'); return url.pathname+url.search+url.hash; }
if ((clean==='/marketscreener' && tab==='whales') || clean==='/marketscreener/whale-radar') { url.pathname='/marketscreener/uebersicht'; url.searchParams.delete('tab'); return url.pathname+url.search+url.hash; }
if (['/architecture-hub','/financial-intelligence'].includes(clean)) return ANALYSIS_DOCUMENTATION;
if (clean==='/studio' && tab==='intelligence') return '/studio';
if (clean==='/learning' && tab==='intelligence-catalogs') return '/learning';
const route=HUB_ROUTES.find(route=>route.hub===url.pathname.replace(/\/+$/,'')&&route.tab===tab);if(!route)return target;url.pathname=route.path;url.searchParams.delete('tab');return url.pathname+url.search+url.hash;}

export const DOCUMENT_ROUTES = Object.freeze({"/dokumentation/pipeline-architekturen": "/documentation/pipeline-architectures.html", "/dokumentation/preiskatalog": "/documentation/pricing-models.html", "/dokumentation/domains": "/documentation/domains.html", "/dokumentation/oss-market": "/downloads/market-screener-hub-open-source.html"});
