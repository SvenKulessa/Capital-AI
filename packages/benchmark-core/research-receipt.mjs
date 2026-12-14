// Non-authorizing companion to RESEARCH_EVIDENCE@1 and Knowledge Projection.
// The trusted host must authenticate scope BEFORE reading, attest the complete
// immutable history, verify reviewer/source/license and enforce global run dedup.
// No I/O, persistence, execution, permission grant or automatic promotion here.
import { createHash } from 'node:crypto';
const repository='SvenKulessa/Capital-AI';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(v);
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const utc=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const txt=v=>typeof v==='string'&&v.length>0&&v.length<=1024&&v.isWellFormed();
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const fields=['knowledge_id','version','run_id','task_id','repository','domain','workstream','tenant','knowledge_type','source_sha','source_url','publication_id','publication_status','source_version','retrieved_at_utc','source_sha256_if_bytes_verified','evidence_refs','problem','finding','applicability','limitations','validation_status','author','reviewer','review_due_at','supersedes','content_sha256'];
const domains=['TRUST','PLATFORM','PRODUCT','MARKET','GROWTH'];
const types=['SCIENTIFIC_FINDING','TECHNICAL_PATTERN','SECURITY_PATTERN','ROOT_CAUSE','VERIFIED_REPAIR','ARCHITECTURE_DECISION','PRODUCT_INSIGHT','MARKET_INSIGHT','CREATIVE_PATTERN','REGRESSION_LESSON'];
const maxAge=t=>(t==='SECURITY_PATTERN'?7:90)*86400000;
function publicUrl(v){
  if(typeof v!=='string'||v.length>1024)return false;
  try {const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&['arxiv.org','aclanthology.org','www.anthropic.com','www.w3.org','slsa.dev','proceedings.neurips.cc','papers.nips.cc','papers.neurips.cc'].includes(u.hostname)&&!u.port;} catch{return false;}
}
// Fixed field order, not a generic canonical JSON or signature scheme.
export function researchReceiptDigest(r){
  return createHash('sha256').update(JSON.stringify(fields.filter(k=>k!=='content_sha256').map(k=>r[k]))).digest('hex');
}
function result(status,reason,reference=null){
  return Object.freeze({status,reason,reference,authorityGranted:false,executionStarted:false,persistenceVerified:false});
}
function requireThat(ok,reason){if(!ok)throw new Error(reason);}
const validRefs=v=>Array.isArray(v)&&v.length>0&&v.length<=16&&v.every(x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9_./@-]{0,199}$/.test(x)&&!x.split('/').some(s=>s==='..'||s==='.'||s==='__proto__'))&&new Set(v).size===v.length;
function record(r,s){
  requireThat(exact(r,fields),'RECEIPT_FIELDS');
  requireThat(r.knowledge_id===s.knowledge_id&&r.tenant===s.tenant&&r.repository===repository&&r.domain===s.domain&&r.workstream==='D','SCOPE_DENIED');
  requireThat(Number.isSafeInteger(r.version)&&r.version>0&&id(r.run_id)&&id(r.task_id)&&types.includes(r.knowledge_type)&&sha(r.source_sha),'RECEIPT_IDENTITY');
  requireThat(publicUrl(r.source_url)&&id(r.publication_id)&&id(r.source_version)&&['PREPRINT','PEER_REVIEWED','STANDARD','ENGINEERING_ARTICLE'].includes(r.publication_status),'SOURCE_IDENTITY');
  requireThat(utc(r.retrieved_at_utc)&&utc(r.review_due_at)&&Date.parse(r.retrieved_at_utc)<=Date.parse(s.now)&&Date.parse(r.review_due_at)>Date.parse(r.retrieved_at_utc)&&Date.parse(r.review_due_at)-Date.parse(r.retrieved_at_utc)<=maxAge(r.knowledge_type),'FRESHNESS_INVALID');
  requireThat((r.source_sha256_if_bytes_verified===null||digest(r.source_sha256_if_bytes_verified))&&validRefs(r.evidence_refs),'EVIDENCE_INVALID');
  requireThat([r.problem,r.finding,r.applicability,r.limitations].every(txt)&&id(r.author)&&['CANDIDATE','VERIFIED','REVOKED'].includes(r.validation_status),'RECEIPT_CONTENT');
  requireThat(r.reviewer===null||id(r.reviewer),'REVIEWER_INVALID');
  requireThat(r.validation_status!=='VERIFIED'||(id(r.reviewer)&&r.reviewer!==r.author),'SELF_REVIEW');
  requireThat(digest(r.content_sha256)&&r.content_sha256===researchReceiptDigest(r),'CONTENT_DIGEST');
}
export function createResearchReceiptProjector({readSnapshot}={}){
  if(typeof readSnapshot!=='function')throw new TypeError('TRUSTED_HOST_READER_REQUIRED');
  return function project(context,knowledgeId){
    if(!id(knowledgeId))return result('BLOCKED','SELECTOR_INVALID');
    try{
      // Only a primitive JSON string crosses this boundary. Host adapter is trusted
      // infrastructure, never model-provided data. It must scope BEFORE disclosure.
      const raw=readSnapshot(context,knowledgeId);
      if(typeof raw!=='string'||raw.length>262144||Buffer.byteLength(raw)>262144)return result('NOT_PROVEN','HOST_SNAPSHOT_MISSING');
      const snap=JSON.parse(raw);
      const compact=raw.replace(/"(?:\\.|[^"\\])*"|[\t\r\n ]+/gs,m=>m[0]==='"'?m:'');
      requireThat(compact===JSON.stringify(snap),'AMBIGUOUS_JSON');
      requireThat(exact(snap,['scope','records']),'SNAPSHOT_FIELDS');
      const s=snap.scope;
      requireThat(exact(s,['authenticated','history_complete','redacted','tenant','repository','domain','knowledge_id','source_sha','now','source_status','source_version','license_status','review_verified','global_run_dedup_verified']),'HOST_SCOPE_FIELDS');
      requireThat(s.authenticated===true&&s.history_complete===true&&s.redacted===true&&s.global_run_dedup_verified===true,'HOST_SCOPE_NOT_PROVEN');
      requireThat(id(s.tenant)&&s.repository===repository&&domains.includes(s.domain)&&s.knowledge_id===knowledgeId&&sha(s.source_sha)&&utc(s.now),'SCOPE_DENIED');
      requireThat(Array.isArray(snap.records)&&snap.records.length>0&&snap.records.length<=64,'HISTORY_INVALID');
      let previous=null;const runs=new Set();
      for(const r of snap.records){
        record(r,s);
        requireThat(r.version===(previous?previous.version+1:1)&&r.supersedes===(previous?previous.content_sha256:null),'SUPERSEDES_INVALID');
        requireThat(!runs.has(r.run_id),'DUPLICATE_RUN');runs.add(r.run_id);
        requireThat(!previous||previous.validation_status!=='REVOKED','REVOKED_HISTORY');
        requireThat(!previous||Date.parse(r.retrieved_at_utc)>=Date.parse(previous.retrieved_at_utc),'HISTORY_TIME');
        previous=r;
      }
      const r=previous;
      if(r.validation_status==='REVOKED'||s.source_status==='RETRACTED'||s.source_status==='REVOKED')return result('DENIED','REVOKED');
      if(r.validation_status!=='VERIFIED')return result('NOT_PROVEN','CANDIDATE_ONLY');
      if(s.source_status!=='ACTIVE'||s.license_status!=='VERIFIED_FOR_PURPOSE'||s.review_verified!==true)return result('NOT_PROVEN','SOURCE_LICENSE_OR_REVIEW_NOT_PROVEN');
      if(r.source_sha!==s.source_sha||r.source_version!==s.source_version||Date.parse(r.review_due_at)<=Date.parse(s.now))return result('REVALIDATE','STALE_OR_CHANGED');
      return result('REUSE_CANDIDATE','VERIFIED_REFERENCE',Object.freeze({knowledge_id:r.knowledge_id,version:r.version,content_sha256:r.content_sha256,source_sha:r.source_sha}));
    }catch(e){const allowed=['RECEIPT_FIELDS','SCOPE_DENIED','RECEIPT_IDENTITY','SOURCE_IDENTITY','FRESHNESS_INVALID','EVIDENCE_INVALID','RECEIPT_CONTENT','REVIEWER_INVALID','SELF_REVIEW','CONTENT_DIGEST','AMBIGUOUS_JSON','SNAPSHOT_FIELDS','HOST_SCOPE_FIELDS','HOST_SCOPE_NOT_PROVEN','HISTORY_INVALID','SUPERSEDES_INVALID','DUPLICATE_RUN','REVOKED_HISTORY','HISTORY_TIME'];return result('BLOCKED',allowed.includes(e?.message)?e.message:'INVALID_SNAPSHOT');}
  };
}
