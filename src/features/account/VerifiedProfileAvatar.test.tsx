import React from 'react';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { safeAccountAvatarUrl } from '../../../shared/account-avatar-policy.mjs';
import { VerifiedProfileAvatar } from './VerifiedProfileAvatar';
import { ProfileAvatarUpload } from './ProfileAvatarUpload';
import { createAvatarDraft } from './profileAvatarDraft.mjs';

test('authenticated provider picture renders without a referrer and with accessible alt text', () => {
  const html = renderToStaticMarkup(<VerifiedProfileAvatar avatarUrl="https://lh3.googleusercontent.com/a/avatar.jpg" name="Test User" />);
  assert.match(html, /<img/);
  assert.match(html, /src="https:\/\/lh3.googleusercontent.com\/a\/avatar.jpg"/);
  assert.match(html, /referrerPolicy="no-referrer"/i);
  assert.match(html, /alt="Profilbild von Test User"/);
});

test('missing, untrusted or active-content profile pictures render an inert fallback', () => {
  for (const avatarUrl of [
    null, undefined, '', 'http://lh3.googleusercontent.com/p.png',
    'data:image/svg+xml,<svg onload="alert(1)"/>',
    'https://example.com/tracker.png', 'https://pbs.twimg.com.evil.test/track',
    '/api/profile/avatar/../../../etc/passwd',
  ]) {
    const html = renderToStaticMarkup(<VerifiedProfileAvatar avatarUrl={avatarUrl} name="Test" />);
    assert.match(html, /Profilbild von Test nicht verfügbar/);
    assert.doesNotMatch(html, /<img/);
  }
});

test('shared policy accepts only verified CDN hosts and same-origin avatar route', () => {
  const safe = [
    'https://pbs.twimg.com/profile_images/test.jpg',
    'https://lh3.googleusercontent.com/a/photo.jpg',
    'https://images.notion.so/example',
    '/api/profile/avatar/abc123',
  ];
  for (const url of safe) assert.equal(safeAccountAvatarUrl(url), url);
  for (const url of [
    'https://user:pass@pbs.twimg.com/a.png',
    'https://lh3.googleusercontent.com:8443/a',
    'https://pbs.twimg.com/a.png#fragment',
    '//pbs.twimg.com/a.png',
    'javascript:alert(1)',
  ]) assert.equal(safeAccountAvatarUrl(url), null);
});

test('failed CDN avatar remains a safe fallback until the verified URL changes', () => {
  const source = readFileSync(new URL('./VerifiedProfileAvatar.tsx', import.meta.url), 'utf8');
  assert.match(source, /failedUrl === verifiedUrl/);
  assert.match(source, /onError=\{\(\) => setFailedUrl\(verifiedUrl\)\}/);
  assert.doesNotMatch(source, /useEffect\(\(\) => setFailed\(false\)/);
  assert.match(source, /<UserRound/);
});

test('owner account links to existing profile avatar controls without bypassing scan gating', () => {
  const shell = readFileSync(new URL('./AccountPageShell.tsx', import.meta.url), 'utf8');
  const upload = readFileSync(new URL('./ProfileAvatarUpload.tsx', import.meta.url), 'utf8');
  const overview = readFileSync(new URL('../../components/OwnerOperationsVisualOverview.tsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../../components/OwnerAgentOperationsPanel.tsx', import.meta.url), 'utf8');
  assert.match(shell, /active === '\/profile\/dashboard'/);
  assert.match(shell, /onNavigate\('\/profile'\)/);
  assert.match(shell, /Profilbild verwalten/);
  const draft = readFileSync(new URL('./profileAvatarDraft.mjs', import.meta.url), 'utf8');
  assert.match(draft, /result\.status === 404 && result\.ok === false && matchesError\(body, 'avatar_not_found'\)/);
  assert.match(upload, /disabled=\{busy \|\| !available\}/);
  assert.match(upload, /setAvailable\(false\); setBusy\(true\); setPreview\(null\)/);
  assert.match(upload, /if \(!result\) \{\s*setMessage\('Profilbild momentan nicht verfügbar\. Bitte später erneut prüfen\.'\);\s*return;\s*\}\s*setUploaded\(result\.uploaded\);\s*setAvailable\(current\.isAvailable\(\)\)/);
  const verify = upload.slice(upload.indexOf('const recheckAvailability'), upload.indexOf('  useEffect'));
  assert.match(verify, /await current\.recheck\(\)/);
  assert.doesNotMatch(verify, /\.save\(|\.remove\(|mutate\(/);
  assert.match(upload, /recheckAvailability\(current, true\)/);
  assert.match(upload, /Speicherung nur nach serverseitiger Sicherheitsprüfung\./);
  const html = renderToStaticMarkup(<ProfileAvatarUpload userId="11111111-1111-4111-8111-111111111111" />);
  assert.match(html, /<input[^>]*type="file"[^>]*disabled=""/);
  assert.match(html, /Verfügbarkeit erneut prüfen/);
  assert.doesNotMatch(html, />Speichern<|>Profilbild entfernen</);
  assert.match(upload, /Profilbild ändern derzeit nicht verfügbar\./);
  assert.doesNotMatch(upload, /Sicherheitsprüfung oder der private Speicher/);
  assert.match(overview, /Owner-Bereich · angemeldet/);
  assert.doesNotMatch(overview, /> Nur für Owner</);
  assert.match(panel, /!isVerified\(snapshot\.github\)/);
  assert.match(panel, /https:\/\/github\.com\/SvenKulessa\/Capital-AI\/pulls/);
  assert.doesNotMatch(upload, /PROFILE_AVATAR_UPLOAD_ENABLED\s*=\s*true/);
});

test('avatar availability requires exact missing/success response and ambiguous writes never replay', async () => {
  const subject = '11111111-1111-4111-8111-111111111111';
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const responses = [
    reply(404, { error: 'wrong_error' }),
    reply(404, { error: 'avatar_not_found', uploaded: true }),
    reply(404, { error: 'avatar_not_found' }),
    reply(503, { error: 'private_storage_unavailable' }),
    reply(200, { uploaded: true, avatarUrl: '/api/profile/avatar/current' }),
  ];
  const methods: string[] = [];
  const fetchImpl: typeof fetch = async (target, options) => {
    assert.equal(new Headers(options?.headers).get('X-Profile-Subject'), subject);
    assert.equal(options?.credentials, 'same-origin');
    assert.equal(options?.cache, 'no-store');
    const method = options?.method ?? 'GET';
    assert.equal(target, method === 'POST' ? '/api/profile/upload-logo' : '/api/profile/logo');
    methods.push(method);
    const response = responses.shift();
    assert.ok(response, 'no implicit replay or unexpected fetch');
    return response;
  };
  const draft = createAvatarDraft(subject, { fetchImpl });
  assert.equal(await draft.recheck(), null);
  assert.equal(draft.isAvailable(), false);
  assert.equal(await draft.recheck(), null);
  assert.equal(draft.isAvailable(), false);
  assert.deepEqual(await draft.recheck(), { uploaded: false });
  assert.ok(draft.select(new File([new Uint8Array([1])], 'fixture.png', { type: 'image/png' })));
  await draft.save();
  assert.equal(draft.isAvailable(), false);
  assert.equal(await draft.save(), null);
  assert.equal(await draft.remove(), null);
  assert.deepEqual(await draft.recheck(), { uploaded: true });
  assert.equal(await draft.save(), null);
  assert.deepEqual(methods, ['GET', 'GET', 'GET', 'POST', 'GET']);
  assert.equal(responses.length, 0);
  draft.dispose();
});
