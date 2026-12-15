// Opt-in local MCP Apps candidate. No public route, remote transport or activation.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler } from './mcp.mjs';
import { verifyRadarEvidence, projectRadarEvidence } from './cai-act-radar-evidence.mjs';
import { execFileSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SOURCE = 'src/features/pricing/BlueprintPreviewSurface.tsx';
const ENTRY = 'packages/eif-product/cai-act-widget.mjs';
const CSS = 'src/features/pricing/cai-act-widget.css';
const TOOL_NAME = 'cai_act_blueprint_preview';
const MIME = 'text/html;profile=mcp-app';
const HEX40 = /^[a-f0-9]{40}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const hash = (value, algorithm='sha256', encoding='hex') => createHash(algorithm).update(value).digest(encoding);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const only = (value, allowed) => record(value) && Object.keys(value).every(key => allowed.includes(key));
const empty = value => value === undefined || (record(value) && Object.keys(value).length === 0);
const error = (id, code, message) => ({jsonrpc:'2.0',id,error:{code,message}});
const success = (id, result) => ({jsonrpc:'2.0',id,result});

export function gitBlobSha(bytes) {
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
}
async function verifySource(expected) {
  if (typeof expected !== 'string' || !HEX40.test(expected)) throw Error('SOURCE_PIN_REQUIRED');
  const bytes = await readFile(resolve(ROOT, SOURCE));
  if (gitBlobSha(bytes) !== expected) throw Error('SOURCE_BLOB_MISMATCH');
  return hash(bytes);
}

function uriFor(sourceBlobSha, artifactSha256) {
  return 'ui://cai-act/blueprint/'+sourceBlobSha+'/'+artifactSha256+'.html';
}

// Only trusted local build outputs are accepted here. No RPC method accepts HTML,
// source files, paths, prompts, identities or credentials.
export function packageCaiActArtifact({sourceBlobSha, sourceSha256, js, css}) {
  if (!HEX40.test(sourceBlobSha) || !HEX64.test(sourceSha256) ||
      typeof js !== 'string' || typeof css !== 'string' || !js || !css ||
      /<\/style|@import\b|url\s*\(/i.test(css)) throw Error('INVALID_WIDGET_BUNDLE');
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  const scriptHash = hash(safeJs, 'sha256', 'base64');
  const styleHash = hash(css, 'sha256', 'base64');
  const csp = "default-src 'none'; script-src 'sha256-"+scriptHash+"'; style-src 'sha256-"+styleHash+"'; connect-src 'none'; img-src 'none'; font-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";
  const html = '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><title>CAI-ACT Blueprint</title><style>'+css+'</style></head><body><main id="root"></main><script type="module">'+safeJs+'</script></body></html>';
  if (Buffer.byteLength(html) > 2_000_000) throw Error('WIDGET_BUNDLE_TOO_LARGE');
  const artifactSha256 = hash(html);
  return Object.freeze({html,sourceBlobSha,sourceSha256,artifactSha256,uri:uriFor(sourceBlobSha,artifactSha256)});
}

export function allowedModule(id) {
  // Vite 8/Rolldown emits this exact virtual runtime module, not a file or external dependency.
  // https://github.com/vitejs/vite/blob/main/packages/vite/src/node/config.ts
  if (typeof id !== 'string') return false;
  if (id === '\0rolldown/runtime.js') return true;
  const normalized = id.replace(/^\0/, '').split('?')[0];
  if (['commonjsHelpers.js','vite/preload-helper.js','vite/modulepreload-polyfill'].includes(normalized)) return true;
  const path = relative(ROOT, normalized).split(sep).join('/');
  return [SOURCE, ENTRY, CSS, 'packages/eif-product/cai-act-cinematic.mjs', 'src/platform/SocialMediaEngine/Contracts/MediaProjectValidation.ts', 'src/platform/SocialMediaEngine/Contracts/MediaProject.ts', 'src/platform/SocialMediaEngine/Adapters/CinematicMediaPipeline.ts', 'docs/product/vie-audio-registry.json'].includes(path) ||
    /^node_modules\/(?:react|react-dom|scheduler)\//.test(path);
}

// Reuse the locked Vite/React/Tailwind toolchain. Never run the website config,
// serve public assets, load .env files, or write a bundle into public/dist.
export async function buildCaiActArtifact(expectedSourceBlob, radarInput) {
  const radar=radarInput===undefined?null:verifyRadarEvidence(radarInput.evidence,radarInput.sourceSha,radarInput.sha256);
  const sourceSha256 = await verifySource(expectedSourceBlob);
  const [{build}, {default:react}, {default:tailwind}] = await Promise.all([
    import('vite'), import('@vitejs/plugin-react'), import('@tailwindcss/vite'),
  ]);
  const result = await build({
    root:ROOT, configFile:false, envFile:false, envPrefix:[], publicDir:false,
    mode:'production', logLevel:'silent', plugins:[react(),tailwind()],
    // Vite library mode deliberately preserves process.env references by default.
    // The isolated browser has no Node process global. Bind only this constant.
    define:{'process.env.NODE_ENV':JSON.stringify('production'),__CAI_RADAR_EVIDENCE__:JSON.stringify(radar)},
    build:{write:false, sourcemap:false, target:'es2022', cssCodeSplit:false,
      lib:{entry:resolve(ROOT, ENTRY),formats:['es'],fileName:'cai-act-widget'},
      rolldownOptions:{output:{codeSplitting:false}}},
  });
  const output = (Array.isArray(result) ? result : [result]).flatMap(value => value.output ?? []);
  const chunks = output.filter(value => value.type === 'chunk');
  const styles = output.filter(value => value.type === 'asset' && value.fileName.endsWith('.css'));
  if (output.length !== 2 || chunks.length !== 1 || styles.length !== 1) throw Error('WIDGET_MODULE_BOUNDARY: output shape '+JSON.stringify({outputs:output.length,chunks:chunks.length,styles:styles.length}));
  if (chunks[0].imports.length || chunks[0].dynamicImports.length) throw Error('WIDGET_MODULE_BOUNDARY: external or split imports');
  const denied=Object.keys(chunks[0].modules).filter(id=>!allowedModule(id));
  if (denied.length) throw Error('WIDGET_MODULE_BOUNDARY: unapproved module fingerprints '+denied.map(id=>hash(id).slice(0,12)).join(','));
  if (await verifySource(expectedSourceBlob) !== sourceSha256) throw Error('SOURCE_CHANGED_DURING_BUILD');
  return packageCaiActArtifact({sourceBlobSha:expectedSourceBlob,sourceSha256,js:chunks[0].code,
    css:typeof styles[0].source==='string' ? styles[0].source : Buffer.from(styles[0].source).toString('utf8')});
}

export function createCaiActHandler(artifact) {
  if (!artifact || typeof artifact.html !== 'string' || Buffer.byteLength(artifact.html)>2_000_000 ||
      !HEX40.test(artifact.sourceBlobSha) || !HEX64.test(artifact.sourceSha256) ||
      artifact.artifactSha256 !== hash(artifact.html) ||
      artifact.uri !== uriFor(artifact.sourceBlobSha,artifact.artifactSha256)) throw Error('ARTIFACT_INTEGRITY');
  // Snapshot primitive values. Callers cannot mutate the published bytes after admission.
  const {html,sourceBlobSha,sourceSha256,artifactSha256,uri} = artifact;
  // Reuse the existing EIF initialization/ready gate; do not export eif_demo in this app.
  const lifecycle = createHandler();
  const resource = () => ({uri,name:'CAI-ACT Blueprint',mimeType:MIME});
  const tool = () => ({name:TOOL_NAME,title:'CAI-ACT Blueprint-Vorschau',
    description:'Open the fixed synthetic public Blueprint preview. No customer data, PDF generation, execution or commerce.',
    inputSchema:{type:'object',properties:{},additionalProperties:false},
    annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false},
    _meta:{ui:{resourceUri:uri}}});
  return req => {
    if (!only(req,['jsonrpc','id','method','params']) || req.jsonrpc !== '2.0' ||
        typeof req.method !== 'string' || (Object.hasOwn(req,'id') &&
        !(typeof req.id === 'string' || Number.isSafeInteger(req.id)))) return error(null,-32600,'Invalid Request');
    const {id,method,params}=req;
    if (id===undefined) {
      if (method==='notifications/initialized' && empty(params)) lifecycle(req);
      return null;
    }
    if (method==='initialize') {
      if (!record(params) || typeof params.protocolVersion!=='string' || !record(params.clientInfo) ||
          typeof params.clientInfo.name!=='string' || typeof params.clientInfo.version!=='string' ||
          !record(params.capabilities)) return error(id,-32602,'Invalid params');
      const reply=lifecycle(req);
      if (reply.result) return success(id,{...reply.result,capabilities:{tools:{},resources:{}},
        serverInfo:{name:'capital-ai-cai-act-blueprint',version:'0.1.0'}});
      return reply;
    }
    if (method==='ping') return empty(params) ? lifecycle(req) : error(id,-32602,'Invalid params');
    const gate=lifecycle({jsonrpc:'2.0',id,method:'tools/list'});
    if (gate.error) return gate;
    if (method==='tools/list') return empty(params) ? success(id,{tools:[tool()]}) : error(id,-32602,'Invalid params');
    if (method==='resources/list') return empty(params) ? success(id,{resources:[resource()]}) : error(id,-32602,'Invalid params');
    if (method==='resources/templates/list') return empty(params) ? success(id,{resourceTemplates:[]}) : error(id,-32602,'Invalid params');
    if (method==='resources/read') {
      if (!only(params,['uri']) || params.uri!==uri) return error(id,-32602,'Unknown resource');
      return success(id,{contents:[{...resource(),text:html,
        _meta:{ui:{csp:{connectDomains:[],resourceDomains:[],frameDomains:[],baseUriDomains:[]},prefersBorder:true}}}]});
    }
    if (method==='tools/call') {
      if (!only(params,['name','arguments']) || params.name!==TOOL_NAME || !empty(params.arguments)) return error(id,-32602,'Unknown tool or invalid arguments');
      return success(id,{content:[{type:'text',text:'Fiktive Blueprint-Vorschau: IT-Consulting, IT-Betrieb oder Agentur; PDF-Layout oder JSON-Manifest. Keine echte PDF-Erstellung, Kundendaten oder kommerzielle Freigabe.'}],
        structuredContent:{status:'SYNTHETIC_PREVIEW_ONLY',sourceBlobSha,sourceSha256,artifactSha256}});
    }
    return error(id,-32601,'Method not found');
  };
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const argument=process.argv[2] ?? '';
    if (![3,4].includes(process.argv.length) || !argument.startsWith('--source-blob=')) throw Error('SOURCE_PIN_REQUIRED');
    let radarInput;
    if(process.argv.length===4){
      const flag=process.argv[3];
      if(!/^--radar-source-sha=[a-f0-9]{40}$/.test(flag))throw Error('RADAR_SOURCE_PIN_REQUIRED');
      const sourceSha=flag.slice('--radar-source-sha='.length);
      const git=(args)=>execFileSync('git',args,{cwd:ROOT,encoding:'utf8',timeout:5000,maxBuffer:65536}).trim();
      const check=()=>{if(git(['rev-parse','HEAD'])!==sourceSha||git(['status','--porcelain','--untracked-files=normal']))throw Error('RADAR_CHECKOUT_MISMATCH');};
      check();
      const {discoverGrowthTools}=await import('../../server/tool-update-discovery.mjs');
      const evidence=projectRadarEvidence(await discoverGrowthTools(),sourceSha);
      check();
      radarInput={evidence,sourceSha,sha256:evidence.sha256};
    }
    const artifact=await buildCaiActArtifact(argument.slice('--source-blob='.length),radarInput);
    const {runStdio}=await import('./stdio.mjs');
    await runStdio(createCaiActHandler(artifact));
  } catch {
    // Do not write build internals, configuration or exception text to the MCP stream.
    process.stderr.write('CAI_ACT_APP_UNAVAILABLE\n');
    process.exitCode=2;
  }
}
