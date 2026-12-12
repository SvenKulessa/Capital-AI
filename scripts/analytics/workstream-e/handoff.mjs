import {createHash} from 'node:crypto';
import {strictJson,normalizeYamlReceipt} from './receipt-normalization.mjs';
import {PORTFOLIO_METRICS} from '../../../packages/benchmark-core/chat-portfolio.mjs';
import {projectPortfolioDashboard} from '../../../packages/benchmark-core/portfolio-dashboard.mjs';
export const SCHEMA='CAPITAL_AI_WORKSTREAM_E_HANDOFF@1-CANDIDATE';
export const metricCatalog=PORTFOLIO_METRICS;
const repo='SvenKulessa/Capital-AI';
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const canonical=v=>Array.isArray(v)?v.map(canonical):plain(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const fields=['schema','repository','workstream','runId','sourceSha','tenantDigest','receiptDigest','metrics'];
const common=['source','scopeDigest','methodDigest','evidenceDigests','windowStart','windowEnd','observedAt'];
const quantities={ratio:['numerator','denominator'],moneyRatio:['numerator','denominator','currency'],money:['value','currency'],net:['grossMinor','refundMinor','currency'],count:['value']};
function fail(code){throw Error(code);}
function validateMetrics(metrics){
  if(!plain(metrics))fail('METRICS');
  for(const [id,row] of Object.entries(metrics)){
    if(!Object.hasOwn(PORTFOLIO_METRICS,id))fail('METRIC_ID');
    if(row===null)continue;
    const spec=PORTFOLIO_METRICS[id];
    const keys=[...common,...quantities[spec.kind],...(spec.group==='BA'?['processingBasisDigest','attributionDigest']:[])];
    if(!exact(row,keys))fail('METRIC_FIELDS');
  }
  return projectPortfolioDashboard({current:metrics});
}
// Offline batch only. The caller must explicitly opt in to a local preview,
// not telemetry. Bindings come from a separate trusted caller, not the receipt.
// This prototype cannot authenticate those bindings or any external receipt.
export function previewHandoffs(raw,{enabled=false,bindings}={}){
  if(enabled!==true)fail('DISABLED');
  if(typeof raw!=='string'||Buffer.byteLength(raw)>262144)fail('SIZE');
  if(!Array.isArray(bindings)||bindings.length>128)fail('BINDINGS');
  const expected=new Map();
  for(const b of bindings){
    if(!exact(b,['repository','workstream','runId','sourceSha','tenantDigest','receiptDigest','payloadDigest'])||
      b.repository!==repo||!['A','B','C','D','Sunny'].includes(b.workstream)||!hex(b.runId,32)||!hex(b.sourceSha,40)||!hex(b.tenantDigest,64)||!hex(b.receiptDigest,64)||!hex(b.payloadDigest,64))fail('BINDING_SHAPE');
    const k=b.runId;
    if(expected.has(k))fail('BINDING_DUPLICATE');
    expected.set(k,b);
  }
  const input=strictJson(raw);
  if(!Array.isArray(input)||input.length>128)fail('BATCH');
  const seen=new Map(),receipts=new Set(),results=[];
  for(const item of input){
    if(!exact(item,fields)||item.schema!==SCHEMA)fail('ENVELOPE');
    const b=expected.get(item.runId);
    if(!b||['repository','workstream','runId','sourceSha','tenantDigest','receiptDigest'].some(k=>item[k]!==b[k]))fail('BINDING_MISMATCH');
    const hash=digest(item);
    if(hash!==b.payloadDigest)fail('PAYLOAD_MISMATCH');
    if(seen.has(item.runId)){
      if(seen.get(item.runId)!==hash)fail('REPLAY_CONFLICT');
      continue;
    }
    if(receipts.has(item.receiptDigest))fail('RECEIPT_REUSE');
    if(!plain(item.metrics))fail('METRICS');
    if(item.workstream==='Sunny'&&Object.keys(item.metrics).some(k=>!Object.hasOwn(PORTFOLIO_METRICS,k)||PORTFOLIO_METRICS[k].group!=='CAIDS'))fail('SUNNY_ADVISORY_ONLY');
    const projection=validateMetrics(item.metrics);
    seen.set(item.runId,hash);receipts.add(item.receiptDigest);
    results.push(Object.freeze({workstream:item.workstream,projection}));
  }
  return Object.freeze({schema:SCHEMA,evidenceTrust:'CALLER_BOUND_NOT_AUTHENTICATED',results:Object.freeze(results),authorityGranted:false,productionEligible:false,publishable:false,telemetryEnabled:false});
}
export const payloadDigest=digest;

export function previewYamlReceipt(raw,{enabled=false,binding,rawDigest}={}){
 if(enabled!==true)fail('DISABLED');
 if(typeof raw!=='string'||Buffer.byteLength(raw)>262144)fail('SIZE');
 if(!hex(rawDigest,64)||createHash('sha256').update(raw,'utf8').digest('hex')!==rawDigest)fail('RAW_DIGEST_MISMATCH');
 return previewHandoffs(JSON.stringify([normalizeYamlReceipt(raw)]),{enabled:true,bindings:[binding]});
}
