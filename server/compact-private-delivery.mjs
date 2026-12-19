import { boundedJson, createLimiter, secureUrl } from './http-security.mjs';
import { admitCompactPrivatePdf, compactReleasePin } from './compact-release-admission.mjs';

const BASE = '/api/billing/compact-bundles/';
const STORAGE_BUCKET = 'compact-bundle-releases';
const USER_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu;

function serviceConfig(env) {
  try {
    const url = secureUrl(env.SUPABASE_URL || env.VITE_SUPABASE_URL);
    const key = String(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '');
    if (url.href !== url.origin + '/' || url.port || !/^[a-z0-9]{10,40}\.supabase\.co$/u.test(url.hostname) ||
        key.length < 32 || /[\s\u0000-\u001f]/u.test(key)) return null;
    return { origin: url.origin, key };
  } catch { return null; }
}

async function fixedBytes(response, byteLength) {
  if (!response.ok || !response.body ||
    response.headers.get('content-type')?.split(';')[0].trim() !== 'application/pdf') {
    await response.body?.cancel();
    return null;
  }
  const header = response.headers.get('content-length');
  if (header !== null && Number(header) !== byteLength) { await response.body.cancel(); return null; }
  const reader = response.body.getReader();
  const buff = Buffer.alloc(byteLength);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return length === byteLength ? buff : null;
      if (length + value.byteLength > byteLength) return null;
      buff.set(value, length);
      length += value.byteLength;
    }
  } finally { await reader.cancel(); }
}

/** Delivery never starts a purchase, writes an entitlement or sends a public Storage URL. */
export function createCompactPrivateDelivery({ env = process.env, auth, fetchImpl = fetch } = {}) {
  const config = serviceConfig(env);
  const enabled = env.COMPACT_PRIVATE_DELIVERY_ENABLED === 'true' && Boolean(config);
  const allow = createLimiter(10, 60_000);
  // Build every outbound target at startup from configuration and release
  // pins only. An incoming URL can select a target but cannot construct one.
  const objectPrefix = config?.origin + '/storage/v1/object/authenticated/' + STORAGE_BUCKET + '/';
  const pinnedObject = (sku) => {
    const item = compactReleasePin(sku);
    return { item, url: new URL(objectPrefix + item.sku + '/' + item.sha256 + '.pdf').href };
  };
  const targets = enabled ? {
    A: pinnedObject('A'),
    B: pinnedObject('B'),
    C: pinnedObject('C'),
    D: pinnedObject('D'),
    E: pinnedObject('E'),
  } : null;

  function selectTarget(sku) {
    switch (sku) {
      case 'A': return targets.A;
      case 'B': return targets.B;
      case 'C': return targets.C;
      case 'D': return targets.D;
      case 'E': return targets.E;
      default: return null;
    }
  }


  return {
    async handle(req, res, url, json) {
      const match = /^\/api\/billing\/compact-bundles\/download\/([A-E])$/u.exec(url.pathname);
      if (!match && !url.pathname.startsWith(BASE + 'download/')) return false;
      res.setHeader('Cache-Control', 'private, no-store');
      if (!match) { json(res, 404, { error: 'compact_artifact_unknown' }); return true; }
      if (req.method !== 'GET') { json(res, 405, { error: 'method_not_allowed' }); return true; }
      if (!enabled) { json(res, 503, { error: 'compact_delivery_not_released' }); return true; }
      try {
        const account = await auth?.verify?.(req, res);
        if (!USER_ID.test(account?.userId ?? '') || account.emailVerified !== true) {
          json(res, 401, { error: 'verified_account_required' }); return true;
        }
        if (!allow(account.userId)) { json(res, 429, { error: 'try_later' }); return true; }
        const target = selectTarget(match[1]);
        if (!target) { json(res, 404, { error: 'compact_artifact_unknown' }); return true; }
        const { item } = target;
        const headers = { apikey: config.key, ...(config.key.startsWith('eyJ') ? { Authorization: 'Bearer ' + config.key } : {}) };
        const rpc = await fetchImpl(config.origin + '/rest/v1/rpc/capital_ai_compact_access', {
          method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
          redirect: 'error', signal: AbortSignal.timeout(6000),
          body: JSON.stringify({ _user_id: account.userId }),
        });
        const access = await boundedJson(rpc, 16384);
        // An online trial may show a protected preview later; it never
        // confers a permanent PDF. Only a paid grant binds the release hash.
        if (!Array.isArray(access?.purchases) ||
            !access.purchases.some(grant => grant.sku === item.sku && grant.sha256 === item.sha256)) {
          json(res, 403, { error: 'compact_purchase_required' }); return true;
        }
        const object = await fetchImpl(target.url, {
          headers, redirect: 'error', signal: AbortSignal.timeout(6000),
        });
        const bytes = await fixedBytes(object, item.bytes);
        if (!admitCompactPrivatePdf(item.sku, bytes)) {
          json(res, 503, { error: 'compact_artifact_not_verified' }); return true;
        }
        res.writeHead(200, {
          'Content-Type': 'application/pdf',
          'Content-Disposition': 'attachment; filename="CAPITAL-AI-Bundle-' + item.sku + '-Compact.pdf"',
          'Content-Length': bytes.length,
          'Content-Security-Policy': 'sandbox',
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(bytes);
      } catch {
        json(res, 503, { error: 'compact_delivery_unavailable' });
      }
      return true;
    },
  };
}
