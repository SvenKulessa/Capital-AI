// Bounded owner-only view projection. Issue state is not completion evidence.
export type WorkRow = { number:number; state:'open'|'closed'; workstream:string|null; domain:string|null; capIds:string[]; packageIds:string[]; declaredState:string|null; prCandidates:number[] };
export type WorkSnapshot = { observedAt:string; rows:WorkRow[] };
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const ids=(v:unknown,pattern:RegExp):v is string[]=>Array.isArray(v)&&v.length<=128&&v.every(x=>typeof x==='string'&&pattern.test(x));
export function readWorkSnapshot(v:unknown,now:number):WorkSnapshot|null {
  if(!record(v)||v.status!=='VERIFIED_PROVIDER_READ'||typeof v.observedAt!=='string')return null;
  const t=Date.parse(v.observedAt);
  if(!Number.isFinite(t)||!Number.isFinite(now)||t>now||now-t>=300000)return null;
  const l=v.lifecycle;
  if(!record(l)||l.schema!=='CAPITAL_AI_ISSUE_LIFECYCLE@1'||l.observedAt!==v.observedAt||!Array.isArray(l.rows)||l.rows.length>1600)return null;
  const rows:WorkRow[]=[];const seen=new Set<number>();
  for(const x of l.rows){
    if(!record(x)||typeof x.number!=='number'||!Number.isSafeInteger(x.number)||x.number<1||seen.has(x.number)||
      (x.state!=='open'&&x.state!=='closed')||!ids(x.capIds,/^CAP-\d{3,5}$/)||
      (x.packageIds!==undefined&&!ids(x.packageIds,/^(?:SSR|ACTI|LG|RB|WPI|RUSTI|WS)(?:[-_][A-Z0-9]+|\d+)*$/))||
      !Array.isArray(x.prCandidates)||x.prCandidates.length>128||!x.prCandidates.every(n=>Number.isSafeInteger(n)&&n>0)||
      x.classification!=='DECLARED_NOT_VERIFIED'||x.verifiedLifecycle!==null||x.evidenceStatus!=='NOT_PROVEN'||
      !(x.workstream===null||['A','B','C','D'].includes(String(x.workstream)))||
      !(x.domain===null||['PRODUCT','GROWTH','MARKET','PLATFORM','TRUST','SECURITY'].includes(String(x.domain)))||
      !(x.declaredState===null||(typeof x.declaredState==='string'&&/^[A-Z_]{1,40}$/.test(x.declaredState))))return null;
    seen.add(x.number);
    rows.push({number:x.number,state:x.state,workstream:x.workstream as string|null,domain:x.domain as string|null,capIds:x.capIds,packageIds:(x.packageIds??[]) as string[],declaredState:x.declaredState as string|null,prCandidates:x.prCandidates});
  }
  return {observedAt:v.observedAt,rows};
}
export function filterWorkRows(rows:WorkRow[],query:string,workstream:string,state:string){
  const q=query.trim().toUpperCase();
  return rows.filter(r=>(workstream==='ALL'||(r.workstream??'NOT_PROVEN')===workstream)&&(state==='ALL'||r.state===state)&&
    (!q||[String(r.number),...r.capIds,...r.packageIds,...r.prCandidates.map(n=>'PR#'+n)].some(s=>s.includes(q))));
}
export function groupWorkRows(rows:WorkRow[]){
  return ['A','B','C','D','NOT_PROVEN'].map(id=>({id,open:rows.filter(r=>(r.workstream??'NOT_PROVEN')===id&&r.state==='open').length,closed:rows.filter(r=>(r.workstream??'NOT_PROVEN')===id&&r.state==='closed').length}));
}
