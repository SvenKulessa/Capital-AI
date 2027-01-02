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
    if (String(url).includes('news_hub_items') && init.method === 'POST') return reply(201, JSON.parse(init.body));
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
  assert.ok(upsert); assert.equal(JSON.parse(upsert.init.body)[0].status, 'draft'); assert.equal(upsert.init.headers.Prefer, 'resolution=ignore-duplicates,return=representation'); assert.ok(!JSON.parse(upsert.init.body)[0].external_url.includes('utm_'));
  res = fakeRes();
  await api.handle(req('POST', { items: [] }, { 'x-news-sync-secret': 'wrong' }),
    res, new URL('http://x/api/internal/news-sync'), json);
  assert.equal(res.status, 401);
}
console.log('news-hub-api tests PASS');

// The sync secret authorizes intake only, not public release or overwrites.
{
  const { default: test } = await import('node:test');
  const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'test-key', NEWS_SYNC_SECRET: 'test-only-key' };
  const make = ({ pollFailure = false, missingReceipt = false } = {}) => {
    const calls = [], persisted = new Map();
    const api = createNewsHubApi({ env, fetchImpl: async (url, init) => {
      calls.push({url:String(url),init});
      if (String(url).includes('news_hub_items') && init.method === 'POST') {
        const inserted = [];
        for (const row of JSON.parse(init.body)) {
          if (persisted.has(row.dedupe_key)) {
            if (init.headers.Prefer.includes('merge-duplicates')) persisted.set(row.dedupe_key,row);
          } else { persisted.set(row.dedupe_key,row); inserted.push(row); }
        }
        return {ok:true,status:201,json:async()=>missingReceipt?null:inserted};
      }
      return {ok:!pollFailure,status:pollFailure?500:201,json:async()=>null};
    }});
    const sync = async body => {
      const res = fakeRes();
      await api.handle(req('POST',body,{'x-news-sync-secret':env.NEWS_SYNC_SECRET}),res,new URL('http://x/api/internal/news-sync'),json);
      return res;
    };
    return {api,calls,persisted,sync};
  };
  test('review, missing and candidate status never publish; dropped and invalid status rejected', async () => {
    const m=make();
    const statuses=[undefined,'review','published','draft','drop','unknown',null];
    const res=await m.sync({items:statuses.map((status,i)=>({...item,url:'https://example.org/'+i,status}))});
    assert.equal(res.status,200); assert.equal(res.body.stored,4); assert.equal(res.body.rejected.length,3);
    assert.ok([...m.persisted.values()].every(row=>row.status==='draft'));
  });
  test('repeat import cannot replace previously approved content', async () => {
    const m=make(); await m.sync({items:[item]});
    const prior=[...m.persisted.values()][0]; prior.status='published';
    const result=await m.sync({items:[{...item,title:'Changed title',status:'review'}]});
    assert.equal(result.body.stored,0);
    assert.equal([...m.persisted.values()][0].status,'published');
    assert.equal([...m.persisted.values()][0].title,item.title);
  });
  test('poll sync creates inactive draft and cannot overwrite active poll', async () => {
    const m=make(); const result=await m.sync({items:[],poll:{id:'p',question:'Test?',options:['A','B'],active:true}});
    assert.equal(result.status,200);
    const call=m.calls[0]; assert.equal(JSON.parse(call.init.body).active,false);
    assert.equal(call.init.headers.Prefer,'resolution=ignore-duplicates,return=minimal');
  });
  test('poll write failure is not reported as full success', async () => {
    const m=make({pollFailure:true}); const res=await m.sync({items:[item],poll:{id:'p',question:'Test?',options:['A','B']}});
    assert.equal(res.status,503); assert.equal(res.body.error,'poll_store_unavailable'); assert.equal(res.body.stored,1);
  });
  test('missing insert receipt fails closed',async()=>{
    const m=make({missingReceipt:true}); const res=await m.sync({items:[item]});
    assert.equal(res.status,503); assert.equal(res.body.error,'news_store_unconfirmed');
  });
  test('missing vote secret blocks vote before DB call', async () => {
    let calls=0;
    const api=createNewsHubApi({env:{...env,NEWS_SYNC_SECRET:undefined},fetchImpl:async()=>{calls++;throw Error('unexpected');}});
    const res=fakeRes(); await api.handle(req('POST',{optionId:'A'}),res,new URL('http://x/api/polls/p/vote'),json);
    assert.equal(res.status,503); assert.equal(calls,0);
  });
  test('vote identity is keyed and tuple-encoded',()=>{
    assert.notEqual(voterHash('a|b','c','test'),voterHash('a','b|c','test'));
    assert.notEqual(voterHash('ip','agent','key1'),voterHash('ip','agent','key2'));
  });
  test('migration defaults to draft and inactive, and public policy only admits published items', async () => {
    const { readFileSync }=await import('node:fs');
    const sql=readFileSync(new URL('../supabase/migrations/20270102040000_news_hub_sync.sql',import.meta.url),'utf8');
    assert.match(sql,/status text not null default 'draft'/);
    assert.match(sql,/active boolean not null default false/);
    assert.match(sql,/news_hub_items_public_read[^;]+status='published'/);
  });
}
