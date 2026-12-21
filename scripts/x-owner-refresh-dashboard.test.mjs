// Regression guard: the X owner refresh must stay selectable only inside
// the private owner dashboard and must reuse the existing server endpoints
// backed by server/social-media/owner-token-refresh.mjs. No token handling,
// no adapter activation and no posting may creep into the browser panel.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { classifyXRefreshResponse } from '../src/components/xOwnerRefreshModel.ts';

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

test('refresh cannot report success from failed HTTP responses or warrant a status readback', () => {
  const expiresAt = '2026-12-22T00:00:00Z';
  for (const httpStatus of [201, 400, 401, 403, 429, 500, 503]) {
    assert.deepEqual(classifyXRefreshResponse(httpStatus, { status: 'connected', expiresAt }),
      { status: 'unavailable', expiresAt: null });
  }
  assert.deepEqual(classifyXRefreshResponse(200, { status: 'connected', expiresAt }),
    { status: 'connected', expiresAt });
  assert.match(panel, /if \(status === 'connected'\).*?await refreshStatus\(channel\)/s);
});

test('maps cost rejection and expected error codes without inventing success', () => {
  assert.equal(classifyXRefreshResponse(403, { error: 'social_x_paid_read_not_approved' }).status, 'paid_read_not_approved');
  assert.equal(classifyXRefreshResponse(429, { status: 'retry_later' }).status, 'retry_later');
  assert.equal(classifyXRefreshResponse(409, { status: 'reconnect_required' }).status, 'reconnect_required');
  assert.equal(classifyXRefreshResponse(503, { status: 'reconnect_required' }).status, 'reconnect_required');
  assert.equal(classifyXRefreshResponse(503, { status: 'not_refreshed' }).status, 'not_refreshed');
  assert.equal(classifyXRefreshResponse(200, null).status, 'unavailable');
  assert.equal(classifyXRefreshResponse(200, { error: 'social_x_paid_read_not_approved' }).status, 'unavailable');
  assert.match(panel, /Beim Öffnen wird der gespeicherte\s+Verbindungsstatus angezeigt/);
  assert.match(panel, /Nur der manuell gestartete Refresh/);
});
