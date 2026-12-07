// Pure projection of existing authenticated host snapshots. No new counter,
// storage, provider calls, permission grant or inference from a missing PR.
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const text = (x, max=200) => typeof x === 'string' && x.length>0 && x.length<=max && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(x);
const scopeDigest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const fields = ['headSha','draft','state','ci','priority','holdCause'];
const time = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(Date.parse(x)).toISOString()===x;
const unknown = reason => Object.freeze({status:'NOT_PROVEN',reason,counts:null,before:null,after:null,changes:Object.freeze([]),authorityGranted:false});
function rows(input, repository) {
  if (!Array.isArray(input) || input.length>100) return null;
  const map=new Map();
  for(const p of input){
    if(!p || !Number.isSafeInteger(p.number) || p.number<1 || map.has(p.number) || p.url!==`https://github.com/${repository}/pull/${p.number}` || !sha(p.headSha) || typeof p.draft!=='boolean' || !text(p.state) || !text(p.ci))return null;
    if(['merged','closed'].includes(p.state.toLowerCase()))return null;
    map.set(p.number,Object.freeze({number:p.number,url:p.url,headSha:p.headSha,draft:p.draft,state:p.state,ci:p.ci,priority:text(p.priority)?p.priority:null,holdCause:text(p.holdCause,1000)?p.holdCause:null}));
  }
  return map;
}
export function projectPrInventory(input,repository){
  const map=rows(input,repository);
  return map===null?null:Object.freeze([...map.values()]);
}
function snapshot(meta,repository,ordinal,scope,deliveryId){
  if(!meta || meta.verified!==true || meta.repository!==repository || meta.conversationId!==scope.conversationId || meta.ownerScope!==scope.ownerScope || meta.runOrdinal!==ordinal || meta.deliveryId!==deliveryId || !sha(meta.mainSha) || !time(meta.observedAt))return null;
  return Object.freeze({repository,runOrdinal:ordinal,mainSha:meta.mainSha,observedAt:meta.observedAt});
}
// The existing resolveContent callback must authenticate scope, capture both
// snapshots from authorized GitHub reads and bind them to the same conversation
// and delivery. A boolean in model-provided JSON does not authenticate evidence.
// First interval uses real baseline 0; later intervals reuse the previous 5th
// completion snapshot. Never backfill missing historical data with live reads.
export function projectPrComparison(source,repository,runOrdinal,scope){
  if(!scope || !text(scope.conversationId,128) || !scopeDigest(scope.ownerScope) || !scopeDigest(scope.deliveryId) || !time(scope.finishedAt))return unknown('SNAPSHOT_SCOPE');
  if(!Number.isSafeInteger(runOrdinal)||runOrdinal<5||runOrdinal%5!==0)return unknown('INVALID_INTERVAL');
  if(!source || source.verified!==true || source.complete!==true || source.before?.complete!==true)return unknown('SNAPSHOTS_INCOMPLETE');
  const previous=scope.previous;
  if(runOrdinal===5?previous!==null:(!previous||previous.runOrdinal!==runOrdinal-5||!scopeDigest(previous.deliveryId)||!time(previous.finishedAt)||Date.parse(previous.finishedAt)>Date.parse(scope.finishedAt)))return unknown('PREVIOUS_COMPLETION_UNVERIFIED');
  const before=snapshot(source.before,repository,runOrdinal-5,scope,previous?.deliveryId??null),after=snapshot(source.after,repository,runOrdinal,scope,scope.deliveryId);
  if(!before||!after||Date.parse(before.observedAt)>Date.parse(after.observedAt)||Date.parse(after.observedAt)>Date.parse(scope.finishedAt))return unknown('SNAPSHOT_BINDING');
  if(previous&&(Date.parse(before.observedAt)>Date.parse(previous.finishedAt)||Date.parse(after.observedAt)<Date.parse(previous.finishedAt)))return unknown('SNAPSHOT_WINDOW');
  const b=rows(source.before.rows,repository),a=rows(source.rows,repository);
  if(!b||!a)return unknown('SNAPSHOT_ROWS');
  const terminals=new Map();
  const resolutions=source.resolutions??[];
  if(!Array.isArray(resolutions)||resolutions.length>100)return unknown('TERMINAL_EVIDENCE');
  for(const p of resolutions){
    if(!p||p.verified!==true||p.repository!==repository||!Number.isSafeInteger(p.number)||!b.has(p.number)||a.has(p.number)||terminals.has(p.number)||!sha(p.headSha)||!time(p.observedAt)||Date.parse(p.observedAt)<Date.parse(before.observedAt)||Date.parse(p.observedAt)>Date.parse(after.observedAt)||!['merged','closed'].includes(p.state)||p.merged!==(p.state==='merged')||(p.merged?!sha(p.mergeSha):p.mergeSha!==null))return unknown('TERMINAL_EVIDENCE');
    terminals.set(p.number,Object.freeze({state:p.state,headSha:p.headSha,mergeSha:p.mergeSha,observedAt:p.observedAt}));
  }
  const counts={openBefore:b.size,openAfter:a.size,netOpen:a.size-b.size,added:0,merged:0,closedUnmerged:0,missingUnresolved:0,changed:0,unchanged:0};
  const changes=[];
  for(const number of [...new Set([...b.keys(),...a.keys()])].sort((x,y)=>x-y)){
    const old=b.get(number)??null,next=a.get(number)??null;
    let kind,terminal=null,changedFields=[];
    if(!old){kind='ADDED';counts.added++;}
    else if(!next){terminal=terminals.get(number)??null;if(terminal?.state==='merged'){kind='MERGED';counts.merged++;}else if(terminal?.state==='closed'){kind='CLOSED_UNMERGED';counts.closedUnmerged++;}else{kind='MISSING_NOT_PROVEN';counts.missingUnresolved++;}}
    else{changedFields=fields.filter(k=>old[k]!==next[k]);kind=changedFields.length?'CHANGED':'UNCHANGED';counts[changedFields.length?'changed':'unchanged']++;}
    changes.push(Object.freeze({number,kind,before:old,after:next,terminal,changedFields:Object.freeze(changedFields)}));
  }
  return Object.freeze({status:counts.missingUnresolved?'NOT_PROVEN':'VERIFIED',reason:counts.missingUnresolved?'MISSING_TERMINAL_EVIDENCE':null,before,after,coverage:'BOUNDARY_MEMBERSHIP_ONLY',counts:Object.freeze(counts),changes:Object.freeze(changes),authorityGranted:false});
}
