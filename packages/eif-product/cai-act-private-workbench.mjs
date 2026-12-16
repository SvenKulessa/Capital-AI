/** Private UI projection. Public MCP must not register this catalog. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';
import { template, clientSource, hostLifecycle } from './cai-act-private-workbench.assets.mjs';

import { generateEnterpriseBlueprint } from './enterpriseBlueprint.ts';
import { catalogDigest, reconcile } from './plugin-update-manager.mjs';

const VERSION='0.2.1';
const TOOL='cai_act_open_private_workbench';
const INPUT_SCHEMA=Object.freeze({type:'object',properties:Object.freeze({}),additionalProperties:false});
// Closed output contract for the read-only projection; no host authority implied.
const closed=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const digest={type:'string',pattern:'^[a-f0-9]{64}$'};
const fixed=value=>({type:typeof value,const:value});
const OUTPUT_SCHEMA=closed({
 resourceUri:{type:'string',pattern:'^ui://cai-act/private-workbench/[a-f0-9]{64}\\.html$'},
 uiDigest:digest,
 mode:{type:'string',enum:['PRIVATE_OWNER_PLANNING_ONLY','PRIVATE_LOCAL_PREVIEW']},
 execution:fixed('NOT_EXECUTED'),liveScores:fixed(false),
 update:closed({version:fixed(VERSION),catalogSha256:digest,inputSchemaSha256:digest,
 reconciliation:closed({state:fixed('RELEASE_NOT_PROVEN'),next:fixed('VERIFY_RELEASE'),execution:fixed('NOT_EXECUTED'),automaticHostRefresh:fixed(false),rollbackExecuted:fixed(false),additionalBudgetEur:fixed(0)})})
});
const MIME='text/html;profile=mcp-app';
const sum=(v, enc='hex')=>createHash('sha256').update(v).digest(enc);
const read=name=>readFileSync(new URL(name,import.meta.url));
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,ks)=>object(v)&&Object.keys(v).every(k=>ks.includes(k));
const empty=v=>v===undefined||only(v,[]);
const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const success=(id,result)=>({jsonrpc:'2.0',id,result});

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

export function buildPrivateWorkbench() {
  const scorer=read('../../src/features/analysis/scorerMethodology.ts');
  const icon=read('../../shared/cai-act-public-plugin/cai-act-icon.png');
  // Do not silently substitute altered model logic or unapproved brand bytes.
  if(sum(scorer)!=='4446df14cbbe45f53e507a84632e85cd2850f757e067e71294b6ddba479f1f8a'||
     sum(icon)!=='804b71578e43d0b36d988d87a9d183ecde93496460211e158416c7ba7bc27f4b') throw Error('WORKBENCH_SOURCE_PIN');
  // These are local observations, never release, deployment or host receipts.
  const inputSchemaSha256=sum(JSON.stringify(INPUT_SCHEMA));
  const update=Object.freeze({version:VERSION,catalogSha256:catalogDigest([{name:TOOL,schemaSha256:inputSchemaSha256}]),
    inputSchemaSha256,reconciliation:reconcile()});
  const setup='const efdBlueprint='+JSON.stringify(blueprintProfiles())+';\n'+
    'const efdUpdate='+JSON.stringify(update)+';\n';
  const code=(setup+stripTypeScriptTypes(scorer.toString('utf8')).replace(/^export\s+(?=(?:const|function)\b)/gm,'')+'\n'+
    clientSource+'\n'+hostLifecycle).replace(/<\/script/gi,'<\\/script');
  const style=template.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if(!style||['__STYLE_HASH__','__HASH__','__ICON__','__JS__','__VERSION__'].some(x=>template.split(x).length!==2))throw Error('WORKBENCH_TEMPLATE');
  const html=template.replace('__STYLE_HASH__',sum(style,'base64')).replace('__HASH__',sum(code,'base64'))
    .replace('__VERSION__',VERSION).replace('__ICON__',icon.toString('base64')).replace('__JS__',()=>code);
  if(Buffer.byteLength(html)>150_000)throw Error('WORKBENCH_SIZE');
  const sha256=sum(html);
  return Object.freeze({html,sha256,update,uri:'ui://cai-act/private-workbench/'+sha256+'.html'});
}

export function createPrivateWorkbenchCatalog({ hosted = false } = {}) {
  const {html,sha256,uri,update}=buildPrivateWorkbench();
  const resource=()=>({uri,name:'CAI-ACT · Privater Workbench',mimeType:MIME});
  const securitySchemes=[{type:'oauth2',scopes:['openid']}];
  const tool=()=>({
    name:TOOL,title:'Privaten CAI-ACT Workbench öffnen',
    description:'Privaten Evidence-First-Workbench mit Prompt, Blueprint, Aktionsplanung und Update-Status öffnen. Keine externe Ausführung.',
    inputSchema:INPUT_SCHEMA,outputSchema:OUTPUT_SCHEMA,
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    ...(hosted ? {securitySchemes} : {}),
    _meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri,...(hosted ? {securitySchemes} : {})},
  });
  const readResource=()=>({contents:[{...resource(),text:html,_meta:{ui:{prefersBorder:true,
        csp:{connectDomains:[],resourceDomains:[],frameDomains:[],baseUriDomains:[]}}}}]});
  const callTool=()=>({content:[{type:'text',text:'Privater Workbench: Prompt Intelligence, Enterprise Blueprint, Action Intelligence und Update Manager. Nicht ausgeführt.'}],
        structuredContent:{resourceUri:uri,uiDigest:sha256,mode:hosted?'PRIVATE_OWNER_PLANNING_ONLY':'PRIVATE_LOCAL_PREVIEW',execution:'NOT_EXECUTED',liveScores:false,update}});
  return Object.freeze({name:TOOL,uri,tool,resource,readResource,callTool});
}

export function createPrivateWorkbenchHandler() {
  const {name,uri,tool,resource,readResource,callTool}=createPrivateWorkbenchCatalog();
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
    if(method==='resources/list')return only(params??{},['_meta'])?ok({resources:[resource()]}):error(id,-32602,'Invalid params');
    if(method==='resources/templates/list')return only(params??{},['_meta'])?ok({resourceTemplates:[]}):error(id,-32602,'Invalid params');
    if(method==='resources/read'){
      if(!only(params,['uri','_meta'])||params.uri!==uri)return error(id,-32602,'Unknown resource');
      return ok(readResource());
    }
    if(method==='tools/call'){
      if(!only(params,['name','arguments','_meta'])||params.name!==name||!empty(params.arguments))return error(id,-32602,'Unknown tool or invalid arguments');
      return ok(callTool());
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
};
const fixed=value=>({type:typeof value,const:value});
const OUTPUT_SCHEMA=closed({
  resourceUri:{type:'string',pattern:'^ui://cai-act/private-workbench/[a-f0-9]{64}\\.html'text/html;profile=mcp-app';
const sum=(v, enc='hex')=>createHash('sha256').update(v).digest(enc);
const read=name=>readFileSync(new URL(name,import.meta.url));
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,ks)=>object(v)&&Object.keys(v).every(k=>ks.includes(k));
const empty=v=>v===undefined||only(v,[]);
const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const success=(id,result)=>({jsonrpc:'2.0',id,result});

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

export function buildPrivateWorkbench() {
  const scorer=read('../../src/features/analysis/scorerMethodology.ts');
  const icon=read('../../shared/cai-act-public-plugin/cai-act-icon.png');
  // Do not silently substitute altered model logic or unapproved brand bytes.
  if(sum(scorer)!=='4446df14cbbe45f53e507a84632e85cd2850f757e067e71294b6ddba479f1f8a'||
     sum(icon)!=='804b71578e43d0b36d988d87a9d183ecde93496460211e158416c7ba7bc27f4b') throw Error('WORKBENCH_SOURCE_PIN');
  // These are local observations, never release, deployment or host receipts.
  const inputSchemaSha256=sum(JSON.stringify(INPUT_SCHEMA));
  const update=Object.freeze({version:VERSION,catalogSha256:catalogDigest([{name:TOOL,schemaSha256:inputSchemaSha256}]),
    inputSchemaSha256,reconciliation:reconcile()});
  const setup='const efdBlueprint='+JSON.stringify(blueprintProfiles())+';\n'+
    'const efdUpdate='+JSON.stringify(update)+';\n';
  const code=(setup+stripTypeScriptTypes(scorer.toString('utf8')).replace(/^export\s+(?=(?:const|function)\b)/gm,'')+'\n'+
    clientSource+'\n'+hostLifecycle).replace(/<\/script/gi,'<\\/script');
  const style=template.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if(!style||['__STYLE_HASH__','__HASH__','__ICON__','__JS__','__VERSION__'].some(x=>template.split(x).length!==2))throw Error('WORKBENCH_TEMPLATE');
  const html=template.replace('__STYLE_HASH__',sum(style,'base64')).replace('__HASH__',sum(code,'base64'))
    .replace('__VERSION__',VERSION).replace('__ICON__',icon.toString('base64')).replace('__JS__',()=>code);
  if(Buffer.byteLength(html)>150_000)throw Error('WORKBENCH_SIZE');
  const sha256=sum(html);
  return Object.freeze({html,sha256,update,uri:'ui://cai-act/private-workbench/'+sha256+'.html'});
}

export function createPrivateWorkbenchCatalog({ hosted = false } = {}) {
  const {html,sha256,uri,update}=buildPrivateWorkbench();
  const resource=()=>({uri,name:'CAI-ACT · Privater Workbench',mimeType:MIME});
  const securitySchemes=[{type:'oauth2',scopes:['openid']}];
  const tool=()=>({
    name:TOOL,title:'Privaten CAI-ACT Workbench öffnen',
    description:'Privaten Evidence-First-Workbench mit Prompt, Blueprint, Aktionsplanung und Update-Status öffnen. Keine externe Ausführung.',
    inputSchema:INPUT_SCHEMA,
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    ...(hosted ? {securitySchemes} : {}),
    _meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri,...(hosted ? {securitySchemes} : {})},
  });
  const readResource=()=>({contents:[{...resource(),text:html,_meta:{ui:{prefersBorder:true,
        csp:{connectDomains:[],resourceDomains:[],frameDomains:[],baseUriDomains:[]}}}}]});
  const callTool=()=>({content:[{type:'text',text:'Privater Workbench: Prompt Intelligence, Enterprise Blueprint, Action Intelligence und Update Manager. Nicht ausgeführt.'}],
        structuredContent:{resourceUri:uri,uiDigest:sha256,mode:hosted?'PRIVATE_OWNER_PLANNING_ONLY':'PRIVATE_LOCAL_PREVIEW',execution:'NOT_EXECUTED',liveScores:false,update}});
  return Object.freeze({name:TOOL,uri,tool,resource,readResource,callTool});
}

export function createPrivateWorkbenchHandler() {
  const {name,uri,tool,resource,readResource,callTool}=createPrivateWorkbenchCatalog();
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
    if(method==='resources/list')return only(params??{},['_meta'])?ok({resources:[resource()]}):error(id,-32602,'Invalid params');
    if(method==='resources/templates/list')return only(params??{},['_meta'])?ok({resourceTemplates:[]}):error(id,-32602,'Invalid params');
    if(method==='resources/read'){
      if(!only(params,['uri','_meta'])||params.uri!==uri)return error(id,-32602,'Unknown resource');
      return ok(readResource());
    }
    if(method==='tools/call'){
      if(!only(params,['name','arguments','_meta'])||params.name!==name||!empty(params.arguments))return error(id,-32602,'Unknown tool or invalid arguments');
      return ok(callTool());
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
},
  uiDigest:digest,
  mode:{type:'string',enum:['PRIVATE_OWNER_PLANNING_ONLY','PRIVATE_LOCAL_PREVIEW']},
  execution:fixed('NOT_EXECUTED'),liveScores:fixed(false),
  update:closed({version:fixed(VERSION),catalogSha256:digest,inputSchemaSha256:digest,
    reconciliation:closed({state:fixed('RELEASE_NOT_PROVEN'),next:fixed('VERIFY_RELEASE'),
      execution:fixed('NOT_EXECUTED'),automaticHostRefresh:fixed(false),rollbackExecuted:fixed(false),additionalBudgetEur:fixed(0)})})
});
const MIME='text/html;profile=mcp-app';
const sum=(v, enc='hex')=>createHash('sha256').update(v).digest(enc);
const read=name=>readFileSync(new URL(name,import.meta.url));
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,ks)=>object(v)&&Object.keys(v).every(k=>ks.includes(k));
const empty=v=>v===undefined||only(v,[]);
const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const success=(id,result)=>({jsonrpc:'2.0',id,result});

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

export function buildPrivateWorkbench() {
  const scorer=read('../../src/features/analysis/scorerMethodology.ts');
  const icon=read('../../shared/cai-act-public-plugin/cai-act-icon.png');
  // Do not silently substitute altered model logic or unapproved brand bytes.
  if(sum(scorer)!=='4446df14cbbe45f53e507a84632e85cd2850f757e067e71294b6ddba479f1f8a'||
     sum(icon)!=='804b71578e43d0b36d988d87a9d183ecde93496460211e158416c7ba7bc27f4b') throw Error('WORKBENCH_SOURCE_PIN');
  // These are local observations, never release, deployment or host receipts.
  const inputSchemaSha256=sum(JSON.stringify(INPUT_SCHEMA));
  const update=Object.freeze({version:VERSION,catalogSha256:catalogDigest([{name:TOOL,schemaSha256:inputSchemaSha256}]),
    inputSchemaSha256,reconciliation:reconcile()});
  const setup='const efdBlueprint='+JSON.stringify(blueprintProfiles())+';\n'+
    'const efdUpdate='+JSON.stringify(update)+';\n';
  const code=(setup+stripTypeScriptTypes(scorer.toString('utf8')).replace(/^export\s+(?=(?:const|function)\b)/gm,'')+'\n'+
    clientSource+'\n'+hostLifecycle).replace(/<\/script/gi,'<\\/script');
  const style=template.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if(!style||['__STYLE_HASH__','__HASH__','__ICON__','__JS__','__VERSION__'].some(x=>template.split(x).length!==2))throw Error('WORKBENCH_TEMPLATE');
  const html=template.replace('__STYLE_HASH__',sum(style,'base64')).replace('__HASH__',sum(code,'base64'))
    .replace('__VERSION__',VERSION).replace('__ICON__',icon.toString('base64')).replace('__JS__',()=>code);
  if(Buffer.byteLength(html)>150_000)throw Error('WORKBENCH_SIZE');
  const sha256=sum(html);
  return Object.freeze({html,sha256,update,uri:'ui://cai-act/private-workbench/'+sha256+'.html'});
}

export function createPrivateWorkbenchCatalog({ hosted = false } = {}) {
  const {html,sha256,uri,update}=buildPrivateWorkbench();
  const resource=()=>({uri,name:'CAI-ACT · Privater Workbench',mimeType:MIME});
  const securitySchemes=[{type:'oauth2',scopes:['openid']}];
  const tool=()=>({
    name:TOOL,title:'Privaten CAI-ACT Workbench öffnen',
    description:'Privaten Evidence-First-Workbench mit Prompt, Blueprint, Aktionsplanung und Update-Status öffnen. Keine externe Ausführung.',
    inputSchema:INPUT_SCHEMA,
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    ...(hosted ? {securitySchemes} : {}),
    _meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri,...(hosted ? {securitySchemes} : {})},
  });
  const readResource=()=>({contents:[{...resource(),text:html,_meta:{ui:{prefersBorder:true,
        csp:{connectDomains:[],resourceDomains:[],frameDomains:[],baseUriDomains:[]}}}}]});
  const callTool=()=>({content:[{type:'text',text:'Privater Workbench: Prompt Intelligence, Enterprise Blueprint, Action Intelligence und Update Manager. Nicht ausgeführt.'}],
        structuredContent:{resourceUri:uri,uiDigest:sha256,mode:hosted?'PRIVATE_OWNER_PLANNING_ONLY':'PRIVATE_LOCAL_PREVIEW',execution:'NOT_EXECUTED',liveScores:false,update}});
  return Object.freeze({name:TOOL,uri,tool,resource,readResource,callTool});
}

export function createPrivateWorkbenchHandler() {
  const {name,uri,tool,resource,readResource,callTool}=createPrivateWorkbenchCatalog();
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
    if(method==='resources/list')return only(params??{},['_meta'])?ok({resources:[resource()]}):error(id,-32602,'Invalid params');
    if(method==='resources/templates/list')return only(params??{},['_meta'])?ok({resourceTemplates:[]}):error(id,-32602,'Invalid params');
    if(method==='resources/read'){
      if(!only(params,['uri','_meta'])||params.uri!==uri)return error(id,-32602,'Unknown resource');
      return ok(readResource());
    }
    if(method==='tools/call'){
      if(!only(params,['name','arguments','_meta'])||params.name!==name||!empty(params.arguments))return error(id,-32602,'Unknown tool or invalid arguments');
      return ok(callTool());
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
