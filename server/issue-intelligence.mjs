import { extractIssueDeclaration, projectLifecycle } from './issue-lifecycle.mjs';
// Issue projection: used exclusively through the existing owner-authorized readback.
// Default limit stays 10; the integration may explicitly request up to 16 pages.
export const ISSUE_REPOSITORY = 'SvenKulessa/Capital-AI';
const ROOT = `https://api.github.com/repos/${ISSUE_REPOSITORY}`;
const MAX_AGE = 300000;
const unknown = reason => ({status:'NOT_PROVEN',reason,issues:[],kpis:null});
const date = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null;
export function projectIssueKpis(issues, observedAt, now, declarations = {}) {
  const t = date(observedAt);
  if(t===null || !Number.isFinite(now) || now<t || now-t>=MAX_AGE) return unknown('STALE_OR_INVALID_OBSERVATION');
  const open=issues.filter(x=>x.state==='open');
  return {status:'VERIFIED_PROVIDER_READ', observedAt, issues, lifecycle:projectLifecycle(issues,declarations,observedAt), kpis:{openBacklog:open.length, closedIssues:issues.length-open.length, meanOpenAgeHours:open.length ? open.reduce((s,x)=>s+(t-Date.parse(x.createdAt))/3600000,0)/open.length:null, verifiedDone:null, cycleTime:null, blockedTime:null}, coverage:'BOUNDED_COMPLETE_PAGINATION_NOT_ATOMIC_SNAPSHOT'};
}
export async function readIssueIntelligence({readJson, signal, now=Date.now, maxPages=10}) {
  if(!Number.isInteger(maxPages)||maxPages<1||maxPages>16) return unknown('INVALID_PAGE_LIMIT');
  const start=now(); const seen=new Map(); const declarations=Object.create(null);
  try {
    for(let page=1;page<=maxPages;page++) {
      if(signal?.aborted) return unknown('ABORTED');
      const rows=await readJson(`${ROOT}/issues?state=all&sort=created&direction=asc&per_page=100&page=${page}`,signal);
      if(signal?.aborted) return unknown('ABORTED');
      if(!Array.isArray(rows)||rows.length>100) return unknown('INVALID_PAGE');
      for(const row of rows) {
        if(!row || typeof row!=='object') return unknown('INVALID_ROW');
        if(Object.hasOwn(row,'pull_request')) continue;
        const created=date(row.created_at),updated=date(row.updated_at), closed=date(row.closed_at);
        if(!Number.isSafeInteger(row.number)||row.number<1||!['open','closed'].includes(row.state)||created===null||updated===null||created>updated||updated>start|| (row.state==='closed'&&(closed===null||closed<created||closed>updated)) || (row.state==='open'&&row.closed_at!==null)) return unknown('INVALID_OR_MOVING_ROW');
        const item={number:row.number,state:row.state,createdAt:new Date(created).toISOString(),updatedAt:new Date(updated).toISOString(),closedAt:closed===null?null:new Date(closed).toISOString()};
        const prior=seen.get(item.number);
        if(prior && JSON.stringify(prior)!==JSON.stringify(item)) return unknown('CONFLICTING_DUPLICATE');
        const declaration=extractIssueDeclaration(row);
        if(prior && JSON.stringify(declarations[item.number])!==JSON.stringify(declaration)) return unknown('CONFLICTING_DUPLICATE');
        declarations[item.number]=declaration;
        seen.set(item.number,item);
      }
      if(rows.length<100) return projectIssueKpis([...seen.values()],new Date(start).toISOString(),now(),declarations);
    }
    return unknown('PAGINATION_LIMIT');
  } catch {return unknown(signal?.aborted ? 'ABORTED' : 'PROVIDER_READ_FAILED');}
}
// Called inside the existing handler AFTER its authorization, GET and query checks.
// This helper also supports a separately tested defense-in-depth boundary.
export async function ownerIssueReadback({authorized,req,res,load}) {
  if(await authorized(req,res)!==true) return {status:404,body:{error:'not_found'}};
  if(req.method!=='GET') return {status:405,body:{error:'method_not_allowed'}};
  return {status:200,body:await load()};
}
