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
export async function openRaceGenesis({directory,readPrincipal,renderAvatar}={}){
  if(typeof directory!=='string'||typeof readPrincipal!=='function'||typeof renderAvatar!=='function')throw Error('RACE_GENESIS_ADAPTERS_REQUIRED');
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
    db.exec('PRAGMA busy_timeout=5000; PRAGMA trusted_schema=OFF; CREATE TABLE IF NOT EXISTS runners (race TEXT NOT NULL, tenant TEXT NOT NULL, owner TEXT NOT NULL, agent TEXT NOT NULL UNIQUE, profile TEXT NOT NULL, image BLOB NOT NULL, hash TEXT NOT NULL, PRIMARY KEY(race,tenant,owner)) STRICT');
    const key=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
    const select=db.prepare('SELECT * FROM runners WHERE race=? AND tenant=? AND owner=?');
    const insert=db.prepare('INSERT INTO runners VALUES(?,?,?,?,?,?,?) ON CONFLICT(race,tenant,owner) DO NOTHING');
    async function principal(){
      const p=await readPrincipal();
      if(p?.authenticated!==true||![p.raceId,p.tenantId,p.ownerId].every(key))throw Error('RACE_OWNER_REQUIRED');
      return Object.freeze({raceId:p.raceId,tenantId:p.tenantId,ownerId:p.ownerId});
    }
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
        insert.run(...args,runnerId,JSON.stringify(profile),image,digest(image));
        return project(select.get(...args));
      },
      async getOwn(runnerId){
        const p=await principal(),row=select.get(p.raceId,p.tenantId,p.ownerId);
        if(!row||row.agent!==runnerId)throw Error('RACE_OWNER_REQUIRED');
        return project(row);
      },
      close(){db.close()}
    });
  }catch(e){db.close();throw e}
}

// Reuse the local Universe-7 renderer, without external image calls.
export async function renderRaceGenesisCard(profile){
  const {renderEditorialStatusGraphic}=await import('../../src/platform/SocialMediaEngine/Branding/EditorialStatusGraphicRenderer.mjs');
  return renderEditorialStatusGraphic({format:'portrait',eyebrow:'#Agentrunner · GENESIS',title:profile.name,subtitle:'Dein eigener AgentRunner',note:'Privater Entwurf · keine automatische Veröffentlichung',sourceLabel:'CAPITAL-AI · Universe-7',altText:profile.name+' mit Tier '+profile.animal+' und zwei Stärken.',rows:[{title:'Charakter',lines:[profile.animal]},{title:'Primäre Stärke',lines:[profile.strength]},{title:'Sekundäre Stärke',lines:[profile.secondary]}]});
}
