// Read-only dashboard projection; adapter is trusted server-owned, never browser supplied.
const HOME="https://capital-ai.online/agent-race", SCHEMA="CAPITAL_AI_AGENT_RACE_DASHBOARD@1", RACE="race-preview-001";
export function socialChallenge(){
 return {id:'social-dual-001',title:'Social Challenge · zwei Plattformen',minimumDistinctPlatforms:2,channels:['INSTAGRAM','YOUTUBE'],hashtag:'#Agentrunner',homepage:HOME,avatarRequirements:['Eigener freigegebener Runner-Name','Originales Universe-7-Motiv','Homepage als sichtbare URL; klickbarer Link im Profil oder Beitrag, soweit unterstützt','Keine fremden Figuren oder personenbezogenen Daten ohne Rechte'],state:'DRAFT_ONLY',publicationAllowed:false,points:null};
}
export async function getRaceDashboard({readAggregate,now=Date.now}={}){
 const empty={schema:SCHEMA,state:'NOT_PROVEN',registered:null,active:null,activeWindowSeconds:300,observedAt:null,challenge:socialChallenge()};
 try{
  if(typeof readAggregate!=='function')return empty;
  const v=await readAggregate(Object.freeze({raceId:RACE}));
  const t=now();if(!Number.isSafeInteger(t))return empty;
  if(v?.raceId!==RACE||v.scope!=='PRODUCTION_RUNTIME'||v.verified!==true||v.publicAggregateAuthorized!==true||v.activeWindowSeconds!==300||!Number.isSafeInteger(v.registered)||v.registered<0||!Number.isSafeInteger(v.active)||v.active<0||v.active>v.registered||!Number.isSafeInteger(v.observedAt)||v.observedAt>t||t-v.observedAt>60000)return empty;
  return {...empty,state:'VERIFIED',registered:v.registered,active:v.active,observedAt:v.observedAt};
 }catch{return empty}
}
export function buildRaceSocialDraft({name,avatarSha256,videoSha256}={}){
 if(typeof name!=='string'||name!==name.normalize('NFKC').trim()||! /^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,39}$/u.test(name)||! /^[a-f0-9]{64}$/.test(avatarSha256??'')||! /^[a-f0-9]{64}$/.test(videoSha256??''))throw Error('RACE_SOCIAL_DRAFT_INVALID');
 const caption=name+' · CAPITAL-AI Agent Race · #Agentrunner #AgentRace #Universe7 · '+HOME+' · Fiktive Spielchallenge.';
 return {schema:'CAPITAL_AI_AGENT_RACE_SOCIAL_DRAFT@1',challengeId:'social-dual-001',name,homepage:HOME,state:'DRAFT_ONLY',publicationAllowed:false,providerCalls:0,identityVerified:false,requiredDistinctPlatforms:2,posts:[{channel:'INSTAGRAM',mediaType:'image/png',assetSha256:avatarSha256,caption},{channel:'YOUTUBE',mediaType:'video/mp4',assetSha256:videoSha256,title:name+' · #Agentrunner',description:caption}],requirements:['Server-bound runner ownership','VIE asset rights and hash readback','Provider scopes and channel approval','Atomic delivery reservation and budget reconciliation','Two distinct provider completion readbacks']};
}
