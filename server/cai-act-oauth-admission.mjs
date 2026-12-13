// Isolated authentication candidate. No production reader or transport is enabled.
import { createPublicKey, verify } from 'node:crypto';
const issuer = 'https://ryzywoktpmyhwzxmstyu.supabase.co/auth/v1';
const audience = 'https://capital-ai-uvsl.onrender.com/api/cai-act/mcp';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deny = () => Object.freeze({ authenticated:false, authorityGranted:false, transportAllowed:false });
const scopes = s => typeof s === 'string' && s.length <= 2048 ? new Set(s.split(/ +/).filter(Boolean)) : new Set();
function decode(s) {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) throw Error('encoding');
  const b=Buffer.from(s,'base64url');
  if(b.toString('base64url')!==s) throw Error('encoding');
  return b;
}
// Bound each reader independently and propagate cancellation to trusted adapters.
async function boundedRead(reader, input, timeoutMs) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(() => reader({...input, signal:controller.signal})),
      new Promise((_,reject) => {
        timer=setTimeout(() => { reject(Error('reader_timeout')); controller.abort(); },timeoutMs);
      }),
    ]);
  } finally { clearTimeout(timer); }
}
export function createOAuthAdmission({enabled=false,clientId,requiredScopes=[],readKey,readBinding,now=Date.now,readerTimeoutMs=2000}={}) {
  return async function admit(bearer) {
    try {
      if(!Number.isSafeInteger(readerTimeoutMs)||readerTimeoutMs<1||readerTimeoutMs>5000||enabled!==true || !uuid.test(clientId||'') || !Array.isArray(requiredScopes) || !requiredScopes.length ||
        requiredScopes.some(s=>typeof s!=='string'||!s||/\s/.test(s)) ||
        typeof readKey!=='function'||typeof readBinding!=='function') return deny();
      if(typeof bearer!=='string'||bearer.length>8192||!/^Bearer [A-Za-z0-9_.-]+$/.test(bearer)) return deny();
      const parts=bearer.slice(7).split('.');
      if(parts.length!==3) return deny();
      const [h,p,s]=parts;
      const header=JSON.parse(decode(h)),claims=JSON.parse(decode(p));
      if(header.alg!=='ES256'||typeof header.kid!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(header.kid)||
        ['crit','jku','jwk','x5u','x5c','b64'].some(k=>Object.hasOwn(header,k))) return deny();
      const jwk=await boundedRead(readKey,{issuer,kid:header.kid},readerTimeoutMs);
      if(!jwk||jwk.kid!==header.kid||jwk.kty!=='EC'||jwk.crv!=='P-256'||(jwk.alg&&jwk.alg!=='ES256')||
        (jwk.use&&jwk.use!=='sig')||Object.hasOwn(jwk,'d')||(jwk.key_ops&&(!Array.isArray(jwk.key_ops)||!jwk.key_ops.includes('verify')))) return deny();
      const sig=decode(s);
      if(sig.length!==64||!verify('sha256',Buffer.from(h+'.'+p),{key:createPublicKey({key:jwk,format:'jwk'}),dsaEncoding:'ieee-p1363'},sig)) return deny();
      const time=Math.floor(now()/1000);
      if(!Number.isFinite(time)||claims.iss!==issuer||claims.aud!==audience||claims.client_id!==clientId||
        !uuid.test(claims.sub||'')||!uuid.test(claims.session_id||'')||claims.role!=='authenticated'||
        !Number.isSafeInteger(claims.exp)||claims.exp<=time||!Number.isSafeInteger(claims.iat)||claims.iat>time||
        claims.exp<=claims.iat||claims.exp-claims.iat>3600||
        (claims.nbf!==undefined&&(!Number.isSafeInteger(claims.nbf)||claims.nbf>time))) return deny();
      const granted=scopes(claims.scope);
      if(requiredScopes.some(s=>!granted.has(s))) return deny();
      // Reader must obtain fresh authoritative client/session/consent data for this tuple.
      // No request metadata, caller-provided identity, or cached consent is authoritative.
      const b=await boundedRead(readBinding,{clientId,userId:claims.sub,sessionId:claims.session_id},readerTimeoutMs);
      if(!b||b.clientId!==clientId||b.userId!==claims.sub||b.sessionId!==claims.session_id||
        b.clientActive!==true||b.sessionActive!==true||b.consentActive!==true||
        requiredScopes.some(s=>!scopes(b.sessionScopes).has(s)||!scopes(b.consentScopes).has(s))||
        claims.exp<=Math.floor(now()/1000)) return deny();
      return Object.freeze({authenticated:true,authorityGranted:false,transportAllowed:false});
    } catch { return deny(); }
  };
}
