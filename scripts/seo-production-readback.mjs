// Anonymous GETs only: no checkout, credentials, publishing or crawler submission.
import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { SEO_CONTENT_MANIFEST } from '../shared/seo-content-manifest.mjs';
import { blogArticleForPath } from '../shared/blog-articles.mjs';
import { SEO_ROUTE_POLICY, isSitemapEligiblePath } from '../shared/seo-indexing-policy.mjs';
import { vocabularyMetadata } from '../shared/vocabulary-metadata.mjs';
import { publicContentFindings } from '../shared/public-content-boundary.mjs';

const X_ARTICLE = blogArticleForPath('/blog/x-api-expansions-kosten');

const CANONICAL_ORIGIN = 'https://capital-ai.online';
const MAX_BYTES = 2 * 1024 * 1024;

async function boundedText(response, limit=MAX_BYTES) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new Error('response_too_large');
      chunks.push(value);
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    await reader.cancel().catch(() => {});
  }
}

// Optional bounded Markdown checks; keep the existing production contract intact.
export async function markdownReadback({fetchImpl = fetch} = {}) {
  const checks = [];
  let mirror = null;
  for (const [path,accept,markdown] of [['/index.md','text/markdown',true],['/.md','text/markdown',true],['/','text/markdown',true],['/','text/markdown;q=0,text/html',false]]) {
    try {
      const r = await fetchImpl(CANONICAL_ORIGIN + path,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Accept:accept}});
      const body = await boundedText(r);
      const type = r.headers.get('content-type') || '';
      const vary = (r.headers.get('vary') || '').toLowerCase().split(',').map(x=>x.trim());
      let ok = r.status === 200 && vary.includes('accept');
      if (markdown) {
        ok = ok && /^text\/markdown\b/i.test(type) && r.headers.get('link') === '<https://capital-ai.online/>; rel="canonical"' &&
          r.headers.get('x-robots-tag') === 'noindex, nofollow' && /^description: .+/m.test(body) &&
          /^last_updated: .+/m.test(body) && body.includes('](/sitemap.md)') && !/\/profile|\/control-center|\/api\//.test(body);
        if (mirror === null) mirror = body;
        else ok = ok && mirror === body;
      } else ok = ok && /^text\/html\b/i.test(type);
      checks.push({path,accept,status:ok?'PASS':'FAIL'});
    } catch { checks.push({path,accept,status:'NOT_PROVEN'}); }
  }
  return {status:checks.every(x=>x.status==='PASS')?'PASS':checks.some(x=>x.status==='FAIL')?'FAIL':'NOT_PROVEN',checks};
}

// Opt-in anonymous audit of the canonical route inventory and linked text
// assets. The existing SEO checks keep their separate scope and result.
// Never persist raw responses or follow external redirects.
export async function publicContentReadback({origin=CANONICAL_ORIGIN,fetchImpl=fetch}={}) {
  if(origin!==CANONICAL_ORIGIN)throw Error('PUBLIC_CONTENT_ORIGIN_INVALID');
  const paths=[...new Set([
    ...SEO_CONTENT_MANIFEST.map(entry=>entry.path),
    ...vocabularyMetadata.map(entry=>entry.path),
    ...SEO_ROUTE_POLICY.filter(route=>!route.dynamic && ['INDEX','NOINDEX'].includes(route.classification) && !route.path.startsWith('/.well-known/')).map(route=>route.path),
    '/social','/social/news','/robots.txt','/sitemap.xml','/llms.txt','/sitemap.md','/index.md',
  ])].sort();
  const assets=new Set(), checks=[];
  const maxAssets=256, maxAssetBytes=12*1024*1024;
  let truncated=false;
  function collect(body,parent) {
    // Literal same-origin emitted asset links only. Runtime-generated module
    // names and binary media still require separate browser/asset evidence.
    for(const match of body.matchAll(/(?:["'])([^"'\s<>]{1,240}\.(?:m?js|css)(?:\?[^"'\s<>]{0,80})?)(?:["'])/gi)){
      let url;
      try{url=new URL(match[1],CANONICAL_ORIGIN+parent);}catch{continue;}
      if(url.origin!==CANONICAL_ORIGIN || url.username || url.password || !/^\/assets\/[a-zA-Z0-9._/-]+\.(?:m?js|css)$/.test(url.pathname))continue;
      if(assets.has(url.pathname))continue;
      if(assets.size>=maxAssets){truncated=true;continue;}
      assets.add(url.pathname);
    }
  }
  async function inspect(path,surface){
    try{
      const response=await fetchImpl(CANONICAL_ORIGIN+path,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Accept:surface==='bundle'?'*/*':'text/html, text/plain, application/xml, text/markdown','Accept-Language':'de'}});
      if(response.status!==200){await response.body?.cancel();checks.push({path,surface,status:'NOT_PROVEN',httpStatus:response.status});return;}
      const body=await boundedText(response,surface==='bundle'?maxAssetBytes:MAX_BYTES);
      if(!body.trim()){checks.push({path,surface,status:'NOT_PROVEN'});return;}
      const findings=publicContentFindings(body,{surface});
      checks.push({path,surface,status:findings.length?'FAIL':'PASS',findings});
      collect(body,path);
    }catch{checks.push({path,surface,status:'NOT_PROVEN'});}
  }
  for(const path of paths)await inspect(path,'document');
  for(const path of assets)await inspect(path,'bundle');
  return {scope:'CANONICAL_PUBLIC_ROUTES_AND_DISCOVERED_TEXT_ASSETS',status:checks.some(x=>x.status==='FAIL')?'FAIL':truncated||!assets.size||checks.some(x=>x.status==='NOT_PROVEN')?'NOT_PROVEN':'PASS',routeCount:paths.length,assetCount:assets.size,truncated,checks,editorialApproval:'NOT_PROVEN',completeBrowserCoverage:'NOT_PROVEN'};
}

export async function productionReadback({ origin = CANONICAL_ORIGIN, full = false, allowLocalePreview = false, pullRequestPreview = false, fetchImpl = fetch } = {}) {
  const target = new URL(origin);
  if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash || target.pathname !== '/') {
    throw new Error('origin_must_be_https_without_credentials_or_path');
  }
  const entries = full ? SEO_CONTENT_MANIFEST : SEO_CONTENT_MANIFEST.filter((entry, index) =>
    entry.contentType !== 'vocabulary-term' || index === SEO_CONTENT_MANIFEST.length - 1 ||
    entry === SEO_CONTENT_MANIFEST.find(item => item.contentType === 'vocabulary-term'));
  const checks = [];
  const localePreviews = new Set();
  // Public HTTP status and deployment runtime provenance are independent of build attestation.
  const healthReadback = { httpStatus: null, status: 'NOT_PROVEN', buildIdentityBound: false };
  const add = (path, check, pass) => checks.push({ path, check, status: pass ? 'PASS' : 'FAIL' });
  async function get(path, inspect) {
    try {
      const response = await fetchImpl(target.origin + path, {
        method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(15000),
        headers: { 'User-Agent': 'CAPITAL-AI-Public-Readback/1.0', 'Accept-Language': 'de' },
      });
      if (path === '/healthz') healthReadback.httpStatus = response.status;
      add(path, 'HTTP_200_NO_REDIRECT', response.status === 200);
      if (response.status !== 200) { await response.body?.cancel(); return; }
      await inspect(response, await boundedText(response));
    } catch {
      // Never persist response bodies, provider values or exception text.
      add(path, 'BOUNDED_RESPONSE_AVAILABLE', false);
    }
  }
  for (const entry of entries) {
    await get(entry.path, (response, html) => {
      add(entry.path, 'HTML_CONTENT_TYPE', /text\/html/i.test(response.headers.get('content-type') || ''));
      if (allowLocalePreview && entry.contentType === 'localized-landing'
        && response.headers.get('content-language') === entry.language
        && response.headers.get('x-robots-tag') === 'noindex, nofollow'
        && /<meta name="robots" content="noindex, nofollow"/.test(html)
        && !/<link[^>]+(?:rel="canonical"|hreflang=)/i.test(html)) {
        localePreviews.add(entry.path);
        checks.push({ path: entry.path, check: 'LOCALIZED_LANDING', status: 'NOT_DEPLOYED' });
        return;
      }
      add(entry.path, 'CANONICAL', html.includes(`<link rel="canonical" href="${entry.canonical}"`));
      // Standalone legal documents use Google's default INDEX semantics and
      // intentionally have no React root. Still reject explicit indexing bans.
      const legal = ['/impressum', '/datenschutz', '/agb'].includes(entry.path);
      const robots = [...html.matchAll(/<meta\b[^>]*>/gi)].map(m => m[0])
        .filter(tag => /name\s*=\s*["'](?:robots|googlebot)["']/i.test(tag));
      const blocked = /noindex|\bnone\b/i.test(response.headers.get('x-robots-tag') || '') ||
        robots.some(tag => /content\s*=\s*["'][^"']*\b(?:noindex|none)\b/i.test(tag));
      add(entry.path, 'INDEXABLE', !blocked && (legal || /<meta name="robots" content="index, follow/i.test(html)));
      add(entry.path, 'CRAWLABLE_CONTENT', /<main\b[^>]*>[\s\S]*?<h1\b[^>]*>[^<]+<\/h1>[\s\S]*?<\/main>/i.test(html));
      const scripts = [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)];
      let schemaValid = scripts.length > 0;
      for (const [, body] of scripts) {
        try { JSON.parse(body); } catch { schemaValid = false; }
      }
      add(entry.path, 'JSON_LD_VALID', schemaValid);
      if (entry.path === X_ARTICLE.path) {
        add(entry.path, 'X_ARTICLE_DESCRIPTION',
          html.includes(`<meta name="description" content="${entry.description}"`));
        let blogPosting = null;
        for (const [, body] of scripts) {
          try {
            const parsed = JSON.parse(body);
            const nodes = Array.isArray(parsed?.['@graph']) ? parsed['@graph'] : [parsed];
            blogPosting ||= nodes.find(node => node?.['@type'] === 'BlogPosting'
              && node?.url === entry.canonical);
          } catch { /* malformed JSON-LD already fails the generic check */ }
        }
        add(entry.path, 'X_ARTICLE_BLOGPOSTING',
          blogPosting?.headline === X_ARTICLE.title
          && blogPosting?.datePublished === X_ARTICLE.date);
        add(entry.path, 'X_ARTICLE_FALLBACK',
          /<main id="capital-ai-public-snapshot" lang="de">/.test(html)
          && html.includes(X_ARTICLE.intro)
          && X_ARTICLE.sections.every(section => html.includes(section.body))
          && html.includes(`<time datetime="${X_ARTICLE.date}">${X_ARTICLE.date}</time>`));
        add(entry.path, 'X_ARTICLE_SKIP_LINK',
          /<a href="#capital-ai-public-snapshot" class="[^"]*focus:not-sr-only[^"]*">Zum Hauptinhalt springen<\/a>\s*<main id="capital-ai-public-snapshot" lang="de">/.test(html));
        add(entry.path, 'X_ARTICLE_IMAGE_ALT',
          html.includes(`src="${X_ARTICLE.image}" alt="${X_ARTICLE.imageAlt}"`));
        add(entry.path, 'X_ARTICLE_SOURCES_AND_CTA',
          X_ARTICLE.sources.every(source => html.includes(`href="${source.url}"`))
          && html.includes('href="/learning/lernimpulse"'));
        add(entry.path, 'X_ARTICLE_NO_INTERNAL_LEAK',
          !/SOCIAL_X_TOKEN_ENCRYPTION_KEY|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|SOLO_MAINTAINER_FLOW|\/api\/social-media\/x\/url-context|\/server\/social-media\//i.test(html));
      }
    });
  }
  if (localePreviews.size) {
    const expectedLocales = entries.filter(entry => entry.contentType === 'localized-landing').length;
    add('/', 'CONSISTENT_LOCALE_DEPLOYMENT', localePreviews.size === expectedLocales);
  }
  await get(X_ARTICLE.image, (response, svg) => add(X_ARTICLE.image, 'X_ARTICLE_SVG',
    /image\/svg\+xml/i.test(response.headers.get('content-type') || '')
    && /<svg\b/i.test(svg) && /<title(?:\s|>)/i.test(svg)));
  await get('/robots.txt', (_response, body) => add('/robots.txt', 'CANONICAL_SITEMAP', body.includes(`Sitemap: ${CANONICAL_ORIGIN}/sitemap.xml`)));
  for (const path of ['/llms.txt', '/sitemap.md']) {
    await get(path, (_response, body) => add(path, 'PUBLIC_DISCOVERY', body.includes(`${CANONICAL_ORIGIN}/learning`) &&
      !/\/profile|\/control-center|\/api\//.test(body)));
  }
  await get('/login', (response, html) => add('/login', 'NOINDEX', /noindex/i.test(response.headers.get('x-robots-tag') || '') &&
    /<meta name="robots" content="noindex/i.test(html)));
  // A raw, bounded GET never executes JavaScript: check the initial server HTML.
  await get('/marketscreener/dokumentation', (response, html) => {
    const path = '/marketscreener/dokumentation';
    add(path, 'BLUEPRINT_NOJS_SERVER_HTML',
      html.includes('<main id="capital-ai-blueprint-preview" lang="de"')
      && html.includes('Synthetisches Beispiel')
      && html.includes('href="/pricing">Bestehende Angebote vergleichen</a>'));
    add(path, 'BLUEPRINT_NOINDEX',
      /noindex/i.test(response.headers.get('x-robots-tag') || ''));
    add(path, 'BLUEPRINT_NO_INTERNAL_LEAK',
      !/\/api\/billing|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY/i.test(html));
  });
  let runtimeIdentity = { status: 'NOT_PROVEN', sourceSha: null, evidence: 'NOT_PROVEN' };
  await get('/healthz', (_response, body) => {
    const health = JSON.parse(body);
    healthReadback.status = health.status === 'ok' ? 'ok' : 'NOT_OK';
    healthReadback.buildIdentityBound = health.buildIdentity?.bound === true;
    add('/healthz', 'HEALTH_OK', health.status === 'ok');
    // Render's RENDER_GIT_COMMIT identifies the deployed source; this is
    // distinct from buildIdentity.bound (OCI/build attestation).
    const identity = health.runtimeIdentity;
    if (health.status === 'ok' && identity?.evidence === 'RENDER_DEPLOYMENT_ENVIRONMENT' &&
        /^[0-9a-f]{40}$/.test(identity.sourceSha || '')) {
      runtimeIdentity = { status: 'RUNTIME_VERIFIED', sourceSha: identity.sourceSha,
        evidence: 'RENDER_DEPLOYMENT_ENVIRONMENT' };
    }
  });
  // Only the known pre-Stage-A deployment serves the original full manifest.
  // Manual checks and unverified runtimes always require the new sitemap.
  const baseline = pullRequestPreview && runtimeIdentity.sourceSha === '42d22cd14ee7e95be19069be0d169c8723f484f4';
  await get('/sitemap.xml', (_response, body) => {
    const locations = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
    const expected = SEO_CONTENT_MANIFEST.filter(entry => !localePreviews.has(entry.path) &&
      (baseline || isSitemapEligiblePath(entry.path)));
    const unique = new Set(locations);
    add('/sitemap.xml', 'EXACT_INDEX_ALLOWLIST', locations.length === expected.length &&
      unique.size === locations.length && expected.every(entry => unique.has(entry.canonical)));
  });
  let commerce = { checkoutConfigured: false, purchaseEvidence: 'NOT_PROVEN', marketplaceReady: false };
  await get('/api/billing/subscriptions/readiness', (_response, body) => {
    const data = JSON.parse(body);
    add('/api/billing/subscriptions/readiness', 'SUBSCRIPTION_CONTRACT', data.schema === 'CAPITAL_AI_SUBSCRIPTION_COMMERCE_READINESS@1');
    commerce.checkoutConfigured = data.enabled === true;
  });
  await get('/api/cads/commerce/readiness', (_response, body) => {
    const data = JSON.parse(body);
    add('/api/cads/commerce/readiness', 'CADS_CONTRACT', data.schema === 'CAPITAL_AI_CADS_COMMERCE_READINESS@1');
    commerce.marketplaceReady = data.githubMarketplace?.runtimeReady === true;
  });
  return {
    schema: 'CAPITAL_AI_PUBLIC_PRODUCTION_READBACK@1', observedAt: new Date().toISOString(),
    origin: target.origin, scope: full ? 'ALL_INDEX_ROUTES' : 'STATIC_AND_TWO_VOCABULARY_SAMPLES',
    fetchedIndexRoutes: entries.length, seoStatus: checks.some(check => check.status === 'FAIL') ? 'FAIL' : 'PASS',
    sitemapExpectation: baseline ? 'PRE_STAGE_A' : 'STAGE_A',
    localeDeployment: localePreviews.size ? 'NOT_DEPLOYED' : 'CHECKED',
    healthReadback, runtimeIdentity, commerce, productionReady: false, checks,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const value = (flag) => {
      const index = args.indexOf(flag);
      if (index < 0) return undefined;
      if (!args[index + 1] || args[index + 1].startsWith('--')) throw new Error(`missing_${flag}_value`);
      return args[index + 1];
    };
    const report = await productionReadback({ origin: value('--origin'), full: args.includes('--full'), allowLocalePreview: args.includes('--allow-locale-preview'),
      pullRequestPreview: process.env.GITHUB_EVENT_NAME === 'pull_request' });
    if (args.includes('--markdown')) report.markdown = await markdownReadback();
    if (args.includes('--public-content')) report.publicContent = await publicContentReadback({origin:value('--origin')});
    const output = value('--output');
    if (output) await writeFile(output, JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.seoStatus === 'PASS' && (!report.markdown || report.markdown.status === 'PASS') && (!report.publicContent || report.publicContent.status === 'PASS') ? 0 : 1;
  } catch {
    console.error('PUBLIC_READBACK_FAILED');
    process.exitCode = 1;
  }
}
