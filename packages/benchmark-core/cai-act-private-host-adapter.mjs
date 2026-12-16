// Private server composition only; never register on public MCP.
// Provider callbacks must independently enforce authorization, deadline and
// atomic replay/CAS at the operation boundary. No local grant or persistence.
import {createHash} from 'node:crypto';
import {resolveHostRoleBinding} from '../../shared/cai-act-role-binding.mjs';
import {registryDigest} from './orchester-role-recovery.mjs';
import {commitRoleRecovery} from './orchester-role-recovery-storage.mjs';
import {projectQueue} from '../../scripts/pr-queue.mjs';
import {receiptTools,executeReceiptTool} from './cai-act-receipt-intelligence.mjs';

const names=Object.freeze(['cai_act_host_capabilities','cai_act_authority_read',
  'cai_act_registry_read','cai_act_registry_cas','cai_act_execution_receipt']);
const repository='SvenKulessa/Capital-AI',contextId='CAI-ORCH-20261213-7F42A1';
const mergeEvidenceTool='cai_act_merge_evidence_read';
const mergeFields=['repositoryId','project','pr','headSha','mainSha','policySha256'];
const hex=(v,n=64)=>typeof v==='string'&&v.length===n&&/^[a-f0-9]+$/.test(v)&&!/^0+$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hash=v=>createHash('sha256').update(v).digest('hex');
const denied=()=>Object.freeze({status:'DENIED'});
const hold=()=>Object.freeze({status:'HOLD'});
const ensure=v=>{if(!v)throw new Error('PRIVATE_HOST_DENIED');};
const fields=['tool','tenantSha256','sourceSha','role','generation','requestId','expiresAtMs'];
const registryFields=['storageId','expectedVersion','expectedDigest'];
const validId=v=>typeof v==='string'&&v.length>0&&v.length<=512;
const pinDigest=p=>hash(JSON.stringify([p.connectionSha256,p.conversationSha256,
  p.targetSha256,p.publicKeySpki,p.generation]));
function snapshot(v,scope,version,digest){
  ensure(exact(v,['storageId','version','bytes'])&&v.storageId===scope.storageId&&
    v.version===version&&v.bytes instanceof Uint8Array);
  const bytes=Buffer.from(v.bytes);
  ensure(registryDigest(bytes)===digest);
  return {storageId:v.storageId,version,bytes};
}
export function createPrivateHostAdapter({enabled=false,mergeEvidenceEnabled=false,receiptIntelligenceEnabled=false,sourceSha,tenantSha256,storageId,host}={}){
  const available=enabled===true&&hex(sourceSha,40)&&hex(tenantSha256)&&validId(storageId)&&
    ['readTrustedState','proveRole','authorize','claimRequest'].every(k=>typeof host?.[k]==='function');
  const capabilities=Object.freeze(available?[...names,...(mergeEvidenceEnabled===true?[mergeEvidenceTool]:[]),...(receiptIntelligenceEnabled===true?receiptTools:[])]:[]);
  if(!available)return Object.freeze({capabilities,invoke:async()=>denied()});
  const readTrustedState=host.readTrustedState.bind(host),proveRole=host.proveRole.bind(host),
    authorize=host.authorize.bind(host),claimRequest=host.claimRequest.bind(host);
  async function invoke(tool,requestBytes){
    let dispatched=false,deadline,operatorPinSha256,operatorTargetSha256;
    try{
      ensure(capabilities.includes(tool)&&requestBytes instanceof Uint8Array&&
        requestBytes.byteLength>0&&requestBytes.byteLength<=8192);
      const bytes=Buffer.from(requestBytes);
      const r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      const cas=tool==='cai_act_registry_cas',read=tool==='cai_act_registry_read',mergeRead=tool===mergeEvidenceTool;
      const analytics=receiptTools.includes(tool),ingest=tool===receiptTools[0];
      ensure(Buffer.from(JSON.stringify(r)).equals(bytes)&&exact(r,[...fields,
        ...(cas||read?registryFields:[]),...(cas?['candidateDigest']:[]),...(mergeRead?mergeFields:[]),...(analytics?['runId']:[]),...(ingest?['receipt']:[])])&&
        r.tool===tool&&r.tenantSha256===tenantSha256&&r.sourceSha===sourceSha&&
        (mergeRead?r.role==='D':analytics?(ingest?['A','B','C','D']:['A','B','C','D','E']).includes(r.role):['A','B'].includes(r.role))&&positive(r.generation)&&hex(r.requestId)&&
        positive(r.expiresAtMs)&&r.expiresAtMs>Date.now()&&r.expiresAtMs<=Date.now()+30000);
      if(cas||read)ensure(r.storageId===storageId&&positive(r.expectedVersion)&&
        r.expectedVersion<Number.MAX_SAFE_INTEGER&&hex(r.expectedDigest));
      if(cas)ensure(hex(r.candidateDigest)&&r.candidateDigest!==r.expectedDigest);
      if(mergeRead)ensure(r.repositoryId===1293009324&&r.project==='ORCHESTER'&&positive(r.pr)&&
        hex(r.headSha,40)&&hex(r.mainSha,40)&&hex(r.policySha256));
      if(analytics)ensure(hex(r.runId,32));
      deadline=r.expiresAtMs;
      const requestSha256=hash(bytes);
      const scope=Object.freeze({repository,contextId,...r,storageId,requestSha256});
      const fresh=()=>ensure(Date.now()<deadline);
      const boundScope=operation=>Object.freeze({...scope,operation,operatorPinSha256,deadlineMs:deadline});
      async function authenticate(){
        fresh();
        let observedPin,observedTarget;
        const proof=await resolveHostRoleBinding({sourceSha,tenantSha256,requestSha256,
          readTrustedState:async()=>{
            fresh();
            const state=structuredClone(await readTrustedState());
            const pin=state.manifest.roles[r.role];
            const digest=pinDigest(pin);
            ensure(!observedPin||observedPin===digest);
            ensure(!operatorPinSha256||operatorPinSha256===digest);
            observedPin=digest;observedTarget=pin.targetSha256;
            deadline=Math.min(deadline,state.oauth.expiresAtMs,state.manifest.expiresAtMs);
            fresh();return state;
          },
          proveRole:async challenge=>{
            deadline=Math.min(deadline,challenge.expiresAtMs);
            fresh();const proof=await proveRole(challenge);fresh();return proof;
          }});
        fresh();
        ensure(proof.status==='HOST_ROLE_PROOF_VERIFIED'&&proof.role===r.role&&
          proof.generation===r.generation&&proof.sourceSha===sourceSha&&hex(observedPin));
        operatorPinSha256=observedPin;operatorTargetSha256=observedTarget;
      }
      async function operation(name,input){
        fresh();
        const s=boundScope(name);
        const cap=await authorize(s);
        fresh();ensure(typeof cap==='function');
        // A trusted provider MUST enforce this same scope and deadline at
        // actual dispatch; the adapter cannot prove provider-side atomicity.
        const result=await cap(s,input);
        fresh();return result;
      }
      function checkOperatorRegistry(base){
        const registry=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(base.bytes));
        const entry=registry.targets?.[r.role];
        ensure(registry.context_id===contextId&&registry.transport==='OFF'&&
          entry&&(entry.generation??1)===r.generation&&entry.lifecycle_state!=='RETIRED'&&
          typeof entry.selected_private_url==='string'&&hash(entry.selected_private_url)===operatorTargetSha256);
      }
      await authenticate();
      // The host claim must be atomic and persistent across instances.
      ensure(await claimRequest(boundScope('CLAIM'))==='CLAIMED');fresh();
      if(analytics){
        await authenticate();
        return await executeReceiptTool(tool,scope,operation,()=>{dispatched=true;});
      }
      if(mergeRead){
        // The independently authorized provider must read actual current GitHub
        // and root policy evidence; echoing request fields is NOT provider proof.
        // This read-only lane never returns a grant, dispatches a merge or clears HOLDs.
        await authenticate();
        const evidence=structuredClone(await operation(tool));
        ensure(exact(evidence,[...mergeFields,'requestSha256','operatorPinSha256','snapshot'])&&
          mergeFields.every(k=>evidence[k]===r[k])&&evidence.requestSha256===requestSha256&&
          evidence.operatorPinSha256===operatorPinSha256&&evidence.snapshot?.mainSha===r.mainSha&&
          evidence.snapshot?.endMainSha===r.mainSha);
        const report=projectQueue(evidence.snapshot).controlledAutoMerge;
        ensure(report?.schema==='CAPITAL_AI_CONTROLLED_AUTO_MERGE@1'&&report.mergeAuthority===false&&
          report.next?.number===r.pr&&report.next.head===r.headSha&&report.next.main===r.mainSha&&
          report.next.expectedHeadSha===r.headSha&&report.next.mergeMethod==='squash'&&
          report.next.mergeAuthority===false);
        await authenticate();fresh();
        return Object.freeze({status:'QUEUE_EVIDENCE_MATCH',requestSha256,pr:r.pr,
          headSha:r.headSha,mainSha:r.mainSha,policySha256:r.policySha256,
          authorityGranted:false,mergeAuthority:false,targetChatBinding:'NOT_PROVEN',
          providerAuthorization:'NOT_PROVEN'});
      }
      if(cas){
        // Prepared bytes/receipt come exclusively from the independently
        // authorized host. The canonical coordinator re-derives the exact
        // transform; a digest-only or arbitrary candidate cannot be written.
        const prepared=await operation('REGISTRY_PREPARED');
        ensure(exact(prepared,['candidateBytes','receipt'])&&
          prepared.candidateBytes instanceof Uint8Array);
        const candidateBytes=Buffer.from(prepared.candidateBytes);
        const receipt=structuredClone(prepared.receipt);
        ensure(registryDigest(candidateBytes)===r.candidateDigest&&
          receipt?.schema==='ORCHESTER_ROLE_RECOVERY_RECEIPT@1'&&
          receipt.context_id===contextId&&receipt.repository===repository&&
          receipt.base_registry_sha256===r.expectedDigest&&receipt.candidate_registry_sha256===r.candidateDigest&&
          ['A','B'].includes(receipt.role));
        const adapter={
          async readCurrent(id){
            ensure(id===storageId);
            const current=await operation(dispatched?'REGISTRY_READBACK':'REGISTRY_READ_BEFORE');
            const result=snapshot(current,scope,dispatched?r.expectedVersion+1:r.expectedVersion,
              dispatched?r.candidateDigest:r.expectedDigest);
            if(!dispatched)checkOperatorRegistry(result);
            return result;
          },
          async compareAndSwap(input){
            ensure(!dispatched&&input.storageId===storageId&&input.expectedVersion===r.expectedVersion&&
              input.expectedSha256===r.expectedDigest&&registryDigest(input.bytes)===r.candidateDigest);
            await authenticate();
            const s=boundScope(tool);
            const writer=await authorize(s);
            fresh();ensure(typeof writer==='function');
            dispatched=true;
            const result=await writer(s,{...input,bytes:Buffer.from(input.bytes)});
            fresh();return result;
          }
        };
        const result=await commitRoleRecovery({adapter,storageId,expectedVersion:r.expectedVersion,
          candidateBytes,receipt});
        fresh();ensure(result.status==='PROVIDER_READBACK_MATCH');
        return Object.freeze({status:'VERIFIED',requestSha256,version:result.storage_version,
          digest:result.registry_sha256,providerAtomicity:'NOT_PROVEN'});
      }
      await authenticate();
      const result=await operation(tool);
      if(read){
        const current=snapshot(result,scope,r.expectedVersion,r.expectedDigest);
        checkOperatorRegistry(current);fresh();
        return Object.freeze({status:'VERIFIED',requestSha256,version:current.version,digest:r.expectedDigest});
      }
      ensure(exact(result,['status'])&&result.status==='VERIFIED');fresh();
      return Object.freeze({status:'VERIFIED',requestSha256});
    }catch{return dispatched?hold():denied();}
  }
  return Object.freeze({capabilities,invoke});
}
