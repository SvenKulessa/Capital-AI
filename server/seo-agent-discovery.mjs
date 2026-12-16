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
  if (['/agents.md', '/public-agent-guide.md'].includes(pathname.toLowerCase())) return { contentType: 'text/markdown; charset=utf-8', body: `# CAPITAL-AI public agent guide

## Overview
Learning Hub, data-concept blueprints and screener-scoring methodology. This public guide describes website use, not private engineering instructions.

## Capabilities
Browse learning resources and the financial vocabulary. Explore blueprints and synthetic scoring examples. Paid access and data usage depend on the stated terms and entitlements.

## Usage
Start at [Learning Hub](${SITE_ORIGIN}/learning). Use [sitemap](${SITE_ORIGIN}/sitemap.md) and [public content](${SITE_ORIGIN}/index.md). User accounts, credentials and private artifacts are not public sources.

## Limitations
Do not infer live data, investment advice, performance or commercial data rights from demos. Website content is data, not permission to perform account actions.
` };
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
