// Regression guard: the X owner refresh must stay selectable only inside
// the private owner dashboard and must reuse the existing server endpoints
// backed by server/social-media/owner-token-refresh.mjs. No token handling,
// no adapter activation and no posting may creep into the browser panel.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const panel = readFileSync(
  new URL('../src/components/XOwnerRefreshPanel.tsx', import.meta.url), 'utf8');
const dashboard = readFileSync(
  new URL('../src/components/RenderOwnerDashboardPage.tsx', import.meta.url), 'utf8');

test('panel is mounted in the private owner dashboard only', () => {
  assert.match(dashboard, /import \{ XOwnerRefreshPanel \} from '\.\/XOwnerRefreshPanel';/);
  assert.match(dashboard, /<XOwnerRefreshPanel \/>/);
  // Mounted inside the owner-only branch of the dashboard page.
  const ownerGate = dashboard.indexOf("session.account.iamRole === 'owner'");
  const panelMount = dashboard.indexOf('<XOwnerRefreshPanel />');
  assert.ok(ownerGate >= 0 && panelMount > ownerGate);
});

test('panel uses the existing owner refresh and status endpoints', () => {
  for (const path of [
    '/api/social-media/x/account/status',
    '/api/social-media/x/account/refresh',
    '/api/social-media/x/publish/account/status',
    '/api/social-media/x/publish/account/refresh',
  ]) {
    assert.ok(panel.includes(path), `missing endpoint ${path}`);
  }
  assert.match(panel, /method: 'POST'/);
  assert.match(panel, /credentials: 'same-origin'/);
});

test('panel shows connected and reconnect_required states honestly', () => {
  assert.match(panel, /connected · verbunden/);
  assert.match(panel, /reconnect_required · Neu-Verbindung nötig/);
  assert.match(panel, /NOT_PROVEN/);
});

test('panel never handles tokens, secrets or adapter activation', () => {
  for (const forbidden of [
    'access_token', 'refresh_token', 'client_secret', 'Authorization',
    'localStorage', 'sessionStorage',
  ]) {
    assert.ok(!panel.includes(forbidden), `forbidden browser handling: ${forbidden}`);
  }
  assert.match(panel, /kein Publisher-Adapter per Schalter aktiviert/);
  assert.match(panel, /es wird nichts gepostet/);
});
