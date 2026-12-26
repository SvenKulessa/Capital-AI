import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const checks = {
  'hero-universe-desktop.webp': '9433f67916217a50ef5e3cff79e93559f45e48f3bfc244aace67d22227896bbc',
  'hero-universe-tablet.webp': 'eb7177ff4976c73c07025119e5711c6f282d1cb59550176579dbc4774e2ab189',
  'hero-universe-mobile.webp': '5e8f68fe961efb42120d95d5075f6d0a5060fbcd76c75c68132d78b74d815b82',
  'hero-universe-globe.webp': 'd510ac752e79314d69475a7645c554625b86ed676b0b04aabbc2869599de8eb4',
};

test('Universe raster assets are version-bound WebP', () => {
  for (const [name, sha] of Object.entries(checks)) {
    const bytes = read('public/branding/universe/' + name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha, name);
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
});

test('vector identity uses authored orbits without external image dependencies', () => {
  const svg = read('public/branding/universe/hero-universe-orbit.svg').toString();
  assert.match(svg, /<title id="title">/);
  assert.match(svg, /class="orbit-rings"/);
  assert.match(svg, /prefers-reduced-motion/);
  assert.doesNotMatch(svg, /<script|<image|xlink:href|<foreignObject/i);
});

test('homepage uses shared 3D brand artwork with a static fallback and preserves CTA handlers', () => {
  const hero = read('src/components/Hero.tsx').toString();
  const globe = read('src/components/BrandGlobe.tsx').toString();
  assert.doesNotMatch(hero, /hero-universe-orbit.svg/);
  assert.match(hero, /<BrandGlobe paused=\{false\}/);
  assert.doesNotMatch(hero, /hero-globe-pause|globePaused/);
  assert.match(globe, /src=\{BRAND_GLOBE.asset\}/);
  assert.match(globe, /reducedMotion !== false/);
  assert.match(hero, /id="hero-open-learning-link" href="\/learning"/);
  assert.match(hero, /id="hero-start-analysis-btn" href="\/marketscreener"/);
  assert.match(read('src/features/home/HomePage.tsx').toString(), /onClick=\{onStartProductTour\}/);
  assert.doesNotMatch(hero, /glowing_earth_nodes_1789997454893.jpg/);
});

test('Media Studio respects existing draft publishing boundary and points to new brand image', () => {
  const media = read('src/platform/SocialMediaEngine/Editing/MediaStudioTemplates.ts').toString();
  assert.match(media, /CAPITAL_AI_UNIVERSE_BRAND_ASSETS/);
  assert.match(media, /reference: `public\$\{BRAND_GLOBE.asset\}`/);
  assert.match(media, /sha256: BRAND_GLOBE.assetSha256/);
  assert.match(media, /mimeType: 'image\/webp'/);
  assert.match(media, /publishReady: false/);
});

import { assertLocalizedHero } from '../src/i18n/heroBrowserReadback.fixture.mjs';
import { canonicalHubTarget } from '../shared/hub-routes.mjs';

test('current localized hero readback accepts current copy but rejects incorrect translation, links and fallback', () => {
  const html = '<html lang="de"><div id="header-language-switcher"></div><section class="capital-ai-hero"><h1 id="public-hero-title">Finanzmärkte verstehen. Daten nachvollziehbar einordnen.</h1><a id="hero-open-learning-link" href="/learning">Learning HUB</a><a id="hero-start-analysis-btn" href="/marketscreener">Analytics HUB</a></section><main id="capital-ai-bootstrap-fallback" hidden></main></html>';
  assert.doesNotThrow(() => assertLocalizedHero(html, 'de'));
  for (const bad of [html.replace('Finanzmärkte verstehen.', 'Marktnews'), html.replace('Daten nachvollziehbar einordnen.', 'Andere Sprache'), html.replace('href="/learning"', 'href="/login"'), html.replace(' hidden>', '>'), html.replace('lang="de"', 'lang="en"')]) {
    assert.throws(() => assertLocalizedHero(bad, 'de'));
  }
});

test('legacy Learning offer links resolve to overview; glossary and quiz retain distinct public routes', () => {
  assert.equal(canonicalHubTarget('/learning?tab=glossar#learning-offer'), '/learning#learning-offer');
  assert.equal(canonicalHubTarget('/learning/glossar#learning-offer'), '/learning#learning-offer');
  assert.equal(canonicalHubTarget('/learning?tab=glossar'), '/learning/glossar');
  assert.equal(canonicalHubTarget('/learning?tab=quiz'), '/learning/quiz');
});
