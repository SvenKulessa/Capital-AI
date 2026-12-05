import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {validatePolicyReview,projectPolicyReview} from '../packages/eif-product/policy-review.mjs';
const PATH='/api/profile/growth-intelligence/engine-readback';
const artifact=new URL('../evidence/growth-owner-engine-snapshot.json',import.meta.url);
const sha=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const count=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
const marketplaceHosts={"stripeDirect":["dashboard.stripe.com","docs.stripe.com","stripe.com"],"gumroad":["gumroad.com"],"githubMarketplace":["github.com","docs.github.com"],"microsoftMarketplace":["partner.microsoft.com","learn.microsoft.com"],"awsMarketplace":["aws.amazon.com","docs.aws.amazon.com"],"googleCloudMarketplace":["console.cloud.google.com","docs.cloud.google.com"],"notionMarketplace":["www.notion.com"],"lemonSqueezy":["www.lemonsqueezy.com","docs.lemonsqueezy.com"],"paddle":["www.paddle.com","developer.paddle.com"],"atlassianMarketplace":["marketplace.atlassian.com","developer.atlassian.com"],"googlePlay":["play.google.com","developers.google.com","support.google.com"],"chromeWebStore":["chrome.google.com","developer.chrome.com"],"googleWorkspaceMarketplace":["workspace.google.com","developers.google.com"],"acode":["acode.app","docs.acode.app"],"website":["capital-ai.online","developers.google.com"],"acti":["openacti.com"],"chatgptApps":["developers.openai.com"],"gptStore":["chatgpt.com","help.openai.com"],"notionConnections":["www.notion.com"],"githubReleases":["github.com","docs.github.com"],"mcpRegistry":["registry.modelcontextprotocol.io","github.com"],"npmRegistry":["www.npmjs.com","docs.npmjs.com"],"pypi":["pypi.org","packaging.python.org"],"ghcr":["ghcr.io","docs.github.com"],"vscodeMarketplace":["marketplace.visualstudio.com","code.visualstudio.com"],"rapidApi":["rapidapi.com","docs.rapidapi.com"],"saasHub":["www.saashub.com"],"g2":["www.g2.com","documentation.g2.com"],"capterra":["www.capterra.com","documentation.g2.com"]};
const automationTypes=new Set(['HUMAN_ONLY_SUBMISSION_REQUIRED','API_SUBMISSION_DOCUMENTED','PORTAL_REVIEW','MCP_DRAFT_AND_PUBLISH_DOCUMENTED','PORTAL_CREATE_API_READ','API_CATALOG_DOCUMENTED','API_LISTING_DOCUMENTED','API_EXISTING_APP_EDITS','API_EXISTING_ITEM_RELEASES','NOT_PROVEN','PACKAGE_PUBLISH_DOCUMENTED','RELEASE_API_DOCUMENTED','CI_PUBLISH_DOCUMENTED']);
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===keys.split(',').sort().join(',');
const distributionModes=new Set(["DIRECT_MARKETPLACE","OWN_CHECKOUT","PACKAGE_DISTRIBUTION","DISCOVERY_ONLY","NO_DIGITAL_COMMERCE","RESTRICTED_OR_UNVERIFIED","UNKNOWN"]);
const distributionKinds=new Set(["WORKFLOW","MCP","PLUGIN","API","CLI","BLUEPRINT","SDK","CONTAINER","MICROSERVICE","SAAS","LEARNING","ANDROID_APP"]);
const day=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
function validDistribution(r){return distributionModes.has(r.distributionMode)&&Array.isArray(r.productTypes)&&r.productTypes.length<=8&&new Set(r.productTypes).size===r.productTypes.length&&r.productTypes.every(k=>distributionKinds.has(k))&&typeof r.policyNote==='string'&&r.policyNote.length>0&&r.policyNote.length<=300&&(r.distributionMode==='UNKNOWN'?r.reviewedOn===null&&r.nextReviewOn===null&&r.productTypes.length===0:day(r.reviewedOn)&&day(r.nextReviewOn)&&r.nextReviewOn>=r.reviewedOn&&r.productTypes.length>0);}
function marketplaceUrl(value,id){try{const u=new URL(value);return typeof value==='string'&&value.length<=300&&u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&marketplaceHosts[id]?.includes(u.hostname);}catch{return false;}}
// The only historical @2 shape predates #988's three directory rows.
const historicalDirectoryIds=new Set(['saasHub','g2','capterra']);
function validateCatalog(v,historical){
 const expectedIds=Object.keys(marketplaceHosts);
 const allowedCount=Array.isArray(v?.rows)&&(v.rows.length===expectedIds.length||
   (historical&&v.rows.length===expectedIds.length-historicalDirectoryIds.size&&v.rows.every(r=>!historicalDirectoryIds.has(r?.id))));
 if(!exact(v,'schema,state,sourceSha256,catalogSha256,rows,accountAdmission,costAdmission,rightsAdmission,ownerApproval,publicationAllowed,providerCalls,spendCents')||v.schema!=='CAPITAL_AI_MARKETPLACE_CATALOG@2'||v.state!=='DRAFT_ONLY'||!sha(v.sourceSha256)||!sha(v.catalogSha256)||v.accountAdmission!=='NOT_PROVEN'||v.costAdmission!=='NOT_PROVEN'||v.rightsAdmission!=='NOT_PROVEN'||v.ownerApproval!=='NOT_GRANTED'||v.publicationAllowed!==false||v.providerCalls!==0||v.spendCents!==0||!allowedCount||new Set(v.rows.map(r=>r?.id)).size!==v.rows.length)throw Error('INVALID_MARKETPLACE_CATALOG');
 for(const r of v.rows){if(!exact(r,'id,url,source,automation,feeNote,feeSource,products,distributionMode,productTypes,reviewedOn,nextReviewOn,policyNote')||!Object.hasOwn(marketplaceHosts,r.id)||!marketplaceUrl(r.url,r.id)||!marketplaceUrl(r.source,r.id)||!validDistribution(r)||!automationTypes.has(r.automation)||(r.id==='saasHub'&&r.automation!=='HUMAN_ONLY_SUBMISSION_REQUIRED')||typeof r.feeNote!=='string'||r.feeNote.length>250||(r.feeSource!==null&&!marketplaceUrl(r.feeSource,r.id))||!Array.isArray(r.products)||r.products.length>133||new Set(r.products).size!==r.products.length||r.products.some(p=>typeof p!=='string'||!(/^[a-z0-9-]{1,80}$/).test(p)))throw Error('INVALID_MARKETPLACE_ROW');}
 if(createHash('sha256').update(JSON.stringify({sourceSha256:v.sourceSha256,rows:v.rows})).digest('hex')!==v.catalogSha256)throw Error('INVALID_MARKETPLACE_DIGEST');
 return v;
}
export function validateMarketplaceCatalog(v){return validateCatalog(v,false);}
export function validateHistoricalMarketplaceCatalog(v){return validateCatalog(v,true);}
export function validateEngineSnapshot(v){
  if(v?.schema!=='CAPITAL_AI_OWNER_ENGINE_SNAPSHOT@1'||v.scope!=='BUILD_ARTIFACT_ONLY'||v.private!==true||v.readOnly!==true||v.publicPublishAllowed!==false)
    throw Error('INVALID_ENGINE_SNAPSHOT');
  const m=v.market,c=v.content,g=v.langgraph;
  if(m?.state!=='SOURCE_SNAPSHOT_ONLY'||typeof m.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(m.date)||!count(m.homepage,3)||!count(m.overview,3)||!count(m.archive,10000)||!sha(m.editionSha256)||!sha(m.indexSha256)||
    c?.state!=='DRAFT_ONLY'||!count(c.drafts,100)||!sha(c.sourceSha256)||!sha(c.bundleSha256)||
    g?.state!=='SOURCE_ONLY_RUNTIME_NOT_PROVEN'||!sha(g.sourceSha256))throw Error('INVALID_ENGINE_SNAPSHOT');
  const p=v.productChannels;
  if(p!==undefined&&(p?.state!=='DRAFT_ONLY'||!count(p.products,133)||!count(p.mapped,133)||!count(p.researchQueue,133)||p.mapped+p.researchQueue!==p.products||!sha(p.sourceSha256)||p.liveMetrics!==null))throw Error('INVALID_PRODUCT_CHANNEL_SNAPSHOT');
  const marketplace=v.marketplace===undefined?undefined:validateMarketplaceCatalog(v.marketplace);
  if(marketplace&&(!p||marketplace.sourceSha256!==p.sourceSha256))throw Error('MARKETPLACE_SOURCE_MISMATCH');
  const visual=v.visualIntelligence;
  if(visual!==undefined&&(visual?.state!=='DRAFT_ONLY'||visual.actualMediaAssets!==0||visual.publicPublishAllowed!==false||visual.toolRadar!=='SCHEDULED_SOURCE_ONLY'||!Array.isArray(visual.sceneIds)||visual.sceneIds.length>100||new Set(visual.sceneIds).size!==visual.sceneIds.length||visual.sceneIds.some(id=>typeof id!=='string'||!/^CAP-GROW-[0-9]{3}$/.test(id))))throw Error('INVALID_VISUAL_SNAPSHOT');
  const policyReview=v.policyReview===undefined?undefined:validatePolicyReview(v.policyReview);
  return {schema:v.schema,scope:v.scope,private:true,readOnly:true,publicPublishAllowed:false,
    ...(policyReview===undefined?{}:{policyReview}),
    ...(marketplace===undefined?{}:{marketplace}),
    ...(visual===undefined?{}:{visualIntelligence:{state:'DRAFT_ONLY',sceneIds:visual.sceneIds,actualMediaAssets:0,publicPublishAllowed:false,toolRadar:'SCHEDULED_SOURCE_ONLY'}}),
    ...(p===undefined?{}:{productChannels:{state:p.state,products:p.products,mapped:p.mapped,researchQueue:p.researchQueue,sourceSha256:p.sourceSha256,liveMetrics:null}}),
    market:{state:m.state,date:m.date,homepage:m.homepage,overview:m.overview,archive:m.archive,editionSha256:m.editionSha256,indexSha256:m.indexSha256},
    content:{state:c.state,drafts:c.drafts,sourceSha256:c.sourceSha256,bundleSha256:c.bundleSha256},
    langgraph:{state:g.state,sourceSha256:g.sourceSha256}};
}
// Separate documentation-only POST, no execution or credential provisioning.
const DECISION_PATH=PATH.replace(/engine-readback$/,'policy-decision');
const receiptUuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(v);
const receiptSha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const receiptExact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const canonical=v=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
export async function issuePolicyDecision({draft,report,binding,record,now}){
 if(!receiptExact(draft,['requestId','sourceDigest','decisions'])||!receiptUuid(draft.requestId)||!sha(draft.sourceDigest)||draft.sourceDigest!==report.sourceDigest||
 !binding||binding.repository!=='SvenKulessa/Capital-AI'||typeof binding.taskId!=='string'||!/^[a-zA-Z0-9._:-]{1,96}$/.test(binding.taskId)||!Number.isSafeInteger(binding.pr)||binding.pr<1||!receiptSha(binding.head)||!receiptSha(binding.main)||binding.sourceDigest!==report.sourceDigest||
 !Number.isSafeInteger(now)||!Array.isArray(draft.decisions)||draft.decisions.length<1||draft.decisions.length>report.findings.length||typeof record!=='function')throw Error('INVALID_DECISION');
 const seen=new Set(),decisions=draft.decisions.map(row=>{
  if(!receiptExact(row,['id','option'])||typeof row.id!=='string'||typeof row.option!=='string'||seen.has(row.id)||!report.findings.some(f=>f.id===row.id&&f.options.includes(row.option)))throw Error('INVALID_OPTION');
  seen.add(row.id);return {id:row.id,option:row.option};
 });
 const receipt={schema:'CAPITAL_AI_OWNER_DECISION_RECEIPT@1',requestId:draft.requestId,repository:binding.repository,taskId:binding.taskId,pr:binding.pr,head:binding.head,main:binding.main,sourceDigest:report.sourceDigest,issuedAt:now,expiresAt:now+300,decisions,authority:'DOCUMENTATION_ONLY',executionAllowed:false};
 const context={owner_authenticated:true,repository:binding.repository,taskId:binding.taskId,pr:binding.pr,head:binding.head,main:binding.main,sourceDigest:report.sourceDigest,allowed_options:Object.fromEntries(report.findings.map(f=>[f.id,f.options]))};
 const result=await record(receipt,context);
 if(!result||!['RECORDED_DOCUMENTATION','DUPLICATE_DOCUMENTATION'].includes(result.status)||result.executionAllowed!==false)throw Error('RECEIPT_NOT_PROVEN');
 const durable=result.receipt??receipt;
 const intent=v=>{const {issuedAt,expiresAt,...rest}=v;return canonical(rest);};
 if(!receiptExact(durable,Object.keys(receipt))||intent(durable)!==intent(receipt)||
 !Number.isSafeInteger(durable.issuedAt)||!Number.isSafeInteger(durable.expiresAt)||durable.issuedAt>now||
 durable.expiresAt-durable.issuedAt!==300||
 (result.status==='RECORDED_DOCUMENTATION'&&canonical(durable)!==canonical(receipt))||
 (result.status==='DUPLICATE_DOCUMENTATION'&&!result.receipt)||
 result.digest!==createHash('sha256').update(canonical(durable)).digest('hex'))throw Error('RECEIPT_NOT_PROVEN');
 return {schema:receipt.schema,requestId:receipt.requestId,status:result.status,digest:result.digest,sourceDigest:receipt.sourceDigest,head:receipt.head,main:receipt.main,authority:'DOCUMENTATION_ONLY',executionAllowed:false};
}
// Explicit host composition candidate; no automatic registration or transport.
export function createPolicyHostCandidate({binding,readLive,persist}={}){
 if(!binding||binding.repository!=='SvenKulessa/Capital-AI'||!Number.isSafeInteger(binding.pr)||binding.pr<1||
 !receiptSha(binding.head)||!receiptSha(binding.main)||!sha(binding.sourceDigest)||!sha(binding.rulesDigest)||typeof binding.taskId!=='string'||
 !/^[a-zA-Z0-9._:-]{1,96}$/.test(binding.taskId)||typeof readLive!=='function'||typeof persist!=='function')throw Error('INVALID_HOST_CONFIG');
 const fixed=Object.freeze({repository:binding.repository,pr:binding.pr,head:binding.head,main:binding.main,sourceDigest:binding.sourceDigest,taskId:binding.taskId});
 const rulesDigest=binding.rulesDigest;
 async function verify(){
  const v=await readLive({pr:fixed.pr,head:fixed.head,main:fixed.main});
  if(v?.status!=='SOURCE_CORRELATED'||v.authority!=='ADVISORY_ONLY'||v.executionAllowed!==false||v.repository!==fixed.repository||v.pr!==fixed.pr||v.head!==fixed.head||v.main!==fixed.main||v.rulesDigest!==rulesDigest)throw Error('LIVE_BINDING_NOT_PROVEN');
 }
 return {
  async resolvePolicyBinding({sourceDigest}){if(sourceDigest!==fixed.sourceDigest)throw Error('SOURCE_DRIFT');await verify();return {...fixed};},
  async recordPolicyReceipt(receipt,context){
   if(context?.owner_authenticated!==true||Object.keys(fixed).some(k=>receipt?.[k]!==fixed[k]||context?.[k]!==fixed[k])||receipt.authority!=='DOCUMENTATION_ONLY'||receipt.executionAllowed!==false)throw Error('HOST_SCOPE_MISMATCH');
   await verify();
   return persist(receipt,context);
  }
 };
}
export function createGrowthEngineReadback({authorized,load=()=>readFile(artifact),sameOrigin,resolvePolicyBinding,recordPolicyReceipt,clock=Date.now}={}){
  return {async handle(req,res,url,json){
    if(url.pathname!==PATH&&url.pathname!==DECISION_PATH)return false;
    res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Vary','Cookie');
    let allowed=false;try{allowed=await authorized?.(req,res)===true;}catch{}
    if(!allowed){json(res,404,{error:'not_found'});return true;}
    if(url.pathname===DECISION_PATH){
      res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
      if(req.method!=='POST'){res.setHeader('Allow','POST');json(res,405,{error:'method_not_allowed'});return true;}
      if(url.search||sameOrigin?.(req)!==true){json(res,403,{error:'forbidden_origin_or_query'});return true;}
      if(req.headers?.['content-type']!=='application/json'){json(res,415,{error:'unsupported_media_type'});return true;}
      if(typeof resolvePolicyBinding!=='function'||typeof recordPolicyReceipt!=='function'){json(res,503,{status:'NOT_PROVEN',reason:'OWNER_TRANSPORT_NOT_CONFIGURED'});return true;}
      try{
        const chunks=[];let size=0;
        for await(const chunk of req){const bytes=Buffer.from(chunk);size+=bytes.length;if(size>8192)throw Error('BODY_TOO_LARGE');chunks.push(bytes);}
        const draft=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const raw=await load();if(!Buffer.isBuffer(raw)||raw.length>32768)throw Error('INVALID_ARTIFACT');
        const report=projectPolicyReview(validateEngineSnapshot(JSON.parse(raw)).policyReview);
        const binding=await resolvePolicyBinding({sourceDigest:report.sourceDigest});
        const result=await issuePolicyDecision({draft,report,binding,record:recordPolicyReceipt,now:Math.floor(clock()/1000)});
        json(res,200,result);
      }catch{json(res,422,{status:'NOT_PROVEN',reason:'DECISION_REJECTED_OR_UNCONFIRMED'});}
      return true;
    }
    if(req.method!=='GET'){res.setHeader('Allow','GET');json(res,405,{error:'method_not_allowed'});return true;}
    if(url.search){json(res,400,{error:'unexpected_query'});return true;}
    try{const raw=await load();if(!Buffer.isBuffer(raw)||raw.length>32768)throw Error('INVALID_ARTIFACT');const snapshot=validateEngineSnapshot(JSON.parse(raw));json(res,200,{...snapshot,...(snapshot.policyReview?{policyReview:projectPolicyReview(snapshot.policyReview)}:{})});}
    catch{json(res,503,{status:'NOT_PROVEN',reason:'ENGINE_SNAPSHOT_UNAVAILABLE'});}
    return true;
  }};
}

const CONVERSION_PATH='/api/profile/growth-intelligence/conversion-readback';
const conversionKeys=['status','candidateRegistrations','candidatePaidSubscriptions','candidateInitialInvoiceCents','registrations','paidSubscriptions','revenueCents'];
function conversionGraphInput(raw,start,end){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==conversionKeys.length||
    !conversionKeys.every(k=>Object.hasOwn(raw,k))||raw.status!=='RECORDED_CANDIDATES_ONLY'||
    raw.registrations!==null||raw.paidSubscriptions!==null||raw.revenueCents!==null)throw Error('INVALID_CONVERSION_PROJECTION');
  const reg=raw.candidateRegistrations,paid=raw.candidatePaidSubscriptions,cents=raw.candidateInitialInvoiceCents;
  const valid=(n,max)=>n===null||(Number.isSafeInteger(n)&&n>=1&&n<=max);
  if(!valid(reg,1000)||!valid(paid,1000)||!valid(cents,100000000000)||
    (paid===null)!==(cents===null)||(paid!==null&&(reg===null||paid>reg||cents<paid)))throw Error('INVALID_CONVERSION_COUNTS');
  return {contractVersion:'CAPITAL_AI_X_CONVERSION_CANDIDATES@1',campaignId:'capital-ai-growth-20261120',contentId:'CAP-GROW-005',
    start,end,asOf:end,status:'SOURCE_RECORDED_NOT_AUTHENTICATED',candidateRegistrations:reg,
    candidatePaidSubscribers:paid,candidateInitialInvoiceCents:cents,registrations:null,paidSubscriptions:null,revenueCents:null,
    providerAuthentication:'NOT_PROVEN',publicPublishAllowed:false,costActivationAllowed:false,providerCalls:0,automaticChanges:false};
}
// Only the trusted server may inject the narrow aggregate reader. No production
// DB client, SQL, credentials or provider activation is supplied by this module.
export function createGrowthConversionReadback({env=process.env,authorized,readCandidates,now=Date.now}={}){
  const enabled=env.CAPITAL_AI_GROWTH_CONVERSION_READBACK_ENABLED==='true';
  const recovery=env.CAPITAL_AI_GROWTH_CONVERSION_RECOVERY_VERIFIED==='true';
  return {async handle(req,res,url,json){
    if(url.pathname!==CONVERSION_PATH)return false;
    res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Vary','Cookie');
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    let allowed=false;try{allowed=await authorized?.(req,res)===true;}catch{}
    if(!allowed){json(res,404,{error:'not_found'});return true;}
    if(req.method!=='GET'){res.setHeader('Allow','GET');json(res,405,{error:'method_not_allowed'});return true;}
    if(url.search){json(res,400,{error:'unexpected_query'});return true;}
    if(!enabled||!recovery||typeof readCandidates!=='function'){
      json(res,503,{status:'BLOCKED',reason:'CONVERSION_ACTIVATION_RECOVERY_OR_ADAPTER_NOT_VERIFIED'});return true;
    }
    try{
      const asOf=now(),end=new Date(asOf).toISOString(),start=new Date(asOf-7*86400000).toISOString();
      const graphInput=conversionGraphInput(await readCandidates({start,end}),start,end);
      json(res,200,{schema:'CAPITAL_AI_OWNER_CONVERSION_READBACK@1',status:'RECORDED_CANDIDATES_ONLY',private:true,readOnly:true,
        cohort:'NOT_PROVEN',graphExecution:'NOT_PROVEN',graphInput});
    }catch{json(res,503,{status:'NOT_PROVEN',reason:'CONVERSION_READBACK_UNAVAILABLE'});}
    return true;
  }};
}
