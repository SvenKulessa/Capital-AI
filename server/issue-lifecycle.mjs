// Read-only bounded projection. Issue text is data, never authority.
const DOMAINS=['PRODUCT','GROWTH','MARKET','PLATFORM','TRUST','SECURITY'];
const STATES=['DISCOVERED','ANALYZED','READY','IMPLEMENTING','IMPLEMENTED','TESTED','CI_VERIFIED','REVIEW_READY','MERGE_READY','MERGED','DEPLOYED','PRODUCTION_VERIFIED','HOLD','BLOCKED','BLOCKED_AUTHORITY','BLOCKED_EXTERNAL','NOT_PROVEN','SUPERSEDED','ARCHIVED'];
const unique=x=>[...new Set(x)].sort();
const single=x=>unique(x).length===1?x[0]:null;
const matches=(s,re)=>[...s.matchAll(re)].map(m=>m[1]);
export function extractIssueDeclaration(row) {
  const title=typeof row.title==='string'?row.title.slice(0,512):'';
  // Only a bounded leading scope block, never arbitrary comments or later evidence prose.
  const body=typeof row.body==='string'?row.body.slice(0,4096):'';
  const scope=body.split(/\n#{1,6}\s+(?:Objective|Ziel|Evidence|Abnahme|Acceptance|Existing|Tests|Finding|Befund)\b/i)[0].slice(0,1200);
  const text=title+'\n'+scope;
  const domain=title.match(/^\[(?:CAPITAL-AI-)?(PRODUCT|GROWTH|MARKET|PLATFORM|TRUST|SECURITY)\]/)?.[1]??null;
  const caps=unique(matches(text,/\b(CAP-\d{3,5})\b/g));
  // Support compact CAP-130/131/132 declarations.
  for(const m of text.matchAll(/\bCAP-\d{3,5}((?:\/\d{3,5})+)\b/g)) for(const n of m[1].slice(1).split('/')) caps.push('CAP-'+n);
  const packageIds=unique((text.match(/\b(?:SSR|ACTI|LG|RB|WPI|RUSTI|WS)(?:[-_][A-Z0-9]+|\d+)*\b/gi)??[]).map(x=>x.toUpperCase())).slice(0,128);
  const workstream=single(matches(scope,/\b(?:primary(?:\s+workstream)?|Workstream)\s+([A-D])\b/gi).map(x=>x.toUpperCase()).concat(matches(scope,/\bprimary\s+(?:PRODUCT|GROWTH|MARKET|PLATFORM|TRUST|SECURITY)\s*\(workstream\s+([A-D])\)/gi).map(x=>x.toUpperCase())));
  const priority=single(matches(text,/\b(P[0-3])\b/g));
  const declaredState=single(matches(scope,/\b(?:State|Status)\s*:?\s*([A-Z_]+)\b/g).filter(x=>STATES.includes(x)));
  const prs=unique(matches(text,/\bPR\s*#([1-9]\d{0,8})\b/gi).concat(matches(text,/https:\/\/github\.com\/SvenKulessa\/Capital-AI\/pull\/([1-9]\d{0,8})(?!\d)/g))).map(Number).sort((a,b)=>a-b);
  return {domain,workstream,capIds:unique(caps),packageIds,priority,declaredState,prCandidates:prs,classification:'DECLARED_NOT_VERIFIED',verifiedLifecycle:null,evidenceStatus:'NOT_PROVEN'};
}
export function projectLifecycle(issues,declarations,observedAt) {
  const rows=issues.map(i=>({...i,...(declarations[i.number]??extractIssueDeclaration({}))}));
  const counts=key=>{const out=Object.create(null);for(const r of rows){const k=r[key]??'NOT_PROVEN';out[k]=(out[k]??0)+1;}return out;};
  const closed=rows.filter(r=>r.state==='closed');
  return {schema:'CAPITAL_AI_ISSUE_LIFECYCLE@1',observedAt,classification:'PROVIDER_SNAPSHOT_AND_UNVERIFIED_DECLARATIONS',rows,byDomain:counts('domain'),byWorkstream:counts('workstream'),byPriority:counts('priority'),byDeclaredState:counts('declaredState'),process:{scope:'CURRENT_SNAPSHOT_ONLY_NOT_EVENT_HISTORY',createdCount:rows.length,currentClosedCount:closed.length,meanCurrentClosedAgeHours:closed.length?closed.reduce((s,r)=>s+(Date.parse(r.closedAt)-Date.parse(r.createdAt))/3600000,0)/closed.length:null,cycleTimeHours:null,blockedTimeHours:null,reopenRate:null,verifiedDone:null,evidenceCoverage:null}};
}
// Filter accepts only enumerated fields, not arbitrary executable search expressions.
export function filterLifecycle(projection,filters={}) {
  if(!projection||!Array.isArray(projection.rows)||!filters||typeof filters!=='object'||Array.isArray(filters)) return [];
  const allowed={domain:[...DOMAINS,'NOT_PROVEN'],workstream:['A','B','C','D','NOT_PROVEN'],priority:['P0','P1','P2','P3','NOT_PROVEN'],declaredState:[...STATES,'NOT_PROVEN'],state:['open','closed'],evidenceStatus:['NOT_PROVEN']};
  for(const [k,v] of Object.entries(filters)) {
    if(k==='capId'){if(typeof v!=='string'||!/^CAP-\d{3,5}$/.test(v))return [];}
    else if(k==='prNumber'){if(!Number.isSafeInteger(v)||v<1)return [];}
    else if(!Object.hasOwn(allowed,k)||!allowed[k].includes(v))return [];
  }
  return projection.rows.filter(r=>Object.entries(filters).every(([k,v])=>k==='capId'?r.capIds.includes(v):k==='prNumber'?r.prCandidates.includes(v):(r[k]??'NOT_PROVEN')===v));
}
// Process mining for a complete, independently collected GitHub event history.
// This helper does not fetch events or claim completeness on behalf of its caller.
export function mineIssueEvents(issue,events,{complete=false,observedAt}={}) {
  const unknown={status:'NOT_PROVEN',transitions:[],reopenCount:null,closedHours:null};
  const start=Date.parse(issue?.createdAt),end=Date.parse(observedAt);
  if(complete!==true||!Array.isArray(events)||events.length>10000||!Number.isFinite(start)||!Number.isFinite(end)||end<start)return unknown;
  let state='open',last=start,closedMs=0,reopenCount=0;const transitions=[],ids=new Set();
  for(const e of events){const t=Date.parse(e?.created_at);if(!Number.isSafeInteger(e?.id)||e.id<1||ids.has(e.id)||!Number.isFinite(t)||t<last||t>end)return unknown;ids.add(e.id);last=t;
    if(!['closed','reopened'].includes(e.event))continue;
    const next=e.event==='closed'?'closed':'open';if(next===state)return unknown;
    if(next==='open'){reopenCount++;closedMs+=t-transitions.at(-1).at;}
    transitions.push({from:state,to:next,at:t});state=next;
  }
  if(state!==issue.state)return unknown;
  if(state==='closed'){if(transitions.at(-1)?.at!==Date.parse(issue.closedAt))return unknown;closedMs+=end-transitions.at(-1).at;}
  return {status:'EVENT_HISTORY_PROJECTED',transitions,reopenCount,closedHours:closedMs/3600000,scope:'CALLER_ATTESTED_COMPLETENESS_NOT_INDEPENDENTLY_VERIFIED'};
}
