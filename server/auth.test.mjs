import { TERMS_VERSION, PRIVACY_NOTICE_VERSION } from '../shared/legal-identity.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from './index.mjs';
import { getKpiRuntime } from './kpi-to-roi-runtime.mjs';

function callbackRequestPath(value) {
  const url = new URL(value);
  url.searchParams.set('code', 'test-code');
  return url.pathname + url.search;
}

function sessionCookieHeader(response) {
  return response.headers.getSetCookie()
    .filter(value => value.startsWith('__Host-capital_session_'))
    .map(value => value.split(';')[0])
    .join('; ');
}

async function harness(envOverrides = {}, simulatorStore = new Map(), runtimeOptions = {}) {
  const env = {
    SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    SUPABASE_SECRET_KEY: 'sb_secret_test_0123456789012345678901234567890123456789',
    AUTH_COOKIE_SIGNING_SECRET: 'test-cookie-signing-secret-0123456789abcdef',
    PUBLIC_APP_ORIGIN: 'https://capital.example',
    TELEGRAM_BOT_TOKEN: '12345:offline_test_placeholder_only',
    TELEGRAM_CHAT_ID: '-100123',
    TELEGRAM_ALLOWED_SUBJECTS: 'owner-subject',
    ...envOverrides,
  };
  const state = {
    subject: 'owner-subject',
    tokenCalls: 0,
    signupCalls: 0,
    signupReply: undefined,
    refreshCalls: 0,
    challenge: '',
    deliveries: [],
    authAudit: [],
    consentWrites: [],
    rejectConsentWrites: false,
    privacyRequests: [],
    rejectPrivacyWrites: false,
  };

  const user = () => ({
    id: state.subject,
    email: `${state.subject}@example.test`,
    user_metadata: { full_name: state.subject === 'owner-subject' ? 'Test Owner' : 'Second User' },
    ...(state.mfaFactorStatus ? { factors: [{
      id: '11111111-1111-4111-8111-111111111111',
      factor_type: 'totp', status: state.mfaFactorStatus,
    }] } : {}),
  });

  const tokenPayload = () => ({
    access_token: state.aal2
      ? `access-${state.subject}-${state.tokenCalls}.${Buffer.from(JSON.stringify({ aal: 'aal2' })).toString('base64url')}.offline-test`
      : `access-${state.subject}-${state.tokenCalls}`,
    refresh_token: `refresh-${state.subject}-${state.tokenCalls}`,
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: user(),
  });

  const upstream = async (url, options = {}) => {
    assert.equal(options.redirect, 'error');
    const target = new URL(String(url));

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/auth/v1/token') {
      const grant = target.searchParams.get('grant_type');
      state.tokenCalls += 1;
      if (grant === 'password') {
        const body = JSON.parse(String(options.body || '{}'));
        if (body.password === 'wrong') return Response.json({ error: 'invalid_credentials' }, { status: 400 });
        return Response.json(tokenPayload());
      }
      if (grant === 'pkce') {
        const body = JSON.parse(String(options.body || '{}'));
        assert.equal(body.auth_code, 'test-code');
        assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'), state.challenge);
        return Response.json(tokenPayload());
      }
      if (grant === 'refresh_token') {
        state.refreshCalls += 1;
        return Response.json(tokenPayload());
      }
      throw new Error(`Unexpected grant: ${grant}`);
    }

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/auth/v1/signup') {
      state.signupCalls += 1;
      const body = JSON.parse(String(options.body || '{}'));
      assert.match(target.searchParams.get('redirect_to') || '', /^https:\/\/capital\.example\/$/);
      assert.equal(body.email, `${state.subject}@example.test`);
      assert.equal(body.data?.full_name, 'Test Owner');
      assert.equal(body.data?.terms_version, TERMS_VERSION);
      assert.equal(body.data?.privacy_version, PRIVACY_NOTICE_VERSION);
      if (body.password === 'rejected-password') {
        return Response.json({ error: 'signup_rejected' }, { status: 422 });
      }
      return Response.json(state.signupReply === undefined ? tokenPayload() : state.signupReply);
    }

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/auth/v1/user') {
      assert.match(String(options.headers.Authorization || ''), /^Bearer access-/);
      return Response.json(user());
    }

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/auth/v1/factors') {
      if (state.rejectMfaEnrollment) return Response.json({ error_code: 'mfa_totp_enroll_disabled', message: 'DO_NOT_EXPOSE_PROVIDER_PAYLOAD' }, { status: 422 });
      return Response.json({ id: '11111111-1111-4111-8111-111111111111', totp: {
        secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/test?secret=JBSWY3DPEHPK3PXP',
        qr_code: state.mfaQrCode ?? '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"></svg>',
      } });
    }

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/auth/v1/logout') {
      return new Response(null, { status: 204 });
    }

    if (target.origin === 'https://api.telegram.org') {
      state.deliveries.push(JSON.parse(options.body));
      return Response.json({ ok: true });
    }

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/rest/v1/user_consents') {
      assert.equal(options.method, 'POST');
      assert.match(String(options.headers.Authorization || ''), /^Bearer sb_secret_/);
      assert.equal(options.headers.Prefer, 'resolution=ignore-duplicates,return=minimal');
      assert.equal(target.searchParams.get('on_conflict'), 'user_id,consent_type,document_version');
      state.consentWrites.push(JSON.parse(String(options.body)));
      return new Response(null, { status: state.rejectConsentWrites ? 503 : 201 });
    }


    if (target.origin === 'https://project.supabase.co' && target.pathname === '/rest/v1/privacy_requests') {
      assert.match(String(options.headers.Authorization || ''), /^Bearer sb_secret_/);
      assert.match(String(options.headers.apikey || ''), /^sb_secret_/);
      if (options.method === 'POST') {
        if (state.rejectPrivacyWrites) return Response.json({ error: 'upstream_unavailable' }, { status: 503 });
        const body = JSON.parse(String(options.body));
        assert.equal(body.user_id, state.subject);
        assert.ok(['access', 'rectification', 'erasure', 'restriction', 'objection', 'portability'].includes(body.request_type));
        const row = {
          id: '11111111-2222-4333-8444-' + String(state.privacyRequests.length + 1).padStart(12, '0'),
          ...body,
          status: 'received', created_at: '2026-10-10T06:00:00Z', due_at: '2026-11-10T06:00:00Z',
        };
        state.privacyRequests.push(row);
        return Response.json([row], { status: 201 });
      }
      assert.equal(options.method || 'GET', 'GET');
      const userFilter = target.searchParams.get('user_id');
      let rows = state.privacyRequests.filter(row => userFilter === 'eq.' + row.user_id);
      const typeFilter = target.searchParams.get('request_type');
      if (typeFilter) rows = rows.filter(row => typeFilter === 'eq.' + row.request_type);
      if (target.searchParams.get('status')) rows = rows.filter(row => ['received', 'identity_verified', 'in_progress'].includes(row.status));
      return Response.json(rows.slice(0, Number(target.searchParams.get('limit') || 20)));
    }

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/rest/v1/profiles') {
      assert.match(String(options.headers.Authorization || ''), /^Bearer access-/);
      assert.equal(options.headers.apikey, 'sb_publishable_test');
      assert.equal(target.searchParams.get('id'), `eq.${state.subject}`);
      return Response.json([{ id: state.foreignProfile ? 'foreign-user' : state.subject, iam_role: state.iamRole ?? (state.subject === 'owner-subject' ? 'owner' : 'user') }]);
    }

    if (target.origin === 'https://project.supabase.co' && target.pathname === '/rest/v1/subscriptions') {
      assert.match(String(options.headers.Authorization || ''), /^Bearer access-/);
      assert.equal(options.headers.apikey, 'sb_publishable_test');
      assert.equal(target.searchParams.get('user_id'), `eq.${state.subject}`);
      if (state.rejectSubscription) return new Response('{}', {status:503});
      return Response.json([{
        user_id: state.subject,
        tier: state.tier || (state.subject === 'owner-subject' ? 'Enterprise' : 'Free'),
        status: state.subscriptionStatus ?? ((state.tier && state.tier !== 'Free') || state.subject === 'owner-subject' ? 'active' : 'free'),
        current_period_end: state.subscriptionEnd ?? (['Pro', 'Enterprise'].includes(state.tier) || state.subject === 'owner-subject'
          ? new Date(Date.now() + 60 * 60 * 1000).toISOString() : null),
      }]);
    }

    if (target.origin === 'https://project.supabase.co' &&
        target.pathname === '/rest/v1/rpc/capital_ai_simulator_scenarios') {
      // This is an offline replica of the already-applied service-role RPC contract.
      assert.match(String(options.headers?.apikey), /^sb_secret_/);
      const args = JSON.parse(String(options.body));
      const rows = simulatorStore.get(args._user_id) || [];
      if (args._action === 'list') return Response.json({
        limit: 10, scenarios: rows.map(item => ({
          id: item.id, createdAt: '2026-10-13T00:00:00Z', scenario: item.payload,
        })),
      });
      if (args._action === 'create') {
        if (rows.length >= 10) return Response.json({ error: 'limit_reached' });
        rows.push({ id: args._id, payload: args._payload });
        simulatorStore.set(args._user_id, rows);
        return Response.json({ id: args._id, scenario: args._payload });
      }
      if (args._action === 'delete') {
        simulatorStore.set(args._user_id, rows.filter(row => row.id !== args._id));
        return Response.json({ deleted: rows.length > simulatorStore.get(args._user_id).length });
      }
      throw new Error('Unexpected simulator action');
    }

    throw new Error(`Unexpected network access: ${target.href}`);
  };

  const root = await mkdtemp(path.join(tmpdir(), 'capital-auth-'));
  await writeFile(path.join(root, 'index.html'), '<html>offline</html>');
  const server = createApp(root, {
    env,
    fetchImpl: upstream,
    audit: message => state.authAudit.push(String(message)),
    ...runtimeOptions,
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  const request = (url, options = {}) => fetch(base + url, { redirect: 'manual', ...options });

  const completeEmail = async (password = 'valid-password') => {
    const response = await request('/api/auth/login/email', {
      method: 'POST',
      headers: {
        Origin: 'https://capital.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: `${state.subject}@example.test`, password }),
    });
    assert.equal(response.status, 200);
    const cookie = sessionCookieHeader(response);
    assert.match(cookie, /__Host-capital_session_count=/);
    assert.match(response.headers.getSetCookie().join('\n'), /HttpOnly; Secure; SameSite=Lax/);
    return cookie;
  };

  const beginGoogle = async (route = '/api/auth/login/google?next=%2F', options = {}) => {
    const response = await request(route, options);
    assert.equal(response.status, 303);
    const target = new URL(response.headers.get('location'));
    assert.equal(target.origin, 'https://project.supabase.co');
    assert.equal(target.pathname, '/auth/v1/authorize');
    assert.equal(target.searchParams.get('provider'), 'google');
    assert.equal(target.searchParams.get('code_challenge_method'), 's256');
    state.challenge = target.searchParams.get('code_challenge');
    const callback = new URL(target.searchParams.get('redirect_to'));
    if (route.startsWith('/api/auth/login/google')) assert.equal(callback.search, '', 'web PKCE callback must have a stable allowlisted URL');
    const pkceCookie = response.headers.getSetCookie()
      .find(value => value.startsWith('__Host-capital_pkce='))
      .split(';')[0];
    return { callback, pkceCookie, target };
  };

  const completeGoogle = async () => {
    const start = await beginGoogle();
    const response = await request(
      callbackRequestPath(start.callback),
      { headers: { cookie: start.pkceCookie } },
    );
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), '/');
    return sessionCookieHeader(response);
  };

  const stop = async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  };

  return { env, state, request, completeEmail, beginGoogle, completeGoogle, stop, server };
}

test('unconfigured Supabase auth fails closed without fake authentication', async () => {
  const h = await harness({ SUPABASE_PUBLISHABLE_KEY: '' });
  try {
    assert.equal((await h.request('/api/auth/login')).status, 503);
    assert.deepEqual(await (await h.request('/api/auth/session')).json(), {
      configured: false,
      authenticated: false,
      user: null,
    });
  } finally {
    await h.stop();
  }
});

test('Supabase email login is same-origin, backend-owned and returns a landing-page session', async () => {
  const h = await harness();
  try {
    assert.equal((await h.request('/api/auth/login/email', {
      method: 'POST',
      headers: { Origin: 'https://attacker.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'owner-subject@example.test', password: 'valid-password' }),
    })).status, 403);

    const cookie = await h.completeEmail();
    const sessionResponse = await h.request('/api/auth/session', { headers: { cookie } });
    assert.equal(sessionResponse.status, 200);
    const session = await sessionResponse.json();
    assert.equal(session.authenticated, true);
    assert.equal(session.user.id, 'owner-subject');
    assert.equal(session.user.subject, 'owner-subject');
    assert.equal(session.account.available, true);
    assert.equal(session.account.iamRole, 'owner');
    assert.equal(session.account.subscription.tier, 'Enterprise');
    assert.equal(session.account.subscription.status, 'active');
    assert.deepEqual(session.account.badges, [
      { id: 'owner', label: 'OWNER', asset: '/branding/badges/owner.svg' },
    ]);
    assert.equal(JSON.stringify(session).includes('access-'), false);
    assert.equal(JSON.stringify(session).includes('refresh-'), false);
    assert.deepEqual(h.state.authAudit, ['Supabase authentication verified at password_login']);
  } finally {
    await h.stop();
  }
});

test('Control Center is server-side owner-only and fails closed', async () => {
  const h = await harness();
  try {
    assert.equal((await h.request('/control-center')).status, 404);
    assert.equal((await h.request('/roadmap')).status, 404);

    const ownerCookie = await h.completeEmail();
    assert.equal((await h.request('/control-center', { headers: { cookie: ownerCookie } })).status, 200);
    assert.equal((await h.request('/roadmap', { headers: { cookie: ownerCookie } })).status, 200);

    h.state.subject = 'user-subject';
    const userCookie = await h.completeEmail();
    assert.equal((await h.request('/control-center', { headers: { cookie: userCookie } })).status, 404);
    assert.equal((await h.request('/admin', { headers: { cookie: userCookie } })).status, 404);
    assert.equal((await h.request('/cost-center', { headers: { cookie: userCookie } })).status, 404);
  } finally {
    await h.stop();
  }
});

test('Supabase registration validates new passwords and creates a backend-owned session', async () => {
  const h = await harness();
  try {
    const invalid = await h.request('/api/auth/register', {
      method: 'POST',
      headers: {
        Origin: 'https://capital.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Test Owner',
        email: 'owner-subject@example.test',
        password: 'short',
        passwordConfirm: 'short',
        termsAccepted: true,
        privacyAcknowledged: true,
        marketingConsent: false,
      }),
    });
    assert.equal(invalid.status, 400);
    assert.equal(h.state.signupCalls, 0);

    const mismatch = await h.request('/api/auth/register', {
      method: 'POST',
      headers: {
        Origin: 'https://capital.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Test Owner',
        email: 'owner-subject@example.test',
        password: 'valid-password',
        passwordConfirm: 'different-password',
        termsAccepted: true,
        privacyAcknowledged: true,
        marketingConsent: false,
      }),
    });
    assert.equal(mismatch.status, 400);
    assert.equal((await mismatch.json()).error, 'passwords_do_not_match');
    assert.equal(h.state.signupCalls, 0);

    const missingConsent = await h.request('/api/auth/register', {
      method: 'POST',
      headers: {
        Origin: 'https://capital.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Test Owner',
        email: 'owner-subject@example.test',
        password: 'valid-password',
        passwordConfirm: 'valid-password',
        termsAccepted: false,
        privacyAcknowledged: true,
        marketingConsent: false,
      }),
    });
    assert.equal(missingConsent.status, 400);
    assert.equal((await missingConsent.json()).error, 'registration_consents_required');
    assert.equal(h.state.signupCalls, 0);

    const registered = await h.request('/api/auth/register', {
      method: 'POST',
      headers: {
        Origin: 'https://capital.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Test Owner',
        email: 'owner-subject@example.test',
        password: 'valid-password',
        passwordConfirm: 'valid-password',
        termsAccepted: true,
        privacyAcknowledged: true,
        marketingConsent: false,
      }),
    });
    assert.equal(registered.status, 200);
    const body = await registered.json();
    assert.equal(body.authenticated, true);
    assert.equal(h.state.signupCalls, 1);
    assert.match(sessionCookieHeader(registered), /__Host-capital_session_count=/);
  } finally {
    await h.stop();
  }
});

test('registration accepts GoTrue confirmation-only User responses without creating a session or exposing user data', async () => {
  const h = await harness();
  try {
    for (const reply of [
      { id: 'pending-user', email: 'PRIVATE_EMAIL', confirmation_sent_at: '2026-10-09T01:00:01Z' },
      { user: { id: 'pending-user', email: 'PRIVATE_EMAIL' } },
      // GoTrue also returns a sanitized bare User for repeated signup: same public result.
      { id: 'sanitized-user', identities: [] },
    ]) {
      h.state.signupReply = reply;
      const response = await h.request('/api/auth/register', {
        method: 'POST',
        headers: { Origin: 'https://capital.example', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test Owner', email: 'owner-subject@example.test',
          password: 'valid-password', passwordConfirm: 'valid-password',
          termsAccepted: true, privacyAcknowledged: true }),
      });
      assert.equal(response.status, 202);
      assert.deepEqual(await response.json(), { authenticated: false, confirmationRequired: true });
      assert.equal(response.headers.get('set-cookie'), null);
    }
    for (const reply of [null, {}, { id: 123 }, { user: {} },
      { id: 'bare-user', access_token: 'unexpected-access', refresh_token: 'unexpected-refresh' }]) {
      h.state.signupReply = reply;
      const response = await h.request('/api/auth/register', {
        method: 'POST',
        headers: { Origin: 'https://capital.example', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test Owner', email: 'owner-subject@example.test',
          password: 'valid-password', passwordConfirm: 'valid-password',
          termsAccepted: true, privacyAcknowledged: true }),
      });
      assert.equal(response.status, 422);
      assert.deepEqual(await response.json(), { error: 'registration_failed' });
      assert.equal(response.headers.get('set-cookie'), null);
    }
  } finally {
    await h.stop();
  }
});

test('Supabase Google PKCE binds callback to HttpOnly flow state and ends at landing page', async () => {
  const h = await harness();
  try {
    const start = await h.beginGoogle();
    const callbackUrl = callbackRequestPath(start.callback);
    assert.equal((await h.request(callbackUrl)).status, 400);

    const completed = await h.request(callbackUrl, { headers: { cookie: start.pkceCookie } });
    assert.equal(completed.status, 303);
    assert.equal(completed.headers.get('location'), '/');
    const cookie = sessionCookieHeader(completed);
    assert.match(cookie, /__Host-capital_session_count=/);
    assert.deepEqual(h.state.authAudit, ['Supabase authentication verified at oauth_callback']);
  } finally {
    await h.stop();
  }
});

test('Google OAuth provider denial returns to a safe login error without leaking provider params', async () => {
  const h = await harness();
  try {
    const start = await h.beginGoogle();
    const response = await h.request(
      '/api/auth/callback?error=access_denied&error_description=' + encodeURIComponent('private upstream detail'),
      { headers: { cookie: start.pkceCookie } },
    );
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), '/login?oauth_error=provider_rejected');
    assert.equal(sessionCookieHeader(response), '');
  } finally {
    await h.stop();
  }
});

test('Google signup rejects unconsented or cross-origin requests and records signed consent after verified PKCE', async () => {
  const h = await harness();
  const route = '/api/auth/login/google?next=%2F';
  const data = new URLSearchParams({ registration: 'true', termsAccepted: 'true', privacyAcknowledged: 'true', marketingConsent: 'false' });
  const options = { method: 'POST', headers: { Origin: 'https://capital.example', 'Content-Type': 'application/x-www-form-urlencoded' }, body: data.toString() };
  try {
    assert.equal((await h.request(route, { ...options, headers: { ...options.headers, Origin: 'https://attacker.example' } })).status, 403);
    assert.equal((await h.request(route, { ...options, body: new URLSearchParams({ registration: 'true', termsAccepted: 'false', privacyAcknowledged: 'true' }).toString() })).status, 400);
    assert.equal(h.state.consentWrites.length, 0);

    const start = await h.beginGoogle(route, options);
    const callback = callbackRequestPath(start.callback);
    const completed = await h.request(callback, { headers: { cookie: start.pkceCookie } });
    assert.equal(completed.status, 303);
    assert.match(sessionCookieHeader(completed), /__Host-capital_session_count=/);
    assert.deepEqual(h.state.consentWrites[0].map(row => [row.consent_type, row.granted, row.evidence_kind]), [
      ['terms', true, 'contract_acceptance'],
      ['privacy', true, 'acknowledgement'],
      ['marketing', false, 'consent'],
    ]);
    assert.equal(h.state.consentWrites[0].every(row => row.user_id === h.state.subject), true);
    assert.equal(h.state.consentWrites[0].find(row => row.consent_type === 'privacy').document_version, PRIVACY_NOTICE_VERSION);
    assert.equal(h.state.consentWrites[0].find(row => row.consent_type === 'terms').document_version, TERMS_VERSION);
  } finally {
    await h.stop();
  }
});

test('Google signup stays fail-closed if consent storage is unavailable', async () => {
  const h = await harness();
  const data = new URLSearchParams({ registration: 'true', termsAccepted: 'true', privacyAcknowledged: 'true' });
  try {
    const start = await h.beginGoogle('/api/auth/login/google', { method: 'POST', headers: { Origin: 'https://capital.example', 'Content-Type': 'application/x-www-form-urlencoded' }, body: data.toString() });
    h.state.rejectConsentWrites = true;
    const callback = callbackRequestPath(start.callback);
    const completed = await h.request(callback, { headers: { cookie: start.pkceCookie } });
    assert.equal(completed.status, 503);
    assert.equal((await completed.json()).error, 'registration_consent_persistence_failed');
    assert.equal(sessionCookieHeader(completed), '');
  } finally {
    await h.stop();
  }
});

test('logout rejects cross-origin mutation and clears the backend session', async () => {
  const h = await harness();
  try {
    const cookie = await h.completeEmail();
    assert.equal((await h.request('/api/auth/logout', {
      method: 'POST',
      headers: { cookie, Origin: 'https://attacker.example', 'Content-Type': 'application/json' },
      body: '{}',
    })).status, 403);
    assert.equal((await h.request('/api/auth/logout', {
      method: 'POST',
      headers: { cookie, Origin: 'https://capital.example', 'Content-Type': 'application/json' },
      body: '{}',
    })).status, 200);
  } finally {
    await h.stop();
  }
});

test('Telegram still requires an authenticated Supabase session, same origin and fixed recipient', async () => {
  const h = await harness();
  try {
    const send = (body, cookie = '', origin = 'https://capital.example') => h.request('/api/telegram/send', {
      method: 'POST',
      headers: { cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal((await send({ text: 'offline' })).status, 401);
    const cookie = await h.completeEmail();
    assert.equal((await send({ text: 'offline' }, cookie, 'https://attacker.example')).status, 403);
    assert.equal((await send({ text: 'offline', chat_id: 'attacker' }, cookie)).status, 400);
    assert.equal((await send({ text: '<b>Plain text only</b>' }, cookie)).status, 200);
    assert.deepEqual(h.state.deliveries[0], {
      chat_id: '-100123',
      text: '<b>Plain text only</b>',
      disable_web_page_preview: true,
    });
  } finally {
    await h.stop();
  }
});

test('Telegram authorization remains separate from login identity', async () => {
  const h = await harness({ TELEGRAM_ALLOWED_SUBJECTS: 'other-subject' });
  try {
    const cookie = await h.completeEmail();
    assert.equal((await h.request('/api/telegram/send', {
      method: 'POST',
      headers: { cookie, Origin: 'https://capital.example', 'Content-Type': 'application/json' },
      body: '{"text":"offline"}',
    })).status, 403);
    assert.equal(h.state.deliveries.length, 0);
  } finally {
    await h.stop();
  }
});

test('privacy export is isolated by the verified Supabase user and never exports session credentials', async () => {
  const h = await harness();
  try {
    assert.equal((await h.request('/api/privacy/export')).status, 401);
    const first = await h.completeEmail();
    h.state.subject = 'second-subject';
    const second = await h.completeEmail();

    for (const [cookie, subject] of [[first, 'owner-subject'], [second, 'second-subject']]) {
      const response = await h.request('/api/privacy/export', { headers: { cookie } });
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.subject.subject, subject);
      assert.equal(body.subject.issuer, 'https://project.supabase.co/auth/v1');
      assert.doesNotMatch(JSON.stringify(body), /access-|refresh-|sb_secret|__Host-capital/);
    }
  } finally {
    await h.stop();
  }
});

test('privacy request remains bounded and same-origin after Supabase migration', async () => {
  const h = await harness();
  try {
    const cookie = await h.completeEmail();
    const send = (body, origin = 'https://capital.example') => h.request('/api/privacy/requests', {
      method: 'POST',
      headers: { cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal((await send({ requestType: 'erasure' }, 'https://attacker.example')).status, 403);
    assert.equal((await send({ requestType: 'access', details: 'a'.repeat(2001) })).status, 400);
    assert.equal((await send({ requestType: 'erasure', user_id: 'another-account' })).status, 400);
    const response = await send({ requestType: 'erasure', details: 'Keine Geheimnisse' });
    assert.equal(response.status, 202);
    const body = await response.json();
    assert.equal(body.status, 'received');
    assert.equal(body.persisted, true);
    assert.equal(body.processing, 'managed_review');
    assert.match(body.request.id, /^[0-9a-f-]{36}$/);
    assert.equal(body.request.requestType, 'erasure');
    assert.equal(h.state.privacyRequests.length, 1);
    assert.equal(h.state.privacyRequests[0].user_id, 'owner-subject');
    const replay = await send({ requestType: 'erasure' });
    assert.equal(replay.status, 200);
    assert.equal((await replay.json()).alreadyExists, true);
    assert.equal(h.state.privacyRequests.length, 1);
    const listing = await h.request('/api/privacy/requests', { headers: { cookie } });
    assert.equal(listing.status, 200);
    const listBody = await listing.json();
    assert.equal(listBody.requests.length, 1);
    assert.equal(listBody.requests[0].id, body.request.id);
    assert.doesNotMatch(JSON.stringify(listBody), /Keine Geheimnisse|secret|details/);
    h.state.rejectPrivacyWrites = true;
    const failed = await send({ requestType: 'access' });
    assert.equal(failed.status, 503);
    assert.deepEqual(await failed.json(), { error: 'privacy_register_unavailable' });
    assert.equal(h.state.privacyRequests.length, 1);
    h.state.rejectPrivacyWrites = false;
    h.state.subject = 'second-subject';
    const secondCookie = await h.completeEmail();
    const secondHistory = await h.request('/api/privacy/requests', { headers: { cookie: secondCookie } });
    assert.equal(secondHistory.status, 200);
    assert.deepEqual((await secondHistory.json()).requests, [], 'cross-user history is always isolated');
    const secondRequest = await h.request('/api/privacy/requests', {
      method: 'POST',
      headers: { cookie: secondCookie, Origin: 'https://capital.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestType: 'erasure' }),
    });
    assert.equal(secondRequest.status, 202);
    assert.equal(h.state.privacyRequests[1].user_id, 'second-subject');
  } finally {
    await h.stop();
  }
});

test('mobile login keeps one-time verifier-bound transfer while using Supabase OAuth', async () => {
  const h = await harness();
  try {
    const verifier = 'm'.repeat(43);
    const transferChallenge = createHash('sha256').update(verifier).digest('base64url');
    const start = await h.beginGoogle('/api/auth/mobile-login?challenge=' + encodeURIComponent(transferChallenge));
    const callback = await h.request(
      callbackRequestPath(start.callback),
      { headers: { cookie: start.pkceCookie } },
    );
    assert.equal(callback.status, 303);
    const appRedirect = new URL(callback.headers.get('location'));
    assert.equal(appRedirect.protocol, 'capitalai-private:');
    assert.equal(appRedirect.hostname, 'auth');
    assert.equal(appRedirect.pathname, '/callback');
    const code = appRedirect.searchParams.get('code');
    assert.match(code, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(sessionCookieHeader(callback), '');

    const exchange = await h.request('/api/auth/mobile-exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, verifier }).toString(),
    });
    assert.equal(exchange.status, 303);
    assert.equal(exchange.headers.get('location'), '/');
    const cookie = sessionCookieHeader(exchange);
    assert.match(cookie, /__Host-capital_session_count=/);

    const replay = await h.request('/api/auth/mobile-exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ code, verifier }).toString(),
    });
    assert.equal(replay.status, 400);
  } finally {
    await h.stop();
  }
});

test('Market API rate limiting remains independent of spoofed forwarding headers', async () => {
  const h = await harness();
  try {
    for (let i = 0; i < 120; i += 1) {
      assert.equal((await h.request('/api/market/quote?symbol=INVALID', {
        headers: { 'X-Forwarded-For': `192.0.2.${i}` },
      })).status, 400);
    }
    assert.equal((await h.request('/api/market/quote?symbol=INVALID')).status, 429);
    // Exhausting the expensive quote bucket must not starve public batch reads.
    assert.notEqual((await h.request('/api/market/assets')).status, 429);
    assert.notEqual((await h.request('/api/market/values')).status, 429);
  } finally {
    await h.stop();
  }
});

test('web Google login ignores caller-controlled next targets and returns to landing page', async () => {
  const h = await harness();
  try {
    const start = await h.beginGoogle('/api/auth/login/google?next=%2Fcontrol-center');
    const response = await h.request(
      callbackRequestPath(start.callback),
      { headers: { cookie: start.pkceCookie } },
    );
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), '/');
  } finally {
    await h.stop();
  }
});

test('registration consent migration keeps optional marketing consent boolean and non-null', async () => {
  const sql = await readFile(
    new URL('../supabase/migrations/20261005155500_fix_registration_consent_null.sql', import.meta.url),
    'utf8',
  );
  assert.match(
    sql,
    /coalesce\(new\.raw_user_meta_data->>'marketing_consent', 'false'\) = 'true'/,
  );
  assert.match(
    sql,
    /coalesce\(new\.raw_user_meta_data->>'terms_accepted', 'false'\) = 'true'/,
  );
  assert.match(
    sql,
    /coalesce\(new\.raw_user_meta_data->>'privacy_acknowledged', 'false'\) = 'true'/,
  );
  assert.doesNotMatch(
    sql,
    /new\.raw_user_meta_data->>'marketing_consent' = 'true'/,
  );
});

test('Google login preserves only the allowlisted CADS Marketplace setup return path', async () => {
  const h = await harness();
  try {
    const safeNext = '/api/cads/marketplace/setup?installation_id=77';
    const safe = await h.beginGoogle('/api/auth/login/google?next=' + encodeURIComponent(safeNext));
    assert.equal(safe.callback.search, '');
    const safeResponse = await h.request(
      callbackRequestPath(safe.callback),
      { headers: { cookie: safe.pkceCookie } },
    );
    assert.equal(safeResponse.status, 303);
    assert.equal(safeResponse.headers.get('location'), safeNext);

    const unsafe = await h.beginGoogle('/api/auth/login/google?next=' + encodeURIComponent('https://evil.example/steal'));
    assert.equal(unsafe.callback.search, '');
    const unsafeResponse = await h.request(
      callbackRequestPath(unsafe.callback),
      { headers: { cookie: unsafe.pkceCookie } },
    );
    assert.equal(unsafeResponse.status, 303);
    assert.equal(unsafeResponse.headers.get('location'), '/');
  } finally {
    await h.stop();
  }
});


test('all eleven Control Center subpages enforce owner identity on direct document requests', async () => {
  const h = await harness();
  const paths = [
    '/control-center/roadmap',
    '/control-center/components',
    '/control-center/tools',
    '/control-center/observability',
    '/control-center/news',
    '/control-center/console',
    '/control-center/cockpit',
    '/control-center/team',
    '/control-center/cost_center',
    '/control-center/system',
    '/control-center/providers',
    '/control-center/licenses',
  ];
  try {
    for (const page of paths) {
      assert.equal((await h.request(page)).status, 404, page + ' anonymous');
    }

    const ownerCookie = await h.completeEmail();
    for (const page of paths) {
      assert.equal((await h.request(page, { headers: { cookie: ownerCookie } })).status, 200, page + ' owner');
    }

    h.state.subject = 'user-subject';
    const userCookie = await h.completeEmail();
    for (const page of paths) {
      assert.equal((await h.request(page, { headers: { cookie: userCookie } })).status, 404, page + ' non-owner');
    }
  } finally {
    await h.stop();
  }
});


test('native TOTP accepts large provider SVGs while keeping a bounded response and secrets out of audit logs', async () => {
  const h = await harness();
  try {
    const cookie = await h.completeEmail();
    const enroll = () => h.request('/api/auth/mfa/totp/enroll', {
      method: 'POST', headers: { cookie, Origin: 'https://capital.example', 'Content-Type': 'application/json' }, body: '{}',
    });
    // Supabase's QR writer emits one rect for every black AND white cell.
    const cell = '<rect x="3" y="3" width="3" height="3" style="fill:black;stroke:none" />';
    h.state.mfaQrCode = '<svg xmlns="http://www.w3.org/2000/svg">' + cell.repeat(5000) + '</svg>';
    assert.ok(Buffer.byteLength(h.state.mfaQrCode) > 262_144);
    const enrolled = await enroll();
    assert.equal(enrolled.status, 200);
    assert.equal((await enrolled.json()).qrCode, h.state.mfaQrCode);
    h.state.mfaQrCode = '<svg>' + cell.repeat(17000) + '</svg>';
    const rejected = await enroll();
    assert.equal(rejected.status, 422);
    assert.deepEqual(await rejected.json(), { error: 'totp_enrollment_failed', code: 'mfa_setup_response_too_large' });
    assert.equal(JSON.stringify(h.state.authAudit).includes('<rect'), false);
    assert.equal(JSON.stringify(h.state.authAudit).includes('JBSWY3DPEHPK3PXP'), false);
  } finally { await h.stop(); }
});

test('signed session can enroll native TOTP and configuration failures retain only safe error codes', async () => {
  const h = await harness();
  try {
    const cookie = await h.completeEmail();
    const enroll = () => h.request('/api/auth/mfa/totp/enroll', {
      method: 'POST', headers: { cookie, Origin: 'https://capital.example', 'Content-Type': 'application/json' }, body: '{}',
    });
    const enrolled = await enroll();
    assert.equal(enrolled.status, 200);
    const setup = await enrolled.json();
    assert.equal(setup.secret, 'JBSWY3DPEHPK3PXP');
    assert.match(setup.qrCode, /<svg/);
    assert.match(enrolled.headers.get('cache-control'), /no-store/);
    h.state.rejectMfaEnrollment = true;
    const failed = await enroll();
    assert.equal(failed.status, 422);
    assert.deepEqual(await failed.json(), { error: 'totp_enrollment_failed', code: 'mfa_totp_enroll_disabled' });
    assert.equal(JSON.stringify(h.state.authAudit).includes('DO_NOT_EXPOSE_PROVIDER_PAYLOAD'), false);
    assert.equal(JSON.stringify(h.state.authAudit).includes('JBSWY3DPEHPK3PXP'), false);
  } finally { await h.stop(); }
});


test('verified owner survives Free billing and billing outage without granting paid access', async () => {
  const h = await harness();
  try {
    h.state.tier = 'Free';
    const cookie = await h.completeEmail();
    const read = async () => (await h.request('/api/auth/session', {headers:{cookie}})).json();
    assert.equal((await read()).account.iamRole, 'owner');
    assert.equal((await read()).account.subscription.tier, 'Free');
    h.state.rejectSubscription = true;
    const account = (await read()).account;
    assert.equal(account.available,true); assert.equal(account.iamRole,'owner');
    assert.equal(account.subscription,null);
    assert.deepEqual(account.badges.map(badge=>badge.id),['owner']);
    h.state.foreignProfile = true;
    assert.equal((await read()).account.available,false);
    assert.equal((await h.request('/control-center',{headers:{cookie}})).status,404);
  } finally {await h.stop();}
});

test('verified Pro subscriber remains Pro independently of owner display', async () => {
  const h = await harness();
  try {
    h.state.subject = 'second-user'; h.state.tier = 'Pro';
    const cookie = await h.completeEmail();
    const session = await (await h.request('/api/auth/session',{headers:{cookie}})).json();
    assert.equal(session.account.iamRole,'user'); assert.equal(session.account.subscription.tier,'Pro');
    assert.deepEqual(session.account.badges.map(badge=>badge.id),['pro']);
  } finally {await h.stop();}
});


test('real HTTP BFF simulator enforces cookie identity, entitlement, CSRF and cross-tenant CRUD', async () => {
  const store = new Map();
  const a = await harness({}, store);
  const b = await harness({}, store);
  const scenario = () => ({
    name: 'Synthetic portfolio',
    weights: { equity: 0.5, bonds: 0.3, cash: 0.2 },
    vols: { equity: 0.18, bonds: 0.06, cash: 0.005 },
    corrs: {
      equity: { equity: 1, bonds: 0.2, cash: 0.05 },
      bonds: { equity: 0.2, bonds: 1, cash: 0.1 },
      cash: { equity: 0.05, bonds: 0.1, cash: 1 },
    },
  });
  const endpoint = '/api/learning/simulator/scenarios';
  const req = (h, cookie, suffix = '', method = 'GET', body, origin = 'https://capital.example') =>
    h.request(endpoint + suffix, {
      method,
      headers: { cookie, ...(method === 'GET' ? {} : { Origin: origin, 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  try {
    a.state.subject = 'owner-subject';
    b.state.subject = 'second-user'; b.state.tier = 'Pro';
    const ownerCookie = await a.completeEmail();
    const secondCookie = await b.completeEmail();
    assert.equal((await req(a, '')).status, 401);
    assert.equal((await req(a, ownerCookie, '', 'POST', scenario(), 'https://evil.example')).status, 403);
    assert.equal((await req(a, ownerCookie, '', 'POST', { ...scenario(), user_id: 'second-user' })).status, 400);
    const create = await req(a, ownerCookie, '', 'POST', scenario());
    assert.equal(create.status, 200);
    const id = (await create.json()).result.id;
    assert.match(id, /^[0-9a-f-]{36}$/);
    assert.equal((await (await req(a, ownerCookie)).json()).scenarios.length, 1);
    assert.equal((await (await req(b, secondCookie)).json()).scenarios.length, 0);
    assert.equal((await (await req(b, secondCookie, '/' + id, 'DELETE')).json()).result.deleted, false);
    assert.equal((await (await req(a, ownerCookie)).json()).scenarios.length, 1);
    assert.equal((await req(a, ownerCookie, '/' + id, 'DELETE', undefined, 'https://evil.example')).status, 403);
    assert.equal((await req(a, ownerCookie, '/' + id, 'DELETE')).status, 200);
    assert.equal((await (await req(a, ownerCookie)).json()).scenarios.length, 0);
    b.state.tier = 'Free';
    assert.equal((await req(b, secondCookie)).status, 403);
  } finally {
    await a.stop(); await b.stop();
  }
});


test('X website OAuth2 uses separate Supabase PKCE, signed cookie and verified session (not Social API tokens)', async () => {
  const h = await harness();
  try {
    const start = await h.request('/api/auth/login/x?next=' + encodeURIComponent('https://attacker.example/steal'));
    assert.equal(start.status, 303);
    const target = new URL(start.headers.get('location'));
    assert.equal(target.origin, 'https://project.supabase.co');
    assert.equal(target.pathname, '/auth/v1/authorize');
    assert.equal(target.searchParams.get('provider'), 'x');
    assert.equal(target.searchParams.get('code_challenge_method'), 's256');
    h.state.challenge = target.searchParams.get('code_challenge');
    const callback = new URL(target.searchParams.get('redirect_to'));
    assert.equal(callback.href, 'https://capital.example/api/auth/callback');
    const pkce = start.headers.getSetCookie().find(item => item.startsWith('__Host-capital_pkce='));
    assert.match(pkce, /HttpOnly; Secure; SameSite=Lax/);
    const route = callbackRequestPath(callback);
    assert.equal((await h.request(route)).status, 400, 'callback without signed state must fail closed');
    const done = await h.request(route, { headers: {cookie: pkce.split(';')[0]} });
    assert.equal(done.status, 303);
    assert.equal(done.headers.get('location'), '/');
    const session = await h.request('/api/auth/session', {headers:{cookie:sessionCookieHeader(done)}});
    assert.equal((await session.json()).authenticated, true);
    assert.deepEqual(h.state.consentWrites, [], 'sign-in must not infer registration consent');
  } finally { await h.stop(); }
});

test('Notion sign-in uses isolated Supabase PKCE, HttpOnly state and rejects missing callback state', async () => {
  const h = await harness();
  try {
    const start = await h.request('/api/auth/login/notion?next=' + encodeURIComponent('https://attacker.example/steal'));
    assert.equal(start.status, 303);
    const target = new URL(start.headers.get('location'));
    assert.equal(target.origin, 'https://project.supabase.co');
    assert.equal(target.pathname, '/auth/v1/authorize');
    assert.equal(target.searchParams.get('provider'), 'notion');
    assert.equal(target.searchParams.get('code_challenge_method'), 's256');
    h.state.challenge = target.searchParams.get('code_challenge');
    const callback = new URL(target.searchParams.get('redirect_to'));
    assert.equal(callback.href, 'https://capital.example/api/auth/callback');
    const pkce = start.headers.getSetCookie().find(item => item.startsWith('__Host-capital_pkce='));
    assert.match(pkce, /HttpOnly; Secure; SameSite=Lax/);
    const route = callbackRequestPath(callback);
    assert.equal((await h.request(route)).status, 400);
    const done = await h.request(route, {headers:{cookie:pkce.split(';')[0]}});
    assert.equal(done.status, 303);
    assert.equal(done.headers.get('location'), '/');
    const session = await h.request('/api/auth/session', {headers:{cookie:sessionCookieHeader(done)}});
    assert.equal((await session.json()).authenticated, true);
    assert.deepEqual(h.state.consentWrites, [], 'sign-in must not infer registration consent');
  } finally { await h.stop(); }
});

test('Notion registration is origin- and consent-bound, never a direct Notion API token exchange', async () => {
  const h = await harness();
  const form = new URLSearchParams({registration:'true',termsAccepted:'true',privacyAcknowledged:'true',marketingConsent:'false'});
  try {
    const route = '/api/auth/login/notion';
    assert.equal((await h.request(route,{method:'POST',body:form.toString(),headers:{Origin:'https://other.example','Content-Type':'application/x-www-form-urlencoded'}})).status,403);
    assert.equal((await h.request(route,{method:'POST',body:new URLSearchParams({registration:'true'}).toString(),headers:{Origin:'https://capital.example','Content-Type':'application/x-www-form-urlencoded'}})).status,400);
    const start=await h.request(route,{method:'POST',body:form.toString(),headers:{Origin:'https://capital.example','Content-Type':'application/x-www-form-urlencoded'}});
    assert.equal(start.status,303);
    const target=new URL(start.headers.get('location'));
    assert.equal(target.searchParams.get('provider'),'notion');
    h.state.challenge=target.searchParams.get('code_challenge');
    const pkce=start.headers.getSetCookie().find(item=>item.startsWith('__Host-capital_pkce=')).split(';')[0];
    const complete=await h.request(callbackRequestPath(new URL(target.searchParams.get('redirect_to'))),{headers:{cookie:pkce}});
    assert.equal(complete.status,303);
    assert.ok(h.state.consentWrites.length>=1);
  } finally {await h.stop();}
});

test('X registration rejects unconsented cross-origin requests and records explicit legal consent', async () => {
  const h = await harness();
  const form = new URLSearchParams({registration:'true',termsAccepted:'true',privacyAcknowledged:'true',marketingConsent:'false'});
  try {
    const route = '/api/auth/login/x';
    assert.equal((await h.request(route,{method:'POST',body:form.toString(),headers:{Origin:'https://other.example','Content-Type':'application/x-www-form-urlencoded'}})).status,403);
    assert.equal((await h.request(route,{method:'POST',body:new URLSearchParams({registration:'true'}).toString(),headers:{Origin:'https://capital.example','Content-Type':'application/x-www-form-urlencoded'}})).status,400);
    const start=await h.request(route,{method:'POST',body:form.toString(),headers:{Origin:'https://capital.example','Content-Type':'application/x-www-form-urlencoded'}});
    assert.equal(start.status,303);
    const target=new URL(start.headers.get('location'));
    assert.equal(target.searchParams.get('provider'),'x');
    h.state.challenge=target.searchParams.get('code_challenge');
    const pkce=start.headers.getSetCookie().find(item=>item.startsWith('__Host-capital_pkce=')).split(';')[0];
    const completed=await h.request(callbackRequestPath(new URL(target.searchParams.get('redirect_to'))),{headers:{cookie:pkce}});
    assert.equal(completed.status,303);
    assert.ok(h.state.consentWrites.length>=1);
  } finally { await h.stop(); }
});


test('owner observability denies enrolled TOTP AAL1 while preserving unverified factors and tenant isolation', async () => {
  const h = await harness();
  try {
    const cookie = await h.completeEmail();
    const endpoint = '/api/internal/observability';
    const read = () => h.request(endpoint, { headers: { cookie } });
    assert.equal((await read()).status, 200, 'ordinary owner baseline');
    h.state.mfaFactorStatus = 'unverified';
    assert.equal((await read()).status, 200, 'unverified factors must not trigger mandatory step-up');
    h.state.mfaFactorStatus = 'verified';
    const denied = await read();
    assert.equal(denied.status, 404, 'owner-only API must fail closed before MFA step-up');
    assert.deepEqual(await denied.json(), { error: 'not_found' });
    const session = await (await h.request('/api/auth/session', { headers: { cookie } })).json();
    assert.equal(session.mfaRequired, true, 'real TOTP challenge remains available');
    h.state.subject = 'second-user';
    assert.equal((await read()).status, 404, 'cross-user identities stay denied');
    h.state.subject = 'owner-subject';
    h.state.aal2 = true;
    const steppedCookie = await h.completeEmail();
    const stepped = await h.request(endpoint, { headers: { cookie: steppedCookie } });
    assert.equal(stepped.status, 200, 'verified owner AAL2 restores access');
  } finally { await h.stop(); }
});

test('private skill routing is read-only and uses the current IAM or Enterprise entitlement', async () => {
  const h = await harness();
  const path = '/api/profile/skill-routing';
  try {
    assert.equal((await h.request(path)).status, 404);
    h.state.subject = 'routing-user';
    const cookie = await h.completeEmail();
    const request = (query = '') => h.request(path + query, { headers: { cookie } });
    const canSeeTab = async () => (await (await h.request('/api/auth/session', { headers: { cookie } })).json()).skillRoutingAvailable;

    assert.equal(await canSeeTab(), false);
    assert.equal((await request('?iamRole=owner&tier=Enterprise')).status, 404);
    h.state.iamRole = 'b2b';
    assert.equal((await request()).status, 404);
    for (const role of ['owner', 'admin', 'supervisor']) {
      h.state.iamRole = role;
      assert.equal(await canSeeTab(), true);
      const response = await request();
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control'), /no-store/);
      const body = await response.json();
      assert.equal(body.userId, 'routing-user');
      assert.equal(body.schema, 'CAPITAL_AI_ADVISORY_ROUTING@1');
      assert.equal(body.domains.length, 5);
      for (const domain of body.domains) {
        assert.ok(domain.advisers.some(item => item.skill === domain.id.toLowerCase() + '-advisory'));
        assert.ok(!Object.hasOwn(domain, 'signals'));
      }
    }

    h.state.iamRole = 'user';
    h.state.tier = 'Enterprise';
    assert.equal(await canSeeTab(), true);
    assert.equal((await request()).status, 200);
    assert.equal((await h.request(path, { method: 'POST', headers: { cookie } })).status, 405);

    h.state.subscriptionEnd = new Date(Date.now() - 1000).toISOString();
    assert.equal(await canSeeTab(), false);
    assert.equal((await request()).status, 404);
    h.state.subscriptionEnd = new Date(Date.now() + 1000 * 60).toISOString();
    h.state.subscriptionStatus = 'past_due';
    assert.equal((await request()).status, 404);
    h.state.subscriptionStatus = 'active';
    h.state.rejectSubscription = true;
    assert.equal((await request()).status, 404);
    h.state.rejectSubscription = false;
    h.state.foreignProfile = true;
    assert.equal((await request()).status, 404);
    h.state.foreignProfile = false;
    h.state.mfaFactorStatus = 'verified';
    assert.equal(await canSeeTab(), false);
    assert.equal((await request()).status, 404);
  } finally {
    await h.stop();
  }
});

test('KPI E18 createApp integration: default deny and no HTTP authority', async () => {
 const h=await harness({STRIPE_SECRET_KEY:'rk_live_'+'a'.repeat(30)});
 try {
  const runtime=getKpiRuntime(h.server);
  assert.ok(runtime);
  assert.equal(runtime.status,'NOT_PROVEN');
  const scope={product:'saas-pro-monthly',periodStart:'2026-11-01T00:00:00Z',periodEnd:'2026-12-01T00:00:00Z'};
  await assert.rejects(runtime.report({req:{headers:{}},res:{}},scope),{message:'KPI_RUNTIME_UNAVAILABLE'});
  const response=await h.request('/api/kpi-to-roi',{method:'POST',headers:{Origin:'https://capital.example','Content-Type':'application/json'},body:JSON.stringify({...scope,stripeEventIds:['evt_ABC123456']})});
  assert.ok(response.status>=400);
  assert.equal(h.state.tokenCalls,0);
 }finally{await h.stop()}
});
test('KPI E18 createApp integration: real session auth before internal evidence selection', async () => {
 let selections=0;
 const h=await harness({STRIPE_SECRET_KEY:'rk_live_'+'a'.repeat(30)},new Map(),{kpiRuntimeAuthority:{enabled:true,selectEvidence:async x=>{selections++;return {...x,stripeEventIds:[],agentRunIds:[]}}}});
 try{
  h.state.subject='11111111-1111-4111-8111-111111111111';
  const runtime=getKpiRuntime(h.server);
  assert.equal(runtime.status,'INTERNAL_CANDIDATE');
  const scope={product:'saas-pro-monthly',periodStart:'2026-11-01T00:00:00Z',periodEnd:'2026-12-01T00:00:00Z'};
  const resHeaders=new Map();
  const res={getHeader:k=>resHeaders.get(k),setHeader:(k,v)=>resHeaders.set(k,v)};
  await assert.rejects(runtime.report({req:{headers:{}},res},scope));
  assert.equal(selections,0);
  const cookie=await h.completeEmail();
  const req={headers:{cookie,host:'capital.example'},method:'GET',url:'/'};
  const result=await runtime.report({req,res},scope);
  assert.equal(selections,1);
  assert.equal(result.crmStatus,'NOT_PROVEN');
  assert.equal(result.roi,null);
  assert.equal(result.productionEligible,false);
 }finally{await h.stop()}
});
