// Offline mapping of minimized chat receipts. No host authentication or collection.
import {createHash} from 'node:crypto';
import {strictJson} from './receipt-normalization.mjs';
import {SCHEMA,payloadDigest,previewHandoffs} from './handoff.mjs';
const repo='SvenKulessa/Capital-AI';
const hex=(v,n)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype;
const fields=['run_id','state','start_utc','stop_utc','duration_seconds','source_sha','provenance_digest','effects'];
const states=['VERIFIED','WAIT','BLOCKED','NOT_PROVEN','REVIEW_REQUIRED','DENIED','FAILED','CANCELLED','IDENTITY_RECOVERY_VERIFIED','DEVELOPMENT_ACCEPTANCE_VERIFIED'];
const effectKeys=['github_mutations','secret_mutations','merge_executed','deployment_executed','telemetry_enabled','budget_delta_eur'];
function fail(code){throw Error(code);}
function date(v){
 if(v==null||v==='NOT_PROVEN')return null;
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v))fail('MAPPING_TIME');
 const canonical=v.length===20?v.slice(0,-1)+'.000Z':v,n=Date.parse(canonical);
 if(!Number.isSafeInteger(n)||new Date(n).toISOString()!==canonical)fail('MAPPING_TIME');
 return canonical;
}
const unknown=v=>v==null||v==='NOT_PROVEN';
const count=v=>{if(unknown(v))return null;if(!Number.isSafeInteger(v)||v<0)fail('MAPPING_COUNT');return v;};
const flag=v=>{if(unknown(v))return null;if(typeof v!=='boolean')fail('MAPPING_FLAG');return v;};
const sha=(v,n)=>{if(unknown(v))return null;if(!hex(v,n))fail('MAPPING_DIGEST');return v;};
export function mapChatReceipt(raw,{enabled=false,binding}={}){
 if(enabled!==true)fail('DISABLED');
 const x=strictJson(raw);
 if(!object(x)||Object.keys(x).some(k=>!fields.includes(k)))fail('MAPPING_FIELDS');
 if(!object(binding)||Object.keys(binding).length!==7||!['repository','workstream','tenantDigest','sourceSha','receiptDigest','runId','provenanceDigest'].every(k=>Object.hasOwn(binding,k))||binding.repository!==repo||!['A','B','C','D','Sunny'].includes(binding.workstream)||!hex(binding.tenantDigest,64)||!hex(binding.receiptDigest,64))fail('MAPPING_BINDING');
 if(createHash('sha256').update(raw,'utf8').digest('hex')!==binding.receiptDigest)fail('MAPPING_RAW_DIGEST');
 const run=unknown(x.run_id)?null:x.run_id;
 if(run!==null&&(typeof run!=='string'||!/^[A-Za-z0-9._:-]{1,128}$/.test(run)))fail('MAPPING_RUN');
 // Existing chat IDs are not necessarily hex UUIDs. Derive a namespaced alias,
 // never invent an ID when absent; raw identifiers are not emitted.
 const runId=run===null?null:payloadDigest([repo,binding.tenantDigest,run]).slice(0,32);
 const sourceSha=sha(x.source_sha,40),provenanceDigest=sha(x.provenance_digest,64);
 if(runId!==binding.runId||sourceSha!==binding.sourceSha||provenanceDigest!==binding.provenanceDigest)fail('MAPPING_PROVENANCE');
 const start=date(x.start_utc),stop=date(x.stop_utc),duration=count(x.duration_seconds);
 if(start!==null&&stop!==null&&(Date.parse(stop)<Date.parse(start)||duration!==null&&Date.parse(stop)-Date.parse(start)!==duration*1000))fail('MAPPING_TIME_ORDER');
 const state=unknown(x.state)?'NOT_PROVEN':x.state;
 if(typeof state!=='string'||!states.includes(state))fail('MAPPING_STATE');
 const e=unknown(x.effects)?{}:x.effects;
 if(!object(e)||Object.keys(e).some(k=>!effectKeys.includes(k)))fail('MAPPING_EFFECTS');
 const effects=Object.freeze(Object.fromEntries(effectKeys.map(k=>[k,['github_mutations','secret_mutations','budget_delta_eur'].includes(k)?count(e[k]):flag(e[k])])));
 const metadata=Object.freeze({runId,sourceSha,provenanceDigest,status:state,timing:Object.freeze({startUtc:start,stopUtc:stop,durationSeconds:duration,evidenceStatus:'CALLER_BOUND_NOT_AUTHENTICATED'}),effects,authorityGranted:false});
 // No automatic KPI promotion: effects/timing are not sufficient KPI evidence.
 // Missing provenance/identity prevents creation of an admissible handoff.
 if(runId===null||sourceSha===null||provenanceDigest===null)return Object.freeze({metadata,handoff:null,projection:null,status:'NOT_PROVEN',telemetryEnabled:false});
 const handoff=Object.freeze({schema:SCHEMA,repository:repo,workstream:binding.workstream,runId,sourceSha,tenantDigest:binding.tenantDigest,receiptDigest:binding.receiptDigest,metrics:Object.freeze({})});
 const {schema,metrics,...keys}=handoff;
 const projection=previewHandoffs(JSON.stringify([handoff]),{enabled:true,bindings:[{...keys,payloadDigest:payloadDigest(handoff)}]});
 return Object.freeze({metadata,handoff,projection,status:'REVIEW_REQUIRED',telemetryEnabled:false});
}
