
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
// Serial in-process simulation only. No injected writer, token, or network mutation.
export function createShadowAdapter(){
  let busy=false; const seen=new Set();
  return async (receipt,readCurrent)=>{
    if(busy) return 'BUSY';
    if(receipt?.state!=='SHADOW_CANDIDATE'||receipt.mergeAuthority!==false) return 'HOLD';
    if(seen.has(receipt.id)) return 'REPLAY';
    busy=true;
    try{
      const current=await readCurrent();
      if(current?.head!==receipt.head||current?.main!==receipt.main) return 'STALE';
      seen.add(receipt.id);
      return 'SHADOW_ONLY';
    }finally{busy=false}
  };
}

 // An overlap alone is not proof of dependency direction. Keep unknown edges blocking.
export function shadowConflictGraph(report) {
  const edges=report.edges.map(e=>({from:e.a,to:e.b,kind:'UNRESOLVED_OVERLAP',directionVerified:false}));
  return {edges,order:null,authority:false};
}
