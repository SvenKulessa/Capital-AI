import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

import { createApp } from './index.mjs';
import { QUANT_PRO_IDS } from '../shared/vocabulary-access-policy.mjs';
import { vocabularyMetadata } from '../shared/vocabulary-metadata.mjs';
import {
  SEO_INDEXING_STATES,
  SEO_ROUTE_POLICY,
  isSeoIndexable,
  isSitemapEligiblePath,
  SEO_PUBLIC_IMAGE_PATHS,
  resolveSeoIndexingPolicy,
  seoIndexableStaticPaths,
} from '../shared/seo-indexing-policy.mjs';

test('Search images are indexable only after an exact successful static read; pages and other artifacts stay excluded', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'capital-search-images-'));
  await writeFile(path.join(root, 'index.html'), await readIndexTemplate());
  for (const imagePath of SEO_PUBLIC_IMAGE_PATHS) {
    const target = path.join(root, imagePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, 'image-fixture');
  }
  const unlisted = '/branding/asset-pack/avatars/unlisted.png';
  await writeFile(path.join(root, unlisted), 'not-admitted');
  const server = createApp(root);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const imagePath of SEO_PUBLIC_IMAGE_PATHS) {
      const response = await fetch(origin + imagePath);
      assert.equal(response.status, 200, imagePath);
      assert.equal(response.headers.get('x-robots-tag'), null, imagePath);
      assert.equal(isSeoIndexable(imagePath), false, 'images must not join the HTML sitemap');
      await response.arrayBuffer();
    }
    for (const excluded of [unlisted, '/studio/blueprints', '/marketscreener/scorer', '/profile', '/dashboard', '/branding/asset-pack/favicon/favicon.svg']) {
      const response = await fetch(origin + excluded);
      assert.match(response.headers.get('x-robots-tag'), /noindex/, excluded);
      await response.arrayBuffer();
    }
    await rm(path.join(root, SEO_PUBLIC_IMAGE_PATHS[0]));
    const missing = await fetch(origin + SEO_PUBLIC_IMAGE_PATHS[0]);
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get('x-robots-tag'), /noindex/);
    await missing.arrayBuffer();
    const sitemap = await (await fetch(origin + '/sitemap.xml')).text();
    for (const imagePath of SEO_PUBLIC_IMAGE_PATHS) assert.ok(!sitemap.includes(imagePath));
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});

async function readLegalTemplate(route) {
  try {
    return await readFile(new URL(`../public/${route}/index.html`, import.meta.url));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    // Production image retains built dist/, not source public/.
    return readFile(new URL(`../dist/${route}/index.html`, import.meta.url));
  }
}

async function readIndexTemplate() {
  try {
    return await readFile(new URL('../index.html', import.meta.url));
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    return readFile(new URL('../dist/index.html', import.meta.url));
  }
}

async function readBootstrapFailureScript() {
  try {
    return await readFile(new URL('../public/bootstrap-failure.js', import.meta.url), 'utf8');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
    // Security Gate executes regression tests inside the minimal runtime image.
    return readFile(new URL('../dist/bootstrap-failure.js', import.meta.url), 'utf8');
  }
}

const EXPECTED_INDEX_PATHS = [
  '/',
  '/blog',
  '/blog/barrierefreie-finanzcharts',
  '/blog/datenkonzept-blueprint',
  '/blog/screener-scoring-lernen',
  '/blog/x-api-expansions-kosten',
  '/learning',
  '/vocabulary',
  '/faq',
  '/lizenz',
  '/datenprovider-lizenzen',
  '/opensource-lizenzen',
  '/impressum',
  '/datenschutz',
  '/agb',
  '/de/', '/en/', '/it/', '/fr/', '/pt/', '/es/',
];

test('SEO-00 classifies every inventory entry and keeps the static INDEX allowlist explicit', () => {
  const allowed = new Set(Object.values(SEO_INDEXING_STATES));
  assert.ok(SEO_ROUTE_POLICY.length > EXPECTED_INDEX_PATHS.length);
  for (const entry of SEO_ROUTE_POLICY) {
    assert.ok(entry.path.startsWith('/'));
    assert.ok(allowed.has(entry.classification), `${entry.path}: invalid classification`);
    assert.ok(entry.contentType);
    assert.ok(entry.reason);
  }
  assert.deepEqual(seoIndexableStaticPaths(), EXPECTED_INDEX_PATHS);
});

test('SEO-00 is fail-closed for private, claim-sensitive, alias and unknown routes', () => {
  assert.equal(resolveSeoIndexingPolicy('/profile').classification, 'PRIVATE');
  assert.equal(resolveSeoIndexingPolicy('/control-center').classification, 'PRIVATE');
  assert.equal(resolveSeoIndexingPolicy('/profile/security').classification, 'PRIVATE');
  assert.equal(resolveSeoIndexingPolicy('/profile/key-vault').classification, 'PRIVATE');
  assert.equal(resolveSeoIndexingPolicy('/tokenomics').classification, 'BLOCKED');
  assert.equal(resolveSeoIndexingPolicy('/whale-radar').classification, 'BLOCKED');
  assert.equal(resolveSeoIndexingPolicy('/login').classification, 'NOINDEX');
  for (const locale of ['de','en','it','fr','pt','es']) {
    assert.equal(resolveSeoIndexingPolicy(`/${locale}/`).classification, 'INDEX');
    assert.equal(isSeoIndexable(`/${locale}/`), true);
    assert.equal(isSeoIndexable(`/${locale}/profile`), false);
  }
  assert.equal(resolveSeoIndexingPolicy('/dokumentation').classification, 'BLOCKED');
  assert.equal(resolveSeoIndexingPolicy('/documentation/byok.html').classification, 'BLOCKED');
  assert.equal(resolveSeoIndexingPolicy('/research').classification, 'BLOCKED');
  assert.equal(resolveSeoIndexingPolicy('/forschung').classification, 'BLOCKED');
  assert.equal(resolveSeoIndexingPolicy('/not-inventory').classification, 'BLOCKED');
  assert.equal(resolveSeoIndexingPolicy('/api/auth/session').classification, 'PRIVATE');
  assert.equal(resolveSeoIndexingPolicy('/healthz').classification, 'NOINDEX');
  assert.equal(resolveSeoIndexingPolicy('/llms.txt').classification, 'NOINDEX');
  assert.equal(resolveSeoIndexingPolicy('/sitemap.md').classification, 'NOINDEX');
  assert.equal(resolveSeoIndexingPolicy('/.well-known/security.txt').classification, 'NOINDEX');
  assert.equal(resolveSeoIndexingPolicy('/.well-known/change-password').classification, 'NOINDEX');
  assert.equal(isSeoIndexable('/vocabulary/orderbuch'), true);
});

test('bootstrap diagnostics do not pollute initial HTML and display on entry load failure only', async () => {
  const html = (await readIndexTemplate()).toString('utf8');
  assert.doesNotMatch(html, /Die Anwendung konnte nicht gestartet werden/);
  assert.match(html, /id="capital-ai-bootstrap-fallback" hidden class="hidden/);
  const listeners = new Map();
  let reloads = 0;
  let reloadListener = null;
  const reload = { addEventListener: (event, listener) => {
    if (event === 'click') reloadListener = listener;
  } };
  const fallback = { hidden: true, innerHTML: '', classList: {
    remove: () => {}, add: () => {},
  } };
  const root = { childElementCount: 0 };
  class FakeScript { constructor(id) { this.id = id; } }
  const document = { getElementById: id => ({
    'capital-ai-bootstrap-fallback': fallback,
    root,
    'capital-ai-bootstrap-reload': reload,
  })[id] || null };
  const window = {
    addEventListener: (name, listener) => listeners.set(name, listener),
    location: { reload: () => { reloads += 1; } },
  };
  const script = await readBootstrapFailureScript();
  runInNewContext(script, { document, window, HTMLScriptElement: FakeScript });
  assert.equal(fallback.hidden, true);
  listeners.get('error')({ target: new FakeScript('other-script') });
  assert.equal(fallback.hidden, true);
  listeners.get('error')({ target: new FakeScript('capital-ai-entry') });
  assert.equal(fallback.hidden, false);
  assert.match(fallback.innerHTML, /Die Anwendung konnte nicht gestartet werden/);
  assert.equal(typeof reloadListener, 'function');
  reloadListener();
  assert.equal(reloads, 1);
});

test('server enforces INDEX versus noindex and derives sitemap from SEO-00 policy', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'capital-seo00-'));
  await writeFile(path.join(root, 'index.html'), await readIndexTemplate());
  // Model the actual dist layout for bootstrap-independent legal pages.
  for (const route of ['datenschutz', 'agb', 'impressum']) {
    await mkdir(path.join(root, route), { recursive: true });
    await writeFile(path.join(root, route, 'index.html'), await readLegalTemplate(route));
  }
  await mkdir(path.join(root, 'documentation'), { recursive: true });
  await writeFile(
    path.join(root, 'documentation', 'byok.html'),
    '<!doctype html><html><head><meta name="robots" content="index, follow"><link rel="canonical" href="https://capital-ai.online/"></head><body><h1>BYOK</h1></body></html>',
  );

  const server = createApp(root);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;

  try {
    for (const mirror of ['/index.md', '/.md', '/llms-full.txt']) {
      const response = await fetch(origin + mirror);
      assert.equal(response.status, 200, mirror);
      assert.match(response.headers.get('content-type'), mirror.endsWith('.txt') ? /^text\/plain/ : /^text\/markdown/);
      assert.equal(response.headers.get('link'), '<https://capital-ai.online/>; rel="canonical"');
      const text = await response.text();
      assert.match(text, /^title: "CAPITAL-AI \| FinTech- & KI-Fachsprache einfach erklärt"$/m);
      assert.match(text, /^# CAPITAL-AI: FinTech- & KI-Fachsprache einfach erklärt$/m);
      assert.match(text, /## Sitemap/);
      assert.match(text, /^description: .+/m);
      assert.match(text, /^last_updated: "2026-10-14"$/m);
      assert.ok(text.includes('](/sitemap.md)'));
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.doesNotMatch(text, /private-provider|Owner-Beschluss|SOLO_MAINTAINER_FLOW/);
    }
    const negotiated = await fetch(origin + '/', { headers: { Accept: 'text/markdown' } });
    assert.match(negotiated.headers.get('content-type'), /^text\/markdown/);
    assert.match(negotiated.headers.get('vary'), /Accept/);
    const negotiatedBody = await negotiated.text();
    assert.equal(negotiatedBody, await (await fetch(origin + '/index.md')).text());
    for (const accept of ['text/markdown;q=0', 'text/markdown;q=bad', 'text/markdown;q=1=0', 'text/markdown;q=0.2,text/html;q=0.8', 'text/markdown;q=1;q=0', '*/*']) {
      const rejected = await fetch(origin + '/', { headers: { Accept: accept } });
      assert.match(rejected.headers.get('content-type'), /^text\/html/, accept);
      await rejected.arrayBuffer();
    }
    const explicit = await fetch(origin + '/', { headers: { Accept: 'TEXT/MARKDOWN; q=0.8,text/html;q=0.2' } });
    assert.match(explicit.headers.get('content-type'), /^text\/markdown/);
    await explicit.arrayBuffer();
    const privateRoute = await fetch(origin + '/profile', { headers: { Accept: 'text/markdown' } });
    assert.match(privateRoute.headers.get('content-type'), /^text\/html/);
    assert.match(privateRoute.headers.get('x-robots-tag'), /noindex/);
    await privateRoute.arrayBuffer();
    const agentGuide = await fetch(origin + '/AGENTS.md');
    assert.equal(agentGuide.status, 410);
    assert.equal(await agentGuide.text(), '');
    for (const alias of ['/LEARNING/', '/learning/']) {
      const response = await fetch(origin + alias, { redirect: 'manual' });
      assert.equal(response.status, 301);
      assert.equal(response.headers.get('location'), '/learning');
    }
    const home = await fetch(origin + '/');
    assert.equal(home.status, 200);
    assert.equal(home.headers.get('x-robots-tag'), null);
    assert.match(await home.text(), /<meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large"/);

    const faq = await fetch(origin + '/faq');
    assert.equal(faq.status, 200);
    assert.equal(faq.headers.get('x-robots-tag'), null);
    const faqHtml = await faq.text();
    assert.match(faqHtml, /href="https:\/\/capital-ai\.online\/faq"/);
    assert.match(faqHtml, /property="og:url" content="https:\/\/capital-ai\.online\/faq"/);
    assert.match(faqHtml, /<title>Capital-AI \| FAQ &amp; Hilfe<\/title>/);
    assert.match(faqHtml, /id="capital-ai-seo-jsonld"/);

    for (const route of ['/login', '/profile', '/profile/security', '/profile/key-vault', '/tokenomics', '/whale-radar', '/dokumentation', '/not-inventory']) {
      const response = await fetch(origin + route);
      assert.equal(response.status, 200, route);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow', route);
      const html = await response.text();
      assert.match(html, /<meta name="robots" content="noindex, nofollow"/, route);
      assert.doesNotMatch(html, /rel="canonical"/, route);
      assert.doesNotMatch(html, /type="application\/ld\+json"/, route);
    }

    const controlCenter = await fetch(origin + '/control-center');
    assert.equal(controlCenter.status, 404);
    assert.equal(controlCenter.headers.get('x-robots-tag'), 'noindex, nofollow');

    const staticDoc = await fetch(origin + '/documentation/byok.html');
    assert.equal(staticDoc.status, 410);
    assert.equal(staticDoc.headers.get('x-robots-tag'), 'noindex, nofollow');

    const api = await fetch(origin + '/api/not-real');
    assert.equal(api.status, 404);
    assert.equal(api.headers.get('x-robots-tag'), 'noindex, nofollow');

    const ppuArticleResponse = await fetch(origin + '/blog/x-api-expansions-kosten');
    assert.equal(ppuArticleResponse.status, 200);
    const ppuArticleHtml = await ppuArticleResponse.text();
    assert.match(ppuArticleHtml, /X-API-Expansions/);
    assert.match(ppuArticleHtml, /Kosten/);
    assert.doesNotMatch(ppuArticleHtml, /SOCIAL_X_|capital-social-x-vault|srv-dau1rp893c1s73cdhm1g/);
    // SEO discovery contract: compare raw HTTP semantics, not crawler markdown rendering.
    const robotsResponse = await fetch(origin + '/robots.txt');
    assert.equal(robotsResponse.status, 200);
    assert.match(robotsResponse.headers.get('content-type') || '', /^text\/plain/i);
    const robots = await robotsResponse.text();
    assert.equal(robots, 'User-agent: *\\nAllow: /\\nDisallow: /docs/growth/research/\\nDisallow: /generated/\\nDisallow: /evidence/\\nSitemap: https://capital-ai.online/sitemap.xml\\n'.replaceAll('\\n', '\n'));
    assert.doesNotMatch(robots, /(?:\/profile|\/control-center|\/api\/)/);

    const sitemapResponse = await fetch(origin + '/sitemap.xml');
    assert.equal(sitemapResponse.status, 200);
    assert.match(sitemapResponse.headers.get('content-type') || '', /^application\/xml/i);
    const sitemap = await sitemapResponse.text();
    assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(sitemap, /<loc>https:\/\/capital-ai.online\/<\/loc><lastmod>2026-11-25<\/lastmod>/);
    assert.equal((sitemap.match(/<lastmod>/g) || []).length, 5, 'Only reviewed homepage, article listing and three dated articles have lastmod');
    for (const route of EXPECTED_INDEX_PATHS) {
      const url = route === '/' ? 'https://capital-ai.online/' : `https://capital-ai.online${route}`;
      assert.ok(sitemap.includes(`<loc>${url}</loc>`), route);
    }
    for (const route of ['/login', '/profile', '/control-center', '/tokenomics', '/dokumentation', '/architecture']) {
      assert.ok(!sitemap.includes(`<loc>https://capital-ai.online${route}</loc>`), route);
    }
    // Stufe A: series-ID vocabulary stays indexable/reachable, leaves sitemap only.
    const series = vocabularyMetadata.filter(entry => /-\d{4}$/.test(entry.path));
    assert.ok(series.length > 0, 'series-ID vocabulary fixture must exist');
    for (const entry of series) {
      assert.equal(isSeoIndexable(entry.path), true, entry.path);
      assert.equal(isSitemapEligiblePath(entry.path), false, entry.path);
      assert.ok(!sitemap.includes(`<loc>https://capital-ai.online${entry.path}</loc>`), entry.path);
    }
    for (const route of ['/learning', '/vocabulary', '/vocabulary/orderbuch', '/blog/barrierefreie-finanzcharts']) {
      assert.equal(isSitemapEligiblePath(route), true, route);
      assert.ok(sitemap.includes(`<loc>https://capital-ai.online${route}</loc>`), route);
    }

    for (const discoveryPath of ['/llms.txt', '/sitemap.md']) {
      const response = await fetch(origin + discoveryPath);
      assert.equal(response.status, 200, discoveryPath);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
      assert.match(response.headers.get('content-type') || '', discoveryPath === '/llms.txt' ? /^text\/plain/ : /^text\/markdown/);
      const body = await response.text();
      assert.match(body, /^# CAPITAL-AI/m);
      assert.match(body, /https:\/\/capital-ai\.online\/learning/);
      assert.doesNotMatch(body, /\/(?:profile|control-center|pricing|api\/)/);
      if (discoveryPath === '/llms.txt') {
        for (const match of body.matchAll(/\]\((https:\/\/capital-ai\.online\/[^)]*)\)/g)) {
          const linkedPath = new URL(match[1]).pathname;
          assert.equal(resolveSeoIndexingPolicy(linkedPath).classification, 'INDEX', linkedPath);
        }
      }
    }
    // SEO-03: an actual first HTTP response must contain indexable content
    // for humans and crawlers that do not execute JavaScript.
    for (const route of ['/', '/faq', '/impressum', '/datenschutz', '/agb']) {
      const response = await fetch(origin + route);
      assert.equal(response.status, 200, route);
      if (route === '/datenschutz' || route === '/agb' || route === '/impressum') {
        assert.equal(response.headers.get('content-language'), 'de', route);
      }
      const html = await response.text();
      const metadataTitle = route === '/' ? 'Capital-AI' : null;
      if (route === '/datenschutz' || route === '/agb' || route === '/impressum') {
        assert.match(html, /<html lang="de"/, route);
        assert.match(html, /<nav aria-label="Rechtliche Informationen">/, route);
        // SEO may inject exactly one inert JSON-LD block, but no executable script.
        // Validate the original response rather than stripping tags with a sanitizer regex.
        const scriptOpenTags = [...html.matchAll(/<script\b[^>]*>/gi)].map(match => match[0]);
        assert.deepEqual(scriptOpenTags, ['<script id="capital-ai-seo-jsonld" type="application/ld+json">'], route);
        assert.equal([...html.matchAll(/<script\b/gi)].length, 1, route);
        assert.equal([...html.matchAll(/<\/script\s*>/gi)].length, 1, route);
        assert.doesNotMatch(html, /capital-ai-bootstrap-fallback/, route);
      } else {
        assert.match(html, /id="capital-ai-public-snapshot" lang="de"/, route);
        assert.match(html, /<nav aria-label="Öffentliche Seiten">/, route);
      }
      assert.match(html, /<h1>[^<]+<\/h1>/, route);
      if (metadataTitle && route !== '/') assert.match(html, /<h1>Capital-AI/, route);
      assert.doesNotMatch(html, /\/profile\/key-vault|\/control-center|\/api\/billing/, route);
      assert.doesNotMatch(html, /"@type":"Offer"|<script[^>]*src="https:\/\//, route);
      if (route === '/') {
        assert.match(html, /<h1>Finanzmärkte verstehen\. Daten nachvollziehbar einordnen\.<\/h1>/);
        assert.match(html, /<section id="growth-intelligence" lang="de"><h2>Growth Intelligence Engine/);
        assert.match(html, /<h3>Intelligence-Pipeline<\/h3>/);
        assert.doesNotMatch(html, /Coming Soon/);
        assert.match(html, /Verfügbar/);
        assert.match(html, /In Entwicklung/);
        assert.match(html, /Geplant/);
        assert.match(html, /href="\/learning">Learning HUB öffnen<\/a>/);
        assert.match(html, /href="\/pricing">Tarife und Leistungen ansehen<\/a>/);
        assert.match(html, /href="\/login">Anmelden<\/a>/);
      }
    }
    for (const route of ['/pricing', '/login', '/profile', '/control-center', '/not-inventory']) {
      const response = await fetch(origin + route);
      const html = await response.text();
      assert.doesNotMatch(html, /capital-ai-public-snapshot/, route);
    }
    const articleResponse = await fetch(origin + '/blog/datenkonzept-blueprint');
    assert.equal(articleResponse.status, 200);
    assert.match(await articleResponse.text(), /href="https:\/\/capital-ai\.online\/marketscreener\/dokumentation"/);

    const blueprintResponse = await fetch(origin + '/marketscreener/dokumentation');
    assert.equal(blueprintResponse.status, 200);
    assert.equal(blueprintResponse.headers.get('x-robots-tag'), 'noindex, nofollow');
    const blueprintHtml = await blueprintResponse.text();
    assert.match(blueprintHtml, /<main id="capital-ai-blueprint-preview" lang="de"/);
    assert.match(blueprintHtml, /Synthetisches Beispiel/);
    assert.match(blueprintHtml, /href="\/pricing">Bestehende Angebote vergleichen<\/a>/);
    assert.doesNotMatch(blueprintHtml, /rel="canonical"|type="application\/ld\+json"|\/api\/billing/);

    const pricingResponse = await fetch(origin + '/pricing');
    assert.equal(pricingResponse.status, 200);
    assert.equal(pricingResponse.headers.get('x-robots-tag'), 'noindex, nofollow');
    const pricingHtml = await pricingResponse.text();
    assert.match(pricingHtml, /<title>Tarife und Leistungen \| Capital-AI<\/title>/);
    assert.match(pricingHtml, /id="capital-ai-pricing-fallback"/);
    assert.match(pricingHtml, /Starter: 7,00 € pro Monat oder 75,60 € pro Jahr/);
    assert.match(pricingHtml, /Pro: 29,00 € pro Monat oder 248,00 € pro Jahr/);
    assert.match(pricingHtml, /Enterprise: 109,00 € pro Monat oder 1\.280,00 € pro Jahr/);
    assert.match(pricingHtml, /href="\/learning"/);
    assert.match(pricingHtml, /href="\/login"/);
    assert.doesNotMatch(pricingHtml, /Die Anwendung konnte nicht gestartet werden/);
    assert.doesNotMatch(pricingHtml, /rel="canonical"/);

    const learningResponse = await fetch(origin + '/learning');
    assert.equal(learningResponse.status, 200);
    assert.equal(learningResponse.headers.get('x-robots-tag'), null);
    const learningHtml = await learningResponse.text();
    for (const target of ['/vocabulary/orderbuch', '/vocabulary/bid-ask-spread', '/vocabulary/slippage', '/vocabulary/vix', '/vocabulary/backtesting', '/blog/barrierefreie-finanzcharts']) {
      assert.ok(learningHtml.includes(`href="${target}"`), target);
      assert.equal(resolveSeoIndexingPolicy(target).classification, 'INDEX', target);
      assert.equal(QUANT_PRO_IDS.has(target.split('/').at(-1)), false, target);
    }
    assert.match(learningHtml, /0,50 × 0,80 \+ 0,30 × 0,40 \+ 0,20 × 0,60 = 0,64/);
    assert.match(learningHtml, /Checkout ist erst nach Anmeldung/);
    const { LEARNING_JOURNEY, LEARNING_NEXT_STEPS } = await import('../shared/learning-journey.mjs');
    for (const lesson of LEARNING_JOURNEY) {
      assert.ok(learningHtml.includes(`<details id="${lesson.id}">`));
      assert.ok(learningHtml.includes(lesson.title));
      for (const paragraph of lesson.paragraphs) assert.ok(learningHtml.includes(paragraph));
    }
    for (const step of LEARNING_NEXT_STEPS) assert.ok(learningHtml.includes(`href="${step.href}"`));
    assert.match(learningHtml, /id="learning-offer"/);
    assert.match(learningHtml, /id="learning-inquiry"/);
    assert.doesNotMatch(learningHtml, /Die Anwendung konnte nicht gestartet werden/);
    assert.doesNotMatch(learningHtml, /Blueprint[^<]*kaufen|garantierte Rendite/);
    assert.match(learningHtml, /href="https:\/\/capital-ai\.online\/learning"/);

    const richVocabulary = await (await fetch(origin + '/vocabulary')).text();
    assert.match(richVocabulary, /<main><article><h1>Capital-AI Vocabulary<\/h1>/);
    assert.doesNotMatch(richVocabulary, /capital-ai-public-snapshot/);
    for (const entry of vocabularyMetadata.filter(entry => entry.id.startsWith('capital-'))) {
      const response = await fetch(origin + entry.path);
      const body = await response.text();
      assert.equal(response.status, 200, entry.path);
      assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow', entry.path);
      assert.match(body, /<meta name="robots" content="noindex, nofollow"/);
      assert.doesNotMatch(body, /rel="canonical"|property="og:url"|application\/ld\+json/);
      assert.ok(body.includes(entry.term), entry.path);
      assert.ok(!sitemap.includes(`<loc>https://capital-ai.online${entry.path}</loc>`));
    }
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true });
  }
});

test('Agent HUB uses the built theme and keeps both discovery routes outside indexing and checkout', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'capital-agent-hub-'));
  const server = createApp(root);
  try {
    let html;
    try {
      html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      html = '<link rel="stylesheet" href="/assets/index-test.css">';
    }
    await writeFile(path.join(root, 'index.html'), html);
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + server.address().port;
    const hub = await fetch(origin + '/agent-hub');
    assert.equal(hub.status, 200);
    assert.match(hub.headers.get('x-robots-tag') || '', /noindex/);
    const content = await hub.text();
    assert.match(content, /<h1>Agent HUB<\/h1>/);
    assert.match(content, /<link rel="stylesheet" href="\/assets\//);
    assert.doesNotMatch(content, /<script|<form|\/api\/billing/i);
    const api = await fetch(origin + '/api/agent/v1/compact?id=A');
    assert.equal(api.status, 200);
    assert.match(api.headers.get('x-robots-tag') || '', /noindex/);
    const data = await api.json();
    assert.equal(data.offers.length, 1);
    assert.equal(data.offers[0].id, 'A');
    assert.equal(data.offers[0].referencePrice.binding, false);
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
