import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { createCaiActHandler, packageCaiActArtifact, buildCaiActArtifact, gitBlobSha, allowedModule } from './cai-act-app.mjs';
import { runStdio } from './stdio.mjs';

const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,...(params===undefined?{}:{params})});
const init=rpc(1,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}});
const initialized={jsonrpc:'2.0',method:'notifications/initialized'};
const fixture=()=>packageCaiActArtifact({sourceBlobSha:'a'.repeat(40),sourceSha256:'b'.repeat(64),js:'document.title="synthetic";',css:'body{color:black}'});
const ready=artifact=>{const h=createCaiActHandler(artifact);assert.equal(h(init).result.serverInfo.name,'capital-ai-cai-act-blueprint');assert.equal(h(initialized),null);return h;};
const sha=(text,encoding='hex')=>createHash('sha256').update(text).digest(encoding);

test('CAI-ACT readiness, tool/resource linkage, exact HTML and text fallback',()=>{
  const artifact=fixture(), h=createCaiActHandler(artifact);
  assert.equal(h(rpc(2,'resources/read',{uri:artifact.uri})).error.code,-32000);
  assert.equal(h(init).result.capabilities.resources!==undefined,true);
  assert.equal(h(rpc(2,'tools/list')).error.code,-32000);
  h(initialized);
  const tools=h(rpc(3,'tools/list')).result.tools;
  assert.equal(tools.length,1);assert.equal(tools[0]._meta.ui.resourceUri,artifact.uri);
  assert.equal(tools[0].annotations.readOnlyHint,true);
  const resource=h(rpc(4,'resources/list')).result.resources[0];
  assert.equal(resource.mimeType,'text/html;profile=mcp-app');
  const value=h(rpc(5,'resources/read',{uri:resource.uri})).result.contents[0];
  assert.equal(value.text,artifact.html);assert.equal(sha(value.text),artifact.artifactSha256);
  assert.deepEqual(value._meta.ui.csp.connectDomains,[]);
  assert.deepEqual(value._meta.ui.csp.resourceDomains,[]);
  assert.deepEqual(value._meta.ui.csp.frameDomains,[]);
  const call=h(rpc(6,'tools/call',{name:tools[0].name,arguments:{}})).result;
  assert.equal(call.structuredContent.status,'SYNTHETIC_PREVIEW_ONLY');
  assert.equal(call.structuredContent.sourceBlobSha,artifact.sourceBlobSha);
  assert.match(call.content[0].text,/Keine echte PDF-Erstellung/);
});
test('CAI-ACT denies arbitrary tools, input, resource paths, invalid RPC and session bypass',()=>{
  const a=fixture(),h=ready(a);
  for(const name of ['eif_demo','exec','write','merge','handoff','__proto__'])assert.equal(h(rpc(7,'tools/call',{name})).error.code,-32602);
  for(const args of [null,[],{path:'/etc/passwd'},{prompt:'x'},{tenant:'x'},{authorization:'x'},{__proto__:null,constructor:'x'}])assert.equal(h(rpc(8,'tools/call',{name:'cai_act_blueprint_preview',arguments:args})).error.code,-32602);
  for(const uri of ['file:///etc/passwd','https://example.invalid','ui://cai-act/blueprint/../x',a.uri+'?x=1'])assert.equal(h(rpc(9,'resources/read',{uri})).error.code,-32602);
  assert.equal(h(rpc(10,'resources/read',{uri:a.uri,extra:true})).error.code,-32602);
  assert.equal(h(rpc(11,'resources/list',{cursor:'x'})).error.code,-32602);
  assert.equal(h(rpc(12,'resources/subscribe',{uri:a.uri})).error.code,-32601);
  assert.equal(h({jsonrpc:'2.0',id:null,method:'tools/list'}).error.code,-32600);
  assert.equal(h([rpc(1,'tools/list')]).error.code,-32600);
  const fresh=createCaiActHandler(a);fresh(initialized);
  assert.equal(fresh(rpc(13,'tools/list')).error.code,-32000);
  fresh(init);fresh({...initialized,params:{force:true}});
  assert.equal(fresh(rpc(13,'tools/list')).error.code,-32000);
});
test('CAI-ACT content-addressed resource rejects tampering and external CSS',()=>{
  const a=fixture();
  assert.throws(()=>createCaiActHandler({...a,html:a.html+'x'}),/ARTIFACT_INTEGRITY/);
  assert.throws(()=>createCaiActHandler({...a,uri:'ui://other/x'}),/ARTIFACT_INTEGRITY/);
  for(const css of ['@import "https://example.invalid/x";','body{background:url(x)}','</style><script>1</script>'])assert.throws(()=>packageCaiActArtifact({sourceBlobSha:a.sourceBlobSha,sourceSha256:a.sourceSha256,js:'1;',css}),/INVALID_WIDGET_BUNDLE/);
  const b=packageCaiActArtifact({sourceBlobSha:a.sourceBlobSha,sourceSha256:a.sourceSha256,js:'document.title="changed";',css:'body{color:black}'});
  assert.notEqual(a.uri,b.uri);
  const code=a.html.match(/<script type="module">([\s\S]*)<\/script>/)[1];
  const style=a.html.match(/<style>([\s\S]*)<\/style>/)[1];
  assert.ok(a.html.includes("'sha256-"+sha(code,'base64')+"'"));
  assert.ok(a.html.includes("'sha256-"+sha(style,'base64')+"'"));
  assert.match(a.html,/connect-src 'none'/);
});
test('shared stdio bounds oversized requests and keeps independent session ready state',async()=>{
  const a=fixture(),lines=[];
  const input=Readable.from([Buffer.from('x'.repeat(65537)+'\n'+[init,initialized,rpc(2,'resources/list')].map(JSON.stringify).join('\n')+'\n')]);
  await runStdio(createCaiActHandler(a),input,{write:line=>lines.push(JSON.parse(line))});
  assert.equal(lines.length,3);assert.equal(lines[0].error.code,-32600);
  assert.equal(lines[2].result.resources[0].uri,a.uri);
});
test('source pin is required and mismatched source is rejected before loading dependencies',async()=>{
  const source=await readFile(new URL('../../src/features/pricing/BlueprintPreviewSurface.tsx',import.meta.url));
  const blob=gitBlobSha(source);
  assert.match(blob,/^[a-f0-9]{40}$/);
  await assert.rejects(buildCaiActArtifact('latest'),/SOURCE_PIN_REQUIRED/);
  await assert.rejects(buildCaiActArtifact(blob==='0'.repeat(40)?'1'.repeat(40):'0'.repeat(40)),/SOURCE_BLOB_MISMATCH/);
});

test('only the exact Rolldown virtual runtime is additionally admitted',()=>{
  assert.equal(allowedModule('\0rolldown/runtime.js'),true);
  for (const relativePath of [
    '../../src/features/pricing/BlueprintGeneratorPreview.tsx',
    '../../node_modules/jspdf/dist/jspdf.es.min.js',
    '../../node_modules/html2canvas/dist/html2canvas.js',
    '../../node_modules/dompurify/dist/purify.es.mjs',
  ]) assert.equal(allowedModule(new URL(relativePath, import.meta.url).pathname),false);
  for(const id of ['rolldown/runtime.js','\0rolldown/runtime.js?other','\0rolldown/private.js','/tmp/rolldown/runtime.js','\0anything','server/private-knowledge-vault.mjs',null])assert.equal(allowedModule(id),false);
});
