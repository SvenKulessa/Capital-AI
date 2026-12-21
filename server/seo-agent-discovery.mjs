import { readAgentCatalog } from '../shared/compact-bundle-catalog.mjs';
import { strictContentSecurityPolicyForHtml } from './security-headers.mjs';
import { PUBLIC_SEARCH_FOCUS } from '../shared/public-search-focus.mjs';
import { seoIndexableStaticPaths } from '../shared/seo-indexing-policy.mjs';

// Only these verified INDEX routes are eligible for public AI discovery.
// Do not include pricing state, account URLs, internal APIs or private evidence.
const PUBLIC_PAGE_LABELS = Object.freeze({
  '/': ['Capital-AI', 'Public product and project overview'],
  '/blog': ['Learning articles', 'Public learning and blueprint guides'],
  '/blog/datenkonzept-blueprint': ['Data-concept blueprints', 'Sources, contracts and processing examples'],
  '/blog/screener-scoring-lernen': ['Learn screener scoring', 'Synthetic factors, weighting and coverage'],
  '/blog/x-api-expansions-kosten': ['Understanding X API data costs', 'Public educational guide to expansion costs and verified sources'],
  '/blog/barrierefreie-finanzcharts': ['Accessible financial charts', 'Text alternatives, data provenance and keyboard operation for financial charts'],
  '/learning': ['Learning', 'Public education resources'],
  '/vocabulary': ['Market vocabulary', 'Public financial-market terminology'],
  '/faq': ['FAQ', 'Public answers and platform limitations'],
  '/lizenz': ['Asset licensing', 'Public asset and design licensing information'],
  '/datenprovider-lizenzen': ['Data-provider licensing', 'Public data-provider usage and licensing information'],
  '/opensource-lizenzen': ['Open-source licenses', 'Public open-source license inventory'],
  '/impressum': ['Legal notice', 'Legal publisher information'],
  '/datenschutz': ['Privacy policy', 'Public data-protection information'],
  '/agb': ['Terms', 'Public terms of use'],
});

const SITE_ORIGIN = 'https://capital-ai.online';

function publicLinks() {
  return seoIndexableStaticPaths()
    .filter((route) => Object.hasOwn(PUBLIC_PAGE_LABELS, route))
    .map((route) => {
      const [title, description] = PUBLIC_PAGE_LABELS[route];
      return `- [${title}](${SITE_ORIGIN}${route}): ${description}`;
    })
    .join('\n');
}

// Markdown is opt-in. Honor explicit media quality and reject malformed q values.
export function prefersPublicMarkdown(accept) {
  if (typeof accept !== 'string') return false;
  const qualities = new Map();
  for (const range of accept.split(',')) {
    const [media, ...params] = range.split(';');
    const type = media.trim().toLowerCase();
    if (type !== 'text/markdown' && type !== 'text/html') continue;
    const q = params.filter(param => /^\s*q\s*=/i.test(param));
    const value = q.length === 0 ? '1' : q.length === 1 ? q[0].slice(q[0].indexOf('=') + 1).trim() : '';
    const quality = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(value) ? Number(value) : 0;
    qualities.set(type, Math.min(qualities.get(type) ?? 1, quality));
  }
  const markdown = qualities.get('text/markdown') ?? 0;
  return markdown > 0 && markdown >= (qualities.get('text/html') ?? 0);
}

export function agentDiscoveryDocument(pathname) {
  if (['/index.md', '/.md', '/llms-full.txt'].includes(pathname)) {
    return { canonical: SITE_ORIGIN + '/', contentType: pathname === '/llms-full.txt' ? 'text/plain; charset=utf-8' : 'text/markdown; charset=utf-8', body: `---
title: "CAPITAL-AI | FinTech- & KI-Fachsprache einfach erklärt"
canonical: "${SITE_ORIGIN}/"
description: "Öffentliche Lerninhalte, Datenkonzept-Blueprints und nachvollziehbare Screener-Scoring-Methodik."
updated: "2026-10-14"
last_updated: "2026-10-14"
language: "de"
---
# CAPITAL-AI: FinTech- & KI-Fachsprache einfach erklärt

${PUBLIC_SEARCH_FOCUS.map(item => `## ${item.title}\n\n${item.body}\n\n[${item.label}](${SITE_ORIGIN}${item.path})`).join('\n\n')}

## Sitemap

[Öffentliche Sitemap](/sitemap.md)

${publicLinks()}
` };
  }
  if (pathname !== '/llms.txt' && pathname !== '/sitemap.md') return null;

  const body = pathname === '/llms.txt'
    ? `# CAPITAL-AI

> Learning Hub, data-concept blueprints and screener-scoring methodology. Feature availability, commercial terms and provider-data rights must be verified on the website. No investment outcomes are promised.

## Public resources

${publicLinks()}

## Learning products (Gumroad)

- [Chartanalyse-Masterclass: 9 Lernvideos, 15 EUR](https://kulessa.gumroad.com/l/qhmch): 66 Minuten Chartanalyse verstehen statt raten. Keine Anlageberatung.
- [Vocabulary Karteikasten: KI Development & FinTech, 12 EUR](https://kulessa.gumroad.com/l/fsjdth): 224 Karten als Anki-CSV und PDF.
- [Chartanalyse-Arbeitsheft: 27 Übungen, 12 EUR](https://kulessa.gumroad.com/l/jsppnw): Übungen mit synthetischen Charts und Lösungen.

CAPITAL-AI is not a broker, trading platform or signal service. No investment advice, no return promises.

## Optional

- [Public source repository](https://github.com/SvenKulessa/Capital-AI): Code and development evidence, not a guarantee of production readiness.
`
    : `# CAPITAL-AI public sitemap

> Human- and machine-readable navigation for the website's approved public content. For an exhaustive crawler sitemap, see [sitemap.xml](${SITE_ORIGIN}/sitemap.xml).

## Public pages

${publicLinks()}
`;

  return {
    body,
    contentType: pathname === '/llms.txt' ? 'text/plain; charset=utf-8' : 'text/markdown; charset=utf-8',
  };
}

// Separate from the indexable SEO manifest and the authenticated purchase routes.
const compactPath = '/api/agent/v1/compact';
const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const escapeText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function agentHub({ offers }, shell) {
  // Reuse Vite's compiled site theme. Never copy scripts or arbitrary markup from the shell.
  const styles = [];
  for (const [tag] of shell.matchAll(/<link\s[^>]*>/gi)) {
    if (!/\srel=["']stylesheet["']/i.test(tag)) continue;
    const href = tag.match(/\shref=["'](\/assets\/[A-Za-z0-9_-]+\.css)["']/i)?.[1];
    if (href) styles.push('<link rel="stylesheet" href="' + href + '">');
  }
  if (!styles.length) return null;
  const cards = offers.map(({ id, title, referencePrice, informationUrl }) => {
    const label = id === 'gesamt' ? 'Gesamtpaket' : 'Bundle ' + id;
    return `<li><div><span>${label}</span><strong>${euro.format(referencePrice.minorUnits / 100)}</strong></div>
      <h2>${escapeText(title)}</h2>
      <div><a href="${informationUrl}" aria-label="${label} auf der Preisseite prüfen">Preis prüfen →</a>
      <a href="${compactPath}?id=${id}" aria-label="${label} als JSON lesen">JSON</a></div></li>`;
  }).join('');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Agent HUB · Compact-Katalog | CAPITAL-AI</title>
  <link rel="alternate" type="application/json" href="${compactPath}">
  ${styles.join('')}
  <style>
  body{--edge:color-mix(in srgb,currentColor 22%,transparent);line-height:1.5;
    background:radial-gradient(ellipse at 80% 0,color-mix(in srgb,var(--color-brand-ai) 16%,transparent),transparent 55%),var(--color-brand-canvas)}
  main{max-width:65rem;margin:auto;padding:1rem;overflow-wrap:anywhere}
  header,div,footer{display:flex;justify-content:space-between;align-items:center;gap:.5rem;flex-wrap:wrap}
  header{border-bottom:1px solid var(--edge)}header b,span{color:var(--color-brand-gold);letter-spacing:.08em;text-transform:uppercase;font-size:.83rem}
  h1{font-weight:800;font-size:clamp(2rem,6vw,3.8rem);letter-spacing:-.04em;margin:1.5rem 0 0;line-height:1.1}
  p{color:inherit;max-width:64ch}a{display:inline-flex;align-items:center;min-width:44px;min-height:44px;color:var(--universe-cyan);text-decoration:underline;text-underline-offset:.25em}
  a:focus-visible{outline:3px solid var(--color-brand-gold);outline-offset:3px}a:hover{color:white}
  ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:.9rem}
  li,section{display:flex;flex-direction:column;background:color-mix(in srgb,var(--color-brand-canvas) 95%,white);border:1px solid var(--edge);border-radius:1rem;padding:1rem}
  li:last-child{border-color:var(--universe-violet)}li:last-child span{color:var(--universe-violet)}strong{font-variant-numeric:tabular-nums}
  h2{font-weight:700;font-size:1.16rem;line-height:1.35;margin:.7rem 0 1rem}li h2{flex:1}
  section{background:var(--color-brand-canvas)}section h2,section p{margin:0 0 .4rem}code{color:var(--universe-cyan)}
  .primary{padding:.65rem 1rem;border-radius:.65rem;color:var(--color-brand-canvas);background:var(--color-brand-gold);font-weight:700;text-decoration:none}
  .primary:hover{color:var(--color-brand-canvas);background:var(--color-aif-gold)}footer{margin-top:1rem;justify-content:flex-start;gap:1rem}
  </style></head><body><main>
  <header><b>CAPITAL-AI</b><a href="/pricing">Zur Preisseite</a></header>
  <h1>Agent HUB</h1>
  <p>Vergleiche fünf Compact-Handbücher und das Gesamtpaket. Alle Preise sind unverbindlich.
  Die Auswahl öffnet die Preisseite. Der Katalog löst keinen Kauf aus.</p>
  <a class="primary" href="${compactPath}">Alle Angebote als JSON</a>
  <ul>${cards}</ul>
  <section><h2>Ein Angebot abrufen</h2>
  <p><code>GET ${compactPath}?id=A</code></p>
  <p>Ohne Parameter erhältst du alle Angebote. Mit einer einzelnen ID wählst du A bis E oder
  <code>gesamt</code>. Unbekannte oder doppelte IDs ergeben HTTP 400. Bei Fehlern die Auswahl abbrechen.</p>
  <p><code>minorUnits</code> enthält den Betrag in Cent. <code>binding: false</code> kennzeichnet den Richtpreis.
  Prüfe den Endpreis vor dem Kauf.</p></section>
  <footer><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/agb">AGB</a></footer>
  </main></body></html>`;
}

export function serveAgentCatalog(req, res, url, json, shell = '') {
  const hub = url.pathname === '/agent-hub';
  if (!hub && url.pathname !== compactPath) return false;
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    json(res, 405, { error: 'method_not_allowed' });
    return true;
  }
  const params = url.searchParams;
  const invalid = url.search !== '' && (hub || params.size !== 1 || !params.has('id'));
  const all = readAgentCatalog();
  const view = params.has('id') ? readAgentCatalog(params.get('id')) : all;
  if (!all) json(res, 503, { error: 'catalog_unavailable' });
  else if (invalid || !view) json(res, 400, { error: 'invalid_selection' });
  else if (!hub) json(res, 200, view);
  else {
    const html = agentHub(view, shell);
    if (!html) {
      json(res, 503, { error: 'catalog_unavailable' });
      return true;
    }
    const policy = strictContentSecurityPolicyForHtml(html);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': policy, 'Content-Security-Policy-Report-Only': policy,
    });
    res.end(html);
  }
  return true;
}
