// E08B candidate: reference-only, synchronous, no I/O except an injected trusted
// host snapshot reader. The reader must authenticate context and enforce scope
// BEFORE reading any source. Never construct it from model or RAG data.
import { createHash } from 'node:crypto';
import { types } from 'node:util';

const MAX_BYTES = 180000;
const hex = /^[a-f0-9]{64}$/;
const sha = /^[a-f0-9]{40}$/;
const digest = v => typeof v === 'string' && /^sha256:[a-f0-9]{64}$/.test(v);
const hash = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const obj = v => v !== null && typeof v === 'object' && !Array.isArray(v) && [Object.prototype, null].includes(Object.getPrototypeOf(v));
const text = v => typeof v === 'string' && v.length > 0 && v.length <= 2048 && v.isWellFormed();
const ref = v => typeof v === 'string' && v.length <= 240 && /^(?:[A-Za-z0-9_][A-Za-z0-9_.@-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.@-]*$/.test(v) && !v.split('/').some(s => s === '__proto__' || s === 'constructor' || s === 'prototype');
const date = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v.replace(/(?<!\.\d{3})Z$/, '.000Z');
class Rejection extends Error { constructor(status, reason) { super(reason); this.status = status; } }
function need(ok, reason, status = 'BLOCKED') { if (!ok) throw new Rejection(status, reason); }
function keys(v, required, optional = []) { need(obj(v) && required.every(k => Object.hasOwn(v,k)) && Object.keys(v).every(k => required.includes(k) || optional.includes(k)), 'UNKNOWN_OR_MISSING_FIELD'); }
function refs(v, max = 3) { need(Array.isArray(v) && v.length <= max && v.every(ref) && new Set(v).size === v.length, 'INVALID_REFERENCES'); return v; }
const same = (a,b) => a.length === b.length && [...a].sort().every((x,i) => x === [...b].sort()[i]);
// Restricted JSON subset: exact stringify token equivalence rejects duplicate keys,
// ambiguous escapes and noncanonical number spellings. Pretty whitespace is allowed.
// This is intentionally narrower than general RFC 8785 input, not a JCS certification.
function canonical(v, depth = 0) {
  need(depth <= 12, 'JSON_DEPTH');
  if (v === null || typeof v === 'boolean') return JSON.stringify(v);
  if (typeof v === 'number') { need(Number.isFinite(v) && (!Number.isInteger(v) || Number.isSafeInteger(v)), 'JSON_NUMBER'); return JSON.stringify(v); }
  if (typeof v === 'string') { need(v.isWellFormed(), 'JSON_UNICODE'); return JSON.stringify(v); }
  if (Array.isArray(v)) return '[' + v.map(x => canonical(x,depth+1)).join(',') + ']';
  need(obj(v), 'JSON_OBJECT');
  return '{' + Object.keys(v).sort().map(k => {need(k.isWellFormed() && !['__proto__','constructor','prototype'].includes(k), 'JSON_KEY'); return JSON.stringify(k)+':'+canonical(v[k],depth+1);}).join(',') + '}';
}
function bytes(v) { need(Buffer.isBuffer(v) && v.length > 0 && v.length <= MAX_BYTES, 'BYTE_LIMIT'); return Buffer.from(v); }
// Copy only bounded, passive data. Inspect descriptors before reading any field;
// proxies and accessors must never execute during validation or byte copying.
// This protects the synchronous component, not the host's external read transaction.
const typedArrayProto = Object.getPrototypeOf(Uint8Array.prototype);
const typedArrayGet = name => Object.getOwnPropertyDescriptor(typedArrayProto,name).get;
const bufferBacking = typedArrayGet('buffer'), bufferOffset = typedArrayGet('byteOffset'), bufferLength = typedArrayGet('byteLength');
function copyPassive(input) {
  let nodes=0, totalBytes=0;
  function copy(v,depth=0) {
    need(++nodes<=512 && depth<=12,'SNAPSHOT_COMPLEXITY');
    if(v===null || v===undefined || ['string','boolean','number'].includes(typeof v)) return v;
    need(typeof v==='object' && !types.isProxy(v),'NON_PASSIVE_INPUT');
    if(Buffer.isBuffer(v)) {
      need(Object.getPrototypeOf(v)===Buffer.prototype,'NON_PASSIVE_BUFFER');
      const backing=Reflect.apply(bufferBacking,v,[]), offset=Reflect.apply(bufferOffset,v,[]), length=Reflect.apply(bufferLength,v,[]);
      need(types.isArrayBuffer(backing) && !types.isSharedArrayBuffer(backing),'SHARED_BUFFER_DENIED');
      need(length>0 && length<=MAX_BYTES && (totalBytes+=length)<=MAX_BYTES*16,'BYTE_LIMIT');
      // Do not invoke input.valueOf, constructor, iterator, .length or .buffer.
      const out=Buffer.alloc(length);
      Uint8Array.prototype.set.call(out,new Uint8Array(backing,offset,length));
      return out;
    }
    const array=Array.isArray(v);
    need(array?Object.getPrototypeOf(v)===Array.prototype:obj(v),'NON_PASSIVE_INPUT');
    const names=Reflect.ownKeys(v);
    need(names.length<=64 && names.every(k=>typeof k==='string'),'SNAPSHOT_COMPLEXITY');
    const descriptors=Object.getOwnPropertyDescriptors(v);
    need(names.every(k=>Object.hasOwn(descriptors[k],'value') && (array&&k==='length'||descriptors[k].enumerable)),'SNAPSHOT_ACCESSOR_OR_HIDDEN_FIELD');
    if(array) {
      const length=descriptors.length.value;
      need(length<=32 && names.length===length+1,'INVALID_SNAPSHOT_ARRAY');
      const out=[];
      for(let i=0;i<length;i++){need(Object.hasOwn(descriptors,String(i)),'INVALID_SNAPSHOT_ARRAY');out.push(copy(descriptors[i].value,depth+1));}
      return out;
    }
    const out=Object.create(null);
    for(const k of names) out[k]=copy(descriptors[k].value,depth+1);
    return out;
  }
  return copy(input);
}
function decode(v) { try { return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(v); } catch { throw new Rejection('BLOCKED','INVALID_UTF8'); } }
function parse(v) {
  const raw = decode(v); let parsed;
  try { parsed = JSON.parse(raw); } catch { throw new Rejection('BLOCKED','INVALID_JSON'); }
  canonical(parsed);
  const compact = raw.replace(/"(?:\\.|[^"\\])*"|[\t\r\n ]+/gs, m => m[0] === '"' ? m : '');
  need(compact === JSON.stringify(parsed), 'AMBIGUOUS_JSON'); return parsed;
}
function common(v, schema, fields, consumers = false) {
  keys(v,['schema','version','metadata','correlation','safety',...fields]);
  need(v.schema === schema && v.version === '1.0.0','CONTRACT_IDENTITY');
  keys(v.metadata,['project','domain','status',...(consumers?['consumerDomains']:[])]);
  need(v.metadata.project === 'CAPITAL-AI' && v.metadata.domain === 'TRUST' && ['PROPOSED','VERIFIED'].includes(v.metadata.status),'CONTRACT_METADATA');
  need(v.metadata.status === 'VERIFIED','CONTRACT_NOT_VERIFIED','NOT_PROVEN');
  keys(v.correlation,['changeId']); need(text(v.correlation.changeId),'MISSING_CORRELATION','NOT_PROVEN');
}
function safe(v, flags) { keys(v,Object.keys(flags)); need(Object.entries(flags).every(([k,x])=>v[k]===x),'UNSAFE_CONTRACT'); }
const allowedStates = ['VERIFIED','PARTIALLY_VERIFIED','UNKNOWN','CONFLICTING','BLOCKED'];
function state(s) { need(allowedStates.includes(s),'INVALID_STATE'); need(s !== 'CONFLICTING','CONFLICTING_CLAIMS','REVIEW_REQUIRED'); need(s === 'VERIFIED','EVIDENCE_NOT_VERIFIED','NOT_PROVEN'); }
function time(v, now) { need(date(v) && Date.parse(v)<=Date.parse(now),'INVALID_EVIDENCE_TIME'); }
function tokens(s) { return new Set(s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []); }
const result = (status,reason,items=[],extra={}) => ({schema:'CAPITAL_AI_CAIDS_KNOWLEDGE_PROJECTION@1-CANDIDATE',status,reason,decision:status==='REUSE_CANDIDATE'?'REUSE':status==='REVALIDATE'?'REFRESH':status==='NOT_PROVEN'&&['NO_RELEVANT_EVIDENCE','MISSING_EVIDENCE'].includes(reason)?'RESEARCH':'HOLD',authorityGranted:false,executionStarted:false,canonicalInput:false,publishable:false,items,...extra});
const manifestKeys=['researchEvidenceRefs','sourceProvenanceRefs','licenseEvidenceRefs','datasetEvidenceRefs','experimentEvidenceRefs','costEvidenceRefs','claimEvidenceRefs','documentaryEvidenceRefs'];
const otherClasses=manifestKeys.slice(3);

export function createKnowledgeProjector({readSnapshot} = {}) {
  if (typeof readSnapshot !== 'function') throw new TypeError('TRUSTED_HOST_READER_REQUIRED');
  // readSnapshot must return a coherent, current, host-verified snapshot; never
  // accept a JSON payload or a model-selected callback as that reader.
  return function project(context, request) {
    try {
      const bound=copyPassive(request);
      keys(bound,['bundleRef','query','maxContextBytes']);
      const {bundleRef,query,maxContextBytes}=bound;
      need(ref(bundleRef) && typeof query==='string' && query.length<=300 && query.isWellFormed() && Number.isInteger(maxContextBytes) && maxContextBytes>=1024 && maxContextBytes<=8192,'INVALID_REQUEST');
      const rawSnapshot=readSnapshot(context,bundleRef);
      // The callback cannot change the validated selector, query or budget.
      const after=copyPassive(request);
      keys(after,['bundleRef','query','maxContextBytes']);
      need(after.bundleRef===bundleRef && after.query===query && after.maxContextBytes===maxContextBytes,'REQUEST_CHANGED_DURING_READ');
      need(rawSnapshot !== null && rawSnapshot !== undefined,'HOST_SCOPE_MISSING','NOT_PROVEN');
      const snap=copyPassive(rawSnapshot);
      keys(snap,['scope','bundle','handoff','records','sources','licenseTexts','claimState']);
      const s=snap.scope;
      keys(s,['authenticated','tenant','repository','domain','purpose','sourceSha','policySha','threadId','profileSha256','profileBundleSha256','now','bundleRef','workPackageId','expectedBundleDigest','expectedHandoffDigest']);
      need(s.authenticated===true,'HOST_SCOPE_MISSING','NOT_PROVEN');
      need(typeof s.tenant==='string' && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(s.tenant) && s.repository==='SvenKulessa/Capital-AI' && s.domain==='GROWTH' && ['research','commercial'].includes(s.purpose) && s.bundleRef===bundleRef,'SCOPE_DENIED','DENIED');
      need(typeof s.sourceSha==='string'&&sha.test(s.sourceSha)&&typeof s.policySha==='string'&&sha.test(s.policySha)&&typeof s.threadId==='string'&&/^offline-[a-f0-9]{40}$/.test(s.threadId)&&typeof s.profileSha256==='string'&&hex.test(s.profileSha256)&&typeof s.profileBundleSha256==='string'&&hex.test(s.profileBundleSha256)&&date(s.now)&&text(s.workPackageId)&&digest(s.expectedBundleDigest)&&digest(s.expectedHandoffDigest),'HOST_BINDING_MISSING','NOT_PROVEN');
      function unwrap(entry,kind) {
        need(entry!==undefined&&entry!==null,'MISSING_EVIDENCE','NOT_PROVEN');
        keys(entry,['bytes','kind','tenant','repository','sourceSha','revoked','freshUntil','redacted'],kind==='SOURCE'?['uri','revision','purposes','obligationsSatisfied']:[]);
        need(entry.tenant===s.tenant && entry.repository===s.repository,'SCOPE_DENIED','DENIED');
        need(entry.kind===kind,'NON_ORIGINAL_EVIDENCE');
        need(entry.revoked===false,'REVOKED_OR_UNKNOWN','DENIED');
        need(entry.redacted===true,'REDACTION_NOT_PROVEN','NOT_PROVEN');
        need(entry.sourceSha===s.sourceSha && date(entry.freshUntil) && Date.parse(entry.freshUntil)>Date.parse(s.now),'STALE_EVIDENCE','REVALIDATE');
        return bytes(entry.bytes);
      }
      function get(map,key) { need(obj(map),'INVALID_REFERENCE_MAP'); return Object.hasOwn(map,key)?map[key]:undefined; }
      const handoffBytes=unwrap(snap.handoff,'HANDOFF'); const h=parse(handoffBytes);
      keys(h,['contractVersion','threadId','domain','bundleSha256','profileSha256','citationDigests','sourceCount','status','authorityGranted']);
      need(h.contractVersion==='CAPITAL_AI_RESEARCH_EVIDENCE_HANDOFF@1'&&h.authorityGranted===false,'INVALID_HANDOFF');
      need(h.threadId===s.threadId&&h.domain===s.domain&&h.bundleSha256===s.profileBundleSha256&&h.profileSha256===s.profileSha256,'HANDOFF_BINDING_MISMATCH','DENIED');
      need(h.status==='SOURCE_READBACK_MATCH','MISSING_EVIDENCE','NOT_PROVEN');
      need(Array.isArray(h.citationDigests)&&h.citationDigests.length>=1&&h.citationDigests.length<=3&&h.citationDigests.every(x=>typeof x==='string'&&hex.test(x))&&new Set(h.citationDigests).size===h.citationDigests.length&&Number.isInteger(h.sourceCount)&&h.sourceCount>=h.citationDigests.length&&h.sourceCount<=3,'INVALID_CITATIONS');
      const b=parse(unwrap(snap.bundle,'BUNDLE'));
      common(b,'EVIDENCE_BUNDLE@1',['identity','manifest','integrity','verification','export'],true);
      need(Array.isArray(b.metadata.consumerDomains)&&same(b.metadata.consumerDomains,['GROWTH'])&&b.metadata.consumerDomains.includes(s.domain),'CONSUMER_SCOPE_DENIED','DENIED');
      keys(b.identity,['bundleId','workPackageId','createdAt','sourceSha']);
      need(text(b.identity.bundleId)&&b.identity.workPackageId===s.workPackageId&&b.identity.sourceSha===s.sourceSha,'BUNDLE_IDENTITY'); time(b.identity.createdAt,s.now);
      safe(b.safety,{missingRequiredClassMayPass:false,generatedProjectionIsCanonicalInput:false});
      keys(b.integrity,['canonicalSerialization','hashAlgorithm','bundleDigest','signatureRefs','refDigests']);
      need(b.integrity.canonicalSerialization==='RFC8785'&&b.integrity.hashAlgorithm==='SHA-256'&&digest(b.integrity.bundleDigest)&&Array.isArray(b.integrity.signatureRefs)&&b.integrity.signatureRefs.length===0,'UNSUPPORTED_BUNDLE_INTEGRITY');
      need(hash(canonical({...b,integrity:{...b.integrity,bundleDigest:null}}))===b.integrity.bundleDigest,'BUNDLE_DIGEST_MISMATCH');
      need(b.integrity.bundleDigest===s.expectedBundleDigest,'HOST_BUNDLE_BINDING_MISMATCH','DENIED');
      keys(b.verification,['allRefsResolved','allDigestsVerified','reproducible','status'],['blockers']);
      state(b.verification.status); need(b.verification.allRefsResolved===true&&b.verification.allDigestsVerified===true&&b.verification.reproducible===true&&(!Object.hasOwn(b.verification,'blockers')||Array.isArray(b.verification.blockers)&&b.verification.blockers.length===0),'BUNDLE_NOT_COMPLETE','NOT_PROVEN');
      keys(b.export,['publicSafe','redactionApplied','formats']); need(typeof b.export.publicSafe==='boolean'&&typeof b.export.redactionApplied==='boolean'&&Array.isArray(b.export.formats)&&b.export.formats.length<=4&&b.export.formats.every(x=>['JSON','MARKDOWN'].includes(x)),'INVALID_EXPORT');
      keys(b.manifest,manifestKeys); for(const k of manifestKeys) refs(b.manifest[k]);
      need(otherClasses.every(k=>b.manifest[k].length===0),'ADDITIONAL_CLASSES_UNSUPPORTED','NOT_PROVEN');
      const rr=b.manifest.researchEvidenceRefs, pp=b.manifest.sourceProvenanceRefs, ll=b.manifest.licenseEvidenceRefs;
      need(rr.length===1&&pp.length>=1&&ll.length===pp.length,'MISSING_EVIDENCE','NOT_PROVEN');
      const all=[...rr,...pp,...ll]; need(new Set(all).size===all.length,'REFERENCE_CLASS_COLLISION'); keys(b.integrity.refDigests,all); need(obj(snap.records)&&obj(snap.sources)&&all.every(r=>Object.hasOwn(snap.records,r))&&pp.every(r=>Object.hasOwn(snap.sources,r)),'MISSING_EVIDENCE','NOT_PROVEN'); keys(snap.records,all); keys(snap.sources,pp);
      const readRecord=(r,kind)=>{const raw=unwrap(get(snap.records,r),kind);need(digest(b.integrity.refDigests[r])&&hash(raw)===b.integrity.refDigests[r],'REFERENCE_DIGEST_MISMATCH');return parse(raw);};
      const research=readRecord(rr[0],'RESEARCH');
      common(research,'RESEARCH_EVIDENCE@1',['identity','research','inputs','experiments','claims','costs','reproducibility','state']);
      keys(research.identity,['researchId','workPackageId','createdAt','sourceSha']);
      need(text(research.identity.researchId)&&research.identity.workPackageId===b.identity.workPackageId&&research.identity.sourceSha===s.sourceSha,'RESEARCH_IDENTITY');time(research.identity.createdAt,s.now);
      keys(research.research,['question','hypothesis','method','limitations','negativeResultsRequired']);need(text(research.research.question)&&text(research.research.method)&&(research.research.hypothesis===null||text(research.research.hypothesis))&&Array.isArray(research.research.limitations)&&research.research.limitations.length<=16&&research.research.limitations.every(text)&&research.research.negativeResultsRequired===true,'RESEARCH_INCOMPLETE','NOT_PROVEN');
      keys(research.inputs,['datasetEvidenceRefs','sourceProvenanceRefs','licenseEvidenceRefs']);
      need(refs(research.inputs.datasetEvidenceRefs).length===0&&same(refs(research.inputs.sourceProvenanceRefs),pp)&&same(refs(research.inputs.licenseEvidenceRefs),ll),'RESEARCH_REF_MISMATCH');
      for(const [k,r] of [['experiments','experimentEvidenceRefs'],['claims','claimEvidenceRefs'],['costs','costEvidenceRefs']]){keys(research[k],[r]);need(refs(research[k][r]).length===0,'ADDITIONAL_CLASSES_UNSUPPORTED','NOT_PROVEN');}
      safe(research.reproducibility,{required:true,codeShaRequired:true,inputDigestsRequired:true,outputDigestsRequired:true});
      safe(research.safety,{inferredSuccessForbidden:true,missingEvidenceMeansSuccess:false,historicalRecordsImmutable:true});
      keys(research.state,['status','allowed']);need(Array.isArray(research.state.allowed)&&same(research.state.allowed,allowedStates),'INVALID_STATE');state(research.state.status);
      need(snap.claimState!=='CONFLICTING','CONFLICTING_CLAIMS','REVIEW_REQUIRED');need(snap.claimState==='CONSISTENT','CLAIM_REVIEW_MISSING','NOT_PROVEN');
      const items=[];const usedLicenses=[];const cited=[];const q=tokens(query);
      for(const p of pp){
        const prov=readRecord(p,'PROVENANCE');common(prov,'SOURCE_PROVENANCE@1',['identity','origin','usage','license','state']);
        keys(prov.identity,['provenanceId','sourceType','sourceName','sourceVersion','retrievedAt']);need([prov.identity.provenanceId,prov.identity.sourceType,prov.identity.sourceName,prov.identity.sourceVersion].every(text),'PROVENANCE_MISSING','NOT_PROVEN');time(prov.identity.retrievedAt,s.now);
        keys(prov.origin,['canonicalUri','publisher','artifactDigest','digestAlgorithm']);need(text(prov.origin.canonicalUri)&&text(prov.origin.publisher)&&digest(prov.origin.artifactDigest)&&prov.origin.digestAlgorithm==='SHA-256','PROVENANCE_MISSING','NOT_PROVEN');
        keys(prov.usage,['purpose','researchUseBasis','commercialUseBasis']);need(prov.usage.purpose===s.purpose&&text(s.purpose==='research'?prov.usage.researchUseBasis:prov.usage.commercialUseBasis),'USAGE_BASIS_MISSING','DENIED');
        keys(prov.license,['licenseEvidenceRef','status']);state(prov.license.status);keys(prov.state,['status']);state(prov.state.status);safe(prov.safety,{unverifiedOriginMayPass:false,missingLicenseMayPass:false});
        const l=prov.license.licenseEvidenceRef;need(ll.includes(l)&&!usedLicenses.includes(l),'LICENSE_REFERENCE_MISMATCH');usedLicenses.push(l);
        const lic=readRecord(l,'LICENSE');common(lic,'LICENSE_EVIDENCE@1',['identity','license','usageContext','obligations','decision']);
        keys(lic.identity,['licenseEvidenceId','subjectRef','reviewedAt']);need(text(lic.identity.licenseEvidenceId)&&lic.identity.subjectRef===p,'LICENSE_SUBJECT_MISMATCH');time(lic.identity.reviewedAt,s.now);
        keys(lic.license,['spdxExpression','licenseTextDigest','noticeRefs','sourceRef']);need(text(lic.license.spdxExpression)&&digest(lic.license.licenseTextDigest)&&ref(lic.license.sourceRef),'LICENSE_EVIDENCE_MISSING','NOT_PROVEN');refs(lic.license.noticeRefs,16);
        const licenseBytes=unwrap(get(snap.licenseTexts,lic.license.sourceRef),'LICENSE_TEXT');need(hash(licenseBytes)===lic.license.licenseTextDigest,'LICENSE_TEXT_DIGEST_MISMATCH');
        keys(lic.usageContext,['research','commercial','redistribution','modification']);need(Object.values(lic.usageContext).every(v=>typeof v==='boolean')&&lic.usageContext[s.purpose]===true,'LICENSE_PURPOSE_DENIED','DENIED');
        keys(lic.obligations,['attribution','notice','shareAlike','sourceDisclosure','other']);need(Object.values(lic.obligations).every(v=>Array.isArray(v)&&v.length<=16&&v.every(text)),'INVALID_OBLIGATIONS');
        keys(lic.decision,['status','allowed','legalReviewRequired']);need(Array.isArray(lic.decision.allowed)&&same(lic.decision.allowed,allowedStates),'INVALID_STATE');state(lic.decision.status);need(lic.decision.legalReviewRequired===false,'LEGAL_REVIEW_OPEN','NOT_PROVEN');safe(lic.safety,{researchPurposeOverridesLicense:false,unknownRightsMayPass:false});
        const source=get(snap.sources,p);const raw=unwrap(source,'SOURCE');
        need(source.uri===prov.origin.canonicalUri&&source.revision===prov.identity.sourceVersion,'SOURCE_REVISION_CHANGED','REVALIDATE');
        need(Array.isArray(source.purposes)&&source.purposes.includes(s.purpose)&&source.obligationsSatisfied===true,'SOURCE_PURPOSE_DENIED','DENIED');
        const d=hash(raw);need(d===prov.origin.artifactDigest,'SOURCE_DIGEST_MISMATCH');cited.push(d.slice(7));
        const content=decode(raw);const terms=tokens(content);const score=[...q].filter(x=>terms.has(x)).length;
        // No raw source, prompt, or free-form metadata enters the projection.
        if(score>0)items.push({sourceDigest:d,provenanceDigest:b.integrity.refDigests[p],licenseDigest:b.integrity.refDigests[l],score});
      }
      need(same([...new Set(cited)],h.citationDigests),'CITATION_SET_MISMATCH');
      need(hash(handoffBytes)===s.expectedHandoffDigest,'HOST_HANDOFF_BINDING_MISMATCH','DENIED');
      // Preserve independent provenance and license identities, even for equal text.
      const unique=[...new Map(items.map(x=>[canonical(x),x])).values()].sort((a,b)=>b.score-a.score||(a.provenanceDigest<b.provenanceDigest?-1:a.provenanceDigest>b.provenanceDigest?1:0));
      need(unique.length>0,'NO_RELEVANT_EVIDENCE','NOT_PROVEN');
      const base={bundleDigest:b.integrity.bundleDigest,profileBundleSha256:h.bundleSha256,researchDigest:b.integrity.refDigests[rr[0]],scopeDigest:hash(canonical({tenant:s.tenant,repository:s.repository,domain:s.domain,purpose:s.purpose,sourceSha:s.sourceSha,policySha:s.policySha,threadId:s.threadId,workPackageId:s.workPackageId})),matchedSourceCount:unique.length,returnedCount:0};
      const out=result('REUSE_CANDIDATE','REFERENCE_ONLY',[],base);
      for(const item of unique.slice(0,3)){out.items.push(item);out.returnedCount=out.items.length;if(Buffer.byteLength(JSON.stringify(out))>maxContextBytes){out.items.pop();out.returnedCount=out.items.length;break;}}
      need(out.items.length>0,'CONTEXT_BUDGET_INSUFFICIENT','NOT_PROVEN');return out;
    } catch(e) { return e instanceof Rejection?result(e.status,e.message):result('NOT_PROVEN','HOST_OR_INPUT_ERROR'); }
  };
}

// E09C: request-local host composition, never an HTTP endpoint or an authority.
// Bind authorized to the existing owner host for this request. resolveBinding
// MUST read the current authorized task/resource and an independent revisionDigest
// covering grants, policy, source, revocation, claim and license review revisions.
// readSnapshot and reviewLicense MUST be trusted original-evidence resolvers, not
// workspace documents, caller JSON or callbacks selected by RAG. No default host.
// The result is reference-only; actual retrieval needs its own current authorization.
const bindingFields = ['tenant','repository','domain','purpose','sourceSha','policySha','threadId',
  'profileSha256','profileBundleSha256','bundleRef','workPackageId','expectedBundleDigest','expectedHandoffDigest'];
function validateBinding(raw, bundleRef) {
  need(raw !== null && raw !== undefined,'AUTHENTICATED_BINDING_MISSING','NOT_PROVEN');
  const b=copyPassive(raw);
  keys(b,[...bindingFields,'actorId','taskId','revisionDigest']);
  need(typeof b.tenant==='string' && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(b.tenant) &&
    b.repository==='SvenKulessa/Capital-AI' && b.domain==='GROWTH' &&
    ['research','commercial'].includes(b.purpose) && b.bundleRef===bundleRef,'SCOPE_DENIED','DENIED');
  need(typeof b.sourceSha==='string' && sha.test(b.sourceSha) && typeof b.policySha==='string' && sha.test(b.policySha) &&
    typeof b.threadId==='string' && /^offline-[a-f0-9]{40}$/.test(b.threadId) &&
    typeof b.profileSha256==='string' && hex.test(b.profileSha256) &&
    typeof b.profileBundleSha256==='string' && hex.test(b.profileBundleSha256) && text(b.workPackageId) &&
    text(b.actorId) && b.actorId.length<=128 && text(b.taskId) && b.taskId.length<=128 &&
    digest(b.expectedBundleDigest) && digest(b.expectedHandoffDigest) && digest(b.revisionDigest),
    'HOST_BINDING_MISSING','NOT_PROVEN');
  return Object.freeze(b);
}
const scopeAt=(b,now)=>Object.freeze({...Object.fromEntries(bindingFields.map(k=>[k,b[k]])),authenticated:true,now});
// Default uses the existing SPDX engine, not another parser. Injection is solely
// for trusted composition/testing; a syntax assessment is never a rights receipt.
const assessExistingExpression=async expression=>(await import('../../shared/license-engine.mjs')).assessExpression(expression);
// Reject synchronous accessors/proxies/thenables before awaiting. Trusted async
// resolvers themselves must deserialize external data without invoking accessors.
async function readHost(fn,...args) {
  const value=fn(...args);
  if(types.isPromise(value)) {
    need(Object.getPrototypeOf(value)===Promise.prototype && !Object.hasOwn(value,'then') &&
      !Object.hasOwn(value,'constructor'),'NON_PASSIVE_HOST_PROMISE');
    return copyPassive(await value);
  }
  return copyPassive(value);
}
export function createAuthenticatedKnowledgeReader({authorized,resolveBinding,readSnapshot,reviewLicense,
  assessExpression=assessExistingExpression}={}) {
  const configured=[authorized,resolveBinding,readSnapshot,reviewLicense,assessExpression].every(f=>typeof f==='function');
  return async function read(request) {
    try {
      const bound=copyPassive(request);
      keys(bound,['bundleRef','query','maxContextBytes']);
      const {bundleRef,query,maxContextBytes}=bound;
      need(ref(bundleRef)&&typeof query==='string'&&query.length<=300&&query.isWellFormed()&&
        Number.isInteger(maxContextBytes)&&maxContextBytes>=1024&&maxContextBytes<=8192,'INVALID_REQUEST');
      Object.freeze(bound);
      need(configured,'HOST_RESOLVERS_UNAVAILABLE','NOT_PROVEN');
      need(await readHost(authorized)===true,'HOST_AUTHORIZATION_DENIED','DENIED');
      const started=Date.now();
      const binding=validateBinding(await readHost(resolveBinding,bundleRef),bundleRef);
      const bindingDigest=hash(canonical(binding));
      const scope=scopeAt(binding,new Date(started).toISOString());
      const raw=await readHost(readSnapshot,binding,scope);
      need(raw!==null&&raw!==undefined,'HOST_SCOPE_MISSING','NOT_PROVEN');
      const snapshot=copyPassive(raw);
      need(canonical(snapshot.scope)===canonical(scope),'HOST_SCOPE_BINDING_MISMATCH','DENIED');
      const project=createKnowledgeProjector({readSnapshot:()=>snapshot});
      // Validate original contracts/digests before asking the license authority.
      // Neither this intermediate projection nor any source bytes leave the reader.
      const preliminary=project(null,bound);
      if(preliminary.status!=='REUSE_CANDIDATE') return preliminary;
      const b=parse(snapshot.bundle.bytes);
      const licenseRefs=b.manifest.licenseEvidenceRefs;
      const licenses=licenseRefs.map(r=>({ref:r,record:parse(snapshot.records[r].bytes)}));
      const textRefs=[...new Set(licenses.map(x=>x.record.license.sourceRef))];
      keys(snapshot.licenseTexts,textRefs);
      const notices=[];
      for(const {ref:r,record:lic} of licenses) {
        const expression=lic.license.spdxExpression;
        const assessment=await readHost(assessExpression,expression);
        need(assessment?.expression===expression && assessment.status==='REVIEW_REQUIRED',
          'SPDX_EXPRESSION_NOT_VALIDATED','NOT_PROVEN');
        const noticeRefs=lic.license.noticeRefs;
        need(lic.obligations.notice.length===0||noticeRefs.length>0,'NOTICE_EVIDENCE_MISSING','NOT_PROVEN');
        const sourceDigest=hash(snapshot.sources[lic.identity.subjectRef].bytes);
        const selector=Object.freeze({bindingDigest,licenseDigest:b.integrity.refDigests[r],sourceDigest,
          licenseTextDigest:lic.license.licenseTextDigest,purpose:binding.purpose,
          obligationsDigest:hash(canonical(lic.obligations)),noticeRefs:Object.freeze([...noticeRefs])});
        const rawReview=await readHost(reviewLicense,selector);
        need(rawReview!==null&&rawReview!==undefined,'LICENSE_REVIEW_UNAVAILABLE','NOT_PROVEN');
        const review=copyPassive(rawReview);
        const receiptKeys=['bindingDigest','licenseDigest','sourceDigest','licenseTextDigest','purpose','obligationsDigest'];
        keys(review,[...receiptKeys,'status','obligationsSatisfied','noticeTexts']);
        need(receiptKeys.every(k=>review[k]===selector[k]),'LICENSE_REVIEW_BINDING_MISMATCH','DENIED');
        need(review.status==='VERIFIED'&&review.obligationsSatisfied===true,'LICENSE_OBLIGATIONS_NOT_VERIFIED','NOT_PROVEN');
        keys(review.noticeTexts,noticeRefs);
        for(const noticeRef of noticeRefs) {
          const n=review.noticeTexts[noticeRef];
          keys(n,['kind','bytes','digest','tenant','repository','sourceSha','revoked','freshUntil','redacted']);
          need(n.kind==='NOTICE'&&n.tenant===binding.tenant&&n.repository===binding.repository,'NOTICE_SCOPE_DENIED','DENIED');
          need(n.revoked===false,'REVOKED_OR_UNKNOWN','DENIED');
          need(n.redacted===true,'REDACTION_NOT_PROVEN','NOT_PROVEN');
          need(n.sourceSha===binding.sourceSha&&date(n.freshUntil),'STALE_EVIDENCE','REVALIDATE');
          need(digest(n.digest)&&hash(bytes(n.bytes))===n.digest,'NOTICE_DIGEST_MISMATCH');
          notices.push(n.freshUntil);
        }
      }
      // An authoritative resolver must revalidate current authorization and the
      // complete revision here, not replay the previously read snapshot.
      need(await readHost(authorized)===true,'HOST_AUTHORIZATION_DENIED','DENIED');
      const current=validateBinding(await readHost(resolveBinding,bundleRef),bundleRef);
      need(canonical(current)===canonical(binding),'HOST_REVISION_CHANGED','REVALIDATE');
      const end=Date.now();
      need(end>=started,'HOST_CLOCK_ROLLBACK','REVALIDATE');
      need(notices.every(t=>Date.parse(t)>end),'STALE_EVIDENCE','REVALIDATE');
      need(canonical(copyPassive(request))===canonical(bound),'REQUEST_CHANGED_DURING_READ');
      snapshot.scope=scopeAt(current,new Date(end).toISOString());
      // Recheck freshness with actual host time and disclose only digests.
      return project(null,bound);
    } catch(e) { return e instanceof Rejection?result(e.status,e.message):result('NOT_PROVEN','HOST_OR_INPUT_ERROR'); }
  };
}

// Reference-only research receipt companion; no change to existing host projection.
export {createResearchReceiptProjector} from './research-receipt.mjs';
