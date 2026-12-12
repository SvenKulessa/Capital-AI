// This test needs locked frontend dependencies; it runs in test:chat-followups after npm ci.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createCaiActHandler, buildCaiActArtifact, gitBlobSha } from './cai-act-app.mjs';
const rpc=(id,method,params)=>({jsonrpc:'2.0',id,method,params});
const init=rpc(1,'initialize',{protocolVersion:'2025-11-25',clientInfo:{name:'test',version:'1'},capabilities:{}});
const ready=artifact=>{const h=createCaiActHandler(artifact);assert.equal(h(init).result.serverInfo.name,'capital-ai-cai-act-blueprint');assert.equal(h({jsonrpc:'2.0',method:'notifications/initialized'}),null);return h;};
const sha=text=>createHash('sha256').update(text).digest('hex');
test('build uses the actual public React component, locked local CSS and source pin',async()=>{
  const source=await readFile(new URL('../../src/features/pricing/BlueprintGeneratorPreview.tsx',import.meta.url));
  const blob=gitBlobSha(source);
  const artifact=await buildCaiActArtifact(blob);
  assert.equal(artifact.sourceBlobSha,blob);
  assert.equal(artifact.sourceSha256,sha(source));
  assert.equal(artifact.artifactSha256,sha(artifact.html));
  assert.match(artifact.html,/CAI Action Intelligence Center/);
  assert.match(artifact.html,/SYNTHETIC_PREVIEW_ONLY/);
  assert.match(artifact.html,/min-h-11/);
  assert.match(artifact.html,/ui\/initialize/);
  assert.doesNotMatch(artifact.html,/generateEnterpriseBlueprint|Workstream-Handoff|CAPITAL_AI_WORKSTREAM_HANDOFF|PINNED_GIT_TREE_SOURCE_PRESENCE/);
  assert.doesNotMatch(artifact.html,/<script[^>]+src=|<link[^>]+href=/i);
  assert.equal(ready(artifact)(rpc(1,'resources/read',{uri:artifact.uri})).result.contents[0].text,artifact.html);
});
