import test from 'node:test';
import assert from 'node:assert/strict';
import {collectQueue,collectStableQueue,diagnostic,githubRequest,reviewThreads,scopedChecks} from './pr-queue-reader.mjs';
const main='a'.repeat(40),head='b'.repeat(40), repo='SvenKulessa/Capital-AI';
const p={number:1,head:{sha:head,repo:{full_name:repo}},base:{sha:main},changed_files:1,state:'open',draft:false,mergeable:true,mergeable_state:'clean',labels:[],title:'test'};
function fixture(override=()=>undefined){return async path=>{const x=override(path);if(x!==undefined)return x;if(path==='/git/ref/heads/main')return {object:{sha:main}};if(path.startsWith('/pulls?'))return [p];if(path==='/pulls/1')return p;if(path.startsWith('/pulls/1/files?'))return [{filename:'new',previous_filename:'old'}];if(path.startsWith('/compare/'))return {behind_by:0};if(path.startsWith('/commits/'))return {total_count:2,check_runs:['Docker Security Gate','Domain Governance'].map(name=>({name,head_sha:head,status:'completed',conclusion:'success'}))};throw Error('unexpected path')}}
test('reader remains advisory even with green CI',async()=>{const r=await collectQueue(fixture(),async()=>0);assert.equal(r.mergeAuthority,false);assert.ok(r.queue[0].reasons.includes('HOLD_NOT_CLEARED'))});
test('reader rejects incomplete file listing',async()=>assert.rejects(collectQueue(fixture(p=>p.startsWith('/pulls/1/files?')?[]:undefined),async()=>0)));
test('reader rejects wrong check SHA',async()=>assert.rejects(collectQueue(fixture(p=>p.startsWith('/commits/')?{total_count:1,check_runs:[{head_sha:main}]}:undefined),async()=>0)));
test('reader rejects stale main',async()=>{let calls=0;await assert.rejects(collectQueue(fixture(p=>p==='/git/ref/heads/main'?{object:{sha:++calls===1?main:head}}:undefined),async()=>0))});
test('reader rejects unavailable review evidence',async()=>assert.rejects(collectQueue(fixture(),async()=>null)));
test('reader rejects duplicate PR listing',async()=>assert.rejects(collectQueue(fixture(path=>path.startsWith('/pulls?')?[p,p]:undefined),async()=>0)));

const actualHead='063f921894b867cf8e80762a3b8db4c7964cb574';
const actualBase='18c64317527f38936ba162be3d97320773d9e9fc';
const repoId={id:1293009324};
const successor={number:1125,head:{sha:actualHead,ref:'capital-ai-trust/pr-queue-correlation-20261209',repo:repoId},base:{sha:actualBase,ref:'main',repo:repoId}};
const predecessor={...successor,number:1124,head:{...successor.head,ref:'trust/1123-pr-queue-correlation'}};
const check=(id,pr,conclusion='success')=>({id,name:'Domain Governance',head_sha:actualHead,app:{id:15368},status:'completed',conclusion,pull_requests:[pr]});
test('PR1124 failure and PR1125 success on identical head remain distinct',()=>{
  const runs=[check(148079140630,predecessor,'failure'),check(148078568020,predecessor,'failure'),check(148078476994,successor)];
  assert.deepEqual(scopedChecks(runs,successor).map(c=>c.id),[148078476994]);
  assert.deepEqual(scopedChecks(runs,predecessor).map(c=>c.id),[148079140630,148078568020]);
});
test('unassociated or ambiguous check is not evidence',()=>{
  const good=check(148078476994,successor);
  assert.deepEqual(scopedChecks([{...good,pull_requests:[]},{...good,pull_requests:[successor,predecessor]},{...good,pull_requests:undefined}],successor),[]);
});
test('wrong provider, branch, repository, base or SHA cannot be admitted',()=>{
  const good=check(148078476994,successor);
  const variants=[{...good,app:{id:1}},{...good,head_sha:'a'.repeat(40)},check(1,{...successor,head:{...successor.head,ref:predecessor.head.ref}}),check(2,{...successor,head:{...successor.head,repo:{id:1}}}),check(3,{...successor,base:{...successor.base,sha:'a'.repeat(40)}})];
  assert.deepEqual(scopedChecks(variants,successor),[]);
});
test('same-context duplicates are retained for fail-closed projection',()=>{
  assert.equal(scopedChecks([check(1,successor,'failure'),check(2,successor)],successor).length,2);
});

test('end-to-end queue retains exact PR checks without granting authority',async()=>{
  const target={...p,...successor,head:{...successor.head,repo:{...repoId,full_name:repo}},base:successor.base};
  const good=[check(148078476994,successor),{...check(148078476896,successor),name:'Docker Security Gate'}];
  const historical=check(148079140630,predecessor,'failure');
  const read=async runs=>collectQueue(async path=>{
    if(path==='/git/ref/heads/main')return {object:{sha:actualBase}};
    if(path.startsWith('/pulls?'))return [target];
    if(path==='/pulls/1125')return target;
    if(path.startsWith('/pulls/1125/files?'))return [{filename:'new'}];
    if(path.startsWith('/compare/'))return {behind_by:0};
    if(path.startsWith('/commits/'))return {total_count:runs.length,check_runs:runs};
    throw Error('unexpected path');
  },async()=>0);
  const report=await read([historical,...good]);
  assert.deepEqual(report.queue[0].reasons,['HOLD_NOT_CLEARED']);
  assert.equal(report.queue[0].mergeAuthority,false);
  assert.equal(report.mergeAuthority,false);
  const missing=await read([historical,good[1]]);
  assert.ok(missing.queue[0].reasons.includes('CI_NOT_PROVEN'));
});

const hasCode = (code, endpoint) => error => {
  assert.deepEqual(diagnostic(error), {code,endpoint,httpStatus:null});
  return true;
};

test('a Main change restarts once with a completely fresh snapshot', async () => {
  let reads = 0, reviewReads = 0;
  const retries = [];
  const observed = await collectStableQueue(fixture(path => {
    if (path === '/git/ref/heads/main') return {object:{sha: ++reads === 1 ? main : head}};
  }), async () => { reviewReads++; return 0; }, {onRetry: report => retries.push(report)});
  assert.equal(observed.mainSha, head);
  assert.equal(observed.mergeAuthority, false);
  assert.equal(reads, 4);
  assert.equal(reviewReads, 2);
  assert.deepEqual(retries, [{code:'MAIN_DRIFT',endpoint:'MAIN_REF',httpStatus:null}]);
});

test('moving queue cannot retry indefinitely', async () => {
  let reads = 0;
  await assert.rejects(collectStableQueue(fixture(path => {
    if (path === '/git/ref/heads/main') return {object:{sha: ++reads % 2 ? main : head}};
  }), async () => 0), hasCode('MAIN_DRIFT','MAIN_REF'));
  assert.equal(reads, 4);
});

test('PR identity drift restarts; private provider errors are not mistaken for drift', async () => {
  let reads = 0;
  const seen = [];
  const result = await collectStableQueue(fixture(path => {
    if (path === '/pulls/1' && ++reads === 2) return {...p,title:'changed'};
  }), async () => 0, {onRetry: report => seen.push(report.code)});
  assert.equal(result.mergeAuthority, false);
  assert.deepEqual(seen, ['PR_SNAPSHOT_DRIFT']);
  await assert.rejects(collectStableQueue(async () => { throw new Error('MAIN_DRIFT private'); },
    async () => 0, {onRetry: () => assert.fail('must not retry raw exception')}),
  hasCode('UNCLASSIFIED',null));
});

test('no retry if the first scan already consumed the available retry budget', async () => {
  let time = 0, reads = 0;
  await assert.rejects(collectStableQueue(fixture(path => {
    if (path === '/git/ref/heads/main') return {object:{sha: ++reads === 1 ? main : head}};
  }), async () => 0, {now: () => time++ * 120_000}), hasCode('MAIN_DRIFT','MAIN_REF'));
  assert.equal(reads, 2);
});

test('incomplete file and check pagination errors identify only the stage', async () => {
  await assert.rejects(collectQueue(fixture(path => path.startsWith('/pulls/1/files?') ? [] : undefined),
    async () => 0), hasCode('FILE_LIST_INCOMPLETE','PR_FILES'));
  await assert.rejects(collectQueue(fixture(path => path.startsWith('/commits/') ?
    {total_count:9,check_runs:[]} : undefined), async () => 0),
  hasCode('PAGINATION_INCOMPLETE','CHECK_RUNS'));
});

test('forbidden REST stays blocked and safe diagnostics never echo provider data', async () => {
  let attempts = 0;
  const request = githubRequest('sensitive-token', async () => {
    attempts++;
    return {ok:false,status:403,json:async () => { throw new Error('sensitive-body'); }};
  });
  const result = collectStableQueue(request, async () => 0);
  await assert.rejects(result, error => {
    assert.equal(JSON.stringify(diagnostic(error)),
      '{"code":"HTTP_READ_FAILED","endpoint":"MAIN_REF","httpStatus":403}');
    return true;
  });
  assert.equal(attempts, 1);
});

test('timeout, invalid JSON and unknown error strings cannot leak through diagnostics', async () => {
  const request = githubRequest('sensitive-token', async () => {
    throw Object.assign(new Error('private data'), {name:'TimeoutError'});
  });
  await assert.rejects(request('url','PR_FILES'), hasCode('HTTP_TIMEOUT','PR_FILES'));
  const invalid = githubRequest('sensitive-token', async () => ({
    ok:true,json:async () => { throw new Error('private payload'); },
  }));
  await assert.rejects(invalid('url','CHECK_RUNS'), hasCode('HTTP_RESPONSE_INVALID','CHECK_RUNS'));
  assert.deepEqual(diagnostic({code:'MAIN_DRIFT',endpoint:'private',status:403}),
    {code:'UNCLASSIFIED',endpoint:null,httpStatus:null});
});

const reviewPage = (nodes, hasNextPage, endCursor) =>
  ({data:{repository:{pullRequest:{reviewThreads:{nodes,pageInfo:{hasNextPage,endCursor}}}}}});

test('review pagination counts unresolved threads on all pages', async () => {
  const seen = [];
  const count = await reviewThreads(async (url, scope, body) => {
    assert.equal(scope, 'REVIEW_THREADS');
    assert.match(body.query, /^query\(/);
    seen.push(body.variables.cursor);
    return seen.length === 1 ? reviewPage([{isResolved:false}],true,'next') :
      reviewPage([{isResolved:true},{isResolved:false}],false,null);
  }, 1128);
  assert.deepEqual(seen,[null,'next']);
  assert.equal(count,2);
});

test('HTTP 200 GraphQL errors and repeated cursors fail closed', async () => {
  await assert.rejects(reviewThreads(async () => ({errors:[{message:'private'}]}),1128),
    hasCode('REVIEW_UNAVAILABLE','REVIEW_THREADS'));
  await assert.rejects(reviewThreads(async () => reviewPage([],true,'loop'),1128),
    hasCode('REVIEW_PAGINATION_INVALID','REVIEW_THREADS'));
});


test('volatile mergeability drift downgrades only the candidate',async()=>{
  let reads=0;
  const report=await collectQueue(fixture(path=>path==='/pulls/1'
    ? {...p,mergeable:++reads===2?null:true,mergeable_state:reads===2?'unknown':'clean'}
    : undefined),async()=>0);
  assert.ok(report.queue[0].reasons.includes('GITHUB_NOT_CLEAN'));
  assert.equal(report.mergeAuthority,false);
});
test('late mergeability drift cannot promote candidate',async()=>{
  let reads=0;
  const report=await collectQueue(fixture(path=>path==='/pulls/1'
    ? {...p,mergeable:++reads===3?true:null,mergeable_state:reads===3?'clean':'unknown'}
    : undefined),async()=>0);
  assert.ok(report.queue[0].reasons.includes('GITHUB_NOT_CLEAN'));
});
test('critical identity drift still rejects and logs only field names',async()=>{
  for(const [field,change,expected] of [
    ['title',{title:'private-text-HOLD'},'title'],
    ['body',{body:'private-body'},'body'],
    ['head',{head:{...p.head,sha:main}},'headSha'],
    ['base',{base:{...p.base,sha:head}},'baseSha'],
    ['labels',{labels:[{name:'HOLD'}]},'labels'],
    ['draft',{draft:true},'draft'],
    ['changed_files',{changed_files:2},'changedFiles']
  ]){
    let reads=0;
    await assert.rejects(collectQueue(fixture(path=>path==='/pulls/1'&&++reads===2?{...p,...change}:undefined),async()=>0),error=>{
      assert.equal(diagnostic(error).code,'PR_SNAPSHOT_DRIFT',field);
      assert.deepEqual(diagnostic(error).fields,[expected]);
      assert.ok(!JSON.stringify(diagnostic(error)).includes('private'));
      return true;
    });
  }
});

import {draftReadiness,transitionDraft} from './pr-queue-reader.mjs';
const draftRow={number:1,repositoryId:1293009324,sameRepo:true,open:true,draft:true,head,observedHead:head,base:main,behind:0,filesComplete:true,mergeable:true,mergeState:'blocked',unresolvedThreads:0,hold:false,checksComplete:true,checkRef:head,checks:['Docker Security Gate','Domain Governance','CodeQL'].map(name=>({name,head_sha:head,status:'completed',conclusion:'success',app:{id:name==='CodeQL'?57789:15368}}))};
const expected={repositoryId:1293009324,number:1,head,main};
const hostBinding={...expected,operation:'MARK_READY_FOR_REVIEW',authorized:true,rulesetVerified:true,conditionalTransitionVerified:true};
test('DR01 green draft is a review candidate only',()=>{const r=draftReadiness(draftRow,main);assert.equal(r.state,'DRAFT_READY_CANDIDATE');assert.equal(r.mutationAllowed,false);assert.equal(r.mergeAuthority,false)});
test('DR02 unknown or explicit HOLD blocks',()=>{for(const hold of [true,null,undefined])assert.equal(draftReadiness({...draftRow,hold},main).state,'DRAFT_WAIT')});
test('DR03 stale, foreign, closed, conflict and review thread block',()=>{for(const patch of [{base:head},{observedHead:main},{behind:1},{repositoryId:1},{sameRepo:false},{open:false},{mergeable:null},{unresolvedThreads:1},{filesComplete:false}])assert.equal(draftReadiness({...draftRow,...patch},main).state,'DRAFT_WAIT')});
test('DR04 missing, failing, spoofed, duplicate checks block',()=>{for(const checks of [[],draftRow.checks.slice(1),draftRow.checks.map(c=>({...c,conclusion:'failure'})),draftRow.checks.map(c=>({...c,app:{id:1}})),[...draftRow.checks,draftRow.checks[0]]])assert.equal(draftReadiness({...draftRow,checks},main).state,'DRAFT_WAIT')});
test('DR05 overlap blocks; normal PR is not a draft candidate',()=>{assert.equal(draftReadiness(draftRow,main,[2]).state,'DRAFT_WAIT');assert.equal(draftReadiness({...draftRow,draft:false},main),null)});
test('DR06 no host or unverified conditional transition cannot write',async()=>{assert.equal((await transitionDraft({expected})).state,'HOST_UNAVAILABLE');assert.equal((await transitionDraft({expected,readCurrent:async()=>({main,pr:draftRow,overlaps:[],hostBinding:{...hostBinding,conditionalTransitionVerified:false}}),conditionalReady:()=>assert.fail()})).state,'HOST_UNAVAILABLE')});
test('DR07 trusted conditional transition double with readback never grants merge',async()=>{let writes=0;const r=await transitionDraft({expected,readCurrent:async()=>({main,pr:{...draftRow,draft:writes===0},overlaps:[],hostBinding}),conditionalReady:async request=>{assert.deepEqual(request,{...expected,operation:'MARK_READY_FOR_REVIEW'});writes++;return {state:'APPLIED'}}});assert.equal(writes,1);assert.deepEqual(r,{state:'READY_FOR_REVIEW',mergeAuthority:false})});
test('DR08 stale read or uncertain effect fails closed without retry',async()=>{let writes=0;const writer=async()=>{writes++;throw Error('timeout')};assert.equal((await transitionDraft({expected,readCurrent:async()=>({main:head,pr:draftRow}),conditionalReady:writer})).state,'STALE');assert.equal(writes,0);assert.equal((await transitionDraft({expected,readCurrent:async()=>({main,pr:draftRow,overlaps:[],hostBinding}),conditionalReady:writer})).state,'EFFECT_NOT_PROVEN');assert.equal(writes,1)});
test('DR09 post-transition drift is uncertain not success',async()=>{let writes=0;const r=await transitionDraft({expected,readCurrent:async()=>({main:writes?head:main,pr:{...draftRow,draft:writes===0},overlaps:[],hostBinding}),conditionalReady:async()=>{writes++;return {state:'APPLIED'}}});assert.equal(r.state,'EFFECT_NOT_PROVEN');assert.equal(writes,1)});
test('DR10 existing queue reports drafts without granting rights',async()=>{const d={...p,draft:true};const r=await collectQueue(fixture(path=>path.startsWith('/pulls?')?[d]:path==='/pulls/1'?d:undefined),async()=>0);assert.equal(r.draftReadiness.length,1);assert.equal(r.draftReadiness[0].state,'DRAFT_WAIT');assert.equal(r.draftReadiness[0].mutationAllowed,false)});

test('GOV-M03 inventory never issues a shadow identity',async()=>{
  const r=await collectQueue(fixture(),async()=>0);
  assert.equal(r.shadow.length,1);
  assert.equal(r.shadow[0].state,'HOLD');
  assert.equal('id' in r.shadow[0],false);
  assert.equal(r.shadow[0].mergeAuthority,false);
});
