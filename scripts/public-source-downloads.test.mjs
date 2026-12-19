import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

test('retired public downloads are absent from the source and build', () => {
  for (const path of ['public/documentation/domains.html', 'public/downloads/blueprints/HYBRID.md', 'public/public-agent-guide.md',
    'public/downloads/market-screener-hub-open-source.html','public/downloads/capital-ai-byok-presentation.html']) {
    assert.equal(existsSync(new URL('../' + path, import.meta.url)), false, path);
  }
  const dockerignore = readFileSync(new URL('../.dockerignore', import.meta.url), 'utf8');
  assert.doesNotMatch(dockerignore, /!public\/downloads\/CAPITAL-AI_(?:Market-Screener-Hub_Open-Source-SOURCES|DOCUMENTATION_PROVENANCE)/);
});
