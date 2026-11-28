// #Agentrunner — Dobbie backend reference; no mounted route, network, DB or publishing authority.
export function createDobbieRunner({readEvidence,claimAward}={}){
  if(typeof readEvidence!=="function"||typeof claimAward!=="function")throw Error("DOBBIE_TRUSTED_ADAPTERS_REQUIRED");
  const id=v=>typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,119}$/.test(v);
  const sha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
  const git=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
  const check=(ok,code)=>{if(!ok)throw Error(code)};
  return Object.freeze({async award(request){
    check(request&&Object.keys(request).sort().join(",")==="evidenceId,kind"&&id(request.evidenceId)&&["PROGRESS","QUICK_WIN","X_VIE_POST"].includes(request.kind),"DOBBIE_REQUEST_INVALID");
    // readEvidence must authenticate the source and bind the agent/tenant out of band.
    const e=await readEvidence(Object.freeze({...request}));
    check(e?.evidenceId===request.evidenceId&&e.kind===request.kind&&e.agentId==="dobbie"&&id(e.raceId)&&sha(e.evidenceSha256)&&e.independent===true&&e.securityPass===true&&e.privacyPass===true&&e.authorized===true,"DOBBIE_EVIDENCE_NOT_ADMITTED");
    let points, keys;
    if(request.kind==="X_VIE_POST"){
      check(e.automated===true&&e.channel==="X"&&e.vieOrigin===true&&sha(e.assetSha256)&&e.assetSha256===e.readbackAssetSha256&&sha(e.contentKey)&&typeof e.postId==="string"&&/^[0-9]{1,25}$/.test(e.postId)&&e.providerReadback===true&&e.accountBound===true&&e.rightsApproved===true&&e.budgetReconciled===true,"DOBBIE_X_RECEIPT_NOT_ADMITTED");
      points=40;keys=["x:post:"+e.postId,"x:content:"+e.contentKey];
    }else{
      check(e.repository==="SvenKulessa/Capital-AI"&&Number.isSafeInteger(e.pr)&&e.pr>0&&e.merged===true&&git(e.mergeSha)&&id(e.workItemId)&&e.acceptancePass===true,"DOBBIE_MERGE_EVIDENCE_REQUIRED");
      points=5;keys=["work:"+e.workItemId];
      if(request.kind==="QUICK_WIN"){
        check(e.qualityPass===true&&e.valueReviewed===true&&Number.isSafeInteger(e.netBenefitCents)&&e.netBenefitCents>0&&sha(e.valueEvidenceSha256),"DOBBIE_QUICK_WIN_VALUE_REQUIRED");
        points=15;
      }
    }
    // Atomic durable adapter must enforce unique keys race-wide, including across agents.
    // No in-memory fallback or client-supplied points. Replays return no new award.
    const award=Object.freeze({raceId:e.raceId,agentId:"dobbie",kind:request.kind,points,evidenceSha256:e.evidenceSha256,keys:Object.freeze(keys)});
    const receipt=await claimAward(award);
    check(receipt&&["AWARDED","DUPLICATE"].includes(receipt.status)&&receipt.raceId===award.raceId&&receipt.agentId===award.agentId&&receipt.evidenceSha256===award.evidenceSha256&&receipt.points===(receipt.status==="AWARDED"?points:0),"DOBBIE_LEDGER_READBACK_REQUIRED");
    return Object.freeze({status:receipt.status,points:receipt.points,tag:"#Agentrunner"});
  }});
}

export function createNewsDraftBridge({buildHomeEditorialDraft}={}){
  if(typeof buildHomeEditorialDraft!=="function")throw Error("DOBBIE_NEWS_BUILDER_REQUIRED");
  return async input=>{
    const d=await buildHomeEditorialDraft(input);
    if(d?.manifest?.publicPublishAllowed!==false||!d.png?.length||typeof d.text!=="string"||!/^[a-f0-9]{64}$/.test(d.manifest?.provenance?.asset?.sha256??"")||d.manifest?.graphicOwnerReview?.state!=="REVIEW_REQUIRED")throw Error("DOBBIE_NEWS_DRAFT_INVALID");
    return {state:"DRAFT_ONLY",draft:d,publishAllowed:false,providerCalls:0,tag:"#Agentrunner"};
  };
}
