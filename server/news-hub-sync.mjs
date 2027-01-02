import { createHash, timingSafeEqual } from 'node:crypto';
export const CATEGORIES = ['Agenten','Modelle','Tools & Produkte','Markt & Geld','Regulierung'];
export function normalizeUrl(u){ const x=new URL(u); x.hash=''; for(const k of [...x.searchParams.keys()]) if(k.startsWith('utm_')) x.searchParams.delete(k); return x.toString(); }
export function dedupeKey(u){ return createHash('sha256').update(normalizeUrl(u)).digest('hex'); }
export function validateItem(i){
  if(!i || typeof i.title!=='string' || !i.title.trim() || i.title.length>300) return 'title';
  if(i.status==='drop' || i.status==='hidden') return 'not_ingestible';
  if(i.status!==undefined && !['draft','review','published'].includes(i.status)) return 'status';
  if(typeof i.fetchedAt!=='string' || !Number.isFinite(Date.parse(i.fetchedAt))) return 'fetchedAt';
  try{ const u=new URL(i.url); if(u.protocol!=='https:' || u.username || u.password) return 'url'; }catch{ return 'url'; }
  if(!CATEGORIES.includes(i.category)) return 'category';
  if(typeof i.summary!=='string' || i.summary.length<20 || i.summary.length>600) return 'summary';
  if(typeof i.chance!=='string' || i.chance.length<20 || i.chance.length>400) return 'chance';
  if(i.publishedAt!==null && !/^\d{4}-\d{2}-\d{2}$/.test(i.publishedAt??'')) return 'publishedAt';
  return null;
}
// Import credentials and score/status are not permission to publish.
export function toRow(i){ return { dedupe_key:dedupeKey(i.url), external_url:normalizeUrl(i.url), title:i.title.trim(), source:String(i.source||new URL(i.url).hostname), category:i.category, summary_de:i.summary.trim(), opportunity_de:i.chance.trim(), published_at:i.publishedAt, fetched_at:i.fetchedAt, status:'draft' }; }
export function checkIngestSecret(header, secret){
  if(typeof header!=='string' || typeof secret!=='string' || !header || !secret) return false;
  const a=Buffer.from(header), b=Buffer.from(secret);
  return a.length===b.length && timingSafeEqual(a,b);
}
// API contract (wire into existing server router):
// GET  /api/news?category=&limit=20        public, cache 300s
// GET  /api/polls/active                   public, cache 30s, real counts only
// POST /api/polls/:id/vote {optionId}      rate-limit 10/min/IP, voter_hash=sha256(ip+ua+salt)
// POST /api/internal/news-sync {items[],poll}  header x-news-sync-secret, upsert on dedupe_key
