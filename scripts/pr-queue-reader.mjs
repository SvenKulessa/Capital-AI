import {projectQueue,shadowAdmission} from './pr-queue.mjs';
import {shadowConflictGraph} from './pr-shadow-admission.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const REPO='SvenKulessa/Capital-AI', SHA=/^[a-f0-9]{40}$/;
const codes = new Set([
  'CONFIG_INVALID', 'MAIN_REF_INVALID', 'MAIN_DRIFT', 'PR_IDENTITY_INVALID',
  'PR_SNAPSHOT_DRIFT', 'PAGINATION_INCOMPLETE', 'FILE_LIST_INCOMPLETE',
  'CHECK_HEAD_MISMATCH', 'REVIEW_UNAVAILABLE', 'REVIEW_PAGINATION_INVALID',
  'HTTP_READ_FAILED', 'HTTP_TIMEOUT', 'HTTP_RESPONSE_INVALID', 'ARTIFACT_WRITE_FAILED',
]);
const endpoints = new Set(['MAIN_REF', 'OPEN_PRS', 'PR_DETAIL', 'PR_FILES', 'COMPARE', 'CHECK_RUNS', 'REVIEW_THREADS']);
class QueueReadError extends Error {
  constructor(code, endpoint, status) {
    super(code);
    this.code = code;
    this.endpoint = endpoint;
    this.status = status;
  }
}
const fail = (code, endpoint, status) => { throw new QueueReadError(code, endpoint, status); };
export function diagnostic(error) {
  const known = error instanceof QueueReadError;
  const allowedFields = new Set(['number','headSha','headRef','headRepo','baseSha','baseRef','baseRepo','draft','state','headRepository','baseRepository','changedFiles','labels','title','body']);
  return {
    ...(known && Array.isArray(error.fields) ? {fields:error.fields.filter(f=>allowedFields.has(f))} : {}),
    code: known && codes.has(error.code) ? error.code : 'UNCLASSIFIED',
    endpoint: known && endpoints.has(error.endpoint) ? error.endpoint : null,
    httpStatus: known && Number.isInteger(error.status) && error.status >= 400 && error.status <= 599 ? error.status : null,
  };
}
// Only provider-associated checks for this exact PR identity are evidence.
// Unassociated, cross-PR and ambiguous checks cannot grant clearance.
export function scopedChecks(checks,p){
  return checks.filter(c=>c.head_sha===p.head.sha && (c.name==='CodeQL' ? c.app?.id===57789 : c.app?.id===15368) &&
    Array.isArray(c.pull_requests) && c.pull_requests.length===1 &&
    c.pull_requests.some(q=>q.number===p.number &&
      q.head?.sha===p.head.sha && q.head?.ref===p.head.ref &&
      q.base?.sha===p.base.sha && q.base?.ref===p.base.ref &&
      q.head?.repo?.id===1293009324 && q.base?.repo?.id===1293009324 &&
      p.head.repo?.id===1293009324 && p.base.repo?.id===1293009324 &&
      p.base.ref==='main' && typeof p.head.ref==='string' && p.head.ref.length>0));
}
// Draft readiness is not merge admission. No mutation or new rights in this reader.
const DRAFT_REQUIRED = ['Docker Security Gate','Domain Governance','CodeQL'];
export function draftReadiness(p, main, overlaps = []) {
  const reasons=[];
  if(p.draft!==true) return null;
  if(!Number.isSafeInteger(p.number)||p.number<1||p.repositoryId!==1293009324||p.sameRepo!==true||p.open!==true) reasons.push('IDENTITY');
  if(typeof main!=='string'||!SHA.test(main)||typeof p.head!=='string'||!SHA.test(p.head)||p.observedHead!==p.head||p.base!==main||p.behind!==0) reasons.push('STALE');
  if(p.filesComplete!==true||!Array.isArray(overlaps)||overlaps.length!==0) reasons.push('OVERLAP_OR_UNKNOWN');
  // Draft state itself can cause GitHub's blocked mergeability state.
  // Never infer that a draft is mergeable, nor require clean mergeState to start review.
  if(p.mergeable!==true) reasons.push('CONFLICT_OR_UNKNOWN');
  if(p.unresolvedThreads!==0) reasons.push('REVIEW_THREADS');
  if(p.hold===true) reasons.push('EXPLICIT_HOLD');
  else if(p.hold!==false) reasons.push('HOLD_CLEARANCE_NOT_PROVEN');
  if(p.checksComplete!==true||p.checkRef!==p.head||!Array.isArray(p.checks)||!DRAFT_REQUIRED.every(name=>{
    const checks=p.checks.filter(c=>c.name===name);
    return checks.length===1&&checks[0].status==='completed'&&checks[0].conclusion==='success'&&checks[0].head_sha===p.head&&checks[0].app?.id===(name==='CodeQL'?57789:15368);
  })) reasons.push('CI');
  return {number:p.number,head:p.head,main,reasons,state:reasons.length?'DRAFT_WAIT':'DRAFT_READY_CANDIDATE',
    operation:'MARK_READY_FOR_REVIEW',mutationAllowed:false,mergeAuthority:false};
}

// A trusted host must independently attest current scope, clearance and effective
// rulesets, and provide a genuinely conditional transition primitive. GitHub's
// ordinary markPullRequestReadyForReview mutation does not bind expected HEAD;
// do not wire it directly or substitute a preflight read for atomic protection.
export async function transitionDraft({expected,readCurrent,conditionalReady}={}) {
  const result=(state)=>({state,mergeAuthority:false});
  if(!expected||expected.repositoryId!==1293009324||!Number.isSafeInteger(expected.number)||expected.number<1||
     typeof expected.head!=='string'||!SHA.test(expected.head)||typeof expected.main!=='string'||!SHA.test(expected.main)) return result('INVALID_SCOPE');
  if(typeof readCurrent!=='function'||typeof conditionalReady!=='function') return result('HOST_UNAVAILABLE');
  let attempted=false;
  try {
    const current=await readCurrent(expected.number);
    if(current?.main!==expected.main||current?.pr?.number!==expected.number||current.pr.head!==expected.head) return result('STALE');
    if(current?.hostBinding?.repositoryId!==1293009324||current.hostBinding.number!==expected.number||
       current.hostBinding.head!==expected.head||current.hostBinding.main!==expected.main||
       current.hostBinding.operation!=='MARK_READY_FOR_REVIEW'||current.hostBinding.authorized!==true||
       current.hostBinding.rulesetVerified!==true||current.hostBinding.conditionalTransitionVerified!==true) return result('HOST_UNAVAILABLE');
    const candidate=draftReadiness(current.pr,current.main,current.overlaps);
    if(candidate?.state!=='DRAFT_READY_CANDIDATE') return result('DRAFT_WAIT');
    attempted=true;
    const effect=await conditionalReady(Object.freeze({repositoryId:1293009324,number:expected.number,head:expected.head,main:expected.main,operation:'MARK_READY_FOR_REVIEW'}));
    if(effect?.state!=='APPLIED') return result('EFFECT_NOT_PROVEN');
    const after=await readCurrent(expected.number);
    if(after?.main!==expected.main||after?.pr?.repositoryId!==1293009324||after.pr.number!==expected.number||
       after.pr.head!==expected.head||after.pr.base!==expected.main||after.pr.draft!==false||after.pr.open!==true||
       after.pr.sameRepo!==true) return result('EFFECT_NOT_PROVEN');
    return result('READY_FOR_REVIEW');
  }catch{return result(attempted?'EFFECT_NOT_PROVEN':'HOST_UNAVAILABLE')}
}

export async function collectQueue(api, threads){
  const main = async () => {
    const sha = (await api('/git/ref/heads/main', 'MAIN_REF'))?.object?.sha;
    if (!SHA.test(sha ?? '')) fail('MAIN_REF_INVALID', 'MAIN_REF');
    return sha;
  };
  const pages = async (path, endpoint, key = null) => {
    const all = [];
    for (let page = 1; page <= 30; page++) {
      const value = await api(path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + page, endpoint);
      const rows = key ? value?.[key] : value;
      if (!Array.isArray(rows) || rows.length > 100) fail('PAGINATION_INCOMPLETE', endpoint);
      all.push(...rows);
      if (rows.length < 100) {
        if (key && value.total_count !== all.length) fail('PAGINATION_INCOMPLETE', endpoint);
        return all;
      }
    }
    fail('PAGINATION_INCOMPLETE', endpoint);
  };
  const list = () => pages('/pulls?state=open&base=main', 'OPEN_PRS');
  // Mergeability is computed asynchronously by GitHub. Never promote a
  // changing result to clean; retain the candidate only as review evidence.
  const identity=p=>({number:p.number,headSha:p.head?.sha,headRef:p.head?.ref,
    headRepo:p.head?.repo?.id,baseSha:p.base?.sha,baseRef:p.base?.ref,
    baseRepo:p.base?.repo?.id,draft:p.draft,state:p.state,
    headRepository:p.head?.repo?.full_name,baseRepository:p.base?.repo?.full_name,
    changedFiles:p.changed_files,labels:p.labels?.map(l=>l.name).sort(),
    title:p.title,body:p.body});
  const reconcile=(before,after,row)=>{
    if (!after) fail('PR_SNAPSHOT_DRIFT','PR_DETAIL');
    const old=identity(before), current=identity(after);
    const fields=Object.keys(old).filter(k=>JSON.stringify(old[k])!==JSON.stringify(current[k]));
    if(fields.length) {
      const error=new QueueReadError('PR_SNAPSHOT_DRIFT','PR_DETAIL');
      error.fields=fields;
      throw error;
    }
    if(before.mergeable!==after.mergeable || before.mergeable_state!==after.mergeable_state) {
      row.mergeable=null;
      row.mergeState='unknown';
    }
  };
  const mainSha=await main(), initial=await list(), prs=[], observed=new Map();
  for(const entry of initial){
    const n=entry?.number;if(!Number.isSafeInteger(n)||n<1||observed.has(n))fail('PR_IDENTITY_INVALID', 'OPEN_PRS');
    const p=await api('/pulls/'+n, 'PR_DETAIL'), head=p?.head?.sha;
    if(p?.number!==n||!SHA.test(head??''))fail('PR_IDENTITY_INVALID', 'PR_DETAIL');
    if(head!==entry.head?.sha) {
      const error=new QueueReadError('PR_SNAPSHOT_DRIFT','PR_DETAIL');
      error.fields=['headSha'];
      throw error;
    }
    const files=await pages('/pulls/'+n+'/files', 'PR_FILES');
    if(files.length!==p.changed_files||files.some(f=>typeof f?.filename!=='string'))fail('FILE_LIST_INCOMPLETE', 'PR_FILES');
    const comparison=await api('/compare/'+mainSha+'...'+head, 'COMPARE');
    const checks=await pages('/commits/'+head+'/check-runs?filter=all', 'CHECK_RUNS', 'check_runs');
    if(checks.some(c=>c?.head_sha!==head))fail('CHECK_HEAD_MISMATCH', 'CHECK_RUNS');
    const unresolvedThreads=await threads(n);
    if(!Number.isSafeInteger(unresolvedThreads)||unresolvedThreads<0)fail('REVIEW_UNAVAILABLE', 'REVIEW_THREADS');
    // PR text can signal a HOLD, never grant clearance. Unknown hold authority stays null.
    const hold=/\bHOLD\b/i.test([p.title,p.body,...(p.labels??[]).map(l=>l.name)].join('\n'))?true:null;
    const end=await api('/pulls/'+n, 'PR_DETAIL');
    const row={repositoryId:p.head.repo?.id,number:n,head,observedHead:end.head.sha,base:p.base.sha,filesComplete:true,files:files.flatMap(f=>[f.filename,...(f.previous_filename?[f.previous_filename]:[])]),draft:p.draft,sameRepo:p.head.repo?.full_name===REPO,open:p.state==='open',behind:comparison.behind_by,mergeable:p.mergeable,mergeState:p.mergeable_state,hold,unresolvedThreads,checksComplete:true,checkRef:head,checks:scopedChecks(checks,p)};
    reconcile(p,end,row);
    observed.set(n,{snapshot:p,row});
    prs.push(row);
  }
  const final = await list();
  const finalNumbers = final.map(p => p?.number);
  if (new Set(finalNumbers).size !== final.length || finalNumbers.some(n => !Number.isSafeInteger(n) || n < 1)) {
    fail('PR_IDENTITY_INVALID', 'OPEN_PRS');
  }
  if (final.length !== initial.length) fail('PR_SNAPSHOT_DRIFT', 'OPEN_PRS');
  for (const n of finalNumbers) {
    if (!observed.has(n)) fail('PR_SNAPSHOT_DRIFT', 'OPEN_PRS');
    const current = await api('/pulls/' + n, 'PR_DETAIL');
    const previous=observed.get(n);
    reconcile(previous.snapshot,current,previous.row);
  }
  const endMainSha = await main();
  if (mainSha !== endMainSha) fail('MAIN_DRIFT', 'MAIN_REF');
  const report=projectQueue({mainSha,endMainSha,complete:true,prs});
  // Live clearance and effective ruleset adapter are intentionally absent in shadow phase.
  return {...report,draftReadiness:prs.filter(p=>p.draft===true).map(p=>draftReadiness(p,mainSha,report.edges.filter(e=>e.a===p.number||e.b===p.number))),shadowGraph:shadowConflictGraph(report),shadow:prs.map(p=>shadowAdmission(p,mainSha,{dependencies:report.edges.filter(e=>e.a===p.number||e.b===p.number).map(e=>e.a===p.number?e.b:e.a)}))};
}

export async function collectStableQueue(api, threads, {now = () => performance.now(), onRetry = () => {}} = {}) {
  const start = now();
  try {
    return await collectQueue(api, threads);
  } catch (error) {
    const code = diagnostic(error).code;
    // One fresh snapshot only, never reuse partial evidence or retry permission/schema failures.
    if (!['PR_SNAPSHOT_DRIFT', 'MAIN_DRIFT'].includes(code) || now() - start >= 120_000) throw error;
    onRetry(diagnostic(error));
    return collectQueue(api, threads);
  }
}

export function githubRequest(token, fetchImpl = fetch) {
  return async (url, endpoint, body) => {
    let response;
    const signal = AbortSignal.timeout(15_000);
    try {
      response = await fetchImpl(url, {
        method: body ? 'POST' : 'GET',
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal,
      });
    } catch (error) {
      fail(signal.aborted || error?.name === 'TimeoutError' ? 'HTTP_TIMEOUT' : 'HTTP_READ_FAILED', endpoint);
    }
    if (!response.ok) fail('HTTP_READ_FAILED', endpoint, response.status);
    try {
      return await response.json();
    } catch {
      fail(signal.aborted ? 'HTTP_TIMEOUT' : 'HTTP_RESPONSE_INVALID', endpoint);
    }
  };
}

export async function reviewThreads(request, n) {
  let cursor = null, count = 0;
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    const value = await request('https://api.github.com/graphql', 'REVIEW_THREADS', {
      query: 'query($n:Int!,$cursor:String){repository(owner:"SvenKulessa",name:"Capital-AI"){pullRequest(number:$n){reviewThreads(first:100,after:$cursor){nodes{isResolved} pageInfo{hasNextPage endCursor}}}}}',
      variables: {n,cursor},
    });
    const result = value?.data?.repository?.pullRequest?.reviewThreads;
    if (value?.errors || !Array.isArray(result?.nodes) || result.nodes.length > 100 ||
        result.nodes.some(node => typeof node?.isResolved !== 'boolean') ||
        typeof result.pageInfo?.hasNextPage !== 'boolean') fail('REVIEW_UNAVAILABLE', 'REVIEW_THREADS');
    count += result.nodes.filter(node => !node.isResolved).length;
    if (!result.pageInfo.hasNextPage) return count;
    const next = result.pageInfo.endCursor;
    if (typeof next !== 'string' || !next || seen.has(next)) fail('REVIEW_PAGINATION_INVALID', 'REVIEW_THREADS');
    seen.add(next);
    cursor = next;
  }
  fail('REVIEW_PAGINATION_INVALID', 'REVIEW_THREADS');
}

async function run() {
  const token = process.env.GH_TOKEN;
  if (process.env.REPOSITORY !== REPO || !token) fail('CONFIG_INVALID');
  const request = githubRequest(token);
  const api = (path, endpoint) => request('https://api.github.com/repos/' + REPO + path, endpoint);
  const report = await collectStableQueue(api, n => reviewThreads(request, n), {
    onRetry: data => console.warn('PR_QUEUE_READBACK_RETRY', JSON.stringify(data)),
  });
  try {
    await mkdir('correlation', {recursive:true});
    await writeFile('correlation/pr-queue.json', JSON.stringify(report,null,2)+'\n');
  } catch {
    fail('ARTIFACT_WRITE_FAILED');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => {
    console.error('PR_QUEUE_READBACK_FAILED', JSON.stringify(diagnostic(error)));
    process.exitCode = 1;
  });
}
