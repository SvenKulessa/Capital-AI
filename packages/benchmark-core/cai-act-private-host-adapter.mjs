// Private server composition only. Never register on the public MCP surface.
// The host must supply independently authenticated, operation-scoped provider
// capabilities. This module cannot establish provider authority or atomicity.
import {createHash} from 'node:crypto';
import {resolveHostRoleBinding} from '../../shared/cai-act-role-binding.mjs';

const names = Object.freeze(['cai_act_host_capabilities','cai_act_authority_read',
  'cai_act_registry_read','cai_act_registry_cas','cai_act_execution_receipt']);
const repository='SvenKulessa/Capital-AI', contextId='CAI-ORCH-20261213-7F42A1';
const hex=(v,n=64)=>typeof v==='string' && v.length===n && /^[a-f0-9]+$/.test(v) && !/^0+$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const exact=(v,k)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&
  Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const hash=v=>createHash('sha256').update(v).digest('hex');
const denied=()=>Object.freeze({status:'DENIED'});
const hold=()=>Object.freeze({status:'HOLD'});
const ensure=v=>{if(!v)throw new Error('PRIVATE_HOST_DENIED');};
const fields=['tool','tenantSha256','sourceSha','role','generation','requestId','expiresAtMs'];
const registryFields=['expectedVersion','expectedDigest'];
function snapshot(v,scope) {
  ensure(exact(v,['tenantSha256','role','generation','version','digest']) &&
    v.tenantSha256===scope.tenantSha256 && v.role===scope.role &&
    v.generation===scope.generation && positive(v.version)&&hex(v.digest));
  return Object.freeze({...v});
}
export function createPrivateHostAdapter({enabled=false,sourceSha,tenantSha256,host}={}) {
  // No host or flag means no private tools. Host is trusted composition, not
  // request metadata; never build it from OAuth claims, MCP params or a model.
  const available=enabled===true&&hex(sourceSha,40)&&hex(tenantSha256)&&
    ['readTrustedState','proveRole','authorize','claimRequest'].every(k=>typeof host?.[k]==='function');
  const capabilities=Object.freeze(available?[...names]:[]);
  if(!available)return Object.freeze({capabilities,invoke:async()=>denied()});
  const readTrustedState=host.readTrustedState.bind(host), proveRole=host.proveRole.bind(host),
    authorize=host.authorize.bind(host), claimRequest=host.claimRequest.bind(host);
  async function invoke(tool,requestBytes) {
    let dispatched=false;
    try {
      ensure(names.includes(tool)&&requestBytes instanceof Uint8Array&&
        requestBytes.byteLength>0&&requestBytes.byteLength<=8192);
      const bytes=Buffer.from(requestBytes);
      const r=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      const cas=tool==='cai_act_registry_cas', read=tool==='cai_act_registry_read';
      ensure(Buffer.from(JSON.stringify(r)).equals(bytes)&&exact(r,[...fields,
        ...(cas||read?registryFields:[]),...(cas?['candidateDigest']:[])])&&
        r.tool===tool&&r.tenantSha256===tenantSha256&&r.sourceSha===sourceSha&&
        ['A','B'].includes(r.role)&&positive(r.generation)&&hex(r.requestId)&&
        positive(r.expiresAtMs)&&r.expiresAtMs>Date.now()&&r.expiresAtMs<=Date.now()+30000);
      if(cas||read)ensure(positive(r.expectedVersion)&&r.expectedVersion<Number.MAX_SAFE_INTEGER&&hex(r.expectedDigest));
      if(cas)ensure(hex(r.candidateDigest)&&r.candidateDigest!==r.expectedDigest);
      const requestSha256=hash(bytes);
      const scope=Object.freeze({repository,contextId,...r,requestSha256});
      const fresh=()=>ensure(Date.now()<r.expiresAtMs);
      async function authenticate(){
        fresh();
        const proof=await resolveHostRoleBinding({sourceSha,tenantSha256,requestSha256,readTrustedState,proveRole});
        fresh();
        ensure(proof.status==='HOST_ROLE_PROOF_VERIFIED'&&proof.role===r.role&&
          proof.generation===r.generation&&proof.sourceSha===sourceSha);
      }
      async function operation(operation){
        fresh();
        // Provider must validate this complete scope independently and return
        // a single operation capability; booleans/role proofs are not grants.
        const cap=await authorize(Object.freeze({...scope,operation}));
        fresh();
        ensure(typeof cap==='function');
        return cap;
      }
      await authenticate();
      const grant=await operation(tool);
      // Atomic persistent host claim, scoped to tenant/role/request ID.
      // Host must enforce replay protection across adapter instances.
      ensure(await claimRequest(scope)==='CLAIMED');
      fresh();
      if(cas){
        const reader=await operation('REGISTRY_READ_BEFORE');
        const base=snapshot(await reader(),scope);
        ensure(base.version===r.expectedVersion&&base.digest===r.expectedDigest);
        const readback=await operation('REGISTRY_READBACK');
        await authenticate();
        // Writer performs atomic version+digest CAS under the exact scope.
        // Candidate bytes are held by the trusted provider, not this tool.
        fresh(); dispatched=true;
        const outcome=await grant();
        if(!exact(outcome,['status'])||outcome.status!=='COMMITTED')return hold();
        const current=snapshot(await readback(),scope);
        if(current.version!==r.expectedVersion+1||current.digest!==r.candidateDigest)return hold();
        fresh();
        return Object.freeze({status:'VERIFIED',requestSha256,version:current.version,digest:current.digest});
      }
      const result=await grant();
      fresh();
      if(read){
        const current=snapshot(result,scope);
        ensure(current.version===r.expectedVersion&&current.digest===r.expectedDigest);
        return Object.freeze({status:'VERIFIED',requestSha256,version:current.version,digest:current.digest});
      }
      // Never forward arbitrary provider output or private addresses.
      ensure(exact(result,['status'])&&result.status==='VERIFIED');
      return Object.freeze({status:'VERIFIED',requestSha256});
    }catch{return dispatched?hold():denied();}
  }
  return Object.freeze({capabilities,invoke});
}
