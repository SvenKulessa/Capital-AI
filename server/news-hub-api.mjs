import { createHash } from 'node:crypto';
import { CATEGORIES, checkIngestSecret, toRow, validateItem } from './news-hub-sync.mjs';

// News Hub API: public reads, poll vote, secret-gated Space/Tier-1 sync.
// Graceful degradation: without Supabase env or before the migration is
// applied, reads return an honest empty state and writes return 503.
// Nothing here publishes on its own; sync only stores what the caller sent.
function dbConfig(env) {
  try {
    const url = new URL(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '');
    const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (url.protocol !== 'https:' || url.href !== url.origin + '/' || !key) return null;
    return { origin: url.origin, key };
  } catch { return null; }
}
function dbHeaders(key, extra = {}) {
  const headers = { Accept: 'application/json', 'Content-Type': 'application/json', apikey: key, ...extra };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  return headers;
}
async function db(fetchImpl, config, path, init = {}) {
  const response = await fetchImpl(new URL(path, config.origin), {
    ...init,
    headers: dbHeaders(config.key, init.headers),
    redirect: 'error',
    signal: AbortSignal.timeout(7000),
  });
  let payload = null;
  if (response.status !== 204) { try { payload = await response.json(); } catch { payload = null; } }
  return { ok: response.ok, status: response.status, payload };
}
async function readJsonBody(req, maxBytes = 256 * 1024) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}
export function voterHash(ip, userAgent, salt) {
  return createHash('sha256').update(`${ip}|${userAgent}|${salt}`).digest('hex');
}

export function createNewsHubApi({ env = process.env, fetchImpl = fetch } = {}) {
  const config = dbConfig(env);
  const voteHits = new Map(); // ip -> timestamps, process-local abuse bound
  function voteAllowed(ip, now = Date.now()) {
    const hits = (voteHits.get(ip) || []).filter(t => now - t < 60_000);
    if (hits.length >= 10) { voteHits.set(ip, hits); return false; }
    hits.push(now); voteHits.set(ip, hits); return true;
  }
  async function activePoll() {
    const poll = await db(fetchImpl, config, '/rest/v1/news_hub_polls?select=id,question,options&active=eq.true&limit=1');
    if (!poll.ok || !Array.isArray(poll.payload) || !poll.payload[0]) return null;
    const votes = await db(fetchImpl, config,
      `/rest/v1/news_hub_poll_votes?select=option_id&poll_id=eq.${encodeURIComponent(poll.payload[0].id)}`);
    const counts = {};
    if (votes.ok && Array.isArray(votes.payload)) {
      for (const v of votes.payload) counts[v.option_id] = (counts[v.option_id] || 0) + 1;
    }
    return { ...poll.payload[0], counts };
  }
  return {
    async handle(req, res, url, json) {
      const path = url.pathname;
      const isNews = path === '/api/news';
      const isPoll = path === '/api/polls/active';
      const voteMatch = path.match(/^\/api\/polls\/([^/]+)\/vote$/);
      const isSync = path === '/api/internal/news-sync';
      if (!isNews && !isPoll && !voteMatch && !isSync) return false;

      if (isNews) {
        if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); json(res, 405, { error: 'method_not_allowed' }); return true; }
        if (!config) { json(res, 200, { items: [], status: 'not_configured' }); return true; }
        const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20));
        const category = url.searchParams.get('category');
        let query = `/rest/v1/news_hub_items?select=id,title,external_url,source,category,summary_de,opportunity_de,published_at,fetched_at&status=eq.published&order=fetched_at.desc&limit=${limit}`;
        if (category && CATEGORIES.includes(category)) query += `&category=eq.${encodeURIComponent(category)}`;
        const result = await db(fetchImpl, config, query).catch(() => null);
        if (!result?.ok || !Array.isArray(result.payload)) { json(res, 200, { items: [], status: 'unavailable' }); return true; }
        res.setHeader('Cache-Control', 'public, max-age=300');
        json(res, 200, { items: result.payload, status: 'ok' });
        return true;
      }
      if (isPoll) {
        if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); json(res, 405, { error: 'method_not_allowed' }); return true; }
        if (!config) { json(res, 200, { poll: null, status: 'not_configured' }); return true; }
        const poll = await activePoll().catch(() => null);
        res.setHeader('Cache-Control', 'public, max-age=30');
        json(res, 200, { poll, status: poll ? 'ok' : 'empty' });
        return true;
      }
      if (voteMatch) {
        if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); json(res, 405, { error: 'method_not_allowed' }); return true; }
        const ip = req.socket?.remoteAddress || 'unknown';
        if (!voteAllowed(ip)) { res.setHeader('Retry-After', '60'); json(res, 429, { error: 'rate_limited' }); return true; }
        if (!config) { json(res, 503, { error: 'poll_unavailable' }); return true; }
        const body = await readJsonBody(req, 4096);
        const pollId = decodeURIComponent(voteMatch[1]);
        const poll = await activePoll().catch(() => null);
        if (!poll || poll.id !== pollId) { json(res, 404, { error: 'poll_not_found' }); return true; }
        const optionIds = (Array.isArray(poll.options) ? poll.options : []).map(o => o.id ?? o);
        if (!body || !optionIds.includes(body.optionId)) { json(res, 400, { error: 'invalid_option' }); return true; }
        const hash = voterHash(ip, req.headers['user-agent'] || '', env.NEWS_SYNC_SECRET || 'capital-ai-news-hub');
        const insert = await db(fetchImpl, config, '/rest/v1/news_hub_poll_votes', {
          method: 'POST',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ poll_id: pollId, option_id: body.optionId, voter_hash: hash }),
        }).catch(() => null);
        if (insert?.status === 409) { json(res, 409, { error: 'already_voted' }); return true; }
        if (!insert?.ok) { json(res, 503, { error: 'poll_unavailable' }); return true; }
        json(res, 201, { ok: true, poll: await activePoll().catch(() => null) });
        return true;
      }
      // POST /api/internal/news-sync, secret header only
      if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); json(res, 405, { error: 'method_not_allowed' }); return true; }
      if (!checkIngestSecret(req.headers['x-news-sync-secret'], env.NEWS_SYNC_SECRET)) {
        json(res, 401, { error: 'unauthorized' }); return true;
      }
      if (!config) { json(res, 503, { error: 'news_store_unavailable' }); return true; }
      const body = await readJsonBody(req);
      if (!body || !Array.isArray(body.items)) { json(res, 400, { error: 'items_required' }); return true; }
      const rows = []; const rejected = [];
      for (const item of body.items.slice(0, 100)) {
        const problem = validateItem(item);
        if (problem) rejected.push({ title: String(item?.title || '').slice(0, 80), problem });
        else rows.push(toRow(item));
      }
      let stored = 0;
      if (rows.length) {
        const upsert = await db(fetchImpl, config, '/rest/v1/news_hub_items?on_conflict=dedupe_key', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify(rows),
        }).catch(() => null);
        if (!upsert?.ok) { json(res, 503, { error: 'news_store_unavailable' }); return true; }
        stored = rows.length;
      }
      if (body.poll?.id && body.poll?.question && Array.isArray(body.poll?.options)) {
        await db(fetchImpl, config, '/rest/v1/news_hub_polls?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({ id: String(body.poll.id), question: String(body.poll.question), options: body.poll.options, active: true }),
        }).catch(() => null);
      }
      json(res, 200, { ok: true, stored, rejected });
      return true;
    },
  };
}
