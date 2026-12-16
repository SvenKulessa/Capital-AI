import test from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import worker from './index.js';
import {calculateProgress,projectDashboard,collectDashboard,parseCatalog,STAGES,resolveRuleset,workflowSummary} from './dashboard.js';
import {dashboardHTML,dashboardJS,dashboardCSS} from './dashboard-ui.js';
import {INITIAL_EVIDENCE} from './evidence.js';
const sha='a'.repeat(40),other='b'.repeat(40);
const check=(name,head_sha=sha,app=15368,conclusion='success')=>({name,head_sha,app:{id:app},conclusion,status:'completed',id:1});
const paths=['AGENTS.md','.agents/app.prompt.json','.agents/skills/registry.json','scripts/growth/growth-intelligence-drafts.mjs'];
const tree={truncated:false,tree:paths.map(path=>({path,type:'blob',sha:other}))};
const catalog=[{id:'GIE',evidence:[{path:paths[3]}]}];
const requiredChecks=['Docker Security Gate','Domain Governance','CodeQL'];
const rule={id:24259174,enforcement:'active',target:'branch',conditions:{ref_name:{include:['refs/heads/main']}},rules:[{type:'required_status_checks',parameters:{required_status_checks:requiredChecks.map(context=>({context}))}}]};
const codeql=check('CodeQL',sha,57789);
const ci={total_count:3,check_runs:[check('Docker Security Gate'),check('Domain Governance'),codeql]};
const input={mainSha:sha,mainTree:tree,mainChecks:ci,requiredChecks,catalog,observedAt:'2026-12-13T11:19:41Z'};
const gie=data=>projectDashboard(data).engines.find(e=>e.id==='GIE');
test('unknown evidence is not silently removed from denominator',()=>{const criteria=STAGES.map(stage=>({stage,state:'NOT_PROVEN'}));criteria[0].state='VERIFIED';const p=calculateProgress(criteria);assert.equal(p.percent,20);assert.equal(p.unknown,4);assert.equal(p.required,5);assert.equal(p.status,'PARTIAL');});
test('green evidence categories alone cannot mark full engine COMPLETED',()=>{const criteria=STAGES.map(stage=>({stage,state:'VERIFIED'}));assert.equal(calculateProgress(criteria).status,'PARTIAL');assert.equal(calculateProgress(criteria,true).status,'COMPLETED');assert.equal(calculateProgress(criteria,true,true).status,'BLOCKED');});
test('missing or duplicate stages rejected',()=>{assert.throws(()=>calculateProgress([]));assert.throws(()=>calculateProgress(STAGES.map(()=>({stage:'CODE',state:'VERIFIED'}))));});
test('source and main are independently verified, health never passes runtime/deployment',()=>{const e=gie({...input,health:{state:'HTTP_RECEIVED',reportedSha:sha}});assert.equal(e.criteria[0].state,'VERIFIED');assert.equal(e.criteria[2].state,'VERIFIED');assert.equal(e.criteria[3].state,'NOT_PROVEN');assert.equal(e.criteria[4].state,'NOT_PROVEN');assert.notEqual(e.progress.status,'COMPLETED');});
test('CI rejects wrong head, foreign app, failed, duplicate and incomplete checks',()=>{
 for(const bad of [{...ci,total_count:4},{...ci,check_runs:[check('Docker Security Gate',other),check('Domain Governance'),codeql]},{...ci,check_runs:[check('Docker Security Gate',sha,9),check('Domain Governance'),codeql]},{total_count:4,check_runs:[...ci.check_runs,check('Docker Security Gate')]},{...ci,check_runs:[...ci.check_runs.slice(0,2),check('CodeQL')]}])assert.equal(gie({...input,mainChecks:bad}).criteria[1].state,'NOT_PROVEN');
 assert.equal(gie({...input,mainChecks:{...ci,check_runs:[check('Docker Security Gate',sha,15368,'failure'),check('Domain Governance'),codeql]}}).criteria[1].state,'BLOCKED');
 assert.equal(gie({...input,requiredChecks:null}).criteria[1].state,'NOT_PROVEN');
 assert.equal(gie(input).criteria[1].state,'VERIFIED');
});
test('ruleset drift fails closed',()=>{assert.deepEqual(resolveRuleset(rule),requiredChecks);assert.equal(resolveRuleset({...rule,enforcement:'disabled'}),null);assert.equal(resolveRuleset({...rule,conditions:{ref_name:{include:['refs/heads/another']}}}),null);});
test('truncated source tree and missing policy invalidate source/main evidence',()=>{for(const mainTree of [{...tree,truncated:true},{...tree,tree:tree.tree.slice(1)}]){const e=gie({...input,mainTree});assert.equal(e.criteria[0].state,'NOT_PROVEN');assert.equal(e.criteria[2].state,'NOT_PROVEN');}});
test('unmerged and closed candidates never pass MERGE',()=>{for(const state of ['open','closed']){const p={number:1229,state,merged:false,head:{sha,repo:{full_name:'SvenKulessa/Capital-AI'}},base:{ref:'main',repo:{full_name:'SvenKulessa/Capital-AI'}}};const e=projectDashboard({...input,prs:{1229:p}}).engines.find(e=>e.id==='AB');assert.equal(e.criteria[2].state,'BLOCKED');assert.equal(e.progress.status,'BLOCKED');}});
test('SEC IDs and provenance retained and A/B receipt always unknown',()=>{const d=projectDashboard(input);assert.deepEqual(d.security.map(s=>s.id),['SEC01','SEC02','SEC03','SEC04','SEC05','SEC06','SEC07']);assert.ok(d.security.every(s=>s.state==='OPEN'));assert.equal(d.roundtrip.ack,'NOT_PROVEN');assert.equal(d.hosting.remaining,'NOT_PROVEN');});
test('catalog is parsed as data; path traversal and arbitrary code rejected',()=>{assert.deepEqual(parseCatalog('export const MODULE_CATALOG = '+JSON.stringify(catalog)+' as const;'),catalog);assert.throws(()=>parseCatalog('export const MODULE_CATALOG = alert(1) as const;'));assert.throws(()=>parseCatalog('export const MODULE_CATALOG = [{"id":"GIE","evidence":[{"path":"../secrets"}]}] as const;'));});
test('auth and origin gates protect manual refresh without provider calls',async()=>{const req=(headers={},body='{}')=>new Request('https://orchester.example/api/dashboard',{method:'POST',headers:{'content-type':'application/json',...headers},body});assert.equal((await worker.fetch(req())).status,401);assert.equal((await worker.fetch(req({'oai-authenticated-user-id':'fixture',origin:'https://evil.example'}))).status,403);assert.equal((await worker.fetch(req({'oai-authenticated-user-id':'fixture'},'{"url":"https://evil.example"}'))).status,400);assert.equal((await worker.fetch(new Request('https://orchester.example/api/dashboard'))).status,405);});
function fixtureFetch({drift=false,limit=false}={}){let branchCalls=0;const calls=[];const fetcher=async(url,options)=>{calls.push({url,options});const u=new URL(url);let data={};if(u.pathname.endsWith('/branches/main')){branchCalls++;data={commit:{sha:drift&&branchCalls>1?other:sha}};}else if(u.pathname.includes('/git/trees/'))data=tree;else if(u.pathname.includes('/check-runs'))data=ci;else if(u.pathname.includes('/rulesets/'))data=rule;else if(u.pathname.includes('/contents/')){const text=u.pathname.includes('enterpriseBlueprint')?'export const MODULE_CATALOG = '+JSON.stringify(catalog)+' as const;':JSON.stringify({schemaVersion:'SOCIAL_ENGINE_COMPLETION_GATE@1'});data={encoding:'base64',content:Buffer.from(text).toString('base64')};}else if(u.pathname.endsWith('/pulls'))data=[];else if(u.pathname.includes('/pulls/'))data=null;else if(u.pathname==='/healthz')data={runtimeIdentity:{sourceSha:sha}};return new Response(JSON.stringify(data),{status:limit?429:200});};return {fetcher,calls};}
test('refresh binds complete source reads and never sends auth/cookies or writes',async()=>{const f=fixtureFetch();const d=await collectDashboard(f.fetcher);assert.equal(d.mainSha,sha);assert.equal(d.prInventoryComplete,true);assert.ok(f.calls.length>5);for(const {url,options}of f.calls){assert.ok(url.startsWith('https://api.github.com/repos/SvenKulessa/Capital-AI/')||url==='https://capital-ai-uvsl.onrender.com/healthz');assert.equal(options.headers.Authorization,undefined);assert.equal(options.headers.Cookie,undefined);assert.equal(options.redirect,'error');assert.equal(options.method,undefined);}});
test('main drift and provider rate limit fail instead of fabricated empty success',async()=>{await assert.rejects(collectDashboard(fixtureFetch({drift:true}).fetcher),/MAIN_CHANGED/);await assert.rejects(collectDashboard(fixtureFetch({limit:true}).fetcher),/MAIN_READ_FAILED/);});
test('UI keeps stale evidence on error, source data uses textContent, reduced motion and semantic progress',async()=>{new Script(dashboardJS);assert.match(dashboardJS,/Letzter Evidence-Stand bleibt erhalten/);assert.ok(!dashboardJS.includes('innerHTML'));assert.match(dashboardCSS,/prefers-reduced-motion/);assert.match(dashboardHTML,/<progress max="5"/);assert.match(dashboardHTML,/aria-live="polite"/);assert.match(dashboardHTML,/Gesamtabnahme: <strong>NOT_PROVEN/);assert.match(dashboardHTML,/5 GB konfiguriert/);assert.equal(INITIAL_EVIDENCE.engines.length,5);const r=await worker.fetch(new Request('https://orchester.example/'));assert.match(await r.text(),/INTEGRATION CONTROL CENTER/);});
test('no additional plugin tool or activation endpoint introduced',async()=>{const r=await worker.fetch(new Request('https://orchester.example/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list'})}));assert.equal((await r.json()).result.tools.length,4);assert.equal((await worker.fetch(new Request('https://orchester.example/activate',{method:'POST'}))).status,404);});

test('missing catalog cannot promote candidate source inventory',()=>{const d=projectDashboard({...input,catalog:null});assert.equal(d.engines.find(e=>e.id==='CAI-ACT').criteria[0].state,'NOT_PROVEN');assert.equal(d.engines.find(e=>e.id==='GIE').criteria[0].state,'NOT_PROVEN');});

const tracked={number:1229,state:'open',draft:true,merged:false,head:{sha,repo:{full_name:'SvenKulessa/Capital-AI'}},base:{ref:'main',repo:{full_name:'SvenKulessa/Capital-AI'}}};
const run=(id,extra={})=>({id,workflow_id:5,head_sha:sha,head_repository:{full_name:'SvenKulessa/Capital-AI'},pull_requests:[{number:1229}],event:'pull_request',status:'completed',conclusion:'success',...extra});
test('PR workflows bind origin, exact head and PR; latest result wins and dynamic CodeQL is separate',()=>{
 const summary=(...runs)=>workflowSummary({total_count:runs.length,workflow_runs:runs},tracked);
 assert.deepEqual(summary(run(1),run(2,{conclusion:'failure'}),run(3,{event:'dynamic'})),{passed:0,total:1});
 assert.equal(summary(run(1,{head_sha:other})),null);assert.equal(summary(run(1,{pull_requests:[{number:1216}]})),null);
 assert.equal(workflowSummary({total_count:2,workflow_runs:[run(1)]},tracked),null);
});
test('missing tracked PR cannot borrow Main CI credit',()=>{const d=projectDashboard(input);assert.equal(d.engines.find(e=>e.id==='CAI-ACT').criteria[1].state,'NOT_PROVEN');assert.equal(d.trackedPRs[0].headSha,null);});
test('Sites MCP discovery exposes tools only; Events methods never advertise or forward',async()=>{
 const call=async method=>(await worker.fetch(new Request('https://orchester.example/mcp',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method})}))).json();
 assert.deepEqual((await call('server/discover')).result.capabilities,{tools:{}});
 for(const m of ['events/list','events/subscribe','events/unsubscribe'])assert.equal((await call(m)).error.code,-32601);
});
test('tracked PR head drift suppresses the snapshot and candidate CI',async()=>{
 const base=fixtureFetch();let count=0;
 const d=await collectDashboard((url,options)=>{
  if(url.endsWith('/pulls/1229'))return new Response(JSON.stringify(++count===1?tracked:{...tracked,head:{...tracked.head,sha:other}}));
  if(url.includes('/actions/runs'))return new Response(JSON.stringify({total_count:1,workflow_runs:[run(1)]}));
  return base.fetcher(url,options);
 });
 assert.equal(d.trackedPRs.find(p=>p.number===1229).state,'NOT_PROVEN');assert.equal(d.engines.find(e=>e.id==='AB').criteria[1].state,'NOT_PROVEN');
});

// Authentication remains platform-owned: only a fixed top-level sign-in link is offered.
test('anonymous refresh offers same-origin Sites sign-in without weakening its gate',async()=>{
 const request=new Request('https://orchester.example/api/dashboard',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
 const r=await worker.fetch(request);assert.equal(r.status,401);assert.equal((await r.json()).signInPath,'/signin-with-chatgpt?return_to=%2F');
 assert.match(dashboardHTML,/id="sign-in" href="\/signin-with-chatgpt\?return_to=%2F" target="_top"/);
 assert.match(dashboardJS,/SIGN_IN_REQUIRED/);assert.match(dashboardJS,/Mit ChatGPT anmelden/);
});
