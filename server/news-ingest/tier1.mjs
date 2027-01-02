// Tier-1 free news ingestion for CAPITAL-AI News Hub. 0 EUR, no copied teasers.
// Sources: GDELT DOC 2.0, arXiv, Crossref, ECB, SEC EDGAR, Wikimedia DE,
// Currents only when CURRENTS_API_KEY is set (disabled otherwise).
// GIE scoring 0-100, publish threshold 60, review 40-59, drop <40.
import { dedupeKey, normalizeUrl } from '../news-hub-sync.mjs';

export const USER_AGENT = 'CAPITAL-AI-NewsHub/1.0 (https://capital-ai.online; contact via website)';
export const PUBLISH_THRESHOLD = 60;
export const BLOCKLIST = ['garantiert', 'renditeversprechen', 'kursziel', 'pump', 'signalgruppe', '100x', 'risikofrei'];

const KEYWORDS = {
  Agenten: ['agent', 'agentic', 'autonomous', 'workflow automation', 'ki-agent'],
  Modelle: ['model', 'llm', 'gpt', 'gemini', 'claude', 'open weights', 'benchmark'],
  'Tools & Produkte': ['tool', 'platform', 'api', 'product launch', 'startup', 'app'],
  'Markt & Geld': ['fintech', 'bank', 'payment', 'ecb', 'interest rate', 'inflation', 'sec filing', 'börse'],
  Regulierung: ['regulation', 'ai act', 'compliance', 'datenschutz', 'policy', 'gesetz'],
};

export function classify(title = '') {
  const t = title.toLowerCase();
  let best = 'Tools & Produkte', bestHits = 0;
  for (const [cat, words] of Object.entries(KEYWORDS)) {
    const hits = words.filter(w => t.includes(w)).length;
    if (hits > bestHits) { best = cat; bestHits = hits; }
  }
  return best;
}

export function scoreItem(item, now = new Date()) {
  const t = `${item.title} ${item.source}`.toLowerCase();
  if (BLOCKLIST.some(b => t.includes(b))) return { score: 0, reasons: ['blocklist'] };
  let score = 0; const reasons = [];
  const cat = item.category || classify(item.title);
  if (cat === 'Agenten' || cat === 'Modelle') { score += 25; reasons.push('ki-relevanz'); }
  else if (cat === 'Tools & Produkte') { score += 20; reasons.push('produkt-relevanz'); }
  if (cat === 'Markt & Geld' || cat === 'Regulierung') { score += 15; reasons.push('fintech-regulierung'); }
  score += 15; reasons.push('tier1-quelle');
  if (item.publishedAt) {
    const ageDays = (now - new Date(item.publishedAt)) / 86400000;
    if (ageDays >= 0 && ageDays <= 7) { score += 10; reasons.push('aktuell'); }
    else if (ageDays <= 30) { score += 5; reasons.push('rezenter'); }
  }
  if (/\.de\b|deutschland|bundesbank|ecb|europa/i.test(t)) { score += 10; reasons.push('de-relevanz'); }
  if (item.chance && item.chance.length >= 20) { score += 15; reasons.push('produkt-chance'); }
  return { score: Math.min(100, score), reasons };
}

export function sanitizeDate(value, fetchedAt = new Date().toISOString()) {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const d = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d) || d.toISOString().slice(0, 10) !== value.slice(0, 10)) return null;
  // Honest dates only: reject implausible/future dates (e.g. Crossref year 2121).
  if (d.getUTCFullYear() < 1990 || d - new Date(fetchedAt) > 7 * 86400000) return null;
  return value.slice(0, 10);
}

export function normalize(raw, fetchedAt = new Date().toISOString()) {
  if (!raw?.title || !raw?.url) return null;
  let url; try { url = normalizeUrl(raw.url); if (!url.startsWith('https://')) return null; } catch { return null; }
  const publishedAt = sanitizeDate(raw.publishedAt, fetchedAt);
  const category = raw.category || classify(raw.title);
  const item = {
    id: dedupeKey(url),
    title: String(raw.title).trim().slice(0, 300),
    url,
    source: String(raw.source || new URL(url).hostname),
    category,
    // Own template only, never copied teaser text.
    summary: `Meldung der Quelle ${String(raw.source || new URL(url).hostname)} zum Thema ${category}. Einordnung und Produkt-Chance durch CAPITAL-AI, Details beim Quellenlink.`,
    chance: 'Prüfpunkt: Problem, Zielgruppe und kleinster 0-EUR-Test vor jeder Produktentscheidung klären.',
    publishedAt,
    fetchedAt,
  };
  const { score, reasons } = scoreItem(item, new Date(fetchedAt));
  return { ...item, score, scoreReasons: reasons, status: score >= PUBLISH_THRESHOLD ? 'published' : score >= 40 ? 'review' : 'drop' };
}

export function dedupe(items) {
  const seen = new Map();
  for (const i of items.filter(Boolean)) if (!seen.has(i.id)) seen.set(i.id, i);
  return [...seen.values()];
}

async function fetchJson(url, fetchImpl, headers = {}, { timeoutMs = 10000, retries = 0 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${new URL(url).hostname}`);
      return await res.json();
    } catch (e) { lastError = e; }
  }
  throw lastError;
}
async function fetchText(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${new URL(url).hostname}`);
  return res.text();
}

// --- Source adapters: parse functions are pure for fixture tests ---
export function parseGdelt(json) {
  return (json?.articles ?? []).map(a => ({ title: a.title, url: a.url, source: a.domain || 'GDELT', publishedAt: a.seendate ? `${a.seendate.slice(0,4)}-${a.seendate.slice(4,6)}-${a.seendate.slice(6,8)}` : null }));
}
export function parseArxiv(xml) {
  const entries = [...String(xml).matchAll(/<entry>([\s\S]*?)<\/entry>/g)];
  return entries.map(([, e]) => ({
    title: (e.match(/<title>([\s\S]*?)<\/title>/)?.[1] || '').replace(/\s+/g, ' ').trim(),
    url: (e.match(/<id>(https?:[^<]+)<\/id>/)?.[1] || '').replace('http://', 'https://'),
    source: 'arXiv', category: 'Modelle',
    publishedAt: e.match(/<published>(\d{4}-\d{2}-\d{2})/)?.[1] ?? null,
  }));
}
const CROSSREF_RELEVANCE = /artificial intelligence|machine learning|large language model|\bllm\b|generative ai|\bai\b|ai agent|agentic|fintech|financial technology|digital banking|payment|künstliche intelligenz|ki-agent/i;
export function isCrossrefRelevant(work) {
  const text = [work?.title?.[0], ...(work?.subject ?? []), work?.['container-title']?.[0]].filter(Boolean).join(' ');
  return CROSSREF_RELEVANCE.test(text);
}
export function parseCrossref(json) {
  return (json?.message?.items ?? []).filter(isCrossrefRelevant).map(w => {
    const parts = w.published?.['date-parts']?.[0];
    const publishedAt = parts?.length >= 3 ? parts.slice(0, 3).map((n, i) => i === 0 ? n : String(n).padStart(2, '0')).join('-') : null;
    return { title: w.title?.[0], url: w.URL, source: 'Crossref', category: 'Modelle', publishedAt };
  });
}
export function parseEcb(json) {
  // SDMX-JSON: one synthetic macro item per series, no invented values in title.
  const series = json?.dataSets?.[0]?.series ?? {};
  return Object.keys(series).map(() => ({
    title: 'EZB-Referenzkurs aktualisiert: Euro und US-Dollar',
    url: 'https://www.ecb.europa.eu/stats/html/index.en.html', source: 'Europäische Zentralbank',
    category: 'Markt & Geld', publishedAt: null,
  }));
}
export function parseSec(json) {
  const recent = json?.filings?.recent ?? {};
  return (recent.form ?? []).slice(0, 10).map((form, i) => ({
    title: `SEC-Filing ${form}: ${json.name || 'Unternehmen'}`,
    url: `https://www.sec.gov/Archives/edgar/data/${String(json.cik).replace(/^0+/, '')}/${String(recent.accessionNumber?.[i] || '').replace(/-/g, '')}/${recent.primaryDocument?.[i] || ''}`,
    source: 'SEC EDGAR', category: 'Markt & Geld',
    publishedAt: recent.filingDate?.[i] ?? null,
  })).filter(x => x.url.endsWith('.htm') || x.url.includes('/Archives/'));
}
export function parseWikimedia(json) {
  return (json?.pages ?? []).map(p => ({
    title: p.title, url: `https://de.wikipedia.org/wiki/${encodeURIComponent(String(p.title).replace(/ /g, '_'))}`,
    source: 'Wikipedia (DE)', category: 'Tools & Produkte', publishedAt: null,
  }));
}
export function parseCurrents(json) {
  // Attribution + link required, no permanent copies, no AI summaries from Currents text.
  return (json?.news ?? []).map(n => ({ title: n.title, url: n.url, source: n.author || 'Currents API', publishedAt: n.published?.slice(0, 10) ?? null }));
}

export const SOURCES = [
  { name: 'gdelt', enabled: () => true, run: async f => parseGdelt(await fetchJson('https://api.gdeltproject.org/api/v2/doc/doc?query=(KI%20OR%20Fintech%20OR%20%22artificial%20intelligence%22)&mode=artlist&maxrecords=25&format=json&sort=datedesc', f, {}, { timeoutMs: 4000, retries: 1 })) },
  { name: 'arxiv', enabled: () => true, run: async f => parseArxiv(await fetchText('https://export.arxiv.org/api/query?search_query=cat:cs.AI&sortBy=submittedDate&sortOrder=descending&max_results=10', f)) },
  { name: 'crossref', enabled: () => true, run: async f => parseCrossref(await fetchJson('https://api.crossref.org/works?query=artificial+intelligence+finance&rows=10&sort=published&order=desc&mailto=news@capital-ai.online', f)) },
  { name: 'ecb', enabled: () => true, run: async f => parseEcb(await fetchJson('https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?format=jsondata&lastNObservations=1', f)) },
  { name: 'sec', enabled: () => true, run: async f => parseSec(await fetchJson('https://data.sec.gov/submissions/CIK0000320193.json', f)) },
  { name: 'wikimedia', enabled: () => true, run: async f => parseWikimedia(await fetchJson('https://api.wikimedia.org/core/v1/wikipedia/de/search/page?q=k%C3%BCnstliche%20Intelligenz&limit=5', f)) },
  { name: 'currents', enabled: env => Boolean(env?.CURRENTS_API_KEY), run: async (f, env) => parseCurrents(await fetchJson('https://api.currentsapi.services/v1/latest-news?language=de', f, { Authorization: env.CURRENTS_API_KEY })) },
];

export async function ingestTier1({ fetchImpl = fetch, env = process.env, fetchedAt = new Date().toISOString() } = {}) {
  const results = [], errors = [];
  for (const s of SOURCES) {
    if (!s.enabled(env)) { errors.push({ source: s.name, skipped: 'disabled-no-key' }); continue; }
    try { results.push(...(await s.run(fetchImpl, env)).map(r => normalize(r, fetchedAt))); }
    catch (e) { errors.push({ source: s.name, error: String(e.message || e) }); }
  }
  const items = dedupe(results);
  return { items: items.filter(i => i.status !== 'drop'), dropped: items.filter(i => i.status === 'drop').length, errors, fetchedAt };
}
