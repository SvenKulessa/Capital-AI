import assert from 'node:assert/strict';
import { createNewsHubApi, voterHash } from './news-hub-api.mjs';

function fakeRes() {
  return { headers: {}, setHeader(k, v) { this.headers[k] = v; } };
}
function json(res, status, body) { res.status = status; res.body = body; }
function req(method, body, headers = {}) {
  return {
    method, headers, socket: { remoteAddress: '203.0.113.7' },
    async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)); },
  };
}
const item = {
  title: 'Agenten-Update', url: 'https://example.org/news?utm_source=x', source: 'Example',
  category: 'Agenten', summary: 'Eigene deutsche Zusammenfassung mit genug Länge.',
  chance: 'Produkt-Chance: geprüfter Agenten-Workflow für Teams.',
  publishedAt: null, fetchedAt: '2027-01-02T07:24:00Z',
};

// No env: honest empty reads, 503 writes, 401 sync without secret.
{
  const api = createNewsHubApi({ env: {}, fetchImpl: async () => { throw new Error('no net'); } });
  let res = fakeRes();
  assert.equal(await api.handle(req('GET'), res, new URL('http://x/api/news'), json), true);
  assert.deepEqual(res.body, { items: [], status: 'not_configured' });
  res = fakeRes();
  await api.handle(req('POST', { items: [item] }), res, new URL('http://x/api/internal/news-sync'), json);
  assert.equal(res.status, 401);
  res = fakeRes();
  assert.equal(await api.handle(req('GET'), res, new URL('http://x/api/other'), json), false);
}

// With env + mock Supabase: news, poll, vote, sync, dedupe upsert path.
{
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const reply = (status, payload) => ({ ok: status < 300, status, json: async () => payload });
    if (String(url).includes('news_hub_items') && init.method === 'POST') return reply(201, null);
    if (String(url).includes('news_hub_items')) return reply(200, [{ id: 1, title: item.title }]);
    if (String(url).includes('news_hub_polls') && init.method === 'POST') return reply(201, null);
    if (String(url).includes('news_hub_polls')) return reply(200, [{ id: 'trend-2027', question: 'Was dominiert?', options: [{ id: 'agenten', label: 'Agenten' }] }]);
    if (String(url).includes('news_hub_poll_votes') && init.method === 'POST') return reply(201, null);
    if (String(url).includes('news_hub_poll_votes')) return reply(200, [{ option_id: 'agenten' }]);
    return reply(404, null);
  };
  const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test', NEWS_SYNC_SECRET: 's3cret' };
  const api = createNewsHubApi({ env, fetchImpl });
  let res = fakeRes();
  await api.handle(req('GET'), res, new URL('http://x/api/news?limit=3&category=Agenten'), json);
  assert.equal(res.body.status, 'ok'); assert.equal(res.body.items.length, 1);
  res = fakeRes();
  await api.handle(req('GET'), res, new URL('http://x/api/polls/active'), json);
  assert.equal(res.body.poll.counts.agenten, 1);
  res = fakeRes();
  await api.handle(req('POST', { optionId: 'agenten' }, { 'user-agent': 'test' }), res, new URL('http://x/api/polls/trend-2027/vote'), json);
  assert.equal(res.status, 201);
  const voteCall = calls.find(c => c.url.includes('news_hub_poll_votes') && c.init.method === 'POST');
  assert.equal(JSON.parse(voteCall.init.body).voter_hash, voterHash('203.0.113.7', 'test', 's3cret'));
  res = fakeRes();
  await api.handle(req('POST', { items: [item, { title: 'kaputt' }] }, { 'x-news-sync-secret': 's3cret' }),
    res, new URL('http://x/api/internal/news-sync'), json);
  assert.equal(res.body.stored, 1); assert.equal(res.body.rejected.length, 1);
  const upsert = calls.find(c => c.url.includes('on_conflict=dedupe_key'));
  assert.ok(upsert); assert.ok(!JSON.parse(upsert.init.body)[0].external_url.includes('utm_'));
  res = fakeRes();
  await api.handle(req('POST', { items: [] }, { 'x-news-sync-secret': 'wrong' }),
    res, new URL('http://x/api/internal/news-sync'), json);
  assert.equal(res.status, 401);
}
console.log('news-hub-api tests PASS');
