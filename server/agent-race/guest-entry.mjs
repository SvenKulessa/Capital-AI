// Candidate: explicit server-owned adapter only; no config-only production activation.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createLimiter } from '../http-security.mjs';
import { openRaceGenesis } from './dobbie-runner.mjs';
import { getRaceMissionPreview, getRaceTaskPreview } from '../../shared/agent-race-mission.mjs';
import { getRaceDashboard } from './dashboard.mjs';

const prefix='/api/agent-race/';
const cookieName='__Host-race_guest';
const ttl=86400;
const hash=x=>createHash('sha256').update(x).digest('hex');
export function createRaceGuestEntry({enabled=false,directory,keyHex,renderAvatar,readDashboardAggregate,origin='https://capital-ai.online',now=Date.now}={}){
  const configured=enabled===true&&typeof directory==='string'&&directory.startsWith('/')&&/^[a-f0-9]{64}$/i.test(keyHex??'')&&typeof renderAvatar==='function';
  const key=configured?Buffer.from(keyHex,'hex'):null;
  const sign=body=>createHmac('sha256',key).update('race-guest-v1:'+body).digest('hex');
  const issue=()=>{const body=randomBytes(32).toString('hex')+'.'+(Math.floor(now()/1000)+ttl);return body+'.'+sign(body)};
  const read=req=>{
    const values=String(req.headers.cookie??'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'='));
    if(values.length!==1)return null;
    const token=values[0].slice(cookieName.length+1);
    const m=/^([a-f0-9]{64})\.([0-9]{1,12})\.([a-f0-9]{64})$/.exec(token);
    if(!m)return null;
    const time=Math.floor(now()/1000),expires=Number(m[2]);
    if(!Number.isSafeInteger(expires)||expires<=time||expires>time+ttl)return null;
    if(!timingSafeEqual(Buffer.from(m[3],'hex'),Buffer.from(sign(m[1]+'.'+m[2]),'hex')))return null;
    return hash('race-owner-v1:'+m[1]);
  };
  const globalLimit=createLimiter(12,60000,1,now), clientLimit=createLimiter(8,60000,1024,now);
  // Public reads have their own bounded budget, independent of guest allocation.
  const readGlobal=createLimiter(600,60000,1,now), readClient=createLimiter(120,60000,1024,now);
  let inFlight=0;
  return {async handle(req,res,url,json){
    if(!url.pathname.startsWith(prefix)&&url.pathname!==prefix.slice(0,-1))return false;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Robots-Tag','noindex, nofollow');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    const reply=(status,data)=>{json(res,status,data);return true};
    const bodyPresent=()=>Boolean(req.headers['transfer-encoding']||req.headers['content-encoding']||(req.headers['content-length']&&req.headers['content-length']!=='0'));
    const client=req.socket.remoteAddress||'unknown';
    const limited=()=>{res.setHeader('Retry-After','60');return reply(429,{error:'rate_limited'})};
    // Exact request targets only: do not accept query tokens, fragments or normalized path aliases.
    if(url.search||url.hash||(typeof req.url==='string'&&req.url!==url.pathname))return reply(400,{error:'invalid_request'});
    const publicReads=[prefix+'mission',prefix+'tasks',prefix+'status',prefix+'dashboard'];
    if(publicReads.includes(url.pathname)){
      if(!readGlobal('global')||!readClient(client))return limited();
      if(req.method!=='GET'){res.setHeader('Allow','GET');return reply(405,{error:'method_not_allowed'})}
      if(bodyPresent())return reply(400,{error:'body_not_allowed'});
      // Public metadata permits CLI reads without Origin, never grants CORS.
      if(req.headers.origin!==undefined&&req.headers.origin!==origin)return reply(403,{error:'origin_denied'});
      if(url.pathname===prefix+'mission')return reply(200,getRaceMissionPreview());
      if(url.pathname===prefix+'tasks')return reply(200,getRaceTaskPreview());
      if(url.pathname===prefix+'dashboard')return reply(200,await getRaceDashboard({readAggregate:readDashboardAggregate,now}));
      return reply(200,{state:configured?'CONFIGURED_CANDIDATE':'UNAVAILABLE',liveVerified:false});
    }
    if(![prefix+'session',prefix+'join'].includes(url.pathname))return reply(404,{error:'not_found'});
    if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(405,{error:'method_not_allowed'})}
    if(req.headers.origin!==origin||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return reply(403,{error:'origin_denied'});
    if(bodyPresent())return reply(400,{error:'body_not_allowed'});
    if(!configured)return reply(503,{error:'guest_entry_unavailable'});
    if(!globalLimit('global')||!clientLimit(client))return limited();
    if(url.pathname===prefix+'session'){
      if(!read(req))res.setHeader('Set-Cookie',cookieName+'='+issue()+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+ttl);
      return reply(200,{state:'SESSION_ISSUED'});
    }
    const ownerId=read(req);if(!ownerId)return reply(401,{error:'guest_session_required'});
    if(inFlight>=2)return reply(429,{error:'busy'});
    inFlight++;
    let store;
    try{
      const principal=Object.freeze({authenticated:true,raceId:'race-preview-001',tenantId:'guest-preview',ownerId});
      store=await openRaceGenesis({directory,readPrincipal:async()=>principal,renderAvatar,maxRunners:100});
      const runner=await store.enter();
      return reply(200,{state:'JOINED_CANDIDATE',runnerId:runner.runnerId,name:runner.name,animal:runner.animal,strength:runner.strength,secondary:runner.secondary,imageSha256:runner.imageSha256,scoreStatus:'NOT_PROVEN',points:null,publicationAllowed:false});
    }catch(e){return reply(e?.message==='RACE_CAPACITY_REACHED'?429:503,{error:'guest_entry_unavailable'})}
    finally{store?.close();inFlight--}
  }};
}
