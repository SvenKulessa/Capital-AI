// Local, isolated built-app QA. This is not a screen-reader or production certification.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chromium } from '../../deploy/browser-qa/node_modules/playwright-core/index.mjs';

const origin = 'http://127.0.0.1:17871';
const chrome = process.env.CAPITAL_AI_CHROME_BIN;
assert.ok(chrome, 'Local Chromium binary required');
const qaRequire = createRequire(new URL('../../deploy/browser-qa/package.json', import.meta.url));
const axe = qaRequire.resolve('axe-core/axe.min.js');
const browser = await chromium.launch({ executablePath: chrome, headless: true });
const findings = [];
const checks = [];

async function setup(page, pathname) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  const result = await page.goto(origin + pathname, { waitUntil: 'domcontentloaded' });
  assert.equal(result?.status(), 200, pathname);
  const cookie = page.getByRole('button', { name: 'Nur notwendige', exact: true });
  if (await cookie.isVisible()) await cookie.click();
}
async function audit(page, label, selector, width) {
  await page.locator(selector).waitFor({ state: 'visible' });
  const result = await page.evaluate(async sel => {
    const report = await window.axe.run({ include: [sel] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] });
    return report.violations.map(({ id, impact, nodes }) => ({ id, impact, nodes: nodes.map(({ target }) => target) }));
  }, selector);
  const fits = await page.locator(selector).evaluate(node => {
    const rect = node.getBoundingClientRect();
    return rect.left >= -1 && rect.right <= document.documentElement.clientWidth + 1 && node.scrollWidth <= node.clientWidth + 1;
  });
  checks.push({ label, width, fits });
  if (!fits) findings.push({ label, width, id: 'horizontal-overflow' });
  findings.push(...result.map(issue => ({ label, width, ...issue })));
}

try {
  for (const width of [320, 390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', locale: 'de-DE' });
    try {
      await page.addInitScript({ path: axe });
      await setup(page, '/social/news');
      await audit(page, 'News HUB', '[aria-labelledby="news-hub-release-title"]', width);

      await setup(page, '/studio?tab=content');
      const gallery = page.getByText('5 Hintergründe für Website-Inhalte', { exact: true });
      await gallery.focus();
      await gallery.press('Enter');
      await gallery.evaluate(node => node.closest('details').setAttribute('data-qa-editorial-gallery', ''));
      await audit(page, 'Content Studio · Hintergrund-Galerie', '[data-qa-editorial-gallery]', width);

      await setup(page, '/pricing');
      await audit(page, 'Preise · Dialog', '[role="dialog"][aria-labelledby="pricing-dialog-title"]', width);
    } finally { await page.close(); }
  }
  console.log(JSON.stringify({ browser: browser.version(), checks, findings }, null, 2));
  assert.deepEqual(findings, [], 'Fix accessibility/overflow findings; do not silently suppress them');
} finally { await browser.close(); }
