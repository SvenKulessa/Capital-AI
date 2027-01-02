# News Hub Tier-1 Sync + Ingestion (DRAFT)

Branch: `capital-ai-growth/news-hub-tier1-20270102` · PR: `[CAPITAL-AI-GROWTH] News Hub Tier-1 Ingestion + Space-Sync`
Gates: kein Merge/Deployment/DB-Apply/Secret ohne Sven. Docker Security Gate ohne Ausnahme. 0 EUR.

## Quellen Tier 1 (0 EUR, kommerziell grundsätzlich einsetzbar)
`server/news-ingest/tier1.mjs`: GDELT DOC 2.0, arXiv, Crossref, ECB, SEC EDGAR, Wikimedia DE.
Currents API nur mit `CURRENTS_API_KEY` (Attribution+Link, keine permanenten Kopien, keine AI-Summaries aus Currents-Text), ohne Key deaktiviert.
Keine kopierten Teaser: eigene Template-Zusammenfassung + Produkt-Chance-Platzhalter, Quellenlink Pflicht, Datum ehrlich oder null.
GIE-Scoring 0–100, Schwelle 60 publizieren, 40–59 Review, darunter Drop, Blocklist Rendite-/Pump-Sprache.
Dedupe: sha256(normalisierte URL ohne utm_*). Tests: `node server/news-ingest/tier1.test.mjs` (Fixtures, kein Live-Netz), `node server/news-hub-sync.test.mjs`.

## Space-Sync
Muse Space `news-hub-ki-trends-produkt-chancen`, 18 Items, Poll 1 Stimme.
Öffentliche Space-API NOT_PROVEN -> Sync-Runner Muse Scheduled Task 08:24: gethub -> `POST /api/internal/news-sync` mit Secret-Header -> Upsert dedupe_key.
Poll-Votes Website getrennt zählen, Space-Stimmen nicht ungekennzeichnet mischen.
Labels: 18+ · KI · Keine Live-Daten · Keine Anlageberatung.

## Router-Verdrahtung: NICHT verdrahtet in diesem PR (ehrlich)
`server/index.mjs` ist der große bestehende Router; Eingriff ohne Vollsicht wäre riskant.
Exaktes Snippet für den Folge-Schritt nach Review:

```js
import { ingestTier1 } from './news-ingest/tier1.mjs';
import { checkIngestSecret, toRow, validateItem } from './news-hub-sync.mjs';
// in request handler, before static fallback:
if (url.pathname === '/api/news' && req.method === 'GET') { /* Supabase select published, cache 300s */ }
if (url.pathname === '/api/polls/active' && req.method === 'GET') { /* real counts only, cache 30s */ }
if (/^\/api\/polls\/[^/]+\/vote$/.test(url.pathname) && req.method === 'POST') { /* rate-limit 10/min/IP, voter_hash */ }
if (url.pathname === '/api/internal/news-sync' && req.method === 'POST') {
  if (!checkIngestSecret(req.headers['x-news-sync-secret'], process.env.NEWS_SYNC_SECRET)) { res.writeHead(401); return res.end(); }
  const { items } = await ingestTier1(); // plus Space items from body, validateItem + toRow + upsert
}
```

## Frontend
`src/features/social/KiTrendsSection.tsx` neu, Integration in SocialHubPage + Hero-Teaser ist Folge-Schritt (bestehende Dateien in diesem PR nicht angefasst).

## Offen / gated
- Merge, Deployment, Migration anwenden: Sven-Freigabe
- Secrets: `NEWS_SYNC_SECRET`, optional `CURRENTS_API_KEY` (nie im Chat/Repo)
- Cron-Workflow `.github/workflows/*`: GitHub App hat keine Workflows-Permission (403 belegt), daher nicht in diesem PR; via Browser/manuell oder Muse Scheduled Task
- Router-Verdrahtung + Frontend-Integration: Folge-PR nach Review
