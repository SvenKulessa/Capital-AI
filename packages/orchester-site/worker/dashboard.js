// Read-only evidence projection. No provider credentials, queue, storage or transport.
export const REPO = 'SvenKulessa/Capital-AI';
export const STAGES = ['CODE','CI','MERGE','DEPLOYMENT','RUNTIME'];
export const SCHEMA = 'CAI_EIF_INTEGRATION_EVIDENCE@1';
const SHA = /^[a-f0-9]{40}$/;
const PINNED_PRS = [1216,1229,1231];
const ORIGINS = {'Docker Security Gate':15368,'Domain Governance':15368,CodeQL:57789};
const REQUIRED = Object.keys(ORIGINS);
const ROOT = 'https://api.github.com/repos/' + REPO;
const GITHUB = 'https://github.com/' + REPO;
export const SECURITY = [
 ['SEC01','HIGH','Fehlende authentifizierte Zielchat-Identität'],
 ['SEC02','HIGH','SHA256 bindet Referenz-, nicht tatsächliche Artefaktbytes'],
 ['SEC03','HIGH','Persistierter ACK beweist keine Chat-Ausführung/Empfang durch A'],
 ['SEC04','MEDIUM','Callback-Host geschützt, aber Endpoint-Bindung/HTTPS-Abnahme fehlen'],
 ['SEC05','MEDIUM','Race zwischen Subscription-Verifikation und Unsubscribe'],
 ['SEC06','MEDIUM','Fehlende Retention/Quoten/Bereinigung'],
 ['SEC07','MEDIUM','Commit vor Webhook ohne persistente Outbox/vollständige Recovery'],
].map(([id,severity,finding])=>({id,severity,finding,state:'OPEN',source:GITHUB+'/pull/1229#issuecomment-7671132926',observedOn:'2026-12-13'}));
const SPEC = [
 {id:'CAI-ACT',name:'CAI-ACT in CAI-EIF',subtitle:'Governance & Action Intelligence',pr:1216,extra:['packages/eif-product/enterpriseBlueprint.ts','packages/eif-product/cai-act-app.mjs']},
 {id:'GIE',name:'GIE',subtitle:'Growth Intelligence'},
 {id:'VIE',name:'VIE',subtitle:'Visual Intelligence'},
 {id:'SOCIAL',name:'Social Platform Engine',subtitle:'Content, Assets & Distribution'},
 {id:'AB',name:'A ↔ B Transport',subtitle:'Authentifizierter Pilot',pr:1229,extra:['shared/cai-act-events.mjs','server/cai-act-events.test.mjs']},
];
const proof=(state,reason,refs=[])=>({state,reason,refs});
const unknown=reason=>proof('NOT_PROVEN',reason);
export function calculateProgress(criteria,fullAcceptance=false,blocked=false){
 if(!Array.isArray(criteria)||criteria.length!==5||criteria.some((c,i)=>c.stage!==STAGES[i]||!['VERIFIED','PARTIAL','BLOCKED','NOT_PROVEN'].includes(c.state)))throw Error('INVALID_CRITERIA');
 const accepted=criteria.filter(c=>c.state==='VERIFIED').length;
 const missing=criteria.filter(c=>c.state==='NOT_PROVEN').length;
 return {verified:accepted,required:5,unknown:missing,percent:Math.floor(accepted*100/5),status:blocked?'BLOCKED':accepted===5&&fullAcceptance?'COMPLETED':accepted?'PARTIAL':'NOT_PROVEN',fullAcceptance};
}
function pathMap(tree){return new Map((tree?.truncated?[]:tree?.tree??[]).filter(x=>x.type==='blob'&&typeof x.path==='string'&&SHA.test(x.sha)).map(x=>[x.path,x.sha]));}
function sourceUrl(sha,path){return GITHUB+'/blob/'+sha+'/'+path.split('/').map(encodeURIComponent).join('/');}
export function resolveRuleset(raw){
 const rules=raw?.rules?.filter(r=>r.type==='required_status_checks');
 const names=rules?.[0]?.parameters?.required_status_checks;
 if(raw?.id!==24259174||raw.enforcement!=='active'||raw.target!=='branch'||!raw.conditions?.ref_name?.include?.includes('refs/heads/main')||rules?.length!==1
  ||!Array.isArray(names)||names.length!==REQUIRED.length||!REQUIRED.every(n=>names.some(x=>x.context===n&&(x.integration_id==null||x.integration_id===ORIGINS[n]))))return null;
 return REQUIRED;
}
function checkCI(raw,sha,required){
 if(!required)return unknown('Aktive Pflichtchecks nicht eindeutig bestätigt.');
 if(!SHA.test(sha??'')||!Array.isArray(raw?.check_runs)||!Number.isSafeInteger(raw.total_count)||raw.total_count>raw.check_runs.length)return unknown('Checks fehlen oder Pagination ist unvollständig.');
 const checks=required.map(name=>raw.check_runs.filter(c=>c.name===name&&c.head_sha===sha&&c.app?.id===ORIGINS[name]));
 if(checks.some(x=>x.length!==1))return unknown('Alle Pflichtchecks müssen eindeutig am selben SHA und mit erwartetem App-Ursprung vorliegen.');
 const list=checks.flat();
 const refs=list.map(c=>GITHUB+'/runs/'+c.id);
 if(list.some(c=>c.status==='completed'&&!['success'].includes(c.conclusion)))return proof('BLOCKED','Mindestens ein Required Check ist fehlgeschlagen oder nicht erfolgreich.',refs);
 if(list.some(c=>c.status!=='completed'))return proof('PARTIAL','Native CI läuft; kein PASS abgeleitet.',refs);
 return proof('VERIFIED','Docker Security Gate, Domain Governance und CodeQL am exakten SHA erfolgreich.',refs);
}
export function parseCatalog(text){
 if(typeof text!=='string'||text.length>262144)throw Error('INVALID_CATALOG');
 const match=text.match(/export const MODULE_CATALOG = (\[[\s\S]*?\]) as const;/);
 const data=match&&JSON.parse(match[1]);
 if(!Array.isArray(data)||data.length>30)throw Error('INVALID_CATALOG');
 for(const row of data){if(typeof row.id!=='string'||!Array.isArray(row.evidence)||row.evidence.length>50||row.evidence.some(e=>typeof e.path!=='string'||!/^([A-Za-z0-9_.@-]+\/)*[A-Za-z0-9_.@-]+$/.test(e.path)||e.path.split('/').some(s=>s==='..')))throw Error('INVALID_CATALOG');}
 return data;
}
function validPR(p,n){return !!p&&p.number===n&&p.head?.repo?.full_name===REPO&&p.base?.repo?.full_name===REPO&&p.base.ref==='main'&&SHA.test(p.head?.sha??'')&&['open','closed'].includes(p.state)&&typeof p.merged==='boolean';}
export function workflowSummary(raw,pr){
 if(!Array.isArray(raw?.workflow_runs)||!Number.isSafeInteger(raw.total_count)||raw.total_count!==raw.workflow_runs.length)return null;
 const latest=new Map();
 for(const r of raw.workflow_runs){
  if(r.event!=='pull_request')continue;
  if(r.head_sha!==pr.head.sha||r.head_repository?.full_name!==REPO||!r.pull_requests?.some(p=>p.number===pr.number)
    ||!Number.isSafeInteger(r.workflow_id)||!Number.isSafeInteger(r.id))return null;
  if(!latest.has(r.workflow_id)||latest.get(r.workflow_id).id<r.id)latest.set(r.workflow_id,r);
 }
 const rows=[...latest.values()];
 return rows.length?{total:rows.length,passed:rows.filter(r=>r.status==='completed'&&r.conclusion==='success').length}:null;
}
export function projectDashboard(input){
 const main=SHA.test(input.mainSha??'')?input.mainSha:null;
 const mainPaths=pathMap(input.mainTree);
 const engines=SPEC.map(spec=>{
  const pr=input.prs?.[spec.pr];
  const bound=validPR(pr,spec.pr);
  const candidate=spec.pr&&!bound?null:bound&&!pr.merged?pr.head.sha:main;
  const tree=spec.pr&&!bound?null:bound&&!pr.merged?input.prTrees?.[spec.pr]:input.mainTree;
  const paths=pathMap(tree);
  const catalogRow=input.catalog?.find(x=>x.id===spec.id);
  const requirements=[...new Set([...(catalogRow?.evidence?.map(x=>x.path)??[]),...(spec.extra??[])])];
  const sourceRequirements=spec.id==='SOCIAL'&&input.socialGate?.schemaVersion==='SOCIAL_ENGINE_COMPLETION_GATE@1'
   ? [...new Set([...(input.socialGate.requiredRuntimeArtifacts??[]),...(input.socialGate.requiredRendererArtifacts??[]),...(input.socialGate.requiredEvidenceArtifacts??[])])]:requirements;
  const refs=sourceRequirements.map(path=>({path,sha:paths.get(path)??null,state:paths.has(path)?'VERIFIED':'NOT_PROVEN',url:candidate?sourceUrl(candidate,path):null}));
  const policyPaths=['AGENTS.md','.agents/app.prompt.json','.agents/skills/registry.json'];
  const policyBound=main&&policyPaths.every(p=>mainPaths.has(p));
  const contractBound=spec.id==='AB'||!!catalogRow&&(spec.id!=='SOCIAL'||input.socialGate?.schemaVersion==='SOCIAL_ENGINE_COMPLETION_GATE@1');
  const code=contractBound&&refs.length&&refs.every(x=>x.state==='VERIFIED')&&policyBound
   ?proof('VERIFIED','Vertraglich referenzierte Quellen vorhanden; belegt Quellumfang, keine vollständige Funktionsabnahme.',refs.map(x=>x.url))
   :unknown('Referenzierte Quellen oder Root-/Registry-Bindung unvollständig.');
  const ci=checkCI(bound&&!pr.merged?input.prChecks?.[spec.pr]:input.mainChecks,candidate,input.requiredChecks);
  const merge=spec.pr? !bound?unknown('PR-Metadaten nicht bestätigt.'):pr.merged&&SHA.test(pr.merge_commit_sha??'')&&input.mergeAncestry?.[spec.pr]===true&&mainPaths.size?proof('VERIFIED','PR-Merge bestätigt; aktuelle Main-Quellen separat gelesen.',[GITHUB+'/pull/'+spec.pr]):pr.merged?unknown('PR-Merge gemeldet; Main-Ancestry nicht bestätigt.'):proof('BLOCKED','Kandidat ist nicht gemergt.',[GITHUB+'/pull/'+spec.pr])
   :refs.length&&refs.every(x=>mainPaths.has(x.path))&&policyBound?proof('VERIFIED','Referenzierte Quellen auf dem frisch gelesenen Main; keine Aussage über spätere offene PRs.',[GITHUB+'/commit/'+main]):unknown('Aktuelle Main-Integration nicht belegt.');
  const deployment=unknown('Kein autorisierter komponentenspezifischer Provider-Deploy-/Image-Readback. Health-SHA genügt nicht.');
  const runtime=unknown(spec.id==='AB'?'Getrennte Zielchats, Live-Roundtrip und ausgeführter ACK fehlen.':'Kein vollständiger Engine-Abnahme-Receipt aus der geschützten CAI-EIF-Schnittstelle.');
  const criteria=[code,ci,merge,deployment,runtime].map((c,i)=>({stage:STAGES[i],...c}));
  const declaredBlock=spec.id==='SOCIAL'&&input.socialGate?.currentEvaluation?.result==='BLOCKED';
  return {...spec,sourceSha:candidate,mainSha:main,criteria,sources:refs,progress:calculateProgress(criteria,false,spec.id==='AB'||declaredBlock),contract:spec.id==='SOCIAL'?'CAPITAL-AI-GROWTH/social-engine-completion-gate.json':'packages/eif-product/enterpriseBlueprint.ts',contractUrl:main?sourceUrl(main,spec.id==='SOCIAL'?'CAPITAL-AI-GROWTH/social-engine-completion-gate.json':'packages/eif-product/enterpriseBlueprint.ts'):null,acceptance:spec.id==='SOCIAL'?(input.socialGate?.passDefinition??[]):['Quellumfang gemäß MODULE_CATALOG und Root-/Registry-Bindung','Alle aktiven Pflichtchecks am selben Komponenten-SHA','Aktuelle Main-Integration oder explizit bestätigter Kandidaten-Merge','Komponentenspezifische Deployment-/Image-Provenienz','Vollständige Runtime-Abnahme mit Autoritäts- und Sicherheitsnachweisen'],declaredBlockers:declaredBlock?(input.socialGate.currentEvaluation.blockers??[]):[]};
 });
 const trackedPRs=PINNED_PRS.map(n=>{
  const p=input.prs?.[n];
  if(!validPR(p,n))return {number:n,url:GITHUB+'/pull/'+n,state:'NOT_PROVEN',headSha:null,workflows:null,required:'NOT_PROVEN'};
  return {number:n,url:GITHUB+'/pull/'+n,state:p.merged?'MERGED':p.state==='closed'?'CLOSED':p.draft?'DRAFT':'OPEN',
   headSha:p.head.sha,workflows:workflowSummary(input.prWorkflows?.[n],p),required:checkCI(input.prChecks?.[n],p.head.sha,input.requiredChecks).state};
 });
 return {schema:SCHEMA,trackedPRs,taskId:'CAI-ORCHESTER-SITE-INTEGRATION-E04',observedAt:input.observedAt??null,mainSha:main,method:{version:'EVIDENCE_STAGE_COVERAGE@1',description:'Nachweisquote = VERIFIED-Kriterien / 5. Alle fünf Kategorien zählen gleich. Unbekannte Kriterien bleiben im Nenner. Keine Zeit-, Aufwands- oder Gesamtsystemschätzung. COMPLETED erfordert zusätzlich die vollständige Engine-Abnahme.',denominator:5},engines,security:SECURITY,openPRs:input.openPRs??[],prInventoryComplete:input.prInventoryComplete===true,sources:input.sourceStatus??[],health:input.health??null,roundtrip:{status:'NOT_PROVEN',ack:'NOT_PROVEN',targetA:'NOT_PROVEN',targetB:'NOT_PROVEN',source:GITHUB+'/pull/1229#issuecomment-7671132926'},hosting:{remaining:'NOT_PROVEN',diskGb:5,note:'5 GB ist die konfigurierte Render-Disk, kein Sites-Restkontingent. Der Sites-Connector liefert keinen Kontingent-Restwert.'},activation:'HOLD',privateReadback:{status:'NOT_PROVEN',path:'/api/profile/growth-intelligence/engine-readback',reason:'Bestehender Owner-Endpunkt benötigt eigene autorisierte Sitzung. Keine Site-Cookies oder Identitäten dorthin weitergereicht.'},policy:policyPathsFrom(mainPaths,main)};
}
function policyPathsFrom(paths,sha){return ['AGENTS.md','.agents/app.prompt.json','.agents/skills/registry.json'].map(path=>({path,blob:paths.get(path)??null,url:sha?sourceUrl(sha,path):null}));}
async function boundedJSON(url,fetchImpl){
 const u=new URL(url);
 if(!(u.origin==='https://api.github.com'&&u.pathname.startsWith('/repos/'+REPO+'/'))&&url!=='https://capital-ai-uvsl.onrender.com/healthz')throw Error('DESTINATION_DENIED');
 const response=await fetchImpl(url,{headers:{Accept:'application/vnd.github+json','User-Agent':'CAI-Orchester-ReadOnly'},redirect:'error',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error(response.status===403||response.status===429?'PROVIDER_RATE_OR_ACCESS_LIMIT':'PROVIDER_HTTP_'+response.status);
 const reader=response.body?.getReader();if(!reader)throw Error('EMPTY_RESPONSE');const parts=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2097152){await reader.cancel();throw Error('RESPONSE_TOO_LARGE');}parts.push(value);}
 const data=new Uint8Array(size);let offset=0;for(const p of parts){data.set(p,offset);offset+=p.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
}
export async function collectDashboard(fetchImpl=fetch){
 const sourceStatus=[];
 const get=async(path,label)=>{try{const data=await boundedJSON(ROOT+path,fetchImpl);sourceStatus.push({name:label,state:'VERIFIED',reason:'GitHub read-only API'});return data;}catch(error){sourceStatus.push({name:label,state:'NOT_PROVEN',reason:error.message});return null;}};
 const branch=await get('/branches/main','Main');
 const main=branch?.commit?.sha;
 if(!SHA.test(main??''))throw Error('MAIN_READ_FAILED');
 const [tree,checks,catalogData,socialData,ruleData,...prs]=await Promise.all([
  get('/git/trees/'+main+'?recursive=1','Main-Tree'),get('/commits/'+main+'/check-runs?per_page=100&filter=latest','Main CI'),
  get('/contents/packages/eif-product/enterpriseBlueprint.ts?ref='+main,'Engine-Katalog'),get('/contents/CAPITAL-AI-GROWTH/social-engine-completion-gate.json?ref='+main,'Social-Abnahmevertrag'),
  get('/rulesets/24259174','Main-Ruleset'),
  ...PINNED_PRS.map(n=>get('/pulls/'+n,'PR #'+n))
 ]);
 if(tree?.truncated||!Array.isArray(tree?.tree))throw Error('MAIN_TREE_INCOMPLETE');
 const text=x=>{if(x?.encoding!=='base64'||typeof x.content!=='string'||x.content.length>400000)throw Error('INVALID_SOURCE_CONTENT');return new TextDecoder().decode(Uint8Array.from(atob(x.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));};
 let catalog=null,socialGate=null;
 try{catalog=parseCatalog(text(catalogData));}catch{sourceStatus.push({name:'Engine-Katalogschema',state:'NOT_PROVEN',reason:'Nicht lesbar oder Schema geändert.'});}
 try{socialGate=JSON.parse(text(socialData));}catch{sourceStatus.push({name:'Social-Vertragsschema',state:'NOT_PROVEN',reason:'Nicht lesbar oder Schema geändert.'});}
 const requiredChecks=resolveRuleset(ruleData);
 if(!requiredChecks)sourceStatus.push({name:'Main-Pflichtchecks',state:'NOT_PROVEN',reason:'Regelsatz fehlt oder weicht von den erwarteten Pflichtchecks ab.'});
 const prMap=Object.fromEntries(PINNED_PRS.map((n,i)=>[n,prs[i]]));
 const prTrees={},prChecks={},prWorkflows={},mergeAncestry={};
 await Promise.all(PINNED_PRS.map(async n=>{
  const p=prMap[n];if(!validPR(p,n))return;
  const sha=p.head.sha;
  [prTrees[n],prChecks[n],prWorkflows[n]]=await Promise.all([
   n===1231?null:get('/git/trees/'+sha+'?recursive=1','Quellen PR #'+n),
   get('/commits/'+sha+'/check-runs?per_page=100&filter=latest','Pflichtchecks PR #'+n),
   get('/actions/runs?event=pull_request&head_sha='+sha+'&per_page=100','Workflows PR #'+n)]);
 }));
 for(const n of [1216,1229]){const p=prMap[n];if(p?.merged&&SHA.test(p.merge_commit_sha??'')){const c=await get('/compare/'+p.merge_commit_sha+'...'+main,'Main-Ancestry PR #'+n);mergeAncestry[n]=c?.merge_base_commit?.sha===p.merge_commit_sha&&c?.behind_by===0;}}
 let openPRs=[],prInventoryComplete=false;
 for(let page=1;page<=3;page++){const rows=await get('/pulls?state=open&per_page=100&page='+page,'Offene PRs Seite '+page);if(!Array.isArray(rows))break;openPRs.push(...rows.filter(p=>Number.isSafeInteger(p.number)&&SHA.test(p.head?.sha??'')).map(p=>({number:p.number,title:String(p.title).slice(0,200),headSha:p.head.sha,draft:p.draft===true,url:GITHUB+'/pull/'+p.number})));if(rows.length<100){prInventoryComplete=true;break;}}
 let health=null;
 try{const h=await boundedJSON('https://capital-ai-uvsl.onrender.com/healthz',fetchImpl);const reported=h.runtimeIdentity?.sourceSha??h.renderGitBuildIdentity?.sourceSha??h.buildIdentity?.sourceSha;health={state:'HTTP_RECEIVED',reportedSha:SHA.test(reported??'')?reported:null,attestation:'NOT_PROVEN',reason:'Selbstauskunft des Health-Endpunkts; kein Engine-Abnahme-Receipt.'};sourceStatus.push({name:'Render /healthz',state:'PARTIAL',reason:health.reason});}catch(error){sourceStatus.push({name:'Render /healthz',state:'NOT_PROVEN',reason:error.message});}
 // Confirm PR identities even if the bounded open inventory could not be completed.
 await Promise.all(PINNED_PRS.map(async n=>{
  const before=prMap[n];if(!validPR(before,n))return;
  const after=await get('/pulls/'+n,'HEAD-Readback PR #'+n);
  if(!validPR(after,n)||after.head.sha!==before.head.sha||after.state!==before.state||after.merged!==before.merged||after.draft!==before.draft||after.merge_commit_sha!==before.merge_commit_sha){
   prMap[n]=null;
   sourceStatus.push({name:'PR #'+n,state:'NOT_PROVEN',reason:'PR-Identität änderte sich oder konnte nicht erneut bestätigt werden.'});
  }
 }));
 // Prevent a mixed-main refresh from presenting one coherent current projection.
 const after=await get('/branches/main','Main-Readback');if(after?.commit?.sha!==main)throw Error('MAIN_CHANGED_OR_READBACK_FAILED');
 return projectDashboard({mainSha:main,mainTree:tree,mainChecks:checks,catalog,socialGate,prs:prMap,prTrees,prChecks,prWorkflows,requiredChecks,mergeAncestry,openPRs,prInventoryComplete,sourceStatus,health,observedAt:new Date().toISOString()});
}
