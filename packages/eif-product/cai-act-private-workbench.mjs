/** Opt-in local stdio candidate; intentionally not registered in the public or remote MCP router. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const TOOL='cai_act_open_private_workbench';
const MIME='text/html;profile=mcp-app';
const sum=(v, enc='hex')=>createHash('sha256').update(v).digest(enc);
const read=name=>readFileSync(new URL(name,import.meta.url));
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,ks)=>object(v)&&Object.keys(v).every(k=>ks.includes(k));
const empty=v=>v===undefined||only(v,[]);
const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
const success=(id,result)=>({jsonrpc:'2.0',id,result});

export function buildPrivateWorkbench() {
  const scorer=read('../../src/features/analysis/scorerMethodology.ts');
  const icon=read('../../shared/cai-act-public-plugin/cai-act-icon.png');
  // Do not silently substitute altered model logic or unapproved brand bytes.
  if(sum(scorer)!=='4446df14cbbe45f53e507a84632e85cd2850f757e067e71294b6ddba479f1f8a'||
     sum(icon)!=='804b71578e43d0b36d988d87a9d183ecde93496460211e158416c7ba7bc27f4b') throw Error('WORKBENCH_SOURCE_PIN');
  const code=(stripTypeScriptTypes(scorer.toString('utf8')).replace(/^export\s+(?=(?:const|function)\b)/gm,'')+'\n'+
    read('./cai-act-private-workbench.client.js').toString('utf8')).replace(/<\/script/gi,'<\\/script');
  const template=read('./cai-act-private-workbench.html').toString('utf8');
  const style=template.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  if(!style||['__STYLE_HASH__','__HASH__','__ICON__','__JS__'].some(x=>template.split(x).length!==2))throw Error('WORKBENCH_TEMPLATE');
  const html=template.replace('__STYLE_HASH__',sum(style,'base64')).replace('__HASH__',sum(code,'base64'))
    .replace('__ICON__',icon.toString('base64')).replace('__JS__',()=>code);
  if(Buffer.byteLength(html)>150_000)throw Error('WORKBENCH_SIZE');
  const sha256=sum(html);
  return Object.freeze({html,sha256,uri:'ui://cai-act/private-workbench/'+sha256+'.html'});
}

export function createPrivateWorkbenchHandler() {
  const {html,sha256,uri}=buildPrivateWorkbench();
  const resource=()=>({uri,name:'CAI-ACT · Privater Workbench',mimeType:MIME});
  const tool=()=>({
    name:TOOL,title:'Privaten CAI-ACT Workbench öffnen',
    description:'Lokalen Prompt-Entwurf und synthetischen Enterprise Scorer öffnen. Keine Live-Daten, Ausführung oder Anlageentscheidung.',
    inputSchema:{type:'object',properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    _meta:{ui:{resourceUri:uri},'openai/outputTemplate':uri},
  });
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
        capabilities:{tools:{},resources:{}},serverInfo:{name:'cai-act-private-workbench',version:'0.1.0'}});
    }
    if(method==='ping')return empty(params)?ok({}):error(id,-32602,'Invalid params');
    if(phase!==2)return error(id,-32000,'Not initialized');
    if(method==='tools/list')return only(params??{},['_meta'])?ok({tools:[tool()]}):error(id,-32602,'Invalid params');
    if(method==='resources/list')return only(params??{},['_meta'])?ok({resources:[resource()]}):error(id,-32602,'Invalid params');
    if(method==='resources/templates/list')return only(params??{},['_meta'])?ok({resourceTemplates:[]}):error(id,-32602,'Invalid params');
    if(method==='resources/read'){
      if(!only(params,['uri','_meta'])||params.uri!==uri)return error(id,-32602,'Unknown resource');
      return ok({contents:[{...resource(),text:html,_meta:{ui:{prefersBorder:true,
        csp:{connectDomains:[],resourceDomains:[],frameDomains:[],baseUriDomains:[]}}}}]});
    }
    if(method==='tools/call'){
      if(!only(params,['name','arguments','_meta'])||params.name!==TOOL||!empty(params.arguments))return error(id,-32602,'Unknown tool or invalid arguments');
      return ok({content:[{type:'text',text:'Privater Workbench: Prompt Intelligence und Enterprise Scorer (Simulation). Nicht ausgeführt.'}],
        structuredContent:{uiDigest:sha256,mode:'PRIVATE_LOCAL_PREVIEW',execution:'NOT_EXECUTED',liveScores:false}});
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
