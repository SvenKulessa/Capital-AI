import {projectQueue} from './pr-queue.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const REPO='SvenKulessa/Capital-AI', SHA=/^[a-f0-9]{40}$/;
const fail=()=>{throw new Error('INCOMPLETE_OR_STALE_READBACK')};
// Only provider-associated checks for this exact PR identity are evidence.
// Unassociated, cross-PR and ambiguous checks cannot grant clearance.
export function scopedChecks(checks,p){
  return checks.filter(c=>c.head_sha===p.head.sha && c.app?.id===15368 &&
    Array.isArray(c.pull_requests) && c.pull_requests.length===1 &&
    c.pull_requests.some(q=>q.number===p.number &&
      q.head?.sha===p.head.sha && q.head?.ref===p.head.ref &&
      q.base?.sha===p.base.sha && q.base?.ref===p.base.ref &&
      q.head?.repo?.id===1293009324 && q.base?.repo?.id===1293009324 &&
      p.head.repo?.id===1293009324 && p.base.repo?.id===1293009324 &&
      p.base.ref==='main' && typeof p.head.ref==='string' && p.head.ref.length>0));
}
export async function collectQueue(api, threads){
  const main=async()=>{const s=(await api('/git/ref/heads/main')).object?.sha;if(!SHA.test(s??''))fail();return s};
  const pages=async(path,key=null)=>{const all=[];for(let i=1;i<=30;i++){const v=await api(path+(path.includes('?')?'&':'?')+'per_page=100&page='+i);const a=key?v[key]:v;if(!Array.isArray(a)||a.length>100)fail();all.push(...a);if(a.length<100){if(key&&v.total_count!==all.length)fail();return all}}fail()};
  const list=()=>pages('/pulls?state=open&base=main');
  const identity=p=>JSON.stringify([p.number,p.head?.sha,p.head?.ref,p.head?.repo?.id,p.base?.sha,p.base?.ref,p.base?.repo?.id,p.draft,p.state,p.head?.repo?.full_name,p.changed_files,p.mergeable,p.mergeable_state,p.labels?.map(l=>l.name).sort(),p.title,p.body]);
  const mainSha=await main(), initial=await list(), prs=[], observed=new Map();
  for(const entry of initial){
    const n=entry.number;if(!Number.isSafeInteger(n)||n<1||observed.has(n))fail();
    const p=await api('/pulls/'+n), head=p.head?.sha;
    if(p.number!==n||head!==entry.head?.sha||!SHA.test(head??''))fail();
    const files=await pages('/pulls/'+n+'/files');
    if(files.length!==p.changed_files||files.some(f=>typeof f.filename!=='string'))fail();
    const comparison=await api('/compare/'+mainSha+'...'+head);
    const checks=await pages('/commits/'+head+'/check-runs?filter=all','check_runs');
    if(checks.some(c=>c.head_sha!==head))fail();
    const unresolvedThreads=await threads(n);
    if(!Number.isSafeInteger(unresolvedThreads)||unresolvedThreads<0)fail();
    // PR text can signal a HOLD, never grant clearance. Unknown hold authority stays null.
    const hold=/\bHOLD\b/i.test([p.title,p.body,...(p.labels??[]).map(l=>l.name)].join('\n'))?true:null;
    const end=await api('/pulls/'+n);if(identity(p)!==identity(end))fail();
    observed.set(n,identity(p));
    prs.push({number:n,head,observedHead:end.head.sha,base:p.base.sha,filesComplete:true,files:files.flatMap(f=>[f.filename,...(f.previous_filename?[f.previous_filename]:[])]),draft:p.draft,sameRepo:p.head.repo?.full_name===REPO,open:p.state==='open',behind:comparison.behind_by,mergeable:p.mergeable,mergeState:p.mergeable_state,hold,unresolvedThreads,checksComplete:true,checkRef:head,checks:scopedChecks(checks,p)});
  }
  const final=await list();if(final.length!==initial.length||new Set(final.map(p=>p.number)).size!==final.length)fail();
  for(const p of final){if(!observed.has(p.number)||identity(await api('/pulls/'+p.number))!==observed.get(p.number))fail()}
  return projectQueue({mainSha,endMainSha:await main(),complete:true,prs});
}
async function run(){
  if(process.env.REPOSITORY!==REPO||!process.env.GH_TOKEN)fail();
  const request=async(url,body)=>{const res=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(15000)});if(!res.ok)fail();return res.json()};
  const api=path=>request('https://api.github.com/repos/'+REPO+path);
  const threads=async n=>{let cursor=null,count=0;for(let i=0;i<30;i++){const v=await request('https://api.github.com/graphql',{query:'query($n:Int!,$cursor:String){repository(owner:"SvenKulessa",name:"Capital-AI"){pullRequest(number:$n){reviewThreads(first:100,after:$cursor){nodes{isResolved} pageInfo{hasNextPage endCursor}}}}}',variables:{n,cursor}});const t=v.data?.repository?.pullRequest?.reviewThreads;if(v.errors||!Array.isArray(t?.nodes)||t.nodes.some(x=>typeof x.isResolved!=='boolean'))fail();count+=t.nodes.filter(x=>!x.isResolved).length;if(t.pageInfo?.hasNextPage===false)return count;if(!t.pageInfo?.endCursor||t.pageInfo.endCursor===cursor)fail();cursor=t.pageInfo.endCursor}fail()};
  const report=await collectQueue(api,threads);await mkdir('correlation',{recursive:true});await writeFile('correlation/pr-queue.json',JSON.stringify(report,null,2)+'\n');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)run().catch(()=>{console.error('PR_QUEUE_READBACK_FAILED');process.exitCode=1});
