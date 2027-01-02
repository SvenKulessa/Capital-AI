# News Hub Tier-1 Sync + Ingestion (DRAFT)

Branch: `capital-ai-growth/news-hub-tier1-20270102` · PR: `[CAPITAL-AI-GROWTH] News Hub Tier-1 Ingestion + Space-Sync`
Gates: kein Merge/Deployment/DB-Apply/Secret ohne Sven. Docker Security Gate ohne Ausnahme. 0 EUR.

## Quellen Tier 1 (Kandidaten, Kosten und Nutzungsrechte vor produktiver Nutzung prüfen)
`server/news-ingest/tier1.mjs`: GDELT DOC 2.0, arXiv, Crossref, ECB, SEC EDGAR, Wikimedia DE.
Currents API nur mit `CURRENTS_API_KEY` (Attribution+Link, keine permanenten Kopien, keine AI-Summaries aus Currents-Text), ohne Key deaktiviert.
Keine kopierten Teaser: eigene Template-Zusammenfassung + Produkt-Chance-Platzhalter, Quellenlink Pflicht, Datum ehrlich oder null.
GIE-Scoring 0–100, Schwelle 60 Publikationskandidat, 40–59 Review, darunter Drop; der Import speichert ausschließlich Entwürfe. Kandidatenstatus ist keine Veröffentlichungsfreigabe, Blocklist Rendite-/Pump-Sprache.
Dedupe: sha256(normalisierte URL ohne utm_*). Tests: `node server/news-ingest/tier1.test.mjs` (Fixtures, kein Live-Netz), `node server/news-hub-sync.test.mjs`.

## Space-Sync
Externer Transport und Publikationsfreigabe sind nicht nachgewiesen. Der Import ist ausschließlich ein Entwurfspfad; bestehende Freigaben werden nicht überschrieben.
Poll-Votes Website getrennt zählen, Space-Stimmen nicht ungekennzeichnet mischen.
Labels: 18+ · KI · Keine Live-Daten · Keine Anlageberatung.

## Router- und Frontend-Verdrahtung (in diesem PR)
`server/news-hub-api.mjs` (`createNewsHubApi({env,fetchImpl}).handle(req,res,url,json)`,
Supabase-REST-Muster wie benchmark-store) ist in `server/index.mjs` vor dem
GET-only-Gate verdrahtet:
- `GET /api/news?category=&limit=` public, Cache 300s, ohne Env/Tabellen ehrlich `{items:[],status:not_configured|unavailable}`
- `GET /api/polls/active` public, Cache 30s, echte Counts
- `POST /api/polls/:id/vote {optionId}` Rate-Limit 10/min/IP, `voter_hash=HMAC-SHA256(IP/UA mit konfiguriertem Schlüssel)`, Unique -> 409
- `POST /api/internal/news-sync {items[],poll}` nur `x-news-sync-secret` == `NEWS_SYNC_SECRET` (timingSafeEqual), sonst 401; Insert `on_conflict=dedupe_key` mit ignore-duplicates, explizit draft; Polls inaktiv
Frontend: `KiTrendsSection` in NewsHubPage (hub=all) inkl. Poll-Widget,
`KiTrendsTeaser` direkt unter dem Hero auf der Startseite; beide rendern
nichts bei leerer/fehlender API, Labels 18+/KI/Keine Live-Daten/Keine
Anlageberatung, Quellenlink, „Datum unbekannt“.
Tests: `node server/news-hub-api.test.mjs` (Mock-Supabase, kein Live-Netz).

## Offen / gated
- Merge, Deployment, Migration anwenden: Sven-Freigabe
- Secrets: `NEWS_SYNC_SECRET`, optional `CURRENTS_API_KEY` (nie im Chat/Repo)
- Cron-Workflow `.github/workflows/*`: GitHub App hat keine Workflows-Permission (403 belegt), daher nicht in diesem PR; via Browser/manuell oder Muse Scheduled Task
