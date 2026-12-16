import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
// Public planning only. No account data, provider calls, storage or action dispatch.
export const publicMcpPath = '/api/cai-act/public/mcp';
const workflows = {
  m365: {title:'M365 Tenant Intelligence',steps:[
    ['Scope festlegen','Tenant, Zweck und lesende Datenquellen dokumentieren.','Freigegebener Scope und Verantwortliche liegen vor.'],
    ['Zugriff planen','Minimale Berechtigungen und Widerruf festlegen.','Berechtigungsmatrix und Consent sind geprüft.'],
    ['Evidence planen','Datenqualität, Mandantentrennung und Löschfristen prüfen.','Quellen, Abnahmekriterien und Aufbewahrung sind dokumentiert.']]},
  mcp: {title:'MCP Integration',steps:[
    ['Werkzeuge begrenzen','Benötigte Tools, Parameter und tatsächliche Seiteneffekte erfassen.','Tool-Allowlist und Schemas sind geprüft.'],
    ['Authentifizierung planen','OAuth, Zielressource, Scopes und Session-Prüfung beschreiben.','Signatur-, Audience-, Ablauf- und Widerrufstests sind definiert.'],
    ['Integration abnehmen','Positiv-, Negativ- und Mandantentests vor Aktivierung ausführen.','Native Test-, Deployment- und Runtime-Evidence getrennt nachweisen.']]},
  evidence: {title:'Action & Evidence',steps:[
    ['Aktion beschreiben','Ziel, Eigentümer, Risiko und erlaubte Wirkung festlegen.','Aktion ist konkret und scopegebunden freigegeben.'],
    ['Ausführung vorbereiten','Idempotenz, Rücknahme und Kostenlimit bestimmen.','Rollback, Deduplizierung und Kostenbasis sind geprüft.'],
    ['Ergebnis nachweisen','Erwartetes Ergebnis mit tatsächlichem Readback vergleichen.','Quellversion, Ausführungsbeleg und Abweichungen sind nachvollziehbar.']]}
};
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const only=(v,keys)=>record(v)&&Object.keys(v).every(k=>keys.includes(k));
const modern='2026-07-28', vk='io.modelcontextprotocol/protocolVersion', ck='io.modelcontextprotocol/clientCapabilities';
const legacy=['2025-03-26','2025-06-18','2025-11-25'];
const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
const securitySchemes=[{type:'noauth'}];
const schema={type:'object',properties:{workflow:{type:'string',enum:Object.keys(workflows)}},required:['workflow'],additionalProperties:false};
const catalog=[
  {name:'cai_act_list_workflows',title:'CAI-ACT Workflows',description:'List public planning templates for M365, MCP integration and action evidence. Does not read a tenant or execute actions.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations,securitySchemes},
  {name:'cai_act_plan_integration',title:'CAI-ACT Integration Checklist',description:'Return a planning checklist with acceptance criteria. Each item starts NOT_PROVEN. Does not access accounts, send messages, grant roles or perform an integration.',inputSchema:schema,annotations,securitySchemes}
];
const releaseVersion=JSON.parse(readFileSync(new URL('./cai-act-public-plugin/plugin.json',import.meta.url),'utf8')).version;
if(!/^\d+\.\d+\.\d+$/.test(releaseVersion))throw Error('CAI_ACT_VERSION');
const hash=x=>createHash('sha256').update(x).digest('hex');
// Native HTML controls: no script, external connections or private data.
const brand=JSON.parse(readFileSync(new URL('./cai-act-public-plugin/cai-act-branding.json',import.meta.url),'utf8'));
function brandImage(key,name,size,digest){
 const b=readFileSync(new URL('./cai-act-public-plugin/'+name,import.meta.url));
 if(brand.ownerApproved!==true||brand[key]?.sha256!==digest||hash(b)!==digest||b.readUInt32BE(16)!==size||b.readUInt32BE(20)!==size)throw Error('CAI_ACT_BRAND_INTEGRITY');
 return 'data:image/png;base64,'+b.toString('base64');
}
const primary=brandImage('primary','cai-act-logo.png',512,'dd62bf75c21644e894561a65e366f5890e72158bd023f909c6d068c721e7e322');
const symbol=brandImage('symbol','cai-act-icon.png',256,'804b71578e43d0b36d988d87a9d183ecde93496460211e158416c7ba7bc27f4b');
const css='body{margin:0;background:#090e19;color:#e5e7eb;font:16px system-ui}main{max-width:760px;margin:auto;padding:16px}header{display:flex;align-items:center;gap:12px}header img{width:56px;height:56px}h1{font-size:1.2rem;color:#d7b56d}h2{font-size:1rem}section,details{border:1px solid #475569;border-radius:12px;padding:14px;margin:12px 0}summary{cursor:pointer;padding:8px;font-weight:600}summary:focus-visible{outline:2px solid #00c8e8}dl{display:grid;grid-template-columns:1fr 1fr;gap:8px}dt,dd{margin:0;overflow-wrap:anywhere}p{line-height:1.5}.hero{display:block;width:min(100%,240px);height:auto;margin:auto}.line{height:5px;background:linear-gradient(90deg,#d7b56d 0 14.28%,#2675ee 14.28% 28.56%,#00c8e8 28.56% 42.84%,#00bd83 42.84% 57.12%,#8959ed 57.12% 71.4%,#e625a9 71.4% 85.68%,#ef3340 85.68% 100%);border-radius:4px}';
const csp="default-src 'none'; img-src data:; style-src 'sha256-"+createHash('sha256').update(css).digest('base64')+"'; base-uri 'none'; form-action 'none'";
const overview=Object.values(workflows).map(w=>'<details><summary>'+w.title+'</summary><ol>'+w.steps.map(step=>'<li><strong>'+step[0]+'</strong><p>'+step[1]+'</p><p>Abnahme: '+step[2]+'</p></li>').join('')+'</ol></details>').join('');
const catalogDigest=hash(JSON.stringify(catalog.map(t=>[t.name,t.inputSchema])));
const uiHtml='<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><style>'+css+'</style><title>Action Intelligence Center</title></head><body><main><header><img src="'+symbol+'" alt="CAI-ACT Symbol"><h1>ACTION INTELLIGENCE CENTER</h1></header><div class="line" aria-hidden="true"></div><details open name="control"><summary>Overview</summary><img class="hero" src="'+primary+'" alt="Freigegebenes CAI-ACT Hauptlogo"><p>Release '+releaseVersion+' · Planning Control Center</p>'+overview+'</details><details name="control"><summary>Update Manager</summary><dl><dt>Serverversion</dt><dd>'+releaseVersion+'</dd><dt>Tool-Katalog SHA256</dt><dd>'+catalogDigest+'</dd><dt>Branding</dt><dd>'+brand.brandVersion+' · VERIFIED</dd><dt>Release-Admission</dt><dd>NOT_PROVEN</dd><dt>Host-Version</dt><dd>NOT_PROVEN</dd><dt>Host-Refresh</dt><dd>NOT_EXECUTED</dd></dl><p>Bestehende Verbindung erhalten. Diese Ansicht prüft oder aktualisiert den Host nicht.</p></details><details name="control"><summary>Evidence</summary><p>Branding 1.0 · SHA256-geprüfte Bildbytes</p><p>Release-, Deployment- und Host-Evidence getrennt prüfen. Keine Ausführung.</p></details><details name="control"><summary>Persönliches Profil</summary><p>Diese öffentliche Planungsresource ist nicht authentifiziert. Persönliche Analytics und Update-Historie ausschließlich im bestehenden angemeldeten Analytics Hub. Keine Kundendaten in dieser Resource.</p></details></main></body></html>';
const uiDigest=hash(uiHtml);
const uiUri='ui://cai-act/control-center/'+uiDigest+'.html';
const mimeType='text/html;profile=mcp-app';
const resource={uri:uiUri,name:'ACTION INTELLIGENCE CENTER',mimeType};
// Keep the MCP Apps link as the canonical binding. ChatGPT also honors this compatibility alias.
const enhancedCatalog=catalog.map(t=>({...t,_meta:{
  ui:{resourceUri:uiUri},
  'openai/outputTemplate':uiUri,
}}));
const releaseIdentity=()=>({version:releaseVersion,catalogDigest,uiDigest,hostState:'NOT_PROVEN',refreshState:'NOT_EXECUTED'});
export function createPublicCaiActEndpoint(env={}) {
  return async function handle(req,res) {
    const reply=(status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(data===undefined?undefined:JSON.stringify(data));};
    if(env.CAI_ACT_PUBLIC_PLUGIN_ENABLED!=='true'||req.url!==publicMcpPath) return reply(404);
    if(req.method!=='POST'){res.setHeader('Allow','POST');return reply(405);}
    if(req.headers.origin) return reply(403);
    if(req.headers['content-type']?.split(';')[0]!=='application/json') return reply(415);
    let id=null;
    const fail=(status,code,message)=>reply(status,{jsonrpc:'2.0',id,error:{code,message}});
    try {
      let size=0;const chunks=[];
      for await(const chunk of req){size+=chunk.length;if(size>8192)return reply(413);chunks.push(chunk);}
      const m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
      if(!only(m,['jsonrpc','id','method','params'])||m.jsonrpc!=='2.0'||typeof m.method!=='string') return fail(400,-32600,'Invalid request');
      const p=m.params??{};
      if(!record(p))return fail(400,-32602,'Invalid params');
      const isModern=m.method==='server/discover'||req.headers['mcp-protocol-version']===modern||p._meta?.[vk]===modern;
      if(!isModern&&m.method==='notifications/initialized'&&m.id===undefined)return reply(202);
      if((typeof m.id!=='string'||!m.id||m.id.length>128)&&!Number.isSafeInteger(m.id))return fail(400,-32600,'Invalid id');
      id=m.id;
      if(isModern){
        if(!record(p._meta)||p._meta[vk]!==modern||!record(p._meta[ck]))return fail(400,-32602,'Invalid protocol metadata');
        for(const [name,value] of [['mcp-protocol-version',modern],['mcp-method',m.method]])
          if(req.headers[name]!==value||(req.headersDistinct&&req.headersDistinct[name]?.length!==1))return fail(400,-32020,'Header mismatch');
        if(m.method==='tools/call'&&(req.headers['mcp-name']!==p.name||(req.headersDistinct&&req.headersDistinct['mcp-name']?.length!==1)))return fail(400,-32020,'Header mismatch');
      }else if((req.headers['mcp-protocol-version']&&!legacy.includes(req.headers['mcp-protocol-version']))||p._meta?.[vk]||req.headers['mcp-method']||req.headers['mcp-name'])return fail(400,-32022,'Unsupported protocol');
      let result;
      if(m.method==='initialize'&&!isModern){
        if(!only(p,['protocolVersion','capabilities','clientInfo','_meta']))return fail(400,-32602,'Invalid params');
        result={protocolVersion:legacy.includes(p.protocolVersion)?p.protocolVersion:legacy[0],serverInfo:{name:'cai-act-public',version:releaseVersion},capabilities:{tools:{},resources:{}}};
      }else if(['server/discover','tools/list','ping'].includes(m.method)){
        if(!only(p,['_meta']))return fail(400,-32602,'Invalid params');
        result=m.method==='server/discover'?{supportedVersions:[modern],capabilities:{tools:{},resources:{}}}:m.method==='tools/list'?{tools:enhancedCatalog}:{};
      }else if(m.method==='resources/list'||m.method==='resources/templates/list'){
        if(!only(p,['_meta']))return fail(400,-32602,'Invalid params');
        result=m.method==='resources/list'?{resources:[resource]}:{resourceTemplates:[]};
      }else if(m.method==='resources/read'){
        if(!only(p,['uri','_meta'])||p.uri!==uiUri)return fail(400,-32602,'Unknown resource');
        result={contents:[{...resource,text:uiHtml,_meta:{ui:{csp:{connectDomains:[],resourceDomains:[],frameDomains:[],baseUriDomains:[]},prefersBorder:true}}}]};
      }else if(m.method==='tools/call'){
        if(!only(p,['name','arguments','_meta']))return fail(400,-32602,'Invalid params');
        const args=p.arguments??{};let value;
        if(p.name==='cai_act_list_workflows'&&only(args,[]) )value={workflows:Object.entries(workflows).map(([id,w])=>({id,title:w.title})),mode:'PUBLIC_PLANNING_ONLY'};
        else if(p.name==='cai_act_plan_integration'&&only(args,['workflow'])&&typeof args.workflow==='string'&&Object.hasOwn(workflows,args.workflow)){
          const w=workflows[args.workflow];value={workflow:args.workflow,title:w.title,mode:'PUBLIC_PLANNING_ONLY',execution:'NOT_EXECUTED',items:w.steps.map(([title,action,acceptance],i)=>({id:i+1,title,action,acceptance,evidence:'NOT_PROVEN'}))};
        }else return fail(400,-32602,'Unsupported tool or arguments');
        result={content:[{type:'text',text:JSON.stringify(value)}],structuredContent:value,isError:false,_meta:{releaseIdentity:releaseIdentity()}};
      }else return fail(404,-32601,'Method not found');
      if(isModern)result={resultType:'complete',...result,_meta:{...result._meta,'io.modelcontextprotocol/serverInfo':{name:'cai-act-public',version:releaseVersion}}};
      return reply(200,{jsonrpc:'2.0',id,result});
    }catch{return fail(400,-32700,'Request rejected');}
  };
}
