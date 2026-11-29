// Private profile-hub candidate. No ambient grants, storage, provider or execution authority.
import { createHash } from 'node:crypto';
import { BRAND_COLORS } from '../../shared/hub-branding.mjs';
import { scanClamavLocal } from '../profile-avatar-upload.mjs';
export const MISSION = 'FIND_PIPPI_001';
const BASE = '/api/profile/agent-race/';
const SHA = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const MAX = 16384;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
export function verifiedGrant(grant, principal, now) {
  return !!(grant && principal && grant.issuer === principal.issuer &&
    grant.ownerId === principal.ownerId && grant.missionId === MISSION &&
    grant.verified === true && grant.revoked === false && grant.state === 'GRANTED' &&
    typeof grant.evidenceSha256 === 'string' && SHA.test(grant.evidenceSha256) &&
    Number.isSafeInteger(grant.expiresAt) && grant.expiresAt > now);
}
export function parseSkillDraft(raw) {
  if (!Buffer.isBuffer(raw) || !raw.length || raw.length > MAX) throw Error('SIZE_INVALID');
  const data = JSON.parse(new TextDecoder('utf-8', { fatal:true }).decode(raw));
  if (!data || Array.isArray(data) || Object.keys(data).sort().join(',') !== 'description,label,schema,skillId,version' ||
    data.schema !== 'CAPITAL_AI_AGENT_SKILL_DRAFT@1' ||
    typeof data.skillId !== 'string' || !/^[a-z][a-z0-9-]{1,63}$/.test(data.skillId) ||
    typeof data.version !== 'string' || !/^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$/.test(data.version) ||
    typeof data.label !== 'string' || data.label.length < 1 || data.label.length > 80 ||
    typeof data.description !== 'string' || data.description.length < 1 || data.description.length > 4096 ||
    /[\u0000-\u001f\u007f]/.test(data.label) || /[\u0000]/.test(data.description)) throw Error('SKILL_DRAFT_INVALID');
  return Object.freeze(data);
}
async function body(req) {
  if (req.headers['transfer-encoding'] || req.headers['content-encoding'] ||
    !/^[1-9][0-9]{0,4}$/.test(req.headers['content-length'] ?? '') ||
    Number(req.headers['content-length']) > MAX) throw Error('LENGTH_INVALID');
  let n = 0; const parts = [];
  for await (const chunk of req) {
    const b = Buffer.from(chunk); n += b.length;
    if (n > MAX) throw Error('LENGTH_INVALID');
    parts.push(b);
  }
  if (n !== Number(req.headers['content-length'])) throw Error('LENGTH_INVALID');
  return Buffer.concat(parts);
}
function logo() {
  const rings = Object.values(BRAND_COLORS).map((color, i) =>
    '<circle cx="160" cy="120" r="94" pathLength="700" fill="none" stroke="'+color+
    '" stroke-width="6" stroke-dasharray="82 618" transform="rotate('+(i*360/7-90)+' 160 120)"/>').join('');
  return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" role="img"><title>Universe 7 · AgentRunner</title><rect width="320" height="320" rx="24" fill="#081229"/>'+rings+'<circle cx="160" cy="120" r="68" fill="none" stroke="'+BRAND_COLORS.cyan+'" stroke-width="2"/><path d="M160 66 171 109 214 120 171 131 160 174 149 131 106 120 149 109Z" fill="'+BRAND_COLORS.gold+'"/><text x="160" y="254" text-anchor="middle" fill="#F8FAFC" font-family="sans-serif" font-size="20">UNIVERSE 7</text><text x="160" y="279" text-anchor="middle" fill="#F8FAFC" font-family="sans-serif" font-size="13">#AgentRunner</text></svg>');
}
export function createRaceProfileHub({ auth, grantStore, quarantine, scan = scanClamavLocal, socketPath, now = Date.now } = {}) {
  // Adapters must be supplied by a trusted host. No environment-only activation.
  const configured = typeof grantStore?.read === 'function' && typeof grantStore?.claim === 'function';
  const uploadConfigured = configured && typeof quarantine?.putCreateOnly === 'function' && typeof socketPath === 'string' && socketPath.length > 0;
  return Object.freeze({ async handle(req,res,url,json) {
    if (!url.pathname.startsWith(BASE)) return false;
    res.setHeader('Cache-Control','private, no-store, max-age=0');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('Referrer-Policy','no-referrer');
    const reply = (status,data) => { json(res,status,data); return true; };
    const action = url.pathname.slice(BASE.length);
    const methods = {status:'GET','logo.svg':'GET',discover:'POST',skill:'POST'};
    if (!Object.hasOwn(methods,action)) return reply(404,{error:'not_found'});
    if (req.url !== url.pathname || url.search || url.hash) return reply(400,{error:'invalid_target'});
    if (req.method !== methods[action]) { res.setHeader('Allow',methods[action]); return reply(405,{error:'method_not_allowed'}); }
    const user = await auth?.verify?.(req,res);
    if (!user || typeof user.userId !== 'string' || !UUID.test(user.userId) || typeof user.issuer !== 'string' || !user.issuer)
      return reply(401,{error:'authentication_required'});
    if (req.method === 'POST' && (!auth?.sameOrigin?.(req) ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')))
      return reply(403,{error:'origin_denied'});
    if (action !== 'skill' && (req.headers['transfer-encoding'] || req.headers['content-encoding'] ||
      (req.headers['content-length'] && req.headers['content-length'] !== '0')))
      return reply(400,{error:'body_not_allowed'});
    if (!configured) return reply(503,{state:'NOT_PROVEN',logoAvailable:false,skillUploadAvailable:false});
    const principal = Object.freeze({issuer:user.issuer,ownerId:user.userId,missionId:MISSION});
    try {
      // Claim is an idempotent durable owner-bound operation; promo code is never a credential.
      if (action === 'discover') {
        const result = await grantStore.claim(Object.freeze({...principal,signalId:'signal-b'}));
        if (!verifiedGrant(result,principal,now())) return reply(503,{error:'mission_evidence_unavailable'});
        return reply(200,{state:'GRANTED',logoAvailable:true,skillUploadAvailable:uploadConfigured});
      }
      const grant = await grantStore.read(principal);
      const allowed = verifiedGrant(grant,principal,now());
      if (action === 'status') return reply(200,{state:allowed?'GRANTED':'LOCKED',logoAvailable:allowed,skillUploadAvailable:allowed&&uploadConfigured});
      if (!allowed) return reply(403,{error:'mission_grant_required'});
      if (action === 'logo.svg') {
        const svg = logo();
        res.writeHead(200,{'Content-Type':'image/svg+xml','Content-Length':svg.length,
          'Content-Security-Policy':"default-src 'none'; sandbox",
          'Content-Disposition':'inline; filename="universe7-logo.svg"'});
        res.end(svg);return true;
      }
      if (!uploadConfigured) return reply(503,{error:'quarantine_unavailable'});
      if (req.headers['content-type'] !== 'application/json') return reply(415,{error:'unsupported_media_type'});
      let raw,draft;
      try { raw = await body(req); draft = parseSkillDraft(raw); }
      catch { return reply(400,{error:'skill_draft_invalid'}); }
      const verdict = await scan(raw,socketPath);
      if (verdict?.clean !== true || verdict.engine !== 'clamav') return reply(422,{error:'skill_scan_rejected'});
      const sha256 = digest(raw);
      const stored = await quarantine.putCreateOnly(Object.freeze({...principal,sha256,bytes:raw,skillId:draft.skillId,version:draft.version,trust:'UNTRUSTED_DATA',executionAllowed:false}));
      if (stored?.issuer !== principal.issuer || stored?.ownerId !== principal.ownerId ||
        stored?.sha256 !== sha256 || stored?.state !== 'QUARANTINED' || stored?.private !== true || stored?.executionAllowed !== false)
        return reply(503,{error:'quarantine_readback_unavailable'});
      return reply(201,{state:'QUARANTINED',sha256,executionAllowed:false});
    } catch { return reply(503,{error:'profile_hub_unavailable'}); }
  }});
}
