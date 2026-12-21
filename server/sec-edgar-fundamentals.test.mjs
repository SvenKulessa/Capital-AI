import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCik, normalizeAnnualCompanyFacts, createEdgarCompanyFactsReader } from './sec-edgar-fundamentals.mjs';
const a='0000000123-26-000001';
const end='2025-12-31', filed='2026-03-01', asOf='2026-04-01';
const annual={ start:'2025-01-01',end,filed,form:'10-K',accn:a,val:100 };
const asset={ end,filed,form:'10-K',accn:a,val:200 };
const fixture=()=>({cik:123,facts:{'us-gaap':{
 Assets:{units:{USD:[asset]}},
 RevenueFromContractWithCustomerExcludingAssessedTax:{units:{USD:[annual]}},
 NetIncomeLoss:{units:{USD:[{...annual,val:20}]}},
 StockholdersEquity:{units:{USD:[{...asset,val:90}]}},
 NetCashProvidedByUsedInOperatingActivities:{units:{USD:[{...annual,val:28}]}},
 PaymentsToAcquirePropertyPlantAndEquipment:{units:{USD:[{...annual,val:8}]}},
}}});
const run=(raw=fixture(),date=asOf)=>normalizeAnnualCompanyFacts(raw,{cik:'123',asOf:date});
test('canonical CIK only, no arbitrary URL or identity mismatch',()=>{
 assert.equal(normalizeCik('123'),'0000000123');
 for(const bad of ['0','/foo','1e2','','https://evil.invalid',null])assert.throws(()=>normalizeCik(bad));
 assert.throws(()=>run({...fixture(),cik:456}),/MISMATCH/);
 assert.throws(()=>run(fixture(),'2026-02-31'),/MISMATCH/);
});
test('year-end filing provenance and matched FCF; price-dependent valuation never scored',()=>{
 const r=run();assert.equal(r.status,'FUNDAMENTALS_AVAILABLE');assert.equal(r.metrics.netIncome.accession,a);
 assert.match(r.metrics.netIncome.source,/sec\.gov\/Archives\/edgar\/data\/123/);
 assert.equal(r.freeCashFlow.value,20);
 assert.deepEqual(r.valuation,{status:'BLOCKED_PRICE_SOURCE_REQUIRED',score:null});
});
test('later restatements and quarterly facts do not enter an earlier snapshot',()=>{
 const f=fixture();f.facts['us-gaap'].NetIncomeLoss.units.USD.push({...annual,val:999,filed:'2026-06-01',form:'10-K/A'},{...annual,val:999,form:'10-Q'});
 assert.equal(run(f).metrics.netIncome.value,20);
 assert.equal(run(f,'2026-02-28').status,'BLOCKED_NO_ANNUAL_FILING');
 assert.equal(run(f,'2027-08-01').status,'BLOCKED_STALE_FILING');
});
test('conflicting values are not guessed; unmatched cash-capex accession blocks FCF',()=>{
 const f=fixture();f.facts['us-gaap'].NetIncomeLoss.units.USD.push({...annual,val:111});
 f.facts['us-gaap'].PaymentsToAcquirePropertyPlantAndEquipment.units.USD=[{...annual,val:8,accn:'0000000123-26-000002'}];
 const r=run(f);assert.equal(r.status,'PARTIAL');assert.ok(r.missing.includes('netIncome'));assert.equal(r.freeCashFlow,null);
});
test('reader sends explicit SEC contact and enforces local rate budget',async()=>{
 const read=createEdgarCompanyFactsReader({contact:'support@example.invalid',fetchImpl:async(url,o)=>{
  assert.equal(url,'https://data.sec.gov/api/xbrl/companyfacts/CIK0000000123.json');
  assert.match(o.headers['User-Agent'],/support@example.invalid/);assert.equal(o.redirect,'error');
  return Response.json(fixture());
 }});
 assert.equal((await read({cik:123,asOf})).status,'FUNDAMENTALS_AVAILABLE');
 await assert.rejects(read({cik:123,asOf}),/EDGAR_LOCAL_RATE_LIMIT/);
});
test('reader refuses provider 429 and unexpected payloads without retries',async()=>{
 for(const [res,pattern] of [[new Response(null,{status:429}),/EDGAR_HTTP_429/],
   [new Response('wrong'),/UNEXPECTED_PAYLOAD/],
   [new Response('oversized',{headers:{'content-type':'application/json','content-length':'20000000'}}),/UNEXPECTED_PAYLOAD/]]) {
  let n=0;
  const read=createEdgarCompanyFactsReader({contact:'support@example.invalid',fetchImpl:async()=>{n++;return res;}});
  await assert.rejects(read({cik:123,asOf}),pattern);assert.equal(n,1);
 }
});
