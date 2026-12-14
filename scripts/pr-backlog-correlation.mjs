// Companion evidence for the existing read-only PR queue; never authorizes or executes a merge.
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {githubRequest} from './pr-queue-reader.mjs';
const REPO='SvenKulessa/Capital-AI', ID=1293009324, SHA=/^[a-f0-9]{40}$/;
const reasons=new Set(['STALE','IDENTITY','REVIEW','RULESET','HOLD','CI','DEPENDENCY']);
const validNumber=n=>Number.isSafeInteger(n)&&n>0;
const requireThat=(ok,code)=>{if(!ok)throw Error(code)};
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const body=p=>{const b=p.body??'';requireThat(typeof b==='string'&&Buffer.byteLength(b)<=256*1024,'BACKLOG_TEXT_INVALID');return b};
async function pages(api,path){
  const all=[];
  for(let page=1;page<=30;page++){
    const rows=await api(`${path}&per_page=100&page=${page}`,'BACKLOG_LIST');
    requireThat(Array.isArray(rows)&&rows.length<=100,'BACKLOG_PAGINATION');
    all.push(...rows);if(rows.length<100)return all;
  }
  throw Error('BACKLOG_PAGINATION');
}
function ordered(rows){
  const sorted=[...rows].sort((a,b)=>a.number-b.number);
  requireThat(sorted.every(x=>validNumber(x.number))&&new Set(sorted.map(x=>x.number)).size===sorted.length,'BACKLOG_IDENTITY');
  return sorted;
}
function snapshot(prs,issues){
  const p=ordered(prs).map(x=>{
    requireThat(x.state==='open'&&x.base?.ref==='main'&&x.base.repo?.id===ID&&SHA.test(x.head?.sha??'')&&SHA.test(x.base?.sha??'')&&typeof x.draft==='boolean'&&typeof x.head.ref==='string'&&typeof x.updated_at==='string','BACKLOG_PR_IDENTITY');
    return {number:x.number,head:x.head.sha,base:x.base.sha,draft:x.draft,sameRepo:x.head.repo?.id===ID,branch:x.head.ref,updated:x.updated_at,body:body(x)};
  });
  const i=ordered(issues).filter(x=>!Object.hasOwn(x,'pull_request')).map(x=>{
    requireThat(x.state==='open'&&x.repository_url===`https://api.github.com/repos/${REPO}`&&typeof x.updated_at==='string','BACKLOG_ISSUE_IDENTITY');
    return {number:x.number,updated:x.updated_at,body:body(x)};
  });
  return {prs:p,issues:i};
}
function refs(text,kind,short){
  const out=new Set();
  const segment=kind==='issue'?'issues':'pull';
  const url=new RegExp(`https://github\\.com/SvenKulessa/Capital-AI/${segment}/([1-9]\\d{0,8})(?![\\dA-Za-z_])`,'gi');
  for(const m of text.matchAll(url))out.add(Number(m[1]));
  // Local short-form references are advisory; Dependabot release notes use foreign issue numbers.
  if(short){
    const re=kind==='issue'?/\b(?:refs?|fix(?:e[sd])?|clos(?:e[sd])?|resolv(?:e[sd])?|related(?: to)?)\s*:?\s+#([1-9]\d{0,8})\b/gi:/\bPR\s+#([1-9]\d{0,8})\b/gi;
    for(const m of text.matchAll(re))out.add(Number(m[1]));
  }
  return out;
}
export async function collectBacklogCorrelation(api,queue){
  const main=async()=>{const v=(await api('/git/ref/heads/main','MAIN_REF'))?.object?.sha;requireThat(SHA.test(v??''),'BACKLOG_MAIN_INVALID');return v};
  const start=await main();
  requireThat(queue?.schema==='CAPITAL_AI_PR_QUEUE@1'&&queue.mainSha===start&&queue.mergeAuthority===false&&Array.isArray(queue.queue)&&Array.isArray(queue.shadow),'BACKLOG_QUEUE_INVALID');
  const read=async()=>snapshot(await pages(api,'/pulls?state=open&base=main'),await pages(api,'/issues?state=open'));
  const first=await read();
  const q=ordered(queue.queue), s=ordered(queue.shadow);
  requireThat(q.length===first.prs.length&&s.length===q.length,'BACKLOG_QUEUE_DRIFT');
  const issues=new Set(first.issues.map(x=>x.number)), prs=new Set(first.prs.map(x=>x.number));
  const links=new Map();
  const add=(pr,issue)=>{const key=`${pr}:${issue}`;links.set(key,{pr,issue,evidence:'TEXT_REFERENCE_ONLY'})};
  for(const p of first.prs)for(const issue of refs(p.body,'issue',!p.branch.startsWith('dependabot/')))if(issues.has(issue))add(p.number,issue);
  for(const i of first.issues)for(const pr of refs(i.body,'pr',true))if(prs.has(pr))add(pr,i.number);
  const rows=first.prs.map((p,index)=>{
    const a=q[index],b=s[index];
    requireThat(a.number===p.number&&b.number===p.number&&a.head===p.head&&b.head===p.head&&a.base===start&&b.main===start&&a.mergeAuthority===false&&b.mergeAuthority===false&&['HOLD','SHADOW_CANDIDATE'].includes(b.state)&&Array.isArray(b.reasons)&&b.reasons.every(x=>reasons.has(x)),'BACKLOG_QUEUE_DRIFT');
    return {number:p.number,head:p.head,base:p.base,draft:p.draft,sameRepo:p.sameRepo,shadowState:b.state,shadowReasons:b.reasons,issueRefs:[...links.values()].filter(x=>x.pr===p.number).map(x=>x.issue).sort((a,b)=>a-b),mergeAuthority:false};
  });
  requireThat(hash(await read())===hash(first)&&await main()===start,'BACKLOG_SNAPSHOT_DRIFT');
  return {schema:'CAPITAL_AI_PR_ISSUE_CORRELATION@1',mainSha:start,queueEvidence:'PRIOR_SHADOW_SNAPSHOT_NOT_MERGE_ADMISSION',openPrs:rows.length,openIssues:first.issues.length,prs:rows,issues:first.issues.map(i=>({number:i.number,prRefs:[...links.values()].filter(x=>x.issue===i.number).map(x=>x.pr).sort((a,b)=>a-b)})),links:[...links.values()].sort((a,b)=>a.pr-b.pr||a.issue-b.issue),mergeAuthority:false,issueCloseAuthority:false};
}
async function run(){
  requireThat(process.env.REPOSITORY===REPO&&process.env.GH_TOKEN,'BACKLOG_CONFIG_INVALID');
  const request=githubRequest(process.env.GH_TOKEN);
  const queue=JSON.parse(await readFile('correlation/pr-queue.json','utf8'));
  const report=await collectBacklogCorrelation((path,endpoint)=>request(`https://api.github.com/repos/${REPO}${path}`,endpoint),queue);
  await writeFile('correlation/pr-issue-correlation.json',JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  run().catch(()=>{console.error('PR_ISSUE_CORRELATION_NOT_PROVEN');process.exitCode=1});
}
