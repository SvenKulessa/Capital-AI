
import {createHash} from 'node:crypto';
const SHA=/^[a-f0-9]{40}$/;
const REPO=1293009324;
// The two native status contexts are distinct from the supplemental CodeQL
// run. Neither set replaces live code-scanning or code-quality rules.
export const STATUS_CONTEXTS = Object.freeze(['Docker Security Gate', 'Domain Governance']);
export const CHECK_EVIDENCE = Object.freeze([...STATUS_CONTEXTS, 'CodeQL']);

export function checkEvidence(pr, name) {
  if (!CHECK_EVIDENCE.includes(name) || pr.checksComplete !== true ||
      !SHA.test(pr.head ?? '') || pr.checkRef !== pr.head || !Array.isArray(pr.checks)) return null;
  const matches = pr.checks.filter(check => check?.name === name);
  if (matches.length !== 1) return null;
  const check = matches[0];
  return check.status === 'completed' && check.conclusion === 'success' &&
    check.head_sha === pr.head && check.app?.id === (name === 'CodeQL' ? 57789 : 15368)
    ? check : null;
}
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Inputs from trusted provider readers only. A receipt is evidence, never authority.
export function shadowAdmission(p, main, {clearance=null, dependencies=[], merged=[], rulesetVerified=false}={}) {
  const reasons=[];
  if(!SHA.test(main??'')||!SHA.test(p.head??'')||p.base!==main||p.observedHead!==p.head||p.behind!==0) reasons.push('STALE');
  if(p.sameRepo!==true||p.open!==true||p.draft!==false||p.repositoryId!==REPO) reasons.push('IDENTITY');
  if(p.mergeable!==true||p.mergeState!=='clean'||p.unresolvedThreads!==0) reasons.push('REVIEW');
  if(rulesetVerified!==true) reasons.push('RULESET');
  // No PR title, body, label or event payload can clear a HOLD.
  if(p.hold===true||clearance?.verified!==true||clearance?.repositoryId!==REPO||clearance?.pr!==p.number||clearance?.head!==p.head||clearance?.main!==main) reasons.push('HOLD');
  if (!CHECK_EVIDENCE.every(name => checkEvidence(p, name))) reasons.push('CI');
  if(dependencies.some(n=>!merged.includes(n))) reasons.push('DEPENDENCY');
  const id=digest([REPO,p.number,p.head,main]);
  return {id,number:p.number,head:p.head,main,reasons,state:reasons.length?'HOLD':'SHADOW_CANDIDATE',mergeAuthority:false};
}
export function dependencyOrder(ids, edges){
  const remaining=new Set(ids), order=[];
  if(remaining.size!==ids.length||edges.some(([a,b])=>!remaining.has(a)||!remaining.has(b)||a===b)) throw Error('INVALID_DEPENDENCY');
  while(remaining.size){
    const ready=[...remaining].filter(n=>!edges.some(([a,b])=>b===n&&remaining.has(a))).sort((a,b)=>a-b);
    if(!ready.length) throw Error('DEPENDENCY_CYCLE');
    for(const n of ready){remaining.delete(n);order.push(n)}
  }
  return order;
}
// Host-injected, repository-bound transport only. No token, CLI, or default network access.
// Tags are create-only reservations, not authority. Never delete or overwrite them here.
// The host must independently verify transport identity, rights and namespace protection.
export function createGitHubReplayStore(request) {
  if(typeof request!=='function') throw Error('TRUSTED_TRANSPORT_REQUIRED');
  return Object.freeze({async reserve(id,head) {
    if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id)||typeof head!=='string'||!SHA.test(head)) return 'UNAVAILABLE';
    const name='tags/cai-shadow-replay/v1/'+id, ref='refs/'+name;
    const root='/repos/SvenKulessa/Capital-AI/git/';
    try {
      const created=await request('POST',root+'refs',{ref,sha:head});
      if(created?.status===201&&created.data?.ref===ref&&created.data?.object?.sha===head&&created.data?.object?.type==='commit') return 'RESERVED';
      if(created?.status!==422) return 'UNAVAILABLE';
      // A validation error is not automatically a duplicate. Read the exact ref.
      const existing=await request('GET',root+'ref/'+name);
      return existing?.status===200&&existing.data?.ref===ref&&existing.data?.object?.sha===head&&existing.data?.object?.type==='commit'?'REPLAY':'UNAVAILABLE';
    } catch { return 'UNAVAILABLE'; }
  }});
}

// No process-local replay set. A host must inject a persistent reservation store.
// Busy is only a local guard, not a distributed lock across different receipts.
export function createShadowAdapter({replayStore}={}) {
  let busy=false;
  return async (receipt,readCurrent)=>{
    if(busy) return 'BUSY';
    if(receipt?.state!=='SHADOW_CANDIDATE'||receipt.mergeAuthority!==false||
       !Number.isSafeInteger(receipt.number)||receipt.number<1||
       !SHA.test(receipt.head??'')||!SHA.test(receipt.main??'')||
       receipt.id!==digest([REPO,receipt.number,receipt.head,receipt.main])) return 'HOLD';
    if(typeof replayStore?.reserve!=='function'||typeof readCurrent!=='function') return 'REPLAY_STORE_UNAVAILABLE';
    busy=true;
    try{
      const current=await readCurrent();
      if(current?.head!==receipt.head||current?.main!==receipt.main) return 'STALE';
      const reserved=await replayStore.reserve(receipt.id,receipt.head);
      if(reserved==='REPLAY') return 'REPLAY';
      if(reserved!=='RESERVED') return 'REPLAY_STORE_UNAVAILABLE';
      // Consume reservations even if the second read fails or drifts.
      const after=await readCurrent();
      if(after?.head!==receipt.head||after?.main!==receipt.main) return 'STALE';
      return 'SHADOW_ONLY';
    }catch{return 'REPLAY_STORE_UNAVAILABLE';}
    finally{busy=false}
  };
}

 // An overlap alone is not proof of dependency direction. Keep unknown edges blocking.
export function shadowConflictGraph(report) {
  const edges=report.edges.map(e=>({from:e.a,to:e.b,kind:'UNRESOLVED_OVERLAP',directionVerified:false}));
  return {edges,order:null,authority:false};
}

/* V5: existing shadow admission + provider-injected singleton CAS.
 * No default provider, no new authority, no native activation by this module.
 * Provider MUST atomically enforce ownership, revision and authority at dispatch;
 * a read followed by an unconditional GitHub mutation is not a valid port.
 * Durable store must retain uncertain intents without TTL/automatic takeover.
 */
export function createMergeLeaseAdapter({provider,authorityReader,replayStore}={}) {
  const result=(state,extra={})=>Object.freeze({state,...extra});
  const valid=s=>s?.repositoryId===REPO&&Number.isSafeInteger(s.number)&&s.number>0&&
    SHA.test(s.head??'')&&SHA.test(s.main??'')&&/^[a-f0-9]{64}$/.test(s.policySha256??'')&&
    /^[a-f0-9]{64}$/.test(s.requestId??'')&&['NATIVE_AUTO_MERGE','SHA_BOUND_SQUASH'].includes(s.operation);
  const fields=['repositoryId','number','head','main','policySha256','requestId','operation'];
  const matches=(a,b)=>a&&b&&fields.every(k=>a[k]===b[k]);
  const bound=(a,b)=>matches(a,b)&&a.authorized===true&&a.revoked===false&&
    Number.isSafeInteger(a.expiresAtMs)&&a.expiresAtMs>Date.now();
  return async input=>{
    if(!valid(input))return result('INVALID_SCOPE');
    if(typeof authorityReader!=='function'||typeof replayStore?.reserve!=='function'||
      !['acquire','read','markIntent','dispatchConditional','readEffect','releaseConditional'].every(k=>typeof provider?.[k]==='function'))
      return result('HOST_UNAVAILABLE');
    const scope=Object.freeze(Object.fromEntries(fields.map(k=>[k,input[k]])));
    let lease=null,intent=false;
    const owner=()=>lease&&typeof lease.token==='string'&&lease.token.length>=32&&matches(lease,scope);
    const release=async evidence=>{
      const response=await provider.releaseConditional(scope,lease.token,evidence);
      return response==='RELEASED';
    };
    const stop=async state=>result(await release({state:'NO_DISPATCH'})?state:'LEASE_RELEASE_UNCERTAIN');
    const admission=async()=>{
      const a=await authorityReader(scope);
      if(!bound(a,scope))return false;
      const snapshot=await provider.read(scope);
      if(!matches(snapshot,scope)||snapshot.activeAutoMerges!==0||
        snapshot.providerAtomicityVerified!==true||snapshot.exclusiveScopeVerified!==true||
        snapshot.technicalReviewVerified!==true||snapshot.allApplicableChecksPassed!==true||
        snapshot.codeQualityVerified!==true||snapshot.pr?.number!==scope.number||
        snapshot.pr.head!==scope.head)return false;
      if(scope.operation==='NATIVE_AUTO_MERGE'&&
        (snapshot.revisionFrozenUntilTerminal!==true||snapshot.revocationEnforcedUntilTerminal!==true))return false;
      return shadowAdmission(snapshot.pr,scope.main,{clearance:snapshot.clearance,
        rulesetVerified:snapshot.rulesetVerified===true,
        dependencies:snapshot.dependencies??[],merged:snapshot.merged??[]}).state==='SHADOW_CANDIDATE';
    };
    try {
      if(!await admission())return result('ADMISSION_HOLD');
      // Repository-wide key, NOT a per-PR lock. CAS store must reject contenders.
      lease=await provider.acquire(scope);
      if(lease?.state==='BUSY')return result('BUSY');
      if(lease?.state!=='ACQUIRED'||!owner())return result('LEASE_UNCERTAIN');
      if(!await admission())return await stop('STALE_OR_REVOKED');
      const replay=await replayStore.reserve(digest([REPO,scope.requestId,scope.number,scope.head,scope.main,scope.policySha256,scope.operation]),scope.head);
      if(replay!=='RESERVED')return await stop(replay==='REPLAY'?'REPLAY':'REPLAY_STORE_UNAVAILABLE');
      // Durable intent BEFORE any dispatch; uncertainty retains lease.
      intent=true;
      if(await provider.markIntent(scope,lease.token)!=='MARKED')return result('INTENT_UNCERTAIN');
      if(!await admission())return result('INTENT_HELD');
      const effect=await provider.dispatchConditional(scope,lease.token);
      if(effect?.state!=='APPLIED')return result('DISPATCH_UNCERTAIN');
      const observed=await provider.readEffect(scope,lease.token);
      if(!matches(observed,scope))return result('EFFECT_NOT_PROVEN');
      if(scope.operation==='NATIVE_AUTO_MERGE'&&observed.state==='AUTO_MERGE_ENABLED'&&observed.providerRevisionGuardActive===true)
        return result('AUTO_MERGE_ENABLED_LEASE_RETAINED');
      if(observed.state!=='MERGED'||!SHA.test(observed.mergeSha??'')||
        observed.mainContainsMerge!==true||observed.mergedHead!==scope.head||
        observed.activeAutoMerges!==0)return result('EFFECT_NOT_PROVEN');
      return result(await release(observed)?'MERGED_VERIFIED':'MERGED_LEASE_RELEASE_UNCERTAIN',{mergeSha:observed.mergeSha});
    }catch{
      // No automatic unlock, blind retry or timeout takeover after uncertain intent.
      return result(intent||lease?'LEASE_HELD_OR_UNCERTAIN':'HOST_UNAVAILABLE');
    }
  };
}
