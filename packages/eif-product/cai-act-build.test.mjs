// This test needs locked frontend dependencies; it runs in test:chat-followups after npm ci.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createCaiActHandler, buildCaiActArtifact, gitBlobSha, packageCaiActArtifact } from './cai-act-app.mjs';
const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,params});
const init=rpc(1,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}});
const ready=artifact=>{const h=createCaiActHandler(artifact);assert.equal(h(init).result.serverInfo.name,'capital-ai-cai-act-blueprint');assert.equal(h({jsonrpc:'2.0',method:'notifications/initialized'}),null);return h;};
const sha=text=>createHash('sha256').update(text).digest('hex');
const digest=text=>createHash('sha256').update(text).digest('base64');

// The packager has a closed document grammar. Inspect that grammar rather
// than treating JavaScript/CSS string literals as HTML tags. Validate both
// inline hashes independently and reject early raw-text element termination.
function assertWidgetEnvelope(html) {
  const match = /^<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="([^"]+)"><title>CAI-ACT Blueprint<\/title><style>([\s\S]*?)<\/style><\/head><body><main id="root"><\/main><script type="module">([\s\S]*?)<\/script><\/body><\/html>$/.exec(html);
  assert.ok(match && match[0].length === html.length, 'Unexpected widget document envelope');
  const [,csp,css,js] = match;
  assert.ok(css.length && js.length, 'Missing inline widget payload');
  assert.ok(!/<\/style/i.test(css) && !/<\/script/i.test(js), 'Unexpected raw-text element termination');
  assert.equal(csp, "default-src 'none'; script-src 'sha256-"+digest(js)+"'; style-src 'sha256-"+digest(css)+"'; connect-src 'none'; img-src 'none'; font-src 'none'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'");
}
test('widget envelope distinguishes inline code strings from external document resources',()=>{
  const artifact=packageCaiActArtifact({sourceBlobSha:'a'.repeat(40),sourceSha256:'b'.repeat(64),js:'const text = "<script src=example>"; const link = "<link href=example>";',css:'body{color:black}'});
  assert.match(artifact.html,/<script[^>]+src=|<link[^>]+href=/i); // reproduces old false-positive mechanism
  assertWidgetEnvelope(artifact.html);
  for (const altered of [
    artifact.html.replace('<script type="module">','<script type="module" src="https://example.invalid/x.js">'),
    artifact.html.replace('</head>','<link rel="stylesheet" href="https://example.invalid/x.css"></head>'),
    artifact.html.replace('</script></body>','</script><script src="https://example.invalid/x.js"></script></body>'),
    artifact.html.replace('</style></head>','</style><style>body{color:red}</style></head>'),
    artifact.html.replace("connect-src 'none'","connect-src https://example.invalid"),
    artifact.html.replace('body{color:black}','body{color:red}'),
    artifact.html.replace('const text','let text'),
    artifact.html+'<link href="https://example.invalid/x.css">',
  ]) assert.throws(()=>assertWidgetEnvelope(altered));
});
test('build uses the actual public React component, locked local CSS and source pin',async()=>{
  const source=await readFile(new URL('../../src/features/pricing/BlueprintPreviewSurface.tsx',import.meta.url));
  const blob=gitBlobSha(source);
  const artifact=await buildCaiActArtifact(blob);
  assert.equal(artifact.sourceBlobSha,blob);
  assert.equal(artifact.sourceSha256,sha(source));
  assert.equal(artifact.artifactSha256,sha(artifact.html));
  assert.match(artifact.html,/CAI Action Intelligence Center/);
  assert.match(artifact.html,/SYNTHETIC_PREVIEW_ONLY/);
  assert.match(artifact.html,/Download in dieser MCP-Ansicht nicht freigegeben/);
  assert.doesNotMatch(artifact.html,/SYNTHETISCHES BEISPIEL - keine Kundendaten|jspdf\.es\.min|jspdf\.umd\.min/);
  const websiteSource=await readFile(new URL('../../src/features/pricing/BlueprintGeneratorPreview.tsx',import.meta.url));
  assert.match(websiteSource.toString(),/import\('jspdf'\)/);
  await assert.rejects(buildCaiActArtifact(gitBlobSha(websiteSource)),/SOURCE_BLOB_MISMATCH/);
  assert.match(artifact.html,/min-h-11/);
  assert.match(artifact.html,/ui\/initialize/);
  assert.doesNotMatch(artifact.html,/generateEnterpriseBlueprint|Workstream-Handoff|CAPITAL_AI_WORKSTREAM_HANDOFF|PINNED_GIT_TREE_SOURCE_PRESENCE/);
  assertWidgetEnvelope(artifact.html);
  assert.doesNotMatch(artifact.html,/\bprocess\s*\.\s*env\s*\.\s*NODE_ENV\b/);
  assert.equal(ready(artifact)(rpc(1,'resources/read',{uri:artifact.uri})).result.contents[0].text,artifact.html);
});

test('radar evidence is embedded only via pinned offline build input',async()=>{const {projectRadarEvidence}=await import('./cai-act-radar-evidence.mjs');const source=await readFile(new URL('../../src/features/pricing/BlueprintPreviewSurface.tsx',import.meta.url));const sourceSha='a'.repeat(40);const evidence=projectRadarEvidence({schema:'CAPITAL_AI_GROWTH_TOOL_RADAR@1',metadataOnly:true,automaticInstall:false,publicPublishAllowed:false,observedAt:'2026-12-15T00:00:00Z',candidates:[{repository:'fixture/radar-proof',engines:['GIE'],state:'REVIEW_REQUIRED',installAllowed:false,activationAllowed:false,commercialRights:'NOT_PROVEN'}]},sourceSha);const artifact=await buildCaiActArtifact(gitBlobSha(source),{evidence,sourceSha,sha256:evidence.sha256});assert.match(artifact.html,/fixture\/radar-proof/);assertWidgetEnvelope(artifact.html);await assert.rejects(buildCaiActArtifact(gitBlobSha(source),{evidence,sourceSha:'b'.repeat(40),sha256:evidence.sha256}),/RADAR_PIN_MISMATCH/);});
