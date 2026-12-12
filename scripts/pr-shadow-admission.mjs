
import {createHash} from 'node:crypto';
const SHA=/^[a-f0-9]{40}$/;
const REPO=1293009324;
const REQUIRED=['Docker Security Gate','Domain Governance','CodeQL'];
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Inputs from trusted provider readers only. A receipt is evidence, never authority.
export function shadowAdmission(p, main, {clearance=null, dependencies=[], merged=[], rulesetVerified=false}={}) {
  const reasons=[];
  if(!SHA.test(main??'')||!SHA.test(p.head??'')||p.base!==main||p.observedHead!==p.head||p.behind!==0) reasons.push('STALE');
  if(p.sameRepo!==true||p.open!==true||p.draft!==false||p.repositoryId!==REPO) reasons.push('IDENTITY');
  if(p.mergeable!==true||p.mergeState!=='clean'||p.unresolvedThreads!==0) reasons.push('REVIEW');
  if(!rulesetVerified) reasons.push('RULESET');
  // No PR title, body, label or event payload can clear a HOLD.
  if(p.hold===true||clearance?.verified!==true||clearance?.repositoryId!==REPO||clearance?.pr!==p.number||clearance?.head!==p.head||clearance?.main!==main) reasons.push('HOLD');
  if(!p.checksComplete||p.checkRef!==p.head||!REQUIRED.every(name=>{
    const checks=(p.checks??[]).filter(c=>c.name===name);
    return checks.length===1&&checks[0].status==='completed'&&checks[0].conclusion==='success'&&checks[0].head_sha===p.head&&checks[0].app?.id===(name==='CodeQL'?57789:15368);
  })) reasons.push('CI');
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
