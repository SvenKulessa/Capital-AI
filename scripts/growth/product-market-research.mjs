import {createHash} from 'node:crypto';
import {validateMarketplaceCatalog,validateHistoricalMarketplaceCatalog} from '../../server/growth-owner-engine-readback.mjs';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const sha=/^[a-f0-9]{64}$/;
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const exact=(v,keys)=>v && typeof v==='object' && !Array.isArray(v) && Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));
const date=v=>typeof v==='string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
const url=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.hostname.includes('.')&&!u.hostname.endsWith('.local')&&/^[a-z][a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)&&u.href===v;}catch{return false;}};
const short=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n&&v===v.trim()&&!/[\x00-\x1f\x7f<>]/.test(v)&&!/(?:bearer\s|api[_ -]?key\s*[=:]|password\s*[=:]|-----BEGIN)/i.test(v);
const kinds=['PLATFORM_RULE','COMPETITOR','DEMAND_SIGNAL','WILLINGNESS_TO_PAY','PRODUCT_ACCEPTANCE'];
const recordKeys=['productId','kind','entityId','sourceUrl','observedOn','summary'];
const studyKeys=['studyId','segmentId','productVersion','method','recruitment','limitations','consentRef','sampleSize','positiveResponses','priceCents','currency','billing'];
const methods={DEMAND_SIGNAL:['PROBLEM_INTERVIEW','DEMAND_SURVEY'],WILLINGNESS_TO_PAY:['PRICE_SURVEY','PRICE_OFFER_TEST'],PRODUCT_ACCEPTANCE:['CONCEPT_TEST','PROTOTYPE_TEST','PILOT_FEEDBACK']};
function validateStudy(kind,s){
  if(!exact(s,studyKeys)||!id(s.studyId)||!id(s.segmentId)||!short(s.productVersion,80)||!methods[kind]?.includes(s.method)||!short(s.recruitment,200)||!short(s.limitations,300)||!short(s.consentRef,160)||!Number.isSafeInteger(s.sampleSize)||s.sampleSize<1||s.sampleSize>1000000||!Number.isSafeInteger(s.positiveResponses)||s.positiveResponses<0||s.positiveResponses>s.sampleSize)throw Error('RESEARCH_STUDY_INVALID');
  if(kind==='WILLINGNESS_TO_PAY'){
    if(!Number.isSafeInteger(s.priceCents)||s.priceCents<1||s.priceCents>100000000||s.currency!=='EUR'||!['one_time','monthly','annual'].includes(s.billing))throw Error('RESEARCH_PRICE_INVALID');
  }else if(s.priceCents!==null||s.currency!==null||s.billing!==null)throw Error('RESEARCH_PRICE_SCOPE_INVALID');
  return Object.fromEntries(studyKeys.map(k=>[k,s[k]]));
}
export function researchDigest(r){
  const measured=Object.hasOwn(r??{},'study');
  if(!exact(r,measured?[...recordKeys,'study']:recordKeys)||!id(r.productId)||!id(r.entityId)||!kinds.includes(r.kind)||!url(r.sourceUrl)||!date(r.observedOn)||!short(r.summary,400)||(!measured&&['WILLINGNESS_TO_PAY','PRODUCT_ACCEPTANCE'].includes(r.kind)))throw Error('RESEARCH_RECORD_INVALID');
  const canonical=Object.fromEntries(recordKeys.map(k=>[k,r[k]]));
  if(measured)canonical.study=validateStudy(r.kind,r.study);
  return hash(canonical);
}
// Descriptive aggregates only. Customer feedback and imported research never grant
// owner approval, verify sales, authenticate a provider or establish causality.
function productValidation(productId,accepted){
  const rows=accepted.filter(r=>r.productId===productId);
  const studies=rows.filter(r=>r.study).map(r=>({kind:r.kind,evidenceDigest:r.digest,observedOn:r.observedOn,...validateStudy(r.kind,r.study),positiveRate:r.study.positiveResponses/r.study.sampleSize,status:'OPERATOR_REVIEWED_NOT_PROVIDER_AUTHENTICATED'}));
  const demand=studies.filter(s=>s.kind==='DEMAND_SIGNAL');
  const willingnessToPay=studies.filter(s=>s.kind==='WILLINGNESS_TO_PAY');
  const customerAcceptance=studies.filter(s=>s.kind==='PRODUCT_ACCEPTANCE');
  const missing=['DEMAND_SIGNAL','WILLINGNESS_TO_PAY','PRODUCT_ACCEPTANCE'].filter(k=>!studies.some(s=>s.kind===k));
  return {
    contractVersion:'CAPITAL_AI_PRODUCT_VALIDATION@1',
    researchPlan:[
      {dimension:'DEMAND_SIGNAL',methods:methods.DEMAND_SIGNAL,questions:['Wann trat das Problem zuletzt auf?','Wie lösen Sie es heute und welchen Aufwand verursacht es?'],successDefinition:'Vor Erhebung Problem, Zielgruppe, Zeitraum und positives Signal festlegen.'},
      {dimension:'WILLINGNESS_TO_PAY',methods:methods.WILLINGNESS_TO_PAY,questions:['Würden Sie das beschriebene Angebot zum genannten EUR-Preis und Zahlungsintervall kaufen?','Welche Alternative nutzen oder bezahlen Sie derzeit?'],successDefinition:'Je Preisangebot und Kohorte getrennt messen; Kaufabsicht und echte Zahlung separat halten.'},
      {dimension:'PRODUCT_ACCEPTANCE',methods:methods.PRODUCT_ACCEPTANCE,questions:['Konnten Sie die definierte Kernaufgabe mit dem Prototyp erledigen?','Welche Voraussetzung fehlt für einen Pilot oder eine Kaufentscheidung?'],successDefinition:'Konzeptzustimmung, beobachtete Aufgabenerfüllung und Pilotfeedback getrennt bewerten.'},
    ],
    demand:{status:demand.length?'REVIEW_REQUIRED':'NOT_PROVEN',signalCount:rows.filter(r=>r.kind==='DEMAND_SIGNAL').length,studies:demand},
    willingnessToPay:{status:willingnessToPay.length?'REVIEW_REQUIRED':'NOT_PROVEN',studies:willingnessToPay,validatedPriceCents:null},
    customerAcceptance:{status:customerAcceptance.length?'REVIEW_REQUIRED':'NOT_PROVEN',studies:customerAcceptance},
    decision:{recommendation:missing.length?'VALIDATE':'OWNER_REVIEW_REQUIRED',missingEvidence:missing,automaticApproval:false},
    productApprovals:['CONCEPT','PROTOTYPE','PILOT','COMMERCIAL_RELEASE'].map(stage=>({stage,status:'NOT_PROVEN',authority:'EXISTING_OWNER_APPROVAL_CONTRACT',researchGrantsApproval:false})),
    ownerApprovalReadback:'NOT_PROVEN_NOT_IMPORTED',
    verifiedMetrics:{demandRate:null,purchaseConversionRate:null,revenueCents:null},
    publicPublishAllowed:false,liveSalesAllowed:false,
  };
}
// The grants argument is a separate trusted operator input, not a field of imported research.
// Review is not provider authentication, a redistribution license, or authority to publish.
export function buildResearchRound(plan,{asOf,records,reviewGrants}){
  if(plan?.contractVersion!=='CAPITAL_AI_PRODUCT_CHANNEL_INTELLIGENCE@1'||plan.publicPublishAllowed!==false||plan.liveSalesAllowed!==false||plan.campaignSpend!==0||plan.providerCalls!==0||!sha.test(plan.sourceSha256??'')||!Array.isArray(plan.products)||plan.products.length>133||!date(asOf)||!Array.isArray(records)||records.length>512||!Array.isArray(reviewGrants)||reviewGrants.length>512)throw Error('RESEARCH_INPUT_INVALID');
  const products=new Map();
  for(const p of plan.products){if(!id(p.id)||products.has(p.id))throw Error('PRODUCT_ID_INVALID');products.set(p.id,p);}
  const grants=new Map();
  for(const g of reviewGrants){if(!exact(g,['digest','reviewRef'])||!sha.test(g.digest)||!short(g.reviewRef,160)||grants.has(g.digest))throw Error('RESEARCH_GRANT_INVALID');grants.set(g.digest,g.reviewRef);}
  const accepted=[],rejected=[];const seen=new Set(),studies=new Set();
  for(const r of records){const digest=researchDigest(r);if(seen.has(digest))throw Error('RESEARCH_DUPLICATE');seen.add(digest);
    const age=(Date.parse(asOf)-Date.parse(r.observedOn))/86400000;
    if(!products.has(r.productId)||!grants.has(digest)||age<0||age>30){rejected.push({digest,reason:!products.has(r.productId)?'UNKNOWN_PRODUCT':!grants.has(digest)?'UNREVIEWED':'STALE_OR_FUTURE'});continue;}
    if(r.study){const cohort=JSON.stringify([r.productId,r.study.studyId,r.study.segmentId,r.study.productVersion]);if(studies.has(cohort))throw Error('RESEARCH_STUDY_DUPLICATE');studies.add(cohort);}
    accepted.push({...r,digest,reviewRef:grants.get(digest),status:'OPERATOR_REVIEWED_NOT_PROVIDER_AUTHENTICATED'});
  }
  return {contractVersion:'CAPITAL_AI_PRODUCT_MARKET_RESEARCH@1',sourceSha256:plan.sourceSha256,asOf,publicationState:'DRAFT_ONLY',publicPublishAllowed:false,liveSalesAllowed:false,providerCalls:0,campaignSpend:0,accepted,rejected,products:[...products.values()].map(p=>({productId:p.id,queries:[...(Array.isArray(p.discoveryQueries)?p.discoveryQueries.filter(q=>short(q,200)).slice(0,5):[]),`${p.id} official marketplace listing requirements`,`${p.id} competitors pricing alternative`,`${p.id} user problems developer community`],observations:accepted.filter(r=>r.productId===p.id).map(r=>r.digest),validation:productValidation(p.id,accepted),status:accepted.some(r=>r.productId===p.id)?'REVIEWED_RESEARCH_CANDIDATE':'RESEARCH_REQUIRED',metrics:{reach:null,visits:null,conversions:null,revenue:null}}))};
}
const pilotChannels={website:'WEBSITE',youtube:'YOUTUBE',redditShowcase:'REDDIT',x:'X',linkedin:'LINKEDIN'};
export function buildSmartcopyPilot(plan,input,{planContentCampaign,buildDraftContentSocialPackage}){
  const round=buildResearchRound(plan,input);
  const p=plan.products.find(p=>p.id==='ai-smartcopy');
  if(!p||round?.contractVersion!=='CAPITAL_AI_PRODUCT_MARKET_RESEARCH@1'||round.sourceSha256!==plan.sourceSha256||round.publicPublishAllowed!==false||round.liveSalesAllowed!==false||!Array.isArray(round.accepted)||typeof planContentCampaign!=='function'||typeof buildDraftContentSocialPackage!=='function')throw Error('PILOT_INPUT_INVALID');
  const evidence=round.accepted.filter(r=>r.productId==='ai-smartcopy');
  if(!evidence.some(r=>r.kind==='PLATFORM_RULE'&&r.entityId==='acode')||!evidence.some(r=>r.kind==='COMPETITOR'))throw Error('PILOT_RESEARCH_MISSING');
  const drafts=[];
  for(const c of p.channels){if(!Object.hasOwn(pilotChannels,c.id))continue;
    const evidenceSha=hash(evidence.map(r=>r.digest).sort());
    const contentId='smartcopy-'+hash([plan.sourceSha256,round.asOf,evidenceSha,c.id]).slice(0,24);
    const formats={website:{format:'SEO landing page',steps:['Problem und AcodeX-Kompatibilität erklären','Synthetisches Beispiel und Installationsgrenzen','Nur freiwillige Pilot-Rückmeldung, kein Checkout']},youtube:{format:'Tutorial und Short',steps:['Synthetischen Befehl starten','Ausgabe und Exit-Code zeigen','Nativen Readback prüfen; unterstützte Geräte offenlegen']},redditShowcase:{format:'Community-Demo',steps:['Subreddit-Regeln aktuell prüfen','Herstellerrolle offenlegen','Konkretes Feedback erfragen; keine Massenposts']},x:{format:'Technischer Kurzpost',steps:['Eigene Demo zeigen','Private Release-Grenzen nennen','Kein automatischer Versand']},linkedin:{format:'IT-Workflow-Fallbeispiel',steps:['Ausgangsproblem erklären','Synthetischen Ablauf zeigen','Keine unbelegten Einsparungsclaims']}};
    const draft={headline:'AI-Smartcopy – Terminalausgaben gezielt kopieren',...formats[c.id],message:'Ein nichtinteraktiver acopy-Befehl, synthetische Ausgabe und nativer Readback. Gerätekompatibilität und private Release-Grenzen offenlegen.',releaseState:'PRIVATE_RC_NOT_FOR_SALE',sourceReview:'REVIEW_REQUIRED',mediaRights:'NOT_PROVEN',noExternalMobileCheckout:true};
    const campaign={campaignId:contentId,productId:p.id,sourceSha:plan.sourceSha256,canonicalUrl:'https://capital-ai.online/',locale:'de-DE',objective:'Nutzungstest vorbereiten; keine Kaufaufforderung',audience:['Mobile Acode-Entwickler'],channels:[pilotChannels[c.id]],outputs:['TEXT'],sourceUrls:[...new Set(evidence.map(r=>r.sourceUrl))].slice(0,12)};
    const contentPlan=planContentCampaign(campaign);
    const socialPackage=buildDraftContentSocialPackage({campaign,contentId,assets:[{assetId:contentId+'-text',contentId,kind:'TEXT',sha256:hash(draft),mimeType:'application/json',evidenceRef:'product-market-research:'+evidenceSha,sourceSha:campaign.sourceSha}]});
    if(contentPlan?.publication?.publicPublishAllowed!==false||socialPackage?.approvals?.length!==0||socialPackage?.deliveries?.length!==0)throw Error('PILOT_AUTHORITY_DENIED');
    drafts.push({channel:c.id,contentId,draft,contentPlan,socialPackage});
  }
  return {contractVersion:'CAPITAL_AI_SMARTCOPY_PILOT_DRAFT@1',publicationState:'DRAFT_ONLY',publicPublishAllowed:false,liveSalesAllowed:false,providerCalls:0,campaignSpend:0,drafts,manualChannelPreparation:p.channels.filter(c=>!Object.hasOwn(pilotChannels,c.id)).map(c=>({id:c.id,rule:c.rule})),conversionPlan:{status:'NOT_PROVEN_NO_PRODUCT_SCOPED_READBACK',existingXContractReuse:'BLOCKED_FIXED_CAMPAIGN_IDENTITY',events:['PRODUCT_VIEWED','INSTALLATION_VERIFIED','CLIPBOARD_READBACK_VERIFIED','CHECKOUT_STARTED','LICENSE_GRANTED','REFUNDED'],metrics:{visits:null,verifiedInstalls:null,paidLicenses:null,refunds:null,revenueCents:null},consentRequiredForOptionalAnalytics:true,clipboardPayloadCollection:false,automaticPromotion:false}};
}

// Offline candidate reconciliation. The scope must be provided independently by the
// operator/server, not derived from client receipts. No provider authentication here.
export function reconcileSmartcopyConversionCandidates(raw, scope) {
  const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
  const ts=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
  const fail=()=>{throw Error('SMARTCOPY_CONVERSION_INPUT_REJECTED');};
  const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
  if(!exact(scope,['campaignId','releaseSha256'])||typeof scope.campaignId!=='string'||!/^smartcopy-[a-f0-9]{24}$/.test(scope.campaignId)||!digest(scope.releaseSha256)||!exact(raw,['asOf','start','end','consents','payments'])||![raw.asOf,raw.start,raw.end].every(ts)||!Array.isArray(raw.consents)||!Array.isArray(raw.payments)||raw.consents.length>1000||raw.payments.length>1000)fail();
  const now=Date.parse(raw.asOf),start=Date.parse(raw.start),end=Date.parse(raw.end),day=86400000;
  if(!(start<end&&end<=now&&end-start<=30*day))fail();
  const matching=r=>r.productId==='ai-smartcopy'&&r.campaignId===scope.campaignId&&r.releaseSha256===scope.releaseSha256&&digest(r.subjectKey)&&digest(r.receiptSha256);
  const consents=new Map(),receipts=new Set(),charges=new Set(),subjects=new Set();
  const unique=(set,v)=>{if(set.has(v))fail();set.add(v);};
  for(const r of raw.consents){
    if(!exact(r,['productId','campaignId','releaseSha256','subjectKey','receiptSha256','source','purpose','grantedAt','expiresAt','revokedAt'])||!matching(r)||r.source!=='SERVER_CONSENT_LEDGER'||r.purpose!=='PRODUCT_CONVERSION'||![r.grantedAt,r.expiresAt].every(ts)||!(r.revokedAt===null||ts(r.revokedAt))||Date.parse(r.grantedAt)>now||Date.parse(r.expiresAt)<=Date.parse(r.grantedAt)||Date.parse(r.expiresAt)-Date.parse(r.grantedAt)>180*day||(r.revokedAt!==null&&(Date.parse(r.revokedAt)<Date.parse(r.grantedAt)||Date.parse(r.revokedAt)>now))||consents.has(r.subjectKey))fail();
    unique(receipts,r.receiptSha256);consents.set(r.subjectKey,r);
  }
  let eligible=0,active=0,refunded=0,partial=0,disputed=0,net=0;
  for(const r of raw.payments){
    if(!exact(r,['productId','campaignId','releaseSha256','subjectKey','receiptSha256','source','consentSha256','chargeKey','billing','live','currency','paidAt','observedAt','paidCents','refundedCents','disputed','licenseState'])||!matching(r)||r.source!=='STRIPE_ONE_TIME_RECEIPT'||r.billing!=='one_time'||r.live!==true||r.currency!=='EUR'||!digest(r.consentSha256)||!digest(r.chargeKey)||![r.paidAt,r.observedAt].every(ts)||!Number.isSafeInteger(r.paidCents)||r.paidCents<1||r.paidCents>100000000||!Number.isSafeInteger(r.refundedCents)||r.refundedCents<0||r.refundedCents>r.paidCents||typeof r.disputed!=='boolean'||!['GRANTED','REVOKED'].includes(r.licenseState))fail();
    unique(receipts,r.receiptSha256);unique(charges,r.chargeKey);unique(subjects,r.subjectKey);
    const paid=Date.parse(r.paidAt),observed=Date.parse(r.observedAt),c=consents.get(r.subjectKey);
    if(!c||c.receiptSha256!==r.consentSha256||paid<start||paid>=end||observed<paid||observed>now||now-observed>day||Date.parse(c.grantedAt)>paid||Date.parse(c.expiresAt)<=paid)fail();
    const reversed=r.refundedCents===r.paidCents||r.disputed;
    if(reversed&&r.licenseState!=='REVOKED')fail();
    if(c.revokedAt!==null||Date.parse(c.expiresAt)<=now)continue;
    eligible++;
    if(r.refundedCents===r.paidCents)refunded++;
    else if(r.refundedCents>0)partial++;
    if(r.disputed)disputed++;
    if(!reversed&&r.licenseState==='GRANTED')active++;
    if(!r.disputed)net+=r.paidCents-r.refundedCents;
  }
  return {contractVersion:'CAPITAL_AI_SMARTCOPY_CONVERSION_CANDIDATES@1',productId:'ai-smartcopy',campaignId:scope.campaignId,asOf:raw.asOf,status:'SOURCE_RECORDED_NOT_AUTHENTICATED',candidatePayments:eligible||null,candidateActiveLicenses:eligible?active:null,candidateFullRefunds:eligible?refunded:null,candidatePartialRefunds:eligible?partial:null,candidateDisputes:eligible?disputed:null,candidateNetPaidCents:eligible?net:null,verifiedMetrics:{paidLicenses:null,revenueCents:null,refunds:null},providerAuthentication:'NOT_PROVEN',publicPublishAllowed:false,liveSalesAllowed:false,automaticChanges:false,providerCalls:0,campaignSpend:0};
}


// Reference-only delta over the canonical marketplace catalog; never an import/activation authority.
// A caller-provided previous snapshot is an untrusted, digest-checked historical candidate.
const rowFields=['url','source','automation','feeNote','feeSource','products','distributionMode','productTypes','reviewedOn','nextReviewOn','policyNote'];
const reviewFields=new Set(['reviewedOn','nextReviewOn']);
const canonicalField=(row,key)=>['products','productTypes'].includes(key)?[...row[key]].sort():row[key];
const rowDigest=row=>hash([row.id,...rowFields.map(key=>canonicalField(row,key))]);
const gitSha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const priorityResources=Object.freeze({
  'learning-portal':['src/features/learning/LearningPurchase.tsx','server/vocabulary-checkout.mjs'],
  smartclip:[], // The private SmartClip artifact/PR is NOT AI-Smartcopy's main-branch implementation.
  'cads-benchmark-engine':['server/cads-marketplace.mjs','server/cads-commerce.mjs','packages/benchmark-core/index.mjs'],
  eif:['packages/eif-product/index.mjs','packages/eif-product/cli.mjs','packages/eif-product/mcp.mjs','packages/eif-product/stdio.mjs','packages/benchmark-core/document-hygiene.mjs'],
});
function correlateInventory(catalog,inventory,expectedMainSha){
  const found=new Map();
  if(inventory===null){if(expectedMainSha!==null)throw Error('DISTRIBUTION_INVENTORY_SCOPE');}
  else{
    if(!gitSha(expectedMainSha)||inventory?.schema!=='CAPITAL_AI_REPOSITORY_TOOL_CATALOG@1'||inventory.repository!=='SvenKulessa/Capital-AI'||inventory.branch!=='main'||inventory.sourceSha!==expectedMainSha||!['LIVE','CACHED'].includes(inventory.freshness)||!Array.isArray(inventory.entries)||inventory.entries.length>850||inventory.total!==inventory.entries.length)throw Error('DISTRIBUTION_INVENTORY_SCOPE');
    const allowed=new Set(Object.values(priorityResources).flat());
    for(const entry of inventory.entries){
      if(!entry||typeof entry.path!=='string')throw Error('DISTRIBUTION_INVENTORY_ENTRY');
      if(!allowed.has(entry.path))continue;
      // Only first-party file identities, no external integration aliases or arbitrary text.
      if(entry.id!=='file:'+entry.path)continue;
      if(found.has(entry.path)||!(entry.sourceBlobSha===null||gitSha(entry.sourceBlobSha)))throw Error('DISTRIBUTION_INVENTORY_ENTRY');
      found.set(entry.path,entry.sourceBlobSha);
    }
  }
  return Object.entries(priorityResources).map(([productId,paths])=>({
    productId,channels:catalog.rows.filter(row=>row.products.includes(productId)).map(row=>row.id),
    resources:paths.map(path=>({path,sourceBlobSha:found.get(path)??null,status:found.get(path)?'SOURCE_REFERENCE_RECORDED':'NOT_PROVEN'})),
    sourceSha:inventory===null?null:expectedMainSha,sourceAuthentication:'NOT_PROVEN',
    privateArtifactReadback:productId==='smartclip'?'NOT_PROVEN':'NOT_APPLICABLE',
    dependencies:'NOT_PROVEN',maintenance:'NOT_PROVEN',rights:'NOT_PROVEN',security:'NOT_PROVEN',
    productReadiness:'NOT_PROVEN',commercialGate:'HOLD',
  }));
}
export function projectDistributionReview({previousCatalog,currentCatalog,asOf,inventory=null,expectedMainSha=null}){
  if(!date(asOf))throw Error('DISTRIBUTION_AS_OF_INVALID');
  const current=validateMarketplaceCatalog(currentCatalog);
  const previous=previousCatalog===null?null:validateHistoricalMarketplaceCatalog(previousCatalog);
  const old=new Map((previous?.rows??[]).map(row=>[row.id,row]));
  const next=new Map(current.rows.map(row=>[row.id,row]));
  const revisions=[],researchQueue=[];
  let dated=0,fresh=0,unchanged=0,reviewOnly=0,changed=0,added=0,removed=0;
  for(const row of current.rows){
    const prior=old.get(row.id);
    const fields=prior?rowFields.filter(key=>JSON.stringify(canonicalField(prior,key))!==JSON.stringify(canonicalField(row,key))):rowFields;
    if(!prior)added++;
    else if(!fields.length)unchanged++;
    else if(fields.every(key=>reviewFields.has(key)))reviewOnly++;
    else changed++;
    if(fields.length)revisions.push({channelId:row.id,status:!prior?'ADDED':fields.every(key=>reviewFields.has(key))?'REVIEW_DATE_ONLY':'CHANGED',fields,previousRowSha256:prior?rowDigest(prior):null,currentRowSha256:rowDigest(row)});
    if(row.reviewedOn!==null)dated++;
    const freshness=row.reviewedOn===null?'NOT_PROVEN':row.reviewedOn>asOf?'FUTURE_DATE':row.nextReviewOn<=asOf?'REVIEW_DUE':'WITHIN_RECORDED_WINDOW';
    if(freshness==='WITHIN_RECORDED_WINDOW')fresh++;
    const reasons=[];
    if(freshness!=='WITHIN_RECORDED_WINDOW')reasons.push(freshness);
    if(!prior)reasons.push('NO_BASELINE_ROW');
    else if(fields.some(key=>!reviewFields.has(key)))reasons.push('CATALOG_CHANGE');
    if(reasons.length)researchQueue.push({channelId:row.id,reasons,source:row.source,feeSource:row.feeSource,productIds:[...row.products].sort(),rights:'NOT_PROVEN',costAdmission:'NOT_PROVEN'});
  }
  for(const row of previous?.rows??[])if(!next.has(row.id)){removed++;revisions.push({channelId:row.id,status:'REMOVED',fields:[],previousRowSha256:rowDigest(row),currentRowSha256:null});}
  const products=correlateInventory(current,inventory,expectedMainSha);
  const result={schema:'CAPITAL_AI_DISTRIBUTION_REVIEW@1',state:'DRAFT_ONLY',asOf,
    previousCatalogSha256:previous?.catalogSha256??null,currentCatalogSha256:current.catalogSha256,
    sourceSha256:current.sourceSha256,previousSourceSha256:previous?.sourceSha256??null,
    baselineStatus:previous?'CANDIDATE_HISTORY':'NOT_PROVEN_NO_BASELINE',
    revisions,researchQueue,products,
    metrics:{channels:current.rows.length,dated,fresh,unchanged,reviewOnly,changed,added,removed,
      reviewQueue:researchQueue.length,sourceCoveragePercent:Math.round(dated*10000/current.rows.length)/100,
      freshnessCoveragePercent:Math.round(fresh*10000/current.rows.length)/100,
      duplicateChannelIds:0,inventoryPathsRecorded:products.flatMap(p=>p.resources).filter(p=>p.sourceBlobSha!==null).length,
      inventoryPathsExpected:products.flatMap(p=>p.resources).length,externalResearchDurationMs:null,externalResearchCostEur:null},
    sourceAuthentication:'NOT_PROVEN',historyPersistence:'NOT_PROVEN',automaticChanges:false,publicPublishAllowed:false,liveSalesAllowed:false,providerCalls:0,campaignSpend:0};
  return {...result,reviewSha256:hash(result)};
}


// Advisory-only naming rubric. No provider, trademark clearance, CAIDS measurement or publishing authority.
export function rankBrandCandidates(candidates) {
  const weights = Object.freeze({fit:30,distinctiveness:25,recall:20,extensibility:15,searchIntent:10});
  const fields = Object.keys(weights);
  const exact = (x,keys) => x !== null && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === keys.length && keys.every(k=>Object.hasOwn(x,k));
  const isDate = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x;
  const isPublicReference = x => {
    try {
      if (!exact(x,['sourceUrl','observedOn']) || !isDate(x.observedOn) || typeof x.sourceUrl !== 'string' || x.sourceUrl.length > 500) return false;
      const u = new URL(x.sourceUrl);
      return u.protocol === 'https:' && !u.username && !u.password && !u.port && !u.search && !u.hash && /^[a-z][a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) && !u.hostname.endsWith('.local');
    } catch { return false; }
  };
  if (!Array.isArray(candidates) || candidates.length < 1 || candidates.length > 100) throw Error('BRAND_CANDIDATES_INVALID');
  const ids = new Set(), names = new Set();
  const ranking = candidates.map(c => {
    if (!exact(c,['id','name','ratings','collision','references']) || typeof c.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(c.id) || typeof c.name !== 'string' || c.name.length < 1 || c.name.length > 80 || c.name !== c.name.trim() || /[\x00-\x1f\x7f<>]/.test(c.name) || !exact(c.ratings,fields) || !fields.every(k=>Number.isInteger(c.ratings[k]) && c.ratings[k]>=0 && c.ratings[k]<=10) || !['CONFLICT_OBSERVED','NO_CONFLICT_OBSERVED','NOT_PROVEN'].includes(c.collision) || !Array.isArray(c.references) || c.references.length > 12 || !c.references.every(isPublicReference) || (c.collision !== 'NOT_PROVEN' && c.references.length === 0)) throw Error('BRAND_CANDIDATE_INVALID');
    const key = c.name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
    if (!key || ids.has(c.id) || names.has(key)) throw Error('BRAND_CANDIDATE_DUPLICATE');
    ids.add(c.id); names.add(key);
    const score = fields.reduce((n,k)=>n+c.ratings[k]*weights[k],0)/10;
    return {id:c.id,name:c.name,ratings:Object.fromEntries(fields.map(k=>[k,c.ratings[k]])),score,collision:c.collision,references:c.references.map(r=>({...r})),recommendation:c.collision==='CONFLICT_OBSERVED'?'HOLD_COLLISION':'VALIDATE',trademarkClearance:false};
  }).sort((a,b)=>b.score-a.score||(a.id<b.id?-1:a.id>b.id?1:0));
  return {contractVersion:'CAPITAL_AI_BRAND_NAME_ADVISORY@1',method:'CALLER_RUBRIC_NOT_INDEPENDENTLY_VERIFIED',weights,ranking,caidsMetric:false,decisionEligible:false,publicPublishAllowed:false,liveSalesAllowed:false,providerCalls:0,campaignSpend:0};
}
