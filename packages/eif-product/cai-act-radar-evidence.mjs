// Bounded metadata projection, not authority. No provider calls from the widget.
import {createHash} from 'node:crypto';
const SHA=/^[a-f0-9]{40}$/;
const ENGINES=['GIE','VIE','SPE','CINEMATIC'];
export function projectRadarEvidence(report,sourceSha){
  if(!SHA.test(sourceSha||'')||report?.schema!=='CAPITAL_AI_GROWTH_TOOL_RADAR@1'||report.metadataOnly!==true||report.automaticInstall!==false||report.publicPublishAllowed!==false||!Array.isArray(report.candidates)||report.candidates.length>120||typeof report.observedAt!=='string'||!Number.isFinite(Date.parse(report.observedAt)))throw Error('RADAR_INVALID_EVIDENCE');
  const candidates=report.candidates.map(c=>{
    if(typeof c.repository!=='string'||!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(c.repository)||c.repository.length>200||!Array.isArray(c.engines)||c.engines.some(e=>!ENGINES.includes(e))||c.installAllowed!==false||c.activationAllowed!==false||c.commercialRights!=='NOT_PROVEN'||!['REVIEW_REQUIRED','BLOCKED_UNKNOWN_OR_COMPLEX_LICENSE'].includes(c.state))throw Error('RADAR_INVALID_CANDIDATE');
    return {repository:c.repository,engines:[...new Set(c.engines)],state:c.state};
  });
  const evidence={schema:'CAI_ACT_RADAR_EVIDENCE@1',sourceSha,observedAt:report.observedAt,candidates,metadataOnly:true,installAllowed:false,activationAllowed:false};
  return {...evidence,sha256:createHash('sha256').update(JSON.stringify(evidence)).digest('hex')};
}
export function verifyRadarEvidence(value,expectedSourceSha,expectedDigest){
  if(!value||value.sourceSha!==expectedSourceSha||value.sha256!==expectedDigest||!SHA.test(expectedSourceSha)||!/^[a-f0-9]{64}$/.test(expectedDigest||''))throw Error('RADAR_PIN_MISMATCH');
  const {sha256,...body}=value;
  if(createHash('sha256').update(JSON.stringify(body)).digest('hex')!==sha256||body.schema!=='CAI_ACT_RADAR_EVIDENCE@1'||body.metadataOnly!==true||body.installAllowed!==false||body.activationAllowed!==false||!Array.isArray(body.candidates)||body.candidates.length>120)throw Error('RADAR_INTEGRITY');
  return projectRadarEvidence({schema:'CAPITAL_AI_GROWTH_TOOL_RADAR@1',metadataOnly:true,automaticInstall:false,publicPublishAllowed:false,observedAt:body.observedAt,candidates:body.candidates.map(c=>({...c,installAllowed:false,activationAllowed:false,commercialRights:'NOT_PROVEN'}))},expectedSourceSha);
}
