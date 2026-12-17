import test from 'node:test';
import assert from 'node:assert/strict';
import { BRAND_COLORS, HUB_BRANDING, hubBrandForRoute } from '../shared/hub-branding.mjs';
import { canonicalHubTarget, hubRouteForPath } from '../shared/hub-routes.mjs';

test('Social HUB has own unused pink brand colour', () => {
  assert.equal(HUB_BRANDING.social.color, BRAND_COLORS.pink);
  assert.equal(hubBrandForRoute('/social'), 'social');
  assert.equal(hubBrandForRoute('/social/lizenzen'), 'social');
  assert.notEqual(HUB_BRANDING.social.color, HUB_BRANDING.learning.color);
});
test('Canonical Social HUB routes and unknown-route isolation', () => {
  for (const [tab,slug] of [['overview','uebersicht'],['studio','studio'],['news','news'],['licenses','lizenzen']]) {
    assert.equal(canonicalHubTarget('/social?tab='+tab), '/social/'+slug);
    assert.equal(hubRouteForPath('/social/'+slug)?.hub, '/social');
  }
  assert.equal(hubRouteForPath('/social/secret'), null);
});

import { readFileSync as readHubSource } from 'node:fs';
test('News HUB filters reuse HUB styling and contextual icons',()=>{const page=readHubSource(new URL('../src/features/social/SocialHubPage.tsx',import.meta.url),'utf8');assert.match(page,/className="hub-tab-strip"/);assert.match(page,/aria-pressed=\{hub===id\}/);assert.match(page,/config\?\.icon/);assert.match(page,/News HUB/);});
