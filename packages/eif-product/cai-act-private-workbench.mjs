/** Private UI projection. Public MCP must not register this catalog. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { ARCHITECTURE_GOVERNANCE_VOCABULARY } from '../../shared/architecture-governance-vocabulary.mjs';
import { nextLeitnerReview, LEITNER_INTERVAL_DAYS } from '../../shared/vocabulary-companion/core.mjs';
import { studioMarkup, promptXml, taskBrief, nextBrief, gieRoute, followUp, delivery, studyChoices, replayStudy, bindStudio, bindStudy } from '../../shared/cai-act-chat-learning.mjs';
import { masterSkills, routeMasterSkills } from './cai-act-master-skills.mjs';
import { reviewK01 } from './k01-interface.mjs';
import { template as baseTemplate, clientSource, hostLifecycle, projectSlots, projectReport, processTools, processClient, withProcessPanel, guidedMarkup, bindGuide, bindK01 } from './cai-act-private-workbench.assets.mjs';

import { generateEnterpriseBlueprint } from './enterpriseBlueprint.ts';
import { catalogDigest, reconcile } from './plugin-update-manager.mjs';

const VERSION='0.3.0+pilot.7';
const OWNER_BRAND_ICON_SHA256='92c60f27ce3b259889b846e5e7050a5524c8f638020ebed71a13e05cf8f746e5';
const MAX_OWNER_BRAND_BASE64=13000;
const TOOL='cai_act_open_private_workbench';
const PRESETS=Object.freeze({
  'schnellstart':{label:'Schnellstart',mode:'standard',domains:['PRODUCT'],skills:['prompt']},
  'evidence-first':{label:'Evidence First',mode:'review',domains:['TRUST','PRODUCT'],skills:['evidence','quality']},
  'enterprise-plan':{label:'Enterprise-Plan',mode:'enterprise',domains:['PRODUCT','PLATFORM','TRUST'],skills:['blueprint','engineering','governance']}
});
const presetSchema=Object.freeze({type:'string',enum:Object.freeze(Object.keys(PRESETS))});
const INPUT_SCHEMA=Object.freeze({type:'object',properties:Object.freeze({preset:presetSchema}),additionalProperties:false});
// Closed output contract for the read-only projection; no host authority implied.
const closed=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const digest={type:'string',pattern:'^[a-f0-9]{64}$'};
const fixed=value=>({type:typeof value,const:value});
const OUTPUT_SCHEMA_BASE=closed({
 resourceUri:{type:'string',pattern:'^ui://cai-act/private-workbench/[a-f0-9]{64}\\.html$'},
 uiDigest:digest,
 mode:{type:'string',enum:['PRIVATE_OWNER_PLANNING_ONLY','PRIVATE_LOCAL_PREVIEW']},
 execution:fixed('NOT_EXECUTED'),liveScores:fixed(false),
 update:closed({version:fixed(VERSION),catalogSha256:digest,inputSchemaSha256:digest,
 reconciliation:closed({state:fixed('RELEASE_NOT_PROVEN'),next:fixed('VERIFY_RELEASE'),execution:fixed('NOT_EXECUTED'),automaticHostRefresh:fixed(false),rollbackExecuted:fixed(false),additionalBudgetEur:fixed(0)})})
});
const OUTPUT_SCHEMA=Object.freeze({...OUTPUT_SCHEMA_BASE,properties:{...OUTPUT_SCHEMA_BASE.properties,preset:presetSchema}});
const MIME='text/html;profile=mcp-app';
const MANIFEST_URI='ui://cai-act/private-workbench/manifest.v1.json';
const sum=(v, enc='hex')=>createHash('sha256').update(v).digest(enc);
const read=name=>readFileSync(new URL(name,import.meta.url));
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,ks)=>object(v)&&Object.keys(v).every(k=>ks.includes(k));
const empty=v=>v===undefined||only(v,[]);
const acceptsArguments=v=>v===undefined||only(v,['preset'])&&(!Object.hasOwn(v,'preset')||
  typeof v.preset==='string'&&Object.hasOwn(PRESETS,v.preset));
const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const success=(id,result)=>({jsonrpc:'2.0',id,result});

// Host observations are supplied only by trusted readers. The manifest itself
// never grants a transport capability or triggers a refresh.
export function assessWorkbenchManifest(manifest, html, evidence={}) {
  const result=state=>Object.freeze({state,automaticHostRefresh:false});
  if(typeof html!=='string')return result('RESOURCE_INTEGRITY_FAILED');
  const digest=sum(html);
  if(manifest?.schema!=='CAI_ACT_DYNAMIC_UI_MANIFEST@1'||manifest.version!==1||
    manifest.resource?.sha256!==digest||manifest.resource?.mimeType!==MIME||
    manifest.resource?.bytes!==Buffer.byteLength(html)||
    manifest.resource?.uri!=='ui://cai-act/private-workbench/'+digest+'.html')
    return result('RESOURCE_INTEGRITY_FAILED');
  const release=evidence.release;
  if(release?.uiSha256!==digest||release?.catalogSha256!==manifest.catalogSha256)
    return result('RELEASE_NOT_PROVEN');
  const state=reconcile(evidence).state;
  if(state!=='CURRENT')return result(state);
  if(!/^[a-f0-9]{64}$/.test(evidence.host?.uiSha256??''))return result('HOST_UI_NOT_PROVEN');
  return result(evidence.host.uiSha256===digest?'CURRENT':'HOST_UI_STALE');
}

function blueprintProfiles() {
  const sources={core:['CAI-ACT'],development:['CAI-ACT','GIE'],learning:['CAI-ACT','LEARNING','NEWS']};
  return Object.fromEntries(Object.entries(sources).map(([profile,selected])=>{
    const snapshot=generateEnterpriseBlueprint(selected);
    return [profile,{
      sourceSha:snapshot.sourceSha,
      modules:snapshot.modules.map(({id,purpose,status,evidence})=>({
        id,purpose,status,evidence:evidence.map(({path,blobSha})=>({path,blobSha})),
      })),
      relations:snapshot.relations,
    }];
  }));
}

// The approved original is provisioned privately by the owner at runtime.
// No public URL, file path override or caller-controlled logo input.
function ownerBrandIcon(encoded) {
  if (typeof encoded!=='string'||encoded.length>MAX_OWNER_BRAND_BASE64) return null;
  const bytes=Buffer.from(encoded,'base64');
  return bytes.toString('base64')===encoded&&sum(bytes)===OWNER_BRAND_ICON_SHA256 ? bytes : null;
}

// Only omit repeated property names from the embedded tables. Rebuild all
// row fields locally without a fetch, eval or a change to the resource budget.
function compactRows(rows) {
  const keys=Object.keys(rows[0]);
  if(keys.some(k=>!/^[a-zA-Z]+$/.test(k)) || !rows.every(row=>JSON.stringify(Object.keys(row))===JSON.stringify(keys)))throw Error('WORKBENCH_ROWS');
  const args=keys.join(',');
  return JSON.stringify(rows.map(Object.values))+'.map((['+args+'])=>({'+args+'}))';
}

export function buildPrivateWorkbench({brandIconBase64=process.env.CAI_ACT_PRIVATE_BRAND_ICON_PNG_B64}={}) {
  const scorer=read('../../src/features/analysis/scorerMethodology.ts');
  const fallbackIcon=read('../../shared/cai-act-public-plugin/cai-act-icon.png');
  // Do not silently substitute altered model logic or unapproved brand bytes.
  if(sum(scorer)!=='4446df14cbbe45f53e507a84632e85cd2850f757e067e71294b6ddba479f1f8a'||
     sum(fallbackIcon)!=='804b71578e43d0b36d988d87a9d183ecde93496460211e158416c7ba7bc27f4b') throw Error('WORKBENCH_SOURCE_PIN');
  const icon=ownerBrandIcon(brandIconBase64)??fallbackIcon;
  // These are local observations, never release, deployment or host receipts.
  const inputSchemaSha256=sum(JSON.stringify(INPUT_SCHEMA));
  const update=Object.freeze({version:VERSION,catalogSha256:catalogDigest([{name:TOOL,schemaSha256:inputSchemaSha256}]),
    inputSchemaSha256,reconciliation:reconcile()});
  const setup='const efdBlueprint='+JSON.stringify(blueprintProfiles())+';\n';
  const template=guidedMarkup(studioMarkup(withProcessPanel(baseTemplate)));
  const glossary=ARCHITECTURE_GOVERNANCE_VOCABULARY;
  const cards=['lambda-architecture','event-sourcing','change-data-capture','materialized-view','backpressure',
    'data-contract','data-lineage','checkpointing'].map(id=>{
    const term=glossary.find(x=>x.id==='learning-'+id);
    return {term:term.term,answer:term.shortDefinition};
  });
  const studio=[gieRoute,followUp,delivery,studyChoices,replayStudy,nextLeitnerReview,bindStudio,bindStudy].map(fn=>fn.toString()).join('\n')+
    '\nconst DAY_MS=86400000,LEITNER_INTERVAL_DAYS='+JSON.stringify(LEITNER_INTERVAL_DAYS)+
    ',starterCards='+JSON.stringify(cards)+',bridge=delivery();\n'+
    'let activeDomains=[...new Set(masterCatalog.map(s=>s.domain))];\n';
  const client=clientSource.replace(/^const analyticsInventory=(\[.*\]);$/m,
    (_,data)=>'const analyticsInventory='+compactRows(JSON.parse(data))+';');
  const source=(setup+stripTypeScriptTypes(scorer.toString('utf8')).replace(/^export\s+(?=(?:const|function)\b)/gm,'')+'\n'+
    'const privatePresets='+JSON.stringify(PRESETS)+';\nconst masterSkills='+compactRows(masterSkills)+';\nconst masterCatalog=masterSkills;\n'+routeMasterSkills.toString()+'\n'+studio+client+'\n'+
    projectSlots.toString()+'\n'+projectReport.toString()+'\n'+processTools.toString()+'\n'+processClient+'\n'+bindGuide.toString()+'\nbindGuide();\n'
    +[reviewK01,promptXml,taskBrief,nextBrief,bindK01].map(fn=>fn.toString()).join('\n')+'\nbindK01();\n'+hostLifecycle);
  // Remove indentation only where it cannot change multiline string values.
  const compact=source.includes('`') || /\\\r?\n/.test(source) ? source : source.replace(/^[ \t]+/gm,'');
  const code=compact.replace(/<\/script/gi,'<\\/script');
  const style=template.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if(!style||['__STYLE_HASH__','__HASH__','__ICON__','__JS__','__VERSION__'].some(x=>template.split(x).length!==2))throw Error('WORKBENCH_TEMPLATE');
  const html=template.replace('__STYLE_HASH__',sum(style,'base64')).replace('__HASH__',sum(code,'base64'))
    .replace('__VERSION__',VERSION).replace('__ICON__',icon.toString('base64')).replace('__JS__',()=>code);
  if(Buffer.byteLength(html)>151_000)throw Error('WORKBENCH_SIZE');
  const sha256=sum(html);
  return Object.freeze({html,sha256,update,uri:'ui://cai-act/private-workbench/'+sha256+'.html'});
}

export function createPrivateWorkbenchCatalog({ hosted = false } = {}) {
  const {html,sha256,uri,update}=buildPrivateWorkbench();
  const manifest={schema:'CAI_ACT_DYNAMIC_UI_MANIFEST@1',version:1,workbenchVersion:VERSION,
    resource:{uri,sha256,bytes:Buffer.byteLength(html),mimeType:MIME},
    catalogSha256:update.catalogSha256,reconciliation:update.reconciliation,
    host:{completion:'NOT_PROVEN',transport:'MANUAL_ONLY',automaticRefresh:false}};
  const manifestText=JSON.stringify(manifest);
  const resources=()=>[resource(),{uri:MANIFEST_URI,name:'CAI-ACT UI Manifest v1',mimeType:'application/json'}];
  const resource=()=>({uri,name:'CAI-ACT · Privater Workbench',mimeType:MIME});
  const securitySchemes=[{type:'oauth2',scopes:['openid']}];
  const tool=()=>({
    name:TOOL,title:'Privaten CAI-ACT Workbench öffnen',
    description:'Private Action-Intelligence-Workbench öffnen. Optional auf Nutzerwunsch eine Vorlage vorschlagen: schnellstart, evidence-first oder enterprise-plan. Keine automatische Übernahme, Ausführung oder Sendung.',
    inputSchema:INPUT_SCHEMA,outputSchema:OUTPUT_SCHEMA,
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    ...(hosted ? {securitySchemes} : {}),
    _meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri,'cai-act/manifest':{uri:MANIFEST_URI,sha256:sum(manifestText)},...(hosted ? {securitySchemes} : {})},
  });
  const readResource=(requested=uri)=>requested===MANIFEST_URI?{contents:[{...resources()[1],text:manifestText}]}:({contents:[{...resource(),text:html,_meta:{ui:{prefersBorder:true,
        csp:{connectDomains:[],resourceDomains:[],frameDomains:[],baseUriDomains:[]}}}}]});
  const callTool=(args)=>{
    if(!acceptsArguments(args))throw Error('WORKBENCH_INVALID_ARGUMENTS');
    const preset=args?.preset;
    const message=preset?'Vorlage „'+PRESETS[preset].label+'“ vorgeschlagen. Bitte in der Workbench prüfen und übernehmen. Nichts ausgeführt.':
      'Private Action-Intelligence-Workbench geöffnet. Aufgabe und Folgeprompt lokal vorbereiten. Nichts ausgeführt.';
    return {content:[{type:'text',text:message}],
      structuredContent:{resourceUri:uri,uiDigest:sha256,mode:hosted?'PRIVATE_OWNER_PLANNING_ONLY':'PRIVATE_LOCAL_PREVIEW',
        execution:'NOT_EXECUTED',liveScores:false,update,...(preset?{preset}:{})}};
  };
  return Object.freeze({name:TOOL,uri,manifestUri:MANIFEST_URI,tool,resource,resources,readResource,callTool,acceptsArguments});
}

export function createPrivateWorkbenchHandler() {
  const {name,uri,manifestUri,tool,resources,readResource,callTool,acceptsArguments}=createPrivateWorkbenchCatalog();
  let phase=0;
  return req=>{
    if(!only(req,['jsonrpc','id','method','params'])||req.jsonrpc!=='2.0'||typeof req.method!=='string'||
       (Object.hasOwn(req,'id')&&!(typeof req.id==='string'&&req.id.length>0&&req.id.length<=128||Number.isSafeInteger(req.id))))
      return error(null,-32600,'Invalid request');
    const {id,method,params}=req;
    if(id===undefined){
      if(method==='notifications/initialized'&&phase===1&&empty(params))phase=2;
      return null;
    }
    const ok=result=>success(id,result);
    if(method==='initialize'&&phase===0){
      if(!only(params,['protocolVersion','clientInfo','capabilities','_meta'])||
         typeof params.protocolVersion!=='string'||!params.protocolVersion||
         !object(params.clientInfo)||typeof params.clientInfo.name!=='string'||
         typeof params.clientInfo.version!=='string'||!object(params.capabilities))return error(id,-32602,'Invalid params');
      phase=1;
      return ok({protocolVersion:['2025-11-25','2025-06-18','2025-03-26'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',
        capabilities:{tools:{},resources:{}},serverInfo:{name:'cai-act-private-workbench',version:VERSION}});
    }
    if(method==='ping')return empty(params)?ok({}):error(id,-32602,'Invalid params');
    if(phase!==2)return error(id,-32000,'Not initialized');
    if(method==='tools/list')return only(params??{},['_meta'])?ok({tools:[tool()]}):error(id,-32602,'Invalid params');
    if(method==='resources/list')return only(params??{},['_meta'])?ok({resources:resources()}):error(id,-32602,'Invalid params');
    if(method==='resources/templates/list')return only(params??{},['_meta'])?ok({resourceTemplates:[]}):error(id,-32602,'Invalid params');
    if(method==='resources/read'){
      if(!only(params,['uri','_meta'])||![uri,manifestUri].includes(params.uri))return error(id,-32602,'Unknown resource');
      return ok(readResource(params.uri));
    }
    if(method==='tools/call'){
      if(!only(params,['name','arguments','_meta'])||params.name!==name||!acceptsArguments(params.arguments))return error(id,-32602,'Unknown tool or invalid arguments');
      return ok(callTool(params.arguments));
    }
    return error(id,-32601,'Method not found');
  };
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    if(process.argv.length!==3||process.argv[2]!=='--local-private-preview')throw Error('LOCAL_OPT_IN_REQUIRED');
    const {runStdio}=await import('./stdio.mjs');
    await runStdio(createPrivateWorkbenchHandler());
  }catch{
    process.stderr.write('CAI_ACT_PRIVATE_WORKBENCH_UNAVAILABLE\n');
    process.exitCode=2;
  }
}
