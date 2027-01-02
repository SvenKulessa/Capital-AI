import assert from 'node:assert';
import { parseGdelt, parseArxiv, parseCrossref, parseEcb, parseSec, parseWikimedia, parseCurrents, normalize, dedupe, scoreItem, sanitizeDate, ingestTier1, SOURCES } from './tier1.mjs';

const at = '2027-01-02T08:24:00Z';
const gdelt = parseGdelt({ articles: [{ title: 'KI-Agenten im Fintech-Workflow', url: 'https://example.de/a?utm_source=x', domain: 'example.de', seendate: '20270102T080000Z' }] });
assert.equal(gdelt[0].publishedAt, '2027-01-02');
const item = normalize(gdelt[0], at);
assert.equal(item.category, 'Agenten');
assert.ok(item.score >= 60, `score ${item.score}`);
assert.equal(item.status, 'published');
assert.ok(!item.summary.includes('Workflow'), 'no copied teaser words beyond template check');
assert.equal(dedupe([item, normalize({ ...gdelt[0], url: 'https://example.de/a' }, at)]).length, 1);

assert.equal(parseArxiv('<entry><id>http://arxiv.org/abs/2601.00001</id><title>Agent\n Models</title><published>2027-01-01T00:00:00Z</published></entry>')[0].url, 'https://arxiv.org/abs/2601.00001');
assert.equal(parseCrossref({ message: { items: [{ title: ['AI Finance'], URL: 'https://doi.org/10.1/x', published: { 'date-parts': [[2027, 1, 2]] } }] } })[0].publishedAt, '2027-01-02');
assert.equal(parseEcb({ dataSets: [{ series: { '0:0': {} } }] })[0].source, 'Europäische Zentralbank');
assert.equal(new URL(parseSec({ cik: '0000320193', name: 'Apple Inc.', filings: { recent: { form: ['10-K'], accessionNumber: ['0000320193-27-000001'], primaryDocument: ['a.htm'], filingDate: ['2027-01-02'] } } })[0].url).hostname, 'www.sec.gov');
assert.ok(parseWikimedia({ pages: [{ title: 'Künstliche Intelligenz' }] })[0].url.startsWith('https://de.wikipedia.org/wiki/'));
assert.equal(parseCurrents({ news: [{ title: 'T', url: 'https://example.com/n', published: '2027-01-02 08:00:00' }] })[0].publishedAt, '2027-01-02');

assert.equal(scoreItem({ title: 'Garantiert 100x Rendite', source: 'x' }).score, 0);
assert.equal(normalize({ title: 'Ohne Datum Tool', url: 'https://example.com/t', source: 'example.com' }, at).publishedAt, null);
assert.equal(SOURCES.find(s => s.name === 'currents').enabled({}), false);
assert.equal(SOURCES.find(s => s.name === 'currents').enabled({ CURRENTS_API_KEY: 'x' }), true);

// ingest with fixture fetch, no live network
const fixtureFor = url => {
  const host = new URL(url).hostname;
  switch (host) {
    case 'api.gdeltproject.org': return { articles: [{ title: 'KI-Agenten Produkt', url: 'https://example.de/g', domain: 'example.de', seendate: '20270102T080000Z' }] };
    case 'api.crossref.org': return { message: { items: [] } };
    case 'data-api.ecb.europa.eu': return { dataSets: [{ series: {} }] };
    case 'data.sec.gov': return { filings: { recent: { form: [] } } };
    default: return { pages: [] };
  }
};
assert.deepEqual(fixtureFor('https://data.sec.gov.evil.example/'), { pages: [] });
assert.deepEqual(fixtureFor('https://evil.example/?next=https://data.sec.gov/'), { pages: [] });
assert.deepEqual(fixtureFor('https://data.sec.gov@evil.example/'), { pages: [] });
assert.deepEqual(fixtureFor('https://data.sec.gov/submissions/x'), { filings: { recent: { form: [] } } });
const fakeFetch = async url => ({
  ok: true,
  json: async () => fixtureFor(url),
  text: async () => '<feed></feed>',
});
const run = await ingestTier1({ fetchImpl: fakeFetch, env: {}, fetchedAt: at });
assert.equal(run.items.length, 1);
assert.ok(run.errors.some(e => e.source === 'currents' && e.skipped === 'disabled-no-key'));

// Fix-PR: Crossref relevance + date sanity
const cr = parseCrossref({ message: { items: [
  { title: ['Medieval Poetry Studies'], URL: 'https://doi.org/10.1/poetry', published: { 'date-parts': [[2121, 2, 1]] } },
  { title: ['AI Agents in Fintech Payments'], URL: 'https://doi.org/10.1/ai', published: { 'date-parts': [[2121, 2, 1]] } },
  { title: ['Machine Learning for Digital Banking'], URL: 'https://doi.org/10.1/ml', published: { 'date-parts': [[2027, 1, 1]] } },
] } });
assert.equal(cr.length, 2, 'irrelevant Crossref work rejected');
assert.equal(normalize(cr[0], at).publishedAt, null, 'year 2121 rejected as honest null');
assert.equal(normalize(cr[1], at).publishedAt, '2027-01-01');
assert.equal(sanitizeDate('2027-01-20', at), null, 'future >7d rejected');
assert.equal(sanitizeDate('2027-02-30', at), null, 'invalid calendar date rejected');

// Fix-PR: ECB official SDMX URL + GDELT timeout/retry, graceful skip
const seen = [];
let gdeltCalls = 0;
const flakyFetch = async url => {
  seen.push(url);
  if (new URL(url).hostname === 'api.gdeltproject.org') { gdeltCalls++; throw new Error('timeout'); }
  return { ok: true, json: async () => fixtureFor(url), text: async () => '<feed></feed>' };
};
const run2 = await ingestTier1({ fetchImpl: flakyFetch, env: {}, fetchedAt: at });
assert.equal(gdeltCalls, 2, 'GDELT retried exactly once');
assert.ok(run2.errors.some(e => e.source === 'gdelt'), 'GDELT failure recorded, ingest continues');
assert.ok(seen.some(u => u === 'https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?format=jsondata&lastNObservations=1'), 'ECB EXR SDMX URL');
console.log('tier1 ingest tests PASS');
