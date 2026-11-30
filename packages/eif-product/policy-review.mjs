// Advisory source review only. Never an authorization or CI gate.
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
export const POLICY_REVIEW_SOURCES=Object.freeze({
 policy:'AGENTS.md',
 eif:'packages/eif-product/directives.mjs',
 ssr:'src/components/GrowthOwnerControlCenter.tsx',
 ownerApi:'server/growth-owner-engine-readback.mjs',
 quality:'scripts/github-analysis-policy.mjs',
 graph:'scripts/growth-agent/auto_loop.py'
});
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const catalog=Object.freeze([
 {id:'POLICY_PRECEDENCE',domain:'TRUST',priority:'P0',source:'policy',reference:'https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets',recommendation:'KEEP_EXISTING_AUTHORITY',options:['KEEP_EXISTING_AUTHORITY','INVESTIGATE'],text:'Root policy and active GitHub rules remain authoritative; advisory findings cannot grant permissions.'},
 {id:'SSR_INITIAL_TIME',domain:'PRODUCT',priority:'P1',source:'ssr',reference:'https://react.dev/reference/react-dom/client/hydrateRoot',recommendation:'CHECK_HYDRATION',options:['CHECK_HYDRATION','PLAN_DETERMINISTIC_INITIAL_STATE','DEFER'],text:'Time-dependent initial state is a potential SSR hydration mismatch if this component is server-rendered.'},
 {id:'OWNER_READBACK',domain:'TRUST',priority:'P0',source:'ownerApi',reference:'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',recommendation:'KEEP_SERVER_AUTHORIZATION',options:['KEEP_SERVER_AUTHORIZATION','INVESTIGATE'],text:'Owner-only server authorization and read-only method restrictions must remain in force.'},
 {id:'QUALITY_SCOPE',domain:'PLATFORM',priority:'P1',source:'quality',reference:'https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets',recommendation:'PLAN_PR_BOUND_EVIDENCE',options:['PLAN_PR_BOUND_EVIDENCE','DEFER'],text:'Main-only analysis evidence cannot establish the native PR-specific quality result.'},
 {id:'EIF_REFERENCE',domain:'TRUST',priority:'P1',source:'eif',reference:'https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners',recommendation:'REVALIDATE_LIVE_RULES',options:['REVALIDATE_LIVE_RULES','DEFER'],text:'EIF offline references must not override live policy or generate review authority.'},
 {id:'GRAPH_AUTHORITY',domain:'PLATFORM',priority:'P0',source:'graph',reference:'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html',recommendation:'KEEP_EXISTING_AUTHORITY',options:['KEEP_EXISTING_AUTHORITY','INVESTIGATE'],text:'Graph status and advisory review must not confer merge authorization.'}
]);
const states=['SOURCE_SIGNAL','POTENTIAL_CONFLICT','NOT_PROVEN'];
const checks={
 POLICY_PRECEDENCE:s=>s.includes('SOLO_MAINTAINER_FLOW@2')&&s.includes('tatsächlich aktive GitHub-Rulesets')?'SOURCE_SIGNAL':'NOT_PROVEN',
 SSR_INITIAL_TIME:s=>s.includes('useState(() => appendSnapshot([], initialRows(), new Date().toISOString()))')?'POTENTIAL_CONFLICT':'NOT_PROVEN',
 OWNER_READBACK:s=>s.includes('await authorized?.(req,res)===true')&&s.includes("req.method!=='GET'")?'SOURCE_SIGNAL':'NOT_PROVEN',
 QUALITY_SCOPE:s=>s.includes("ruleSuite.ref === 'refs/heads/main'")?'POTENTIAL_CONFLICT':'NOT_PROVEN',
 EIF_REFERENCE:s=>s.includes('BASELINE_REFERENCE_ONLY')&&s.includes('permissionExpansion:false')?'SOURCE_SIGNAL':'NOT_PROVEN',
 GRAPH_AUTHORITY:s=>s.includes('authority.read_only or not authority.allow_merge')&&s.includes('merge_evidence_verified')?'SOURCE_SIGNAL':'NOT_PROVEN'
};
export function buildPolicyReview(sources){
 const sourceDigests={};
 for(const key of Object.keys(POLICY_REVIEW_SOURCES)){
  const value=sources?.[key];if(!Buffer.isBuffer(value)||value.length<1||value.length>1000000)throw Error('INVALID_POLICY_SOURCE');
  sourceDigests[key]=sha(value);
 }
 return {schema:'CAPITAL_AI_POLICY_CONFLICT_ADVISOR@1',authority:'ADVISORY_ONLY',scope:'BUILD_SOURCE_ONLY',runtime:'NOT_PROVEN',sourceDigests,
  findings:catalog.map(({id,source})=>({id,status:checks[id](sources[source].toString('utf8'))})),
  sourceDigest:sha(JSON.stringify(sourceDigests)),permissionExpansion:false,executionAllowed:false};
}
export function validatePolicyReview(v){
 if(v?.schema!=='CAPITAL_AI_POLICY_CONFLICT_ADVISOR@1'||v.authority!=='ADVISORY_ONLY'||v.scope!=='BUILD_SOURCE_ONLY'||v.runtime!=='NOT_PROVEN'||v.permissionExpansion!==false||v.executionAllowed!==false||
  !v.sourceDigests||Object.keys(v.sourceDigests).length!==Object.keys(POLICY_REVIEW_SOURCES).length||
  !Array.isArray(v.findings)||v.findings.length!==catalog.length)throw Error('INVALID_POLICY_REVIEW');
 const sourceDigests=Object.fromEntries(Object.keys(POLICY_REVIEW_SOURCES).map(key=>[key,v.sourceDigests[key]]));
 if(!Object.values(sourceDigests).every(digest)||sha(JSON.stringify(sourceDigests))!==v.sourceDigest||
 !v.findings.every((f,i)=>f?.id===catalog[i].id&&states.includes(f.status)))throw Error('INVALID_POLICY_REVIEW');
 return {schema:v.schema,authority:v.authority,scope:v.scope,runtime:v.runtime,sourceDigests,findings:v.findings.map(({id,status})=>({id,status})),sourceDigest:v.sourceDigest,permissionExpansion:false,executionAllowed:false};
}
// Presentation metadata is controlled by code, not by imported source text.
export function projectPolicyReview(v){const clean=validatePolicyReview(v);return {...clean,findings:catalog.map((f,i)=>({...f,status:clean.findings[i].status,path:POLICY_REVIEW_SOURCES[f.source],digest:clean.sourceDigests[f.source]}))};}
