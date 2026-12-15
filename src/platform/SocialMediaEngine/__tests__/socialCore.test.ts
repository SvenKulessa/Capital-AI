import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
  MEDIA_PROJECT_SCHEMA_VERSION,
  type MediaSceneLayer,
} from '../Contracts/MediaProject';
import { validateMediaProjectV2 } from '../Contracts/MediaProjectValidation';
import {
  moveMediaLayerByFrames,
  setMediaLayerText,
} from '../Editing/MediaProjectEditing';
import { createCapitalAiLandingBlueprintVideoProject, createCapitalAiLandingGeminiTtsRequest, CAPITAL_AI_LANDING_VOICEOVER_DE, createCapitalAiMediaStudioProject } from '../Editing/MediaStudioTemplates';
import {
  PLANNING_VISUAL_SCHEMA_VERSION,
  type PlanningVisualSpec,
  validatePlanningVisualSpec,
} from '../Visualization/PlanningVisual';
import {
  layoutPlanningVisualWithD3,
  resolvePlanningVisualCanvas,
} from '../Visualization/D3PlanningVisualAdapter';
import { createPlanningVisualMediaProject } from '../Visualization/PlanningVisualMediaProjectAdapter';

function planningSpec(): PlanningVisualSpec {
  return {
    schemaVersion: PLANNING_VISUAL_SCHEMA_VERSION,
    kind: 'roadmap',
    title: 'CAPITAL-AI Social Core',
    description: 'Deterministische modellfreie Social-Core-Projektion.',
    lanes: [
      { id: 'implemented', label: 'Implementiert', order: 1 },
      { id: 'open', label: 'Offen', order: 2 },
    ],
    nodes: [
      { id: 'media-project', label: 'MediaProjectV2', laneId: 'implemented', status: 'done', order: 1 },
      { id: 'renderer', label: 'Deterministischer Renderer', laneId: 'implemented', status: 'active', order: 2 },
      { id: 'publishing', label: 'Publishing Cutover', laneId: 'open', status: 'pending', order: 1 },
    ],
    edges: [
      { id: 'e1', source: 'media-project', target: 'renderer', kind: 'sequence' },
      { id: 'e2', source: 'renderer', target: 'publishing', kind: 'sequence' },
    ],
    evidence: {
      source: 'CAPITAL-AI-GROWTH/social-audio-model-removal-20261008.json',
    },
    render: {
      aspectRatio: '4:5',
      rendererProfile: 'd3-deterministic-layout',
      brandTokenSource: MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
      networkPolicy: 'offline',
      publishReady: false,
    },
  };
}

test('MediaProjectV2 uses the current CAPITAL-AI branding authority and stays draft-only', () => {
  assert.equal(MEDIA_PROJECT_SCHEMA_VERSION, '2.0.0');
  assert.equal(
    MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
    'public/branding/asset-pack/meta/social-render-tokens.json',
  );
  assert.equal(existsSync(resolve(MEDIA_PROJECT_BRAND_TOKEN_SOURCE)), true);

  const project = createCapitalAiMediaStudioProject();
  assert.deepEqual(validateMediaProjectV2(project), { ok: true, errors: [] });
  assert.equal(project.renderRecipe.publishReady, false);
  assert.equal(project.renderRecipe.networkPolicy, 'offline');
  assert.equal(project.tracks.some((track) => track.kind === 'audio'), false);

  const serialized = JSON.stringify(project).toLowerCase();
  for (const removed of ['qwen', 'chatterbox', 'whisper']) {
    assert.equal(serialized.includes(removed), false);
  }
});

test('homepage Blueprint promo is editable, demo-labeled and does not invent Gemini audio', () => {
  const project = createCapitalAiLandingBlueprintVideoProject();
  assert.deepEqual(validateMediaProjectV2(project), { ok: true, errors: [] });
  assert.equal(project.durationFrames, 30 * 30);
  assert.equal(project.tracks.find(track => track.kind === 'graphics')?.layers.length, 5);
  assert.equal(project.metadata?.audioProviderRequested, 'GEMINI');
  assert.equal(project.metadata?.narrationAttached, false);
  const tts = createCapitalAiLandingGeminiTtsRequest();
  assert.equal(tts.text, CAPITAL_AI_LANDING_VOICEOVER_DE);
  assert.equal(tts.voice, 'Kore');
  assert.equal(tts.maxAudioSeconds, 30);
  assert.equal(project.metadata?.geminiTtsGateway, 'server/growth-ai-gateway.ts:createGeminiTtsDraft');
  assert.equal(project.assets.some(asset => asset.kind === 'audio'), false);
  assert.match(CAPITAL_AI_LANDING_VOICEOVER_DE, /Keine Live-Signale und keine Anlageberatung/);
  assert.equal(project.renderRecipe.publishReady, false);
});

test('validated editing is immutable and fails closed outside the timeline', () => {
  const original = createCapitalAiMediaStudioProject();
  const edited = setMediaLayerText(original, 'scene-01', 'title', 'DATA → EVIDENCE → INTELLIGENCE');
  assert.equal(edited.ok, true);
  if (!edited.ok) return;
  assert.notEqual(edited.project, original);
  assert.equal(original.tracks[0]?.layers[0]?.kind, 'scene');

  const invalid = moveMediaLayerByFrames(original, 'scene-01', -1);
  assert.equal(invalid.ok, false);
  if (invalid.ok) return;
  assert.equal(invalid.errors.some((error) => error.code === 'edit_start_frame_invalid'), true);
});

test('planning visual layout is deterministic, offline and model-free', () => {
  const spec = planningSpec();
  assert.deepEqual(validatePlanningVisualSpec(spec), { ok: true, errors: [] });

  const first = layoutPlanningVisualWithD3(spec);
  const second = layoutPlanningVisualWithD3(spec);
  assert.deepEqual(second, first);
  assert.equal(first.renderer, 'd3');
  assert.equal(first.deterministic, true);
  assert.deepEqual(resolvePlanningVisualCanvas('4:5'), { width: 1080, height: 1350 });

  const project = createPlanningVisualMediaProject(spec);
  assert.deepEqual(validateMediaProjectV2(project), { ok: true, errors: [] });
  assert.equal(project.renderRecipe.publishReady, false);
  assert.equal(project.renderRecipe.networkPolicy, 'offline');
  assert.equal(project.metadata?.planningVisualRendererProvider, 'd3');
});

function collectFiles(root: string): string[] {
  const output: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = resolve(root, entry);
    if (statSync(path).isDirectory()) {
      if (entry === '__tests__') continue;
      output.push(...collectFiles(path));
    } else output.push(path);
  }
  return output;
}

test('active Social runtime paths contain none of the removed audio-model implementations', () => {
  const roots = [
    resolve('src/platform/SocialMediaEngine'),
    resolve('scripts/media'),
    resolve('deploy/social-media'),
  ];
  const forbidden = ['qwen', 'chatterbox', 'whisper'];
  const violations: string[] = [];
  for (const file of roots.flatMap(collectFiles)) {
    if (!/\.(?:ts|tsx|js|mjs|py|json|ya?ml|txt|renderer)$/.test(file)) continue;
    const content = readFileSync(file, 'utf8').toLowerCase();
    for (const model of forbidden) {
      if (content.includes(model)) violations.push(`${file}:${model}`);
    }
  }
  assert.deepEqual(violations, []);
});

test('silent Capital-AI tour has twenty seconds and no revoked Kraken promotion', async () => {
 const {createCapitalAiTourVideoProject,createYouTubeDescription} = await import('../Editing/MediaStudioTemplates');
 const project = createCapitalAiTourVideoProject();
 const manifest=JSON.parse(readFileSync(resolve('scripts/media/capital-ai-tour.json'),'utf8'));
 const layers=(project.tracks.find(track=>track.kind==='graphics')?.layers ?? []).filter((layer): layer is MediaSceneLayer=>layer.kind==='scene');
 assert.deepEqual(layers.map(layer=>({title:layer.title,body:layer.body})),manifest.scenes.map((scene:{title:string;body:string})=>({title:scene.title,body:scene.body})));
 assert.doesNotMatch(layers.map(layer=>[layer.title,layer.body,layer.disclaimer].join(' ')).join(' '),/PR #|github|supabase|repo|npm |git |api[_ -]?key|secret/i);
 assert.equal(project.durationFrames,600);
 assert.equal(project.timebase.numerator,30);
 assert.equal(project.tracks.some(track=>track.kind === 'audio'),false);
 assert.equal(project.renderRecipe.publishReady,false);
 const description=createYouTubeDescription({title:'Capital-AI Tour',summary:'Learning Portal und Analysekomponenten.'});
 assert.doesNotMatch(description,/kraken|proinvite|yc4ggk3f|Werbung \/ Referral/i);
 assert.match(description,/https:\/\/capital-ai\.online\/learning/);
 assert.match(description,/Keine persönliche Anlageberatung/);
});

test('Media Studio draft recipes reference the universal brand contract without release authority',()=>{
 for(const p of [createCapitalAiMediaStudioProject(),createCapitalAiLandingBlueprintVideoProject()]){
  assert.equal(p.metadata?.universeBrandContract,'CAPITAL_AI_UNIVERSE_BRAND_OS@1');
  assert.equal(p.renderRecipe.publishReady,false);
 }
});

import { planCinematicMedia, executeCinematicMedia, CINEMATIC_ADAPTERS } from '../Adapters/CinematicMediaPipeline';

test('cinematic adapters are metadata-only and deny all execution', () => {
  const project = createCapitalAiMediaStudioProject();
  const before = JSON.stringify(project);
  for (const adapter of CINEMATIC_ADAPTERS) {
    const plan = planCinematicMedia(project, adapter);
    assert.equal(plan.executionEnabled, false);
    assert.equal(plan.providerCallsAllowed, false);
    assert.equal(plan.modelDownloadsAllowed, false);
    assert.equal(plan.publicationAllowed, false);
    assert.equal(plan.customerDistributionAllowed, false);
    assert.equal(plan.additionalBudgetEur, 0);
    assert.equal(plan.networkPolicy, 'offline');
    assert.equal(plan.canonicalTimeline, 'MediaProjectV2');
    assert.equal(plan.durationFrames, project.durationFrames);
    assert.throws(() => executeCinematicMedia({ ...plan, executionEnabled: true }), /RUNTIME_DISABLED/);
  }
  assert.equal(JSON.stringify(project), before);
  assert.throws(() => planCinematicMedia(project, 'unknown'), /UNKNOWN_ADAPTER/);
  assert.throws(() => planCinematicMedia({ ...project, renderRecipe: { ...project.renderRecipe, networkPolicy: 'provider-isolated' } }, 'ffmpeg'), /INVALID_PROJECT/);
  assert.throws(() => planCinematicMedia({ ...project, assets: [{ id: 'foreign', kind: 'audio', sourceType: 'asset-registry', reference: 'foreign-asset' }] }, 'tts'), /ASSET_ADMISSION_REQUIRED/);
});

import { AUDIO_CANDIDATE_TASKS, inspectAudioEvidence, planAudioCandidate, executeAudioCandidate } from '../Adapters/AudioCandidateRegistry';
const audioRegistry = () => JSON.parse(readFileSync(resolve('docs/product/vie-audio-registry.json'), 'utf8'));
const validShape = { revision: 'a'.repeat(40), artifactSha256: 'b'.repeat(64), observedSha256: 'b'.repeat(64), codeLicense: 'MIT', modelLicense: 'Apache-2.0', dependencyInventorySha256: 'c'.repeat(64), commercialRights: 'VERIFIED' };
test('A01 owner revocation recorded without activation', () => { const r = audioRegistry(); assert.equal(r.ownerDecision, 'AUDIO_HOLD_REVOCATION'); assert.equal(r.productionActivation, false); });
test('A02 missing revision denied', () => assert.ok(inspectAudioEvidence({...validShape, revision: undefined}).blockers.includes('REVISION')));
test('A03 missing artifact SHA denied', () => assert.ok(inspectAudioEvidence({...validShape, artifactSha256: undefined}).blockers.includes('ARTIFACT_SHA256')));
test('A04 mismatched hash denied', () => assert.ok(inspectAudioEvidence({...validShape, observedSha256: 'd'.repeat(64)}).blockers.includes('HASH_MATCH')));
test('A05 unknown model license denied', () => assert.ok(inspectAudioEvidence({...validShape, modelLicense: undefined}).blockers.includes('LICENSE')));
test('A06 noncommercial license denied', () => assert.ok(inspectAudioEvidence({...validShape, modelLicense: 'CC-BY-NC-4.0'}).blockers.includes('LICENSE')));
test('A07 missing rights or dependencies denied', () => { const r=inspectAudioEvidence({...validShape, commercialRights: undefined, dependencyInventorySha256: undefined}); assert.ok(r.blockers.includes('COMMERCIAL_RIGHTS')); assert.ok(r.blockers.includes('DEPENDENCIES')); });
test('A08 unadmitted assets denied', () => {const p=createCapitalAiMediaStudioProject(); assert.throws(()=>planAudioCandidate({...p,assets:[{id:'foreign',kind:'audio',sourceType:'asset-registry',reference:'foreign-asset'}]},'zonos3-mini'),/ASSET_ADMISSION_REQUIRED/);});
test('A09 candidates cannot download or call providers', () => {for(const id of Object.keys(AUDIO_CANDIDATE_TASKS)){const p=planAudioCandidate(createCapitalAiMediaStudioProject(),id);assert.equal(p.modelDownloadsAllowed,false);assert.equal(p.providerCallsAllowed,false);}});
test('A10 complete caller evidence grants no execution', () => {assert.equal(inspectAudioEvidence(validShape).admitted,false);assert.throws(()=>executeAudioCandidate(validShape),/AUDIO_RUNTIME_DISABLED/);});
test('A11 publication and registry promotion denied', () => {const r=audioRegistry();assert.equal(r.publicationAllowed,false);assert.deepEqual(r.candidates.map((c:{id:string})=>c.id),Object.keys(AUDIO_CANDIDATE_TASKS));for(const c of r.candidates){assert.equal(c.state,'RESEARCH_ONLY');assert.equal(c.installed,false);assert.equal(c.artifactSha256,null);}});
test('A12 existing LGPL profile preserved', () => {const p=JSON.parse(readFileSync(resolve('deploy/social-media/ffmpeg-build-profile.json'),'utf8'));assert.equal(p.licenseProfile.sharedLibraries,true);assert.equal(p.licenseProfile.staticLibraries,false);assert.ok(p.licenseProfile.forbiddenConfigureFlags.includes('--enable-gpl'));assert.ok(p.licenseProfile.forbiddenConfigureFlags.includes('--enable-nonfree'));assert.equal(p.productionEligible,false);});

test('AR01 model evidence stays revision-bound and missing weights deny admission', () => {
  const r = audioRegistry();
  for (const c of r.candidates) {
    assert.match(c.revision, /^[a-f0-9]{40}$/);
    assert.equal(c.artifactEvidence.modelCardUrl, 'https://huggingface.co/' + c.repo + '/blob/' + c.revision + '/README.md');
    assert.equal(c.artifactEvidence.weightsDownloaded, false);
    assert.equal(c.artifactEvidence.status, 'NOT_PROVEN');
    assert.equal(c.artifactSha256, null);
    assert.equal(c.commercialRights, 'NOT_PROVEN');
    assert.equal(inspectAudioEvidence(c).admitted, false);
  }
});
test('AR02 Git blob identity is not a model weight SHA256 or transitive closure', () => {
  for (const c of audioRegistry().candidates) {
    if (!c.codeEvidence) continue;
    assert.match(c.codeRevision, /^[a-f0-9]{40}$/);
    assert.match(c.codeEvidence.licenseGitBlob, /^[a-f0-9]{40}$/);
    assert.match(c.codeEvidence.dependencyManifestGitBlob, /^[a-f0-9]{40}$/);
    assert.equal(c.codeEvidence.transitiveClosure, 'NOT_PROVEN');
    assert.equal(c.dependencyInventorySha256, null);
    assert.ok(inspectAudioEvidence({...validShape, artifactSha256: c.codeEvidence.licenseGitBlob}).blockers.includes('ARTIFACT_SHA256'));
  }
});

import { audioMetadataUrl, resolveAudioLfsMetadata } from '../Adapters/AudioArtifactMetadata';
const lfsRequest = { repository: 'Example/Audio', revision: 'a'.repeat(40), path: 'weights/model.safetensors' };
const lfsEntry = { type: 'file', path: lfsRequest.path, oid: 'b'.repeat(40), size: 1024, lfs: { oid: 'c'.repeat(64), size: 1024 } };
const lfsUrl = audioMetadataUrl(lfsRequest);
test('AR03 ACE code evidence persists without admission', () => {
  const c = audioRegistry().candidates.find((candidate: {id:string}) => candidate.id === 'ace-step-1.5');
  assert.equal(c.codeRevision, '2e59c9d00d62c86ddb3d3b779203a20663f001f7');
  assert.equal(c.codeLicense, 'MIT');
  assert.equal(c.codeEvidence.transitiveClosure, 'NOT_PROVEN');
  assert.equal(c.artifactSha256, null);
});
test('AR04 metadata captures published digest but never observed bytes or admission', () => {
  const result = resolveAudioLfsMetadata(lfsRequest, lfsUrl, [lfsEntry]);
  assert.equal(result.publishedSha256, 'c'.repeat(64));
  assert.equal(result.observedSha256, null);
  assert.equal(result.state, 'UNVERIFIED_CAPTURE');
  assert.equal(result.admitted, false);
  assert.equal(result.weightsDownloaded, false);
});
test('AR05 mutable revisions and unsafe paths are denied', () => {
  for (const request of [{...lfsRequest, revision:'main'}, {...lfsRequest, path:'../model'}, {...lfsRequest, repository:'https://example.com/a'}]) {
    assert.throws(() => audioMetadataUrl(request), /LFS_REQUEST_INVALID/);
  }
});
test('AR06 wrong source or revision cannot satisfy pointer binding', () => {
  assert.throws(() => resolveAudioLfsMetadata(lfsRequest, lfsUrl.replace(lfsRequest.revision,'d'.repeat(40)), [lfsEntry]), /LFS_SOURCE_MISMATCH/);
});
test('AR07 missing or duplicate exact paths deny pointer resolution', () => {
  for (const entries of [[], [lfsEntry,lfsEntry]]) assert.throws(() => resolveAudioLfsMetadata(lfsRequest,lfsUrl,entries), /LFS_PATH_MISSING_OR_DUPLICATE/);
});
test('AR08 invalid digest or size cannot be used as SHA256 evidence', () => {
  for (const lfs of [{oid:'b'.repeat(40),size:1024},{oid:'c'.repeat(64),size:0},{oid:'c'.repeat(64),size:2048}]) {
    assert.throws(() => resolveAudioLfsMetadata(lfsRequest,lfsUrl,[{...lfsEntry,lfs}]), /LFS_POINTER_INVALID/);
  }
});
test('AR09 resolver never upgrades caller evidence to runtime authority', () => {
  const result = resolveAudioLfsMetadata(lfsRequest,lfsUrl,[lfsEntry]);
  assert.equal(inspectAudioEvidence({...validShape, artifactSha256:result.publishedSha256, observedSha256:undefined}).admitted,false);
  assert.throws(() => executeAudioCandidate(result), /AUDIO_RUNTIME_DISABLED/);
});

import { collectAudioMetadata, AUDIO_METADATA_LIMITS } from '../Adapters/AudioMetadataCollector';
const collectorId = 'ming-3-tts';
const collectorEntry = {type:'file',path:'model.safetensors',oid:'a'.repeat(40),size:1024,lfs:{sha256:'b'.repeat(64),size:1024}};
function metadataResponse(url:string, entries:unknown, headers:Record<string,string> = {}, status=200) {
  const response = new Response(JSON.stringify(entries),{status,headers:{'content-type':'application/json',...headers}});
  Object.defineProperty(response,'url',{value:url});
  return response;
}
test('AC01 collector uses only pinned HTTPS metadata and normalizes SHA256',async()=>{
  const result=await collectAudioMetadata(collectorId,async(url,init)=>{
    assert.match(url,/^https:\/\/huggingface\.co\/api\/models\/inclusionAI\/Ming-3\.0-tts-0\.5B\/tree\/ffd36ab5764c39c7e5565dfed66a3aeeced58ab9\?/);
    assert.equal(init.redirect,'error'); assert.equal(init.credentials,'omit'); assert.equal(init.method,'GET'); assert.ok(init.signal);
    return metadataResponse(url,[collectorEntry]);
  });
  assert.equal(result.pointers[0].publishedSha256,'b'.repeat(64)); assert.equal(result.admitted,false); assert.equal(result.weightsDownloaded,false);
});
test('AC02 unknown candidate denied before network access',async()=>{
  await assert.rejects(collectAudioMetadata('__proto__',async()=>{throw Error('UNEXPECTED_NETWORK')}),/METADATA_UNKNOWN_CANDIDATE/);
});
test('AC03 pagination stays on identical pinned tree',async()=>{
  let calls=0;
  const result=await collectAudioMetadata(collectorId,async(url)=>{
    calls++;
    return calls===1?metadataResponse(url,[collectorEntry],{link:'<'+url+'&cursor=abc>; rel="next"'}):metadataResponse(url,[{...collectorEntry,path:'other.safetensors'}]);
  });
  assert.equal(calls,2); assert.equal(result.pointers.length,2);
});
test('AC04 external and weight endpoint pagination denied',async()=>{
  for(const next of ['https://example.com/api/models/x','https://huggingface.co/inclusionAI/Ming-3.0-tts-0.5B/resolve/main/model.safetensors']){
    await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[],{link:'<'+next+'>; rel="next"'})),/METADATA_LINK_INVALID/);
  }
});
test('AC05 redirects and response URL drift denied',async()=>{
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[],{},302)),/METADATA_RESPONSE_INVALID/);
  await assert.rejects(collectAudioMetadata(collectorId,async()=>metadataResponse('https://example.com',[])),/METADATA_RESPONSE_INVALID/);
});
test('AC06 response byte and content type limits enforced',async()=>{
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[],{'content-length':String(AUDIO_METADATA_LIMITS.pageBytes+1)})),/METADATA_BYTE_LIMIT/);
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[],{'content-type':'application/octet-stream'})),/METADATA_CONTENT_TYPE/);
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,'x'.repeat(AUDIO_METADATA_LIMITS.pageBytes))),/METADATA_BYTE_LIMIT/);
});
test('AC07 repeated cursors and duplicate paths fail closed',async()=>{
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[collectorEntry,collectorEntry])),/METADATA_ENTRY_INVALID/);
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[],{link:'<'+url.split('&cursor=')[0]+'&cursor=abc>; rel="next"'})),/METADATA_PAGE_LIMIT/);
});
test('AC08 conflicting digests rejected',async()=>{
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[{...collectorEntry,lfs:{...collectorEntry.lfs,oid:'c'.repeat(64)}}])),/METADATA_DIGEST_CONFLICT/);
});
test('AC09 registry and collector revision pins agree',async()=>{
  for(const c of audioRegistry().candidates){
    const result=await collectAudioMetadata(c.id,async(url)=>metadataResponse(url,[collectorEntry]));
    assert.equal(result.repository,c.repo); assert.equal(result.revision,c.revision);
  }
});

test('AC10 ZONOS paths with internal spaces preserve exact identity',async()=>{
  const path='gguf/voices/Mandarin Chinese/voice.gguf';
  const result=await collectAudioMetadata('zonos3-mini',async(url)=>metadataResponse(url,[{...collectorEntry,path}]));
  assert.equal(result.pointers[0].path,path); assert.equal(result.admitted,false);
});
test('AC11 traversal, controls and URL manipulation denied',async()=>{
  for(const path of ['../x','a/../x','a//x','a\\x','a/%2e%2e/x','a/x?y','a/x#y','a/ x','a/x ','a/\nx','/x']){
    await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[{...collectorEntry,path}])),/METADATA_ENTRY_INVALID/);
  }
});
test('AC12 ignoring abort cannot block request deadline',async()=>{
  let captured: AbortSignal | undefined;
  await assert.rejects(collectAudioMetadata(collectorId,async(_url,init)=>{
    captured=init.signal as AbortSignal;
    return new Promise<Response>(()=>{});
  },{timeoutMs:20}),/METADATA_TIMEOUT/);
  assert.equal(captured?.aborted,true);
});
test('AC13 blocked response stream is cancelled at deadline',async()=>{
  let cancelled=false;
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>{
    const response=new Response(new ReadableStream({pull(){return new Promise<void>(()=>{});},cancel(){cancelled=true;}}),{headers:{'content-type':'application/json'}});
    Object.defineProperty(response,'url',{value:url});
    return response;
  },{timeoutMs:20}),/METADATA_TIMEOUT/);
  assert.equal(cancelled,true);
});
test('AC14 overall deadline overrides per-request timeout',async()=>{
  let signal: AbortSignal | undefined;
  await assert.rejects(collectAudioMetadata(collectorId,async(_url,init)=>{
    signal=init.signal as AbortSignal;
    return new Promise<Response>(()=>{});
  },{timeoutMs:1000,totalTimeoutMs:20}),/METADATA_TIMEOUT/);
  assert.equal(signal?.aborted,true);
});
test('AC15 page cap and non-increasing limits enforced',async()=>{
  let calls=0;
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>{
    calls++;return metadataResponse(url,[collectorEntry],{link:'<'+url+'&cursor=abc>; rel="next"'});
  },{pages:1}),/METADATA_PAGE_LIMIT/);
  assert.equal(calls,1);
  await assert.rejects(collectAudioMetadata(collectorId,async()=>{throw Error('UNEXPECTED_NETWORK');},{pages:21}),/METADATA_LIMIT_INVALID/);
});
test('AC16 cumulative byte limit enforced across pages',async()=>{
  const bytes=new TextEncoder().encode(JSON.stringify([collectorEntry])).length;
  let calls=0;
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>{
    calls++;return calls===1?metadataResponse(url,[collectorEntry],{link:'<'+url+'&cursor=abc>; rel="next"'}):metadataResponse(url,[{...collectorEntry,path:'other.safetensors'}]);
  },{totalBytes:bytes+1}),/METADATA_BYTE_LIMIT/);
  assert.equal(calls,2);
});
test('AC17 empty inventory rejected and partial evidence never admitted',async()=>{
  await assert.rejects(collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[])),/METADATA_INVENTORY_EMPTY/);
  const result=await collectAudioMetadata(collectorId,async(url)=>metadataResponse(url,[collectorEntry]));
  assert.equal(result.inventoryComplete,false);assert.equal(result.admitted,false);
});
