import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeLearningReports, runLearningSetup } from '../scripts/google-learning-setup.mjs';
import { createChatPortfolioAnalytics } from '../packages/benchmark-core/chat-portfolio.mjs';

const row=(value,country='Germany',period='current')=>({
  dimensionValues:[{value:country},{value:'/learning'},{value:period}],
  metricValues:[{value}]
});
const report=(metric,rows,extra={})=>({
  dimensionHeaders:['country','landingPage','dateRange'].map(name=>({name})),
  metricHeaders:[{name:metric}],rows,rowCount:rows.length,...extra
});
const emptySearch={reports:[]};
const summarize=(rows,extra={})=>summarizeLearningReports(report('sessions',rows,extra),report('eventCount',[]),emptySearch);
const germany=result=>result.countries[0].organicLearning;
test('C01 explicit GA4 zero remains a measured zero',()=>{
  const result=summarizeLearningReports(report('sessions',[row('0')]),report('eventCount',[row('0')]),emptySearch);
  assert.equal(germany(result).currentSessions,0);
  assert.equal(germany(result).currentGenerateLeadEvents,0);
  assert.equal(result.coverage.ga4Traffic.status,'COMPLETE_RETURNED_ROWS');
});
test('C02 missing country and empty report yield null',()=>{
  assert.equal(germany(summarize([row('8','Italy')])).currentSessions,null);
  assert.equal(germany(summarize([])).currentSessions,null);
});
test('C03 missing comparison period is not zero',()=>{
  const result=germany(summarize([row('7'),row('3')]));
  assert.equal(result.currentSessions,10);assert.equal(result.previousSessions,null);
});
test('C04 invalid, missing, overflowed metric or missing cohort identity fails closed',()=>{
  for(const value of [undefined,null,'','-1','1.5','9007199254740992'])
    assert.equal(germany(summarize([row(value)])).currentSessions,null);
  assert.equal(germany(summarize([row('9007199254740991'),row('1')])).currentSessions,null);
  assert.equal(germany(summarize([row('2'),{metricValues:[{value:'1'}]}])).currentSessions,null);
});
test('C05 truncated, thresholded, sampled and inconsistent coverage is not a total',()=>{
  for(const extra of [{rowCount:101},{rowCount:2},{rowCount:0},{metadata:{subjectToThresholding:true}},
    {metadata:{dataLossFromOtherRow:true}},{metadata:{samplingMetadatas:[{}]}}]){
    const result=summarize([row('0')],extra);
    assert.equal(result.coverage.ga4Traffic.status,'INCOMPLETE');
    assert.equal(germany(result).currentSessions,null);
  }
  const unknown=summarize([row('0')],{rowCount:undefined});
  assert.equal(unknown.coverage.ga4Traffic.status,'NOT_PROVEN');
  assert.equal(unknown.coverage.ga4Traffic.reportedRows,null);
  assert.equal(germany(unknown).currentSessions,0);
});
test('C06 GA4 purchase event never constitutes payment or entitlement evidence',async()=>{
  const calls=[];
  const maintenance={call:async name=>{
    calls.push(name);
    if(name==='ga4_learning_configuration')return {property:{name:'properties/548187678'},stream:{}};
    if(name==='ga4_commerce_report')return {rows:[{dimensionValues:[{value:'purchase'}],metricValues:[{value:'3'}]}]};
    if(name==='ga4_learning_report')return report('sessions',[]);
    if(name==='ga4_learning_lead_report')return report('eventCount',[]);
    if(name==='gsc_country_report')return emptySearch;
    throw Error('UNAVAILABLE');
  }};
  const result=await runLearningSetup('audit',maintenance);
  assert.deepEqual(result.commerceFunnel.events,[{eventName:'purchase',eventCount:3}]);
  assert.equal(germany(result.countryAnalysis).paidPurchases,'NOT_PROVEN');
  assert.equal(result.actualLeadsVerified,false);
  assert.equal(result.writes,null);
  assert.ok(calls.every(name=>!/(configure|submit|payment|entitlement)/.test(name)));
});
test('C07 EDDY projection retains unknown and rejects GA4 as payment authority',()=>{
  const projection=createChatPortfolioAnalytics({current:{grossReceipts:null,qualifiedToPaid:null}});
  assert.equal(projection.businessAnalytics.grossReceipts.value,null);
  assert.equal(projection.businessIntelligence.grossReceipts.delta,null);
  assert.equal(projection.commercialEligible,false);
  assert.throws(()=>createChatPortfolioAnalytics({current:{grossReceipts:{source:'GA4',value:3}}}),/PORTFOLIO_EVIDENCE/);
});
test('C08 summary does not mutate historical inputs or expose raw pages',()=>{
  const traffic=report('sessions',[row('0')]), leads=report('eventCount',[row('2')]);
  const before=JSON.stringify([traffic,leads,emptySearch]);
  const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
  freeze(traffic);freeze(leads);freeze(emptySearch);
  const output=summarizeLearningReports(traffic,leads,emptySearch);
  assert.equal(JSON.stringify([traffic,leads,emptySearch]),before);
  assert.ok(!JSON.stringify(output).includes('/learning'));
  assert.equal(germany(output).actualEnquiries,'NOT_PROVEN');
});
