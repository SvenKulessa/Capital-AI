import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';

import { SEO_CONTENT_MANIFEST } from '../shared/seo-content-manifest.mjs';
import { calculateSeoSourceProvenanceUpdate } from './refresh-seo-source-provenance.mjs';
import {
  SEO_SOURCE_ARTIFACTS,
  seoSourceSetKey,
} from '../shared/seo-source-provenance.mjs';
import { renderLearningLandingFallback } from '../shared/learning-journey.mjs';

test('learning HTTP content remains provenance-bound independently of CI runtime identity', () => {
  const entry = SEO_CONTENT_MANIFEST.find(item => item.path === '/learning');
  assert.ok(entry.sourceRefs.includes('shared/learning-journey.mjs'));
  assert.ok(entry.sourceRefs.includes('src/features/learning/LearningPurchase.tsx'));
  assert.ok(entry.sourceRefs.includes('src/data/vocabularyOffer.ts'));
  assert.equal(Object.hasOwn(SEO_SOURCE_ARTIFACTS, 'server/index.mjs'), false);
  for (const page of SEO_CONTENT_MANIFEST.filter(item => item.sourceRefs.includes('shared/vocabulary-metadata.mjs'))) {
    assert.ok(page.sourceRefs.includes('shared/architecture-governance-vocabulary.mjs'), `${page.path}: glossary definitions must contribute to content identity`);
  }
  const html = renderLearningLandingFallback('<ScRiPt>alert("untrusted")</ScRiPt>');
  assert.doesNotMatch(html, /<script\b/i);
  assert.match(html, /&lt;script&gt;/i);
  assert.match(html, /id="gewichtung"/);
  assert.match(html, /learning-offer/);
  assert.doesNotMatch(html, /id="quant-learning-demo"|Quant-Karteikarte · kostenlose Demo/);
});

test('SEO-01 source blob and SHA-256 provenance fails closed on source drift', async () => {
  for (const [sourcePath, expected] of Object.entries(SEO_SOURCE_ARTIFACTS)) {
    const bytes = await readFile(new URL(`../${sourcePath}`, import.meta.url));
    const gitBlobSha = createHash('sha1')
      .update(`blob ${bytes.length}\0`)
      .update(bytes)
      .digest('hex');
    const contentSha256 = createHash('sha256').update(bytes).digest('hex');
    assert.equal(gitBlobSha, expected.sourceBlobSha, `${sourcePath}: git blob SHA drift`);
    assert.equal(contentSha256, expected.contentSha256, `${sourcePath}: SHA-256 drift`);
  }

  for (const entry of SEO_CONTENT_MANIFEST) {
    const material = [...entry.sourceRefs]
      .sort()
      .map((sourcePath) => {
        const source = SEO_SOURCE_ARTIFACTS[sourcePath];
        assert.ok(source, `${entry.path}: unknown source ${sourcePath}`);
        return `${sourcePath}\n${source.sourceBlobSha}\n${source.contentSha256}`;
      })
      .join('\n--\n');
    const digest = createHash('sha256').update(material).digest('hex');
    assert.equal(entry.contentDigest, `sha256:${digest}`, `${entry.path}: source-set digest drift`);
    assert.equal(seoSourceSetKey(entry.sourceRefs), [...entry.sourceRefs].sort().join('|'));
  }
});

test('SEO provenance refresh stays deterministic and does not alter tracked sources in CI', async () => {
  const { original, updated, changed } = await calculateSeoSourceProvenanceUpdate();
  assert.equal(changed, false);
  assert.equal(updated, original);
});

test('homepage learning offers are distinct and the new card is provenance-bound', async () => {
  const cardPath = 'src/components/LearningSeriesCard.tsx';
  const home = SEO_CONTENT_MANIFEST.find(entry => entry.path === '/');
  assert.ok(home.sourceRefs.includes(cardPath));
  assert.equal(home.sourceBlobShas[cardPath], SEO_SOURCE_ARTIFACTS[cardPath].sourceBlobSha);
  const card = await readFile(new URL('../' + cardPath, import.meta.url), 'utf8');
  assert.match(card, /5 Lernvideos auf Gumroad ansehen/);
  assert.match(card, /5 Compact-Arbeitsblätter auf eduki ansehen/);
  assert.match(card, /https:\/\/kulessa\.gumroad\.com\/l\/vguua/);
  assert.match(card, /https:\/\/eduki\.com\/de\/material\/2718443\//);
  assert.match(card, /Preise und Angebotsdetails im jeweiligen Shop/);
  assert.match(card, /58,31 € inkl\. MwSt\. in Deutschland \(49 € Grundpreis auf Gumroad; Endpreis je nach Land im Checkout\)/);
  assert.match(card, />\s*5 Lernvideos auf Gumroad ansehen\s*<\/a>/);
  assert.doesNotMatch(card, /49 € einmalig auf Gumroad|5 Lernvideos auf Gumroad ansehen[^<]*€/);
  assert.doesNotMatch(card, /capitalai\.gumroad\.com\/l\/ekkvc/);
});
