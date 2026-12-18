import assert from 'node:assert/strict';
import test from 'node:test';
import { archiveLifecycleWorkspace, appendSnapshot, applyOwnerEdit, exportWorkspace, importWorkspace, initialRows, projectGa4, projectGsc, projectGraphHandoff, publicSurfaceRows, addMissingPublicSurfaceRows, publicSurfaceResearchTask } from './growthOwnerWorkspaceModel';
const at = '2026-11-24T12:00:00.000Z';
const row = initialRows()[0];
const good = { schema: 'CAPITAL_AI_GROWTH_GA4_READBACK@1', source: 'GA4_DATA_API', private: true, readOnly: true, publicPublishAllowed: false,
  attributionAuthority: 'SEPARATE_FROM_UMAMI_GSC_SOCIAL', observedAt: at, status: 'PROVIDER_READ_VERIFIED', metrics: { sessions: 10, engagedSessions: 3 } };
test('initial inventory is not live evidence and covers five domains', () => {
  assert.equal(new Set(initialRows().map(r => r.domain)).size, 5);
  assert.ok(initialRows().every(r => r.status === 'NOT_PROVEN'));
});
test('actual GA4 response is scoped, strict and zero distinct from missing', () => {
  assert.equal(projectGa4(good,row).status,'VERIFIED');
  assert.equal(projectGa4({...good,metrics:{sessions:0,engagedSessions:0}},row).status,'VERIFIED');
  assert.equal(projectGa4({...good,status:'NOT_PROVEN_NO_ROWS',metrics:null},row).status,'NOT_PROVEN');
  for (const payload of [{...good,private:false},{...good,publicPublishAllowed:true},{...good,metrics:null},{...good,metrics:{sessions:1,engagedSessions:2}}]) {
    assert.throws(() => projectGa4(payload,row));
  }
  assert.throws(() => projectGa4(good,initialRows()[1]));
});
test('versioned import preserves history but never promotes imported claims', () => {
  const a = appendSnapshot([],initialRows(),at);
  const b = appendSnapshot(a,[projectGa4(good,row)],at);
  assert.equal(a[0].rows[0].status,'NOT_PROVEN');
  assert.equal(b[1].version,2);
  const result = importWorkspace(exportWorkspace(b));
  assert.equal(result[1].rows[0].status,'NOT_PROVEN');
  assert.equal(result[1].rows[0].origin,'OWNER_NOTE');
  assert.equal(applyOwnerEdit(projectGa4(good,row)).status,'NOT_PROVEN');
});
test('invalid schemas, duplicate IDs and oversized input fail closed', () => {
  assert.throws(() => importWorkspace('{}'));
  assert.throws(() => importWorkspace(' '.repeat(5_000_001)));
  assert.throws(() => appendSnapshot([],[row,row],at));
  const b = JSON.parse(exportWorkspace(appendSnapshot([],[row],at)));
  b.snapshots[0].rows[0].token = 'synthetic';
  assert.throws(() => importWorkspace(JSON.stringify(b)));
});

const reportSha='a'.repeat(64);
const graphReport={
  contractVersion:'CAPITAL_AI_GROWTH_GRAPH_HANDOFF@1',engine:'langgraph',quality:'PASS_WITH_GAPS',
  sources:['GA4','GSC','INSTAGRAM','YOUTUBE'].map((source,i)=>({source,
    status:i===0?'SOURCE_RECORDED_NOT_AUTHENTICATED':'NOT_PROVEN_NO_READBACK',
    transport:i===0?'READ_RESPONSE_RECEIVED':'AUTH_REQUIRED',evidenceSha256:i===0?'b'.repeat(64):null})),
  eligibleForDraftReview:true,providerAuthentication:'NOT_PROVEN_BY_GRAPH',
  attributionEvents:[],publicationAllowed:false,costActivationAllowed:false,automaticChanges:false,
};
test('graph import keeps live GA4 separate and archives only status references',()=>{
  const live=[projectGa4(good,row),...initialRows().slice(1)];
  const projected=projectGraphHandoff(JSON.stringify(graphReport),reportSha,live);
  assert.deepEqual(projected.slice(0,live.length),live);
  assert.equal(projected.length,live.length+5);
  assert.ok(projected.slice(live.length).every(r=>r.status==='NOT_PROVEN'&&r.origin==='OWNER_NOTE'));
  assert.match(projected.find(r=>r.id==='graph-source-ga4')!.evidence,/bbbbbbbb/);
  const restored=importWorkspace(exportWorkspace(appendSnapshot([],projected,at)));
  assert.ok(restored[0].rows.every(r=>r.status==='NOT_PROVEN'));
  const blocked=projectGraphHandoff(JSON.stringify({...graphReport,quality:'BLOCKED',sources:[],eligibleForDraftReview:false}),reportSha,projected);
  assert.equal(blocked.filter(r=>r.id.startsWith('graph-source-')).length,0);
  assert.equal(blocked[0].status,'VERIFIED');
});
test('graph report rejects forged authority, raw metrics, inconsistent sources and invalid digest',()=>{
  for(const value of [
    {...graphReport,publicationAllowed:true},
    {...graphReport,providerAuthentication:'VERIFIED'},
    {...graphReport,eligibleForDraftReview:false},
    {...graphReport,sources:[graphReport.sources[0],...graphReport.sources.slice(0,3)]},
    {...graphReport,sources:[{...graphReport.sources[0],metrics:{sessions:1}},...graphReport.sources.slice(1)]},
    {...graphReport,sources:[{...graphReport.sources[0],evidenceSha256:null},...graphReport.sources.slice(1)]},
  ])assert.throws(()=>projectGraphHandoff(JSON.stringify(value),reportSha,initialRows()));
  assert.throws(()=>projectGraphHandoff(JSON.stringify(graphReport),'bad',initialRows()));
  assert.throws(()=>projectGraphHandoff(' '.repeat(16385),reportSha,initialRows()));
});

const conversionGraphReport={
  contractVersion:'CAPITAL_AI_X_CONVERSION_GRAPH_HANDOFF@1',engine:'langgraph',
  quality:'PASS_WITH_GAPS',nextAction:'VERIFY_SOURCE_AND_COHORT',
  providerAuthentication:'NOT_PROVEN_BY_GRAPH',registrations:null,paidSubscriptions:null,
  revenueCents:null,publicationAllowed:false,costActivationAllowed:false,automaticChanges:false,
};
test('conversion graph import is reference-only, versioned and preserves every live source',()=>{
  const live=[projectGa4(good,row),...initialRows().filter(r=>r.id!==row.id)];
  const imported=projectGraphHandoff(JSON.stringify(conversionGraphReport),reportSha,live);
  assert.deepEqual(imported.slice(0,-1),live);
  const graph=imported.at(-1)!;
  assert.equal(graph.id,'x-conversion-graph-handoff');
  assert.equal(graph.status,'NOT_PROVEN');
  assert.equal(graph.origin,'OWNER_NOTE');
  assert.match(graph.evidence,new RegExp(reportSha));
  const blocked={...conversionGraphReport,quality:'BLOCKED',nextAction:'REPAIR_INPUT'};
  const updated=projectGraphHandoff(JSON.stringify(blocked),reportSha,imported);
  assert.equal(updated.length,imported.length);
  assert.deepEqual(updated.slice(0,-1),live);
  assert.match(updated.at(-1)!.operation,/BLOCKED/);
  assert.equal(updated.at(-1)!.status,'NOT_PROVEN');
  const restored=importWorkspace(exportWorkspace(appendSnapshot([],updated,at)))[0].rows;
  assert.equal(restored.at(-1)!.status,'NOT_PROVEN');
});
test('conversion graph import rejects fabricated metrics, authority and inconsistent quality',()=>{
  for(const wrong of [
    {registrations:0},{paidSubscriptions:1},{revenueCents:0},{providerAuthentication:'VERIFIED'},
    {publicationAllowed:true},{costActivationAllowed:true},{automaticChanges:true},
    {quality:'BLOCKED'},{nextAction:'REPAIR_INPUT'},{candidateRegistrations:1},
    {subjectKey:'synthetic'},{contractVersion:'CAPITAL_AI_X_CONVERSION_GRAPH_HANDOFF@2'},
  ])assert.throws(()=>projectGraphHandoff(JSON.stringify({...conversionGraphReport,...wrong}),reportSha,initialRows()));
  assert.throws(()=>projectGraphHandoff(JSON.stringify(conversionGraphReport),'bad',initialRows()));
  assert.throws(()=>projectGraphHandoff(' '.repeat(16385),reportSha,initialRows()));
});

test('public surface planning rows are unique, idempotent and never claim live evidence', () => {
  const audit = publicSurfaceRows();
  assert.equal(audit.length, 10);
  assert.equal(new Set(audit.map(r => r.id)).size, 10);
  assert.ok(audit.every(r => r.status === 'NOT_PROVEN' && r.origin === 'OWNER_NOTE'));
  const legacy = initialRows().filter(r => !r.id.startsWith('audit-'));
  assert.deepEqual(addMissingPublicSurfaceRows(addMissingPublicSurfaceRows(legacy)), initialRows());
  const task = publicSurfaceResearchTask('audit-p0-03');
  assert.equal(task.schema, 'CAPITAL_AI_OFFLINE_RESEARCH@1');
  assert.equal(task.domain, 'TRUST');
  assert.ok(task.query.length <= 300);
  assert.throws(() => publicSurfaceResearchTask('ga4'));
});

test('GSC direct owner report preserves source, import downgrade and missing versus zero',()=>{
  const gsc=initialRows().find(r=>r.id==='gsc')!;
  const report={schema:'CAPITAL_AI_GROWTH_GSC_READBACK@1',source:'GSC_SEARCH_ANALYTICS_API',private:true,readOnly:true,
    publicPublishAllowed:false,attributionAuthority:'SEPARATE_FROM_GA4_UMAMI_SOCIAL',property:'sc-domain:capital-ai.online',
    observedAt:at,status:'PROVIDER_READ_VERIFIED',transport:'READ_RESPONSE_RECEIVED',period:{startDate:'2026-11-14',endDate:'2026-11-20'},
    metrics:{clicks:0,impressions:10,ctr:0,position:5},evidenceSha256:'a'.repeat(64)};
  const projected=projectGsc(report,gsc);
  assert.equal(projected.status,'VERIFIED');assert.equal(projected.origin,'GSC_READBACK');
  assert.equal(importWorkspace(exportWorkspace(appendSnapshot([],[projected],at)))[0].rows[0].status,'NOT_PROVEN');
  assert.equal(projectGsc({...report,status:'NOT_PROVEN',transport:'AUTH_REQUIRED',period:null,metrics:null,evidenceSha256:null},gsc).status,'NOT_PROVEN');
  for(const v of [{...report,property:'sc-domain:other.example'},{...report,publicPublishAllowed:true},
    {...report,metrics:{...report.metrics,ctr:0.8}},{...report,evidenceSha256:null}])assert.throws(()=>projectGsc(v,gsc));
  assert.throws(()=>projectGsc(report,row));
});

test('X acquisition inventory exposes only planning and never promotes missing conversions or budgets',()=>{
  const rows=initialRows().filter(r=>r.id.startsWith('x-growth-'));
  assert.deepEqual(rows.map(r=>r.id),['x-growth-budget','x-growth-attribution','x-growth-graph']);
  assert.ok(rows.every(r=>r.origin==='OWNER_NOTE'&&r.status==='NOT_PROVEN'&&r.evidence===''));
  assert.deepEqual(importWorkspace(exportWorkspace(appendSnapshot([],rows,at)))[0].rows,rows);
  assert.match(rows[0].flow,/20 EUR/);
  assert.match(rows[1].next,/GA4-, Supabase- und Stripe/);
});

test('X campaign source remains separate from total GA4 and missing commerce evidence',async()=>{
  const {projectXCampaignGa4,makeRow}=await import('./growthOwnerWorkspaceModel');
  const x=makeRow('x-campaign','X Growth','GROWTH');
  const raw={schema:'CAPITAL_AI_X_CAMPAIGN_GA4_READBACK@1',source:'GA4_DATA_API',
    private:true,readOnly:true,publicPublishAllowed:false,observedAt:at,
    period:{start:'7daysAgo',end:'yesterday',timeZone:'Europe/Berlin'},
    campaignId:'capital-ai-growth-20261120',contentId:'CAP-GROW-005',utmSource:'x',utmMedium:'social',
    attributionAuthority:'SESSION_UTM_ONLY',status:'PROVIDER_READ_VERIFIED',
    metrics:{sessions:10,engagedSessions:3},registrations:null,paidSubscriptions:null};
  const projected=projectXCampaignGa4(raw,x);
  assert.equal(projected.status,'VERIFIED');
  assert.match(projected.evidence,/10 Sessions/);
  assert.equal(projectXCampaignGa4({...raw,status:'NOT_PROVEN_NO_ROWS',metrics:null},x).status,'NOT_PROVEN');
  for(const wrong of [{...raw,campaignId:'other'},{...raw,paidSubscriptions:1},{...raw,registrations:0},
    {...raw,metrics:{sessions:1,engagedSessions:2}},{...raw,publicPublishAllowed:true}])
    assert.throws(()=>projectXCampaignGa4(wrong,x));
  assert.throws(()=>projectXCampaignGa4(raw,row));
  assert.equal(importWorkspace(exportWorkspace(appendSnapshot([],[projected],at)))[0].rows[0].status,'NOT_PROVEN');
});

 test('CAI-664 billing task is offline, zero-budget and not live evidence',async()=>{const {billingRecoveryResearchTask}=await import('./growthOwnerWorkspaceModel');const row=initialRows().find(r=>r.id==='cai664-billing');assert.equal(row?.status,'NOT_PROVEN');assert.match(row?.approvals??'',/0 EUR/);const task=billingRecoveryResearchTask();assert.equal(task.schema,'CAPITAL_AI_OFFLINE_RESEARCH@1');assert.equal(task.domain,'TRUST');assert.ok(task.query.length<=300);});

test('Smartcopy conversion graph import keeps candidate and live metrics separate, no forged authority',()=>{
 const r={contractVersion:'CAPITAL_AI_SMARTCOPY_CONVERSION_GRAPH_HANDOFF@1',engine:'langgraph',productId:'ai-smartcopy',quality:'PASS_WITH_GAPS',nextAction:'VERIFY_SOURCE_AND_COHORT',providerAuthentication:'NOT_PROVEN_BY_GRAPH',verifiedMetrics:{paidLicenses:null,revenueCents:null,refunds:null},publicationAllowed:false,costActivationAllowed:false,automaticChanges:false};
 const live=[projectGa4(good,row),...initialRows().slice(1)],projected=projectGraphHandoff(JSON.stringify(r),reportSha,live);
 assert.deepEqual(projected.slice(0,live.length),live);assert.equal(projected.at(-1)?.status,'NOT_PROVEN');
 assert.equal(projectGraphHandoff(JSON.stringify(r),reportSha,projected).length,projected.length);
 for(const patch of [{productId:'smartclip'},{verifiedMetrics:{paidLicenses:0,revenueCents:null,refunds:null}},{publicationAllowed:true},{nextAction:'REPAIR_INPUT'},{candidatePayments:1}])assert.throws(()=>projectGraphHandoff(JSON.stringify({...r,...patch}),reportSha,live));
});

 test('hygiene and research handoff preserve live rows and archive as documentation only',()=>{
  const d='b'.repeat(64), thread='offline-'+'c'.repeat(40);
  const hygiene={contractVersion:'CAPITAL_AI_HYGIENE_HANDOFF@1',threadId:thread,runId:'hygiene-'+d,sourceSha:'e'.repeat(40),observedAt:at,scopeDigest:d,sourceDigest:d,contentDigest:d,methodId:'doc-drift-claims-v1',checked:4,affected:1,missing:0,score:75,coverage:15,status:'NOT_PROVEN',authorityGranted:false};
  const research={contractVersion:'CAPITAL_AI_RESEARCH_EVIDENCE_HANDOFF@1',threadId:thread,domain:'PLATFORM',bundleSha256:d,profileSha256:d,citationDigests:[d],sourceCount:1,status:'SOURCE_READBACK_MATCH',authorityGranted:false};
  const live=[projectGa4(good,row)];
  const first=projectGraphHandoff(JSON.stringify(hygiene),reportSha,live);
  assert.deepEqual(first[0],live[0]);assert.equal(first[1].status,'NOT_PROVEN');
  assert.strictEqual(projectGraphHandoff(JSON.stringify(hygiene),reportSha,first),first);
  const next=projectGraphHandoff(JSON.stringify(research),reportSha,first);
  assert.equal(next[1].dependencies,next[2].dependencies);assert.equal(next[2].status,'NOT_PROVEN');
  assert.deepEqual(importWorkspace(exportWorkspace(appendSnapshot([],next,at)))[0].rows.slice(1),next.slice(1));
  for(const patch of [{authorityGranted:true},{score:100},{coverage:100},{affected:5},{threadId:'raw private task'},{status:'VERIFIED'},{rawPrompt:'test'}])assert.throws(()=>projectGraphHandoff(JSON.stringify({...hygiene,...patch}),reportSha,live));
  for(const patch of [{authorityGranted:true},{citationDigests:[]},{sourceCount:0},{status:'VERIFIED'},{excerpt:'test'},{domain:'ROOT'}])assert.throws(()=>projectGraphHandoff(JSON.stringify({...research,...patch}),reportSha,live));
});


test('lifecycle receipt recomputes delta and archives a distinct non-authorizing row',()=>{
 const thread='offline-'+'c'.repeat(40),scope='d'.repeat(64);
 const phase=(digit:string,observedAt:string,affected:number,content:string)=>({contractVersion:'CAPITAL_AI_HYGIENE_HANDOFF@1',threadId:thread,runId:'hygiene-'+digit.repeat(64),sourceSha:'e'.repeat(40),observedAt,scopeDigest:scope,sourceDigest:digit.repeat(64),contentDigest:content.repeat(64),methodId:'doc-drift-claims-v1',checked:4,affected,missing:0,score:100-25*affected,coverage:15,status:'NOT_PROVEN',authorityGranted:false});
 const b=phase('1','2026-11-28T10:00:00.000Z',1,'a'),f=phase('2','2026-11-28T10:00:01.000Z',0,'b'),r=phase('3','2026-11-28T10:00:02.000Z',0,'b');
 const report={schema:'CAPITAL_AI_HYGIENE_LIFECYCLE@1',status:'NOT_PROVEN',authorityGranted:false,baseline:b,final:f,readback:r,readbackMatch:true,comparable:true,deltaPoints:25,regression:false};
 const live=[projectGa4(good,row)],source=projectGraphHandoff(JSON.stringify(f),reportSha,live);
 const projected=projectGraphHandoff(JSON.stringify(report),reportSha,source),note=projected.at(-1)!;
 assert.deepEqual(projected.slice(0,-1),source);assert.equal(note.id,'document-hygiene-lifecycle');assert.equal(note.status,'NOT_PROVEN');assert.equal(note.origin,'OWNER_NOTE');assert.match(note.tests,/25 Punkte/);
 assert.strictEqual(projectGraphHandoff(JSON.stringify(report),reportSha,projected),projected);
 assert.deepEqual(importWorkspace(exportWorkspace(appendSnapshot([],projected,at)))[0].rows.slice(1),projected.slice(1));
 for(const patch of [{authorityGranted:true},{status:'VERIFIED'},{deltaPoints:100},{regression:true},{readbackMatch:false},{comparable:false},{rawPrompt:'private'}, {readback:{...r,threadId:null}},{readback:{...r,contentDigest:'a'.repeat(64)}},{baseline:{...b,observedAt:r.observedAt}},{baseline:{...b,score:100}},{baseline:{...b,observedAt:'2026-11-28T10:00:00Z'}}])
  assert.throws(()=>projectGraphHandoff(JSON.stringify({...report,...patch}),reportSha,source));
 const missing={...report,baseline:null,final:null,readback:null,readbackMatch:false,comparable:false,deltaPoints:null,regression:null};
 const incomplete=projectGraphHandoff(JSON.stringify(missing),'a'.repeat(64),projected).at(-1)!;
 assert.equal(incomplete.status,'NOT_PROVEN');assert.match(incomplete.tests,/nicht vergleichbar/);assert.doesNotMatch(incomplete.tests,/25 Punkte/);
});

test('owner lifecycle archive transport is GET-first, byte-verified and idempotent',async()=>{
  const note={...row,id:'document-hygiene-lifecycle',origin:'OWNER_NOTE' as const,status:'NOT_PROVEN' as const};
  const history=appendSnapshot([],[note],at),raw=exportWorkspace(history);
  let stored:string|null=null,id='',posts=0,mode='ok';
  const request:typeof fetch=async(input,init)=>{
    const url=String(input);
    assert.equal(init?.credentials,'same-origin');assert.equal(init?.redirect,'error');
    if(init?.method==='POST'){
      posts++;stored=String(init.body);
      id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(stored))),b=>b.toString(16).padStart(2,'0')).join('');
      return Response.json({id,version:1,archived:true,authority:'DOCUMENTATION_ONLY'});
    }
    if(url.endsWith('/file/'+id)&&id)return new Response(mode==='tamper'?'changed':stored);
    if(mode==='blocked')return new Response(null,{status:503});
    return Response.json({schema:'CAPITAL_AI_GROWTH_EVIDENCE_ARCHIVE@1',private:true,authority:'DOCUMENTATION_ONLY',items:id?[{id}]:[]});
  };
  mode='blocked';await assert.rejects(archiveLifecycleWorkspace(history,request));assert.equal(posts,0);
  mode='ok';const first=await archiveLifecycleWorkspace(history,request);assert.equal(first.readbackMatch,true);assert.equal(first.reused,false);assert.equal(stored,raw);
  const second=await archiveLifecycleWorkspace(history,request);assert.equal(second.reused,true);assert.equal(posts,1);
  mode='tamper';await assert.rejects(archiveLifecycleWorkspace(history,request));assert.equal(posts,1);
  await assert.rejects(archiveLifecycleWorkspace(appendSnapshot([],[row],at),request));assert.equal(posts,1);
});

test('visual graph metrics are documentation only and roundtrip without promoting live claims',()=>{
  const r={contractVersion:'CAPITAL_AI_VISUAL_GRAPH_HANDOFF@1',engine:'langgraph',quality:'PASS_WITH_GAPS',metrics:{assetCount:8,inputBytes:1000,selectedBytes:200,elapsedMs:50,repairCycles:0},sourceAuthentication:'NOT_PROVEN_BY_GRAPH',manualTimeSavedMs:null,publicationAllowed:false,costActivationAllowed:false,automaticChanges:false};
  const live=[projectGa4(good,row),...initialRows().slice(1)];
  const projected=projectGraphHandoff(JSON.stringify(r),reportSha,live);
  const visual=projected.find(x=>x.id==='visual-production');
  assert.equal(visual?.status,'NOT_PROVEN');
  assert.match(visual?.operation??'',/8 Assets/);
  assert.equal(projected[0].status,'VERIFIED');
  const restored=importWorkspace(exportWorkspace(appendSnapshot([],projected,at)));
  assert.equal(restored[0].rows.find(x=>x.id==='visual-production')?.status,'NOT_PROVEN');
  for(const bad of [{...r,publicationAllowed:true},{...r,manualTimeSavedMs:100},{...r,metrics:{...r.metrics,selectedBytes:1001}},{...r,quality:'BLOCKED'}])assert.throws(()=>projectGraphHandoff(JSON.stringify(bad),reportSha,live));
  const blocked=projectGraphHandoff(JSON.stringify({...r,quality:'BLOCKED',metrics:null}),reportSha,projected);
  assert.match(blocked.find(x=>x.id==='visual-production')?.operation??'',/kein Messwert/);
});

import {policyDecisionRow,parsePolicyReport,policyDecisionOptions} from './growthOwnerWorkspaceModel';
test('policy drafts remain documentation in existing workspace export and reject unknown options',()=>{
 const report={schema:'CAPITAL_AI_POLICY_CONFLICT_ADVISOR@1',authority:'ADVISORY_ONLY',scope:'BUILD_SOURCE_ONLY',runtime:'NOT_PROVEN',sourceDigest:'a'.repeat(64),sourceDigests:Object.fromEntries(['eif','graph','ownerApi','policy','quality','renderEntry','ssr'].map(k=>[k,'b'.repeat(64)])),permissionExpansion:false,executionAllowed:false,findings:Object.keys(policyDecisionOptions).map(id=>({id,status:'NOT_PROVEN'}))};
 const draft=policyDecisionRow(report,{OWNER_READBACK:'KEEP_SERVER_AUTHORIZATION'});
 assert.equal(draft.status,'NOT_PROVEN');assert.equal(draft.approvals,'NOT_GRANTED');
 const parsed=JSON.parse(importWorkspace(exportWorkspace(appendSnapshot([],[draft],at)))[0].rows[0].evidence);
 assert.equal(parsed.executionAllowed,false);assert.equal(parsed.sourceDigest,report.sourceDigest);
 assert.throws(()=>policyDecisionRow(report,{OWNER_READBACK:'MERGE'}));
 assert.throws(()=>policyDecisionRow(report,{}));
 assert.throws(()=>parsePolicyReport({...report,executionAllowed:true}));
 assert.throws(()=>parsePolicyReport({...report,findings:report.findings.slice(1)}));
});

import {projectOrganicDrafts,evaluateCaiActOrganicKpis} from '../contracts/caiActOrganicProjection.mjs';
import organicPlan from '../../contracts/growth/CAI_ACT_ORGANIC_GTM@1.json';
test('owner organic projection stays draft only and preserves six channels',()=>{const r=projectOrganicDrafts(organicPlan);assert.equal(r.drafts.length,6);assert.equal(r.seo.length,3);assert.equal(r.publicationAllowed,false);assert.equal(r.gumroadMutation,false);assert.equal(r.providerCalls,0);assert.equal(r.telemetry,false);assert.equal(r.authorityGranted,false);assert.equal(r.spendEUR,0);assert.equal(r.drafts.find((d:{id:string})=>d.id==='gumroad')?.weekly,0);});
test('owner organic KPI distinguishes missing and zero and denies forged authority',()=>{assert.equal(evaluateCaiActOrganicKpis({visits:NaN,previewStarts:0,qualifiedInquiries:0}).state,'NOT_PROVEN');assert.equal(evaluateCaiActOrganicKpis({visits:0,previewStarts:0,qualifiedInquiries:0}).previewRate,null);assert.equal(evaluateCaiActOrganicKpis({visits:100,previewStarts:20,qualifiedInquiries:5}).inquiryRate,.25);assert.equal(evaluateCaiActOrganicKpis({visits:100,previewStarts:20,qualifiedInquiries:5,authorityGranted:true}).state,'NOT_PROVEN');});
