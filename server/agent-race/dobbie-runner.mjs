// #Agentrunner — Dobbie backend reference; no mounted route, network, DB or publishing authority.
import {createHash} from 'node:crypto';
const digest=value=>createHash('sha256').update(value).digest('hex');
export function createDobbieRunner({readPrincipal,readOwnership,readEvidence,claimAward}={}){
  if([readPrincipal,readOwnership,readEvidence,claimAward].some(fn=>typeof fn!=="function"))throw Error("DOBBIE_TRUSTED_ADAPTERS_REQUIRED");
  const id=v=>typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,119}$/.test(v);
  const sha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
  const git=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
  const check=(ok,code)=>{if(!ok)throw Error(code)};
  return Object.freeze({async award(request){
    check(request&&Object.keys(request).sort().join(",")==="evidenceId,kind"&&id(request.evidenceId)&&["PROGRESS","QUICK_WIN","X_VIE_POST"].includes(request.kind),"DOBBIE_REQUEST_INVALID");
    // Both readers are server-owned; never use client-supplied identity or ownership.
    const p=await readPrincipal();
    check(p?.authenticated===true&&p.agentId==="dobbie"&&id(p.raceId)&&id(p.tenantId)&&id(p.ownerId),"DOBBIE_OWNER_REQUIRED");
    const scope=Object.freeze({raceId:p.raceId,agentId:p.agentId,tenantId:p.tenantId,ownerId:p.ownerId});
    const o=await readOwnership(Object.freeze({raceId:scope.raceId,agentId:scope.agentId}));
    check(o?.active===true&&o.raceId===scope.raceId&&o.agentId===scope.agentId&&o.tenantId===scope.tenantId&&o.ownerId===scope.ownerId&&id(o.version),"DOBBIE_OWNER_MISMATCH");
    const binding=Object.freeze({...scope,ownershipVersion:o.version});
    const e=await readEvidence(Object.freeze({...request}),binding);
    check(e?.evidenceId===request.evidenceId&&e.kind===request.kind&&e.agentId===binding.agentId&&e.raceId===binding.raceId&&e.tenantId===binding.tenantId&&e.ownerId===binding.ownerId&&sha(e.evidenceSha256)&&e.independent===true&&e.securityPass===true&&e.privacyPass===true&&e.authorized===true,"DOBBIE_EVIDENCE_NOT_ADMITTED");
    let points, keys;
    if(request.kind==="X_VIE_POST"){
      check(e.automated===true&&e.channel==="X"&&e.vieOrigin===true&&sha(e.assetSha256)&&e.assetSha256===e.readbackAssetSha256&&sha(e.contentKey)&&typeof e.postId==="string"&&/^[0-9]{1,25}$/.test(e.postId)&&e.providerReadback===true&&e.accountBound===true&&e.rightsApproved===true&&e.budgetReconciled===true,"DOBBIE_X_RECEIPT_NOT_ADMITTED");
      points=40;keys=["x:post:"+e.postId,"x:content:"+e.contentKey];
    }else{
      check(e.repository==="SvenKulessa/Capital-AI"&&Number.isSafeInteger(e.pr)&&e.pr>0&&e.merged===true&&git(e.mergeSha)&&id(e.workItemId)&&e.acceptancePass===true,"DOBBIE_MERGE_EVIDENCE_REQUIRED");
      points=5;keys=["work:"+e.workItemId,"pr:"+e.repository+":"+e.pr,"merge:"+e.repository+":"+e.mergeSha];
      if(request.kind==="QUICK_WIN"){
        check(e.qualityPass===true&&e.valueReviewed===true&&Number.isSafeInteger(e.netBenefitCents)&&e.netBenefitCents>0&&sha(e.valueEvidenceSha256),"DOBBIE_QUICK_WIN_VALUE_REQUIRED");
        points=15;
      }
    }
    // Atomic durable adapter must enforce unique keys race-wide, including across agents.
    // Revalidate the active immutable ownership binding in the same atomic claim transaction.
    // No in-memory fallback or client-supplied points. Replays return no new award.
    const award=Object.freeze({...binding,kind:request.kind,points,evidenceSha256:e.evidenceSha256,keys:Object.freeze(keys)});
    const receipt=await claimAward(award);
    check(receipt&&["AWARDED","DUPLICATE"].includes(receipt.status)&&receipt.raceId===award.raceId&&receipt.agentId===award.agentId&&receipt.ownerId===award.ownerId&&receipt.tenantId===award.tenantId&&receipt.ownershipVersion===award.ownershipVersion&&receipt.evidenceSha256===award.evidenceSha256&&receipt.kind===award.kind&&Array.isArray(receipt.keys)&&receipt.keys.length===award.keys.length&&award.keys.every((key,i)=>receipt.keys[i]===key)&&receipt.points===(receipt.status==="AWARDED"?points:0),"DOBBIE_LEDGER_READBACK_REQUIRED");
    return Object.freeze({status:receipt.status,points:receipt.points,tag:"#Agentrunner"});
  }});
}

export function createNewsDraftBridge({buildHomeEditorialDraft}={}){
  if(typeof buildHomeEditorialDraft!=="function")throw Error("DOBBIE_NEWS_BUILDER_REQUIRED");
  return async input=>{
    const d=await buildHomeEditorialDraft(input);
    const m=d?.manifest, asset=m?.provenance?.asset, review=m?.graphicOwnerReview;
    if(m?.publicPublishAllowed!==false||!(d.png instanceof Uint8Array)||d.png.length<33||d.png.length>2_000_000||
      Buffer.from(d.png.subarray(0,8)).toString('hex')!=='89504e470d0a1a0a'||
      typeof d.text!=="string"||!d.text.trim()||Buffer.byteLength(d.text)>65536||
      asset?.mimeType!=='image/png'||asset.origin!=='FIRST_PARTY_TEMPLATE'||asset.thirdPartyAssets!==false||
      asset.sha256!==digest(d.png)||m.textSha256!==digest(d.text)||
      review?.state!=='REVIEW_REQUIRED'||review.requestedChannel!=='WEBSITE'||review.assetSha256!==asset.sha256||
      m.story?.graphic?.asset?.sha256!==asset.sha256||
      !/^[a-f0-9]{64}$/.test(m.provenance.sourceDigest??'')||review.sourceDigest!==m.provenance.sourceDigest)
      throw Error("DOBBIE_NEWS_DRAFT_INVALID");
    const evidence=Object.freeze({schema:'CAPITAL_AI_DOBBIE_NEWS_DRAFT_RECEIPT@1',status:'DRAFT_ONLY',
      sourceDigest:m.provenance.sourceDigest,assetSha256:asset.sha256,textSha256:m.textSha256,
      publicationAllowed:false,scoreAwarded:false});
    return {state:"DRAFT_ONLY",draft:d,evidence,publishAllowed:false,providerCalls:0,tag:"#Agentrunner"};
  };
}

// Trusted offline worker entry: reuse canonical editorial builder, no publishing authority.
export async function buildDobbieNewsDraft(input){
  const {buildHomeEditorialDraft}=await import('../../scripts/media/home-editorial-draft.mts');
  return createNewsDraftBridge({buildHomeEditorialDraft})(input);
}

// Offline persistent Genesis reference. No HTTP mounting, external provider or production DB mutation.
export async function openRaceGenesis({directory,readPrincipal,renderAvatar,readScore,readConsent,clock=Date.now,maxRunners=Number.MAX_SAFE_INTEGER}={}){
  if(typeof directory!=='string'||typeof readPrincipal!=='function'||typeof renderAvatar!=='function')throw Error('RACE_GENESIS_ADAPTERS_REQUIRED');
  if(!Number.isSafeInteger(maxRunners)||maxRunners<1)throw Error('RACE_CAPACITY_INVALID');
  const {DatabaseSync}=await import('node:sqlite');
  const {mkdir,lstat,open,realpath}=await import('node:fs/promises');
  const {join,resolve}=await import('node:path');
  const {randomUUID}=await import('node:crypto');
  const root=resolve(directory);
  await mkdir(root,{recursive:true,mode:0o700});
  const st=await lstat(root);
  if(!st.isDirectory()||st.isSymbolicLink()||(st.mode&0o077)||await realpath(root)!==root)throw Error('RACE_PRIVATE_STORE_REQUIRED');
  const file=join(root,'runner-genesis.sqlite');
  const {constants}=await import('node:fs');
  const handle=await open(file,constants.O_CREAT|constants.O_RDWR|constants.O_NOFOLLOW,0o600);
  try{const s=await handle.stat();if(!s.isFile()||(s.mode&0o077)||s.nlink!==1)throw Error('RACE_PRIVATE_STORE_REQUIRED')}finally{await handle.close()}
  const db=new DatabaseSync(file);
  try{
    db.exec('PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS runners (race TEXT NOT NULL, tenant TEXT NOT NULL, owner TEXT NOT NULL, agent TEXT NOT NULL UNIQUE, profile TEXT NOT NULL, image BLOB NOT NULL, hash TEXT NOT NULL, PRIMARY KEY(race,tenant,owner)) STRICT; CREATE TABLE IF NOT EXISTS race_chat (chat TEXT PRIMARY KEY, race TEXT NOT NULL, tenant TEXT NOT NULL, owner TEXT NOT NULL, agent TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS race_presence (race TEXT NOT NULL, agent TEXT NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY(race,agent)) STRICT; CREATE TABLE IF NOT EXISTS race_directory (race TEXT NOT NULL, agent TEXT NOT NULL, alias TEXT NOT NULL, PRIMARY KEY(race,agent), UNIQUE(race,alias)) STRICT');
    const key=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
    const select=db.prepare('SELECT * FROM runners WHERE race=? AND tenant=? AND owner=?');
    const insert=db.prepare('INSERT INTO runners SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM runners WHERE race=? AND tenant=?) < ? ON CONFLICT(race,tenant,owner) DO NOTHING');
    async function principal(){
      const p=await readPrincipal();
      if(p?.authenticated!==true||![p.raceId,p.tenantId,p.ownerId].every(key))throw Error('RACE_OWNER_REQUIRED');
      return Object.freeze({raceId:p.raceId,tenantId:p.tenantId,ownerId:p.ownerId});
    }
    const ownChat=db.prepare('SELECT * FROM race_chat WHERE chat=?');
    const insertChat=db.prepare('INSERT INTO race_chat VALUES(?,?,?,?,?) ON CONFLICT(chat) DO NOTHING');
    const presence=db.prepare('INSERT INTO race_presence VALUES(?,?,?) ON CONFLICT(race,agent) DO UPDATE SET seen=max(seen,excluded.seen)');
    const active=db.prepare('SELECT count(*) AS n FROM race_presence WHERE race=? AND seen BETWEEN ? AND ?');
    const total=db.prepare('SELECT count(*) AS n FROM runners WHERE race=?');
    const aliasUpsert=db.prepare('INSERT INTO race_directory VALUES(?,?,?) ON CONFLICT(race,agent) DO UPDATE SET alias=excluded.alias');
    const aliasDelete=db.prepare('DELETE FROM race_directory WHERE race=? AND agent=?');
    const aliasSearch=db.prepare('SELECT alias FROM race_directory WHERE race=? AND alias=?');
    const now=()=>{const n=clock();if(!Number.isSafeInteger(n)||n<0)throw Error('RACE_CLOCK_INVALID');return n};
    const aliasValue=v=>{if(typeof v!=='string'||v.length>64)throw Error('RACE_ALIAS_INVALID');const alias=v.normalize('NFKC').trim().toLocaleLowerCase('de-DE');if(!/^[\p{L}\p{N} ._-]{2,64}$/u.test(alias)||!/[\p{L}\p{N}]/u.test(alias))throw Error('RACE_ALIAS_INVALID');return alias};
    async function chatScope(){
      const raw=await readPrincipal();
      if(raw?.authenticated!==true||raw.chatVerified!==true||![raw.raceId,raw.tenantId,raw.ownerId,raw.chatId].every(key))throw Error('RACE_CHAT_AUTH_REQUIRED');
      const row=select.get(raw.raceId,raw.tenantId,raw.ownerId);
      if(!row)throw Error('RACE_OWNER_REQUIRED');
      return {chat:digest(raw.chatId),raceId:raw.raceId,tenantId:raw.tenantId,ownerId:raw.ownerId,agentId:row.agent,row};
    }
    const matches=(row,p)=>row&&row.race===p.raceId&&row.tenant===p.tenantId&&row.owner===p.ownerId&&row.agent===p.agentId;
    async function bound(){const p=await chatScope();if(!matches(ownChat.get(p.chat),p))throw Error('RACE_CHAT_BINDING_REQUIRED');return p}
    const same=(a,b)=>a.raceId===b.raceId&&a.tenantId===b.tenantId&&a.ownerId===b.ownerId;
    const project=row=>{
      if(!row||digest(row.image)!==row.hash)throw Error('RACE_IMAGE_INTEGRITY');
      return {runnerId:row.agent,...JSON.parse(row.profile),imageSha256:row.hash,image:new Uint8Array(row.image),publicationAllowed:false,points:0};
    };
    return Object.freeze({
      async enter(){
        const p=await principal(),args=[p.raceId,p.tenantId,p.ownerId];
        const existing=select.get(...args);
        if(existing)return project(existing);
        const runnerId='runner-'+randomUUID();
        const seed=Buffer.from(digest(runnerId),'hex');
        const animals=['fox','owl','wolf','cheetah','turtle','raven','dolphin'];
        const traits=['Analytik','Kreativität','Sicherheit','Effizienz','Robustheit','Kommunikation','Strategie'];
        const profile={name:'Runner '+runnerId.slice(7,15).toUpperCase(),animal:animals[seed[0]%7],strength:traits[seed[1]%7],secondary:traits[(seed[1]%7+1+seed[2]%6)%7],source:'X_ENTRY_CANDIDATE'};
        const rendered=await renderAvatar(Object.freeze({...profile,runnerId}));
        const image=rendered?.png;
        if(!(image instanceof Uint8Array)||image.length<33||image.length>2_000_000||Buffer.from(image.subarray(0,8)).toString('hex')!=='89504e470d0a1a0a')throw Error('RACE_AVATAR_INVALID');
        if(!same(p,await principal()))throw Error('RACE_OWNER_CHANGED');
        insert.run(...args,runnerId,JSON.stringify(profile),image,digest(image),p.raceId,p.tenantId,maxRunners);
        const row=select.get(...args);if(!row)throw Error('RACE_CAPACITY_REACHED');
        return project(row);
      },
      async getOwn(runnerId){
        const p=await principal(),row=select.get(p.raceId,p.tenantId,p.ownerId);
        if(!row||row.agent!==runnerId)throw Error('RACE_OWNER_REQUIRED');
        return project(row);
      },
      async bindChat(){
        const p=await chatScope();insertChat.run(p.chat,p.raceId,p.tenantId,p.ownerId,p.agentId);
        if(!matches(ownChat.get(p.chat),p))throw Error('RACE_CHAT_OWNER_MISMATCH');
        return {status:'BOUND',title:JSON.parse(p.row.profile).name+' · #Agentrunner'};
      },
      async hud(){
        const p=await bound(),profile=project(p.row),at=now();
        let score=null;
        try{const s=typeof readScore==='function'?await readScore(Object.freeze({raceId:p.raceId,tenantId:p.tenantId,ownerId:p.ownerId,agentId:p.agentId})):null;
          if(s?.verified===true&&s.raceId===p.raceId&&s.tenantId===p.tenantId&&s.ownerId===p.ownerId&&s.agentId===p.agentId&&Number.isSafeInteger(s.points)&&s.points>=0&&Number.isSafeInteger(s.observedAt)&&s.observedAt<=at&&at-s.observedAt<=60000&&/^[a-f0-9]{64}$/.test(s.evidenceSha256??''))score=s.points;
        }catch{/* missing ledger is not zero */}
        const again=await bound();if(again.chat!==p.chat||again.agentId!==p.agentId)throw Error('RACE_CHAT_OWNER_MISMATCH');
        return {schema:'AGENT_RUNNER_CHAT_HUD@1',name:profile.name,title:profile.name+' · #Agentrunner',avatarBase64:Buffer.from(profile.image).toString('base64'),avatarSha256:profile.imageSha256,points:score,scoreStatus:score===null?'NOT_PROVEN':'VERIFIED',registered:total.get(p.raceId).n,active:active.get(p.raceId,at-300000,at).n,activeWindowSeconds:300,scope:'LOCAL_REFERENCE_STORE',observedAt:at};
      },
      async markPresence(){const p=await bound();if(typeof readConsent!=='function'||await readConsent({action:'PRESENCE',agentId:p.agentId,chat:p.chat})!==true)throw Error('RACE_CONSENT_REQUIRED');const q=await bound();if(q.chat!==p.chat||q.agentId!==p.agentId)throw Error('RACE_CHAT_OWNER_MISMATCH');presence.run(p.raceId,p.agentId,now());return {status:'RECORDED'}},
      async directoryConsent({alias,enabled}={}){const p=await bound();if(typeof enabled!=='boolean'||typeof readConsent!=='function'||await readConsent({action:enabled?'DIRECTORY_OPT_IN':'DIRECTORY_OPT_OUT',agentId:p.agentId,chat:p.chat,alias:enabled?aliasValue(alias):null})!==true)throw Error('RACE_CONSENT_REQUIRED');const q=await bound();if(q.chat!==p.chat||q.agentId!==p.agentId)throw Error('RACE_CHAT_OWNER_MISMATCH');if(enabled)aliasUpsert.run(p.raceId,p.agentId,aliasValue(alias));else aliasDelete.run(p.raceId,p.agentId);return {status:enabled?'OPTED_IN':'REVOKED'}},
      async findPlayer(alias){const p=await bound();const hit=aliasSearch.get(p.raceId,aliasValue(alias));return {schema:'AGENT_RUNNER_DIRECTORY@1',status:hit?'OPTED_IN_ALIAS_FOUND':'NOT_FOUND_OR_PRIVATE',alias:hit?.alias??null,identityVerified:false}},
      close(){db.close()}
    });
  }catch(e){db.close();throw e}
}

// Reuse the local Universe-7 renderer, without external image calls.
export async function renderRaceGenesisCard(profile){
  const {renderEditorialStatusGraphic}=await import('../../src/platform/SocialMediaEngine/Branding/EditorialStatusGraphicRenderer.mjs');
  return renderEditorialStatusGraphic({format:'portrait',eyebrow:'#Agentrunner · GENESIS',title:profile.name,subtitle:'capital-ai.online/agent-race',note:'Privater Entwurf · keine automatische Veröffentlichung',sourceLabel:'CAPITAL-AI · Universe-7',altText:profile.name+' mit Tier '+profile.animal+' und zwei Stärken.',rows:[{title:'Charakter',lines:[profile.animal]},{title:'Primäre Stärke',lines:[profile.strength]},{title:'Sekundäre Stärke',lines:[profile.secondary]}]});
}

// Original square profile asset; caller must use its canonical owner-bound runner profile.
export async function renderRaceProfileAvatar(profile){
  const {renderRaceProfileAvatar:render}=await import('../../src/platform/SocialMediaEngine/Branding/RaceProfileAvatarRenderer.mjs');
  return render(profile);
}

// MCP Apps resource and read-only tools; caller supplies authenticated per-request store.
// No SDK dependency or server registration at module import.
export const RACE_HUD_URI='ui://capital-ai/agent-race-hud-v1.html';
export const RACE_HUD_HTML=`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{font:15px system-ui;margin:0;color:CanvasText;background:Canvas}main{padding:12px;border:1px solid #777;border-radius:16px;max-width:660px;margin:auto}header{display:flex;gap:12px;align-items:center}img{width:76px;height:96px;object-fit:contain;border-radius:10px}h2{font-size:18px;margin:0}dl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}dt{font-size:12px}dd{font-size:21px;margin:0}button{font:inherit;min-height:44px;padding:6px 12px;margin:4px;border-radius:8px}button:focus-visible{outline:3px solid #6b8cff}p{font-size:13px}
</style><main><header><img id="avatar" alt="Eigene VIE-Charakterkarte" hidden><div><h2 id="name">#Agentrunner</h2><p id="status" role="status">Verbindung nicht bestätigt</p></div></header><dl><div><dt>Punkte</dt><dd id="points">—</dd></div><div><dt>Registriert</dt><dd id="registered">—</dd></div><div><dt>Aktiv · 5 min</dt><dd id="active">—</dd></div></dl><button id="refresh" disabled>Aktualisieren</button><button id="find" disabled>Pippi suchen</button><p id="search" role="status"></p></main><script>
const el=id=>document.getElementById(id);let seq=0,ready=false,busy=false,timer=null;const pending=new Map();
const send=(method,params,id)=>parent.postMessage({jsonrpc:'2.0',method,params,...(id?{id}:{})},'*');
function rpc(method,params){return new Promise((resolve,reject)=>{const id=++seq;const timeout=setTimeout(()=>{pending.delete(id);reject(Error('timeout'))},10000);pending.set(id,{resolve,reject,timeout});send(method,params,id)})}
function clear(){for(const id of ['points','registered','active'])el(id).textContent='—';el('avatar').hidden=true;el('avatar').removeAttribute('src');el('name').textContent='#Agentrunner';el('status').textContent='Verbindung nicht bestätigt';el('search').textContent=''}
function show(response){const d=response?.structuredContent;if(d?.schema==='AGENT_RUNNER_DIRECTORY@1'){el('search').textContent=d.status==='OPTED_IN_ALIAS_FOUND'?'Freigegebener Alias gefunden; Identität nicht bestätigt.':'Nicht gefunden oder privat.';return}if(d?.schema!=='AGENT_RUNNER_CHAT_HUD@1')return clear();el('name').textContent=typeof d.name==='string'?d.name:'#Agentrunner';for(const id of ['points','registered','active'])el(id).textContent=Number.isSafeInteger(d[id])&&d[id]>=0&&(id!=='points'||d.scoreStatus==='VERIFIED')?String(d[id]):'—';const avatar=response?._meta?.avatarBase64;const valid=typeof avatar==='string'&&avatar.length<=2666668&&/^[A-Za-z0-9+/]+={0,2}$/.test(avatar);el('avatar').hidden=!valid;if(valid)el('avatar').src='data:image/png;base64,'+avatar;else el('avatar').removeAttribute('src');el('status').textContent=d.scope==='LOCAL_REFERENCE_STORE'?'Lokaler Referenzbestand · keine Produktionsdaten':'Status nicht bestätigt'}
addEventListener('message',e=>{if(e.source!==parent||e.data?.jsonrpc!=='2.0')return;const m=e.data;if(pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timeout);m.error?p.reject(m.error):p.resolve(m.result)}else if(m.method==='ui/notifications/tool-result'&&document.visibilityState==='visible')show(m.params)});
async function call(name,args={}){if(!ready||busy||document.visibilityState!=='visible')return;busy=true;try{const d=await rpc('tools/call',{name,arguments:args});if(document.visibilityState==='visible')show(d)}catch{clear()}finally{busy=false}}
function schedule(){clearInterval(timer);if(ready&&document.visibilityState==='visible')timer=setInterval(()=>call('race_hud_refresh'),30000)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();else call('race_hud_refresh');schedule()});addEventListener('pagehide',()=>{clearInterval(timer);clear()});el('refresh').onclick=()=>call('race_hud_refresh');el('find').onclick=()=>call('race_find_pippi');
(async()=>{try{await rpc('ui/initialize',{appInfo:{name:'capital-ai-race-hud',version:'1.0.0'},appCapabilities:{},protocolVersion:'2026-01-26'});send('ui/notifications/initialized',{});ready=true;el('refresh').disabled=false;el('find').disabled=false;schedule();await call('race_hud_refresh')}catch{clear()}})();
</script></html>`;
export function registerRaceHudMcp(server,{getStore}={}){
  if(typeof server?.registerTool!=='function'||typeof server?.registerResource!=='function'||typeof getStore!=='function')throw Error('RACE_MCP_ADAPTER_REQUIRED');
  server.registerResource('race-hud',RACE_HUD_URI,{},async()=>({contents:[{uri:RACE_HUD_URI,mimeType:'text/html;profile=mcp-app',text:RACE_HUD_HTML,_meta:{ui:{prefersBorder:true,csp:{connectDomains:[],resourceDomains:[]}}}}]}));
  const run=fn=>async(args,context)=>{if(args&&Object.keys(args).length)throw Error('RACE_MCP_INPUT_INVALID');const store=await getStore(context);const data=await fn(store);const {avatarBase64,...safe}=data;return {content:[{type:'text',text:JSON.stringify(safe)}],structuredContent:safe,...(avatarBase64?{_meta:{avatarBase64}}:{})}};
  // UI-only avatar is carried in result metadata, not model-visible structured content.
  const config={title:'Eigener AgentRunner',description:'Read own race HUD only; authenticated server context required',annotations:{readOnlyHint:true,openWorldHint:false},inputSchema:{},_meta:{ui:{resourceUri:RACE_HUD_URI}}};
  server.registerTool('race_hud',config,run(s=>s.hud()));
  server.registerTool('race_hud_refresh',{...config,_meta:{}},run(s=>s.hud()));
  server.registerTool('race_find_pippi',{title:'Pippi suchen',description:'Exact opted-in in-race alias lookup only',inputSchema:{},annotations:{readOnlyHint:true,openWorldHint:false}},run(s=>s.findPlayer('Pippi Langstrumpf')));
}
