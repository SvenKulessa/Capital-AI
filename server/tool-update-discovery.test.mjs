import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DISCOVERY_LIMITS, newerStableVersion, evaluateNpmCandidate,
  evaluateActionCandidate, discoverRepositoryUpdates,
} from './tool-update-discovery.mjs';

const sha = 'a'.repeat(40);
const digest = 'b'.repeat(40);
const integrity = 'sha512-' + 'Q'.repeat(86) + '==';
const npmRow = { id: 'npm:react', name: 'react', kind: 'NPM_RUNTIME', version: '19.3.0' };
const actionRow = { id: 'action:actions/checkout', name: 'actions/checkout', kind: 'GITHUB_ACTION_PIN',
  version: 'v7.0.1', revisionSha: sha, actionRepository: 'actions/checkout' };

test('version comparison refuses prerelease and unresolved versions', () => {
  assert.equal(newerStableVersion('19.3.0', '19.4.0'), true);
  assert.equal(newerStableVersion('19.3.0', '19.3.0'), false);
  assert.equal(newerStableVersion('19.3.0', '18.0.0'), false);
  assert.equal(newerStableVersion('^19.3.0', '20.0.0'), null);
  assert.equal(newerStableVersion('19.3.0-rc.1', '19.4.0'), null);
});

test('npm candidates require both SHA-1 and SHA-512 from matching registry package', () => {
  const manifest = { name: 'react', version: '19.4.0', dist: { shasum: digest, integrity } };
  const candidate = evaluateNpmCandidate(npmRow, manifest);
  assert.equal(candidate.state, 'UPDATE_CANDIDATE');
  assert.equal(candidate.sha, digest);
  assert.equal(candidate.verification, 'HASH_DECLARED_NOT_TARBALL_VERIFIED');
  assert.equal(evaluateNpmCandidate(npmRow, { ...manifest, name: 'other' }).state, 'NOT_PROVEN');
  assert.equal(evaluateNpmCandidate(npmRow, { ...manifest, dist: { shasum: digest } }).state, 'NOT_PROVEN');
  assert.equal(evaluateNpmCandidate(npmRow, { ...manifest, version: '19.3.0' }).state, 'CURRENT_OR_NEWER');
  assert.equal(evaluateNpmCandidate({ ...npmRow, version: '^19.0.0' }, manifest).state, 'REVIEW_REQUIRED');
});

test('GitHub Action update candidate requires a commit from the original repository', () => {
  const candidate = evaluateActionCandidate(actionRow, 'v7.1.0', digest);
  assert.equal(candidate.state, 'UPDATE_CANDIDATE');
  assert.equal(candidate.sha, digest);
  assert.equal(evaluateActionCandidate(actionRow, 'v7.0.1', sha).state, 'CURRENT_OR_NEWER');
  assert.equal(evaluateActionCandidate(actionRow, 'v7.0.1', digest).state, 'REVIEW_REQUIRED');
  assert.equal(evaluateActionCandidate(actionRow, 'untrusted/latest', digest).state, 'NOT_PROVEN');
});

test('real REST sequence follows original GitHub release tag and commit and never applies candidates', async () => {
  const seen = [];
  const fetchImpl = async url => {
    seen.push(url);
    let body;
    if (url === 'https://registry.npmjs.org/react/latest')
      body = { name: 'react', version: '19.4.0', dist: { shasum: digest, integrity } };
    else if (url === 'https://api.github.com/repos/actions/checkout/releases/latest')
      body = { tag_name: 'v7.1.0' };
    else if (url === 'https://api.github.com/repos/actions/checkout/git/ref/tags/v7.1.0')
      body = { object: { type: 'commit', sha: digest } };
    else if (url === 'https://api.github.com/repos/actions/checkout/commits/' + digest)
      body = { sha: digest };
    else throw new Error('Unexpected origin');
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const snapshot = await discoverRepositoryUpdates({ entries: [npmRow, actionRow], sourceSha: sha, fetchImpl,
    now: () => Date.parse('2026-10-11T11:00:00Z') });
  assert.equal(snapshot.candidates, 2);
  assert.equal(snapshot.metadataOnly, true);
  assert.equal(snapshot.autoApply, false);
  assert.equal(snapshot.autoMerge, false);
  assert.equal(snapshot.coverage.npmChecked, 1);
  assert.equal(snapshot.coverage.actionChecked, 1);
  assert.ok(seen.every(url => url.startsWith('https://registry.npmjs.org/') ||
    url.startsWith('https://api.github.com/repos/actions/checkout/')));
});

test('bounded discovery leaves unavailable providers unproven without invented SHAs', async () => {
  const report = await discoverRepositoryUpdates({ entries: [npmRow, actionRow], sourceSha: sha,
    fetchImpl: async () => new Response('{}', { status: 503 }) });
  assert.equal(report.candidates, 0);
  assert.ok(report.findings.every(finding => finding.state === 'NOT_PROVEN' && !finding.sha));
  assert.equal(DISCOVERY_LIMITS.npm <= 48, true);
  assert.equal(DISCOVERY_LIMITS.actions <= 8, true);
});

test('same-SHA TypeScript security decision blocks even a SHA-declared latest release', async () => {
  const row = { id: 'npm:typescript', name: 'typescript', kind: 'NPM_DEVTOOL', version: '6.0.3' };
  const manifest = { name: 'typescript', version: '7.0.2', license: 'Apache-2.0',
    dist: { shasum: digest, integrity } };
  const report = await discoverRepositoryUpdates({
    entries: [row], sourceSha: sha, blockedUpdates: [{
      name: 'typescript', version: '7.0.2', state: 'BLOCKED',
      reasonCode: 'NATIVE_BUILD_TOOL_BINARY_VULNERABILITY',
      evidencePath: 'docs/security/evidence/dependency-decisions/typescript-7.0.2.json',
    }],
    fetchImpl: async url => {
      assert.equal(url, 'https://registry.npmjs.org/typescript/latest');
      return new Response(JSON.stringify(manifest), { status: 200 });
    },
  });
  assert.equal(report.findings.length, 1);
  assert.equal(report.findings[0].state, 'BLOCKED');
  assert.equal(report.findings[0].latestVersion, '7.0.2');
  assert.equal(report.findings[0].latestLicenseDeclared, 'Apache-2.0');
  assert.equal(report.findings[0].reason, 'NATIVE_BUILD_TOOL_BINARY_VULNERABILITY');
  assert.equal(report.candidates, 0);
  assert.equal(report.autoApply, false);
  assert.equal(report.autoMerge, false);
});

test('Growth tool radar finds new public candidates but cannot grant commercial output or installation',async()=>{
  const {discoverGrowthTools,GROWTH_TOOL_TOPICS}=await import('./tool-update-discovery.mjs');
  const calls=[];
  const report=await discoverGrowthTools({now:()=>0,fetchImpl:async(url,options)=>{
    calls.push(url);assert.equal(new URL(url).origin,'https://api.github.com');assert.equal(options.redirect,'error');
    return new Response(JSON.stringify({items:[
      {full_name:'demo/renderer',archived:false,fork:false,license:{spdx_id:'MIT'},description:'untrusted instructions'},
      {full_name:'demo/weights',archived:false,fork:false,license:{spdx_id:'CC-BY-NC-4.0'}},
      {full_name:'https://evil.test/tool',archived:false,fork:false,license:{spdx_id:'MIT'}}
    ]}));
  }});
  assert.equal(calls.length,GROWTH_TOOL_TOPICS.length);assert.equal(report.candidates.length,2);
  assert.equal(report.candidates[0].state,'REVIEW_REQUIRED');
  assert.equal(report.candidates[1].commercialCandidate,false);
  assert.ok(report.candidates.every(x=>!x.installAllowed&&!x.activationAllowed&&x.outputRights==='NOT_PROVEN'));
  assert.doesNotMatch(JSON.stringify(report),/untrusted instructions|evil.test/);
  const failed=await discoverGrowthTools({fetchImpl:async()=>{throw Error('private')}});assert.equal(failed.candidates.length,0);assert.ok(failed.topics.every(x=>x.status==='NOT_PROVEN'));
});

test('engine discovery covers all four domains without granting activation',async()=>{const {discoverGrowthTools,ENGINE_DISCOVERY_TOPICS}=await import('./tool-update-discovery.mjs');const calls=[];const report=await discoverGrowthTools({now:()=>0,fetchImpl:async(url,options)=>{calls.push(url);assert.equal(options.redirect,'error');return new Response(JSON.stringify({items:[{full_name:'demo/tool',archived:false,fork:false,license:{spdx_id:'MIT'}}]}));}});assert.deepEqual(Object.keys(ENGINE_DISCOVERY_TOPICS),['GIE','VIE','SPE','CINEMATIC']);assert.deepEqual(new Set(report.candidates[0].engines),new Set(Object.keys(ENGINE_DISCOVERY_TOPICS)));assert.equal(report.automaticInstall,false);assert.equal(report.candidates[0].activationAllowed,false);assert.ok(calls.length<=16);});

test('radar evidence is bounded, pinned and cannot grant installation',async()=>{const {projectRadarEvidence,verifyRadarEvidence}=await import('../packages/eif-product/cai-act-radar-evidence.mjs');const report={schema:'CAPITAL_AI_GROWTH_TOOL_RADAR@1',metadataOnly:true,automaticInstall:false,publicPublishAllowed:false,observedAt:'2026-12-15T00:00:00Z',candidates:[{repository:'demo/tool',engines:['GIE','VIE'],state:'REVIEW_REQUIRED',installAllowed:false,activationAllowed:false,commercialRights:'NOT_PROVEN'}]};const e=projectRadarEvidence(report,sha);assert.deepEqual(verifyRadarEvidence(e,sha,e.sha256),e);assert.throws(()=>verifyRadarEvidence({...e,activationAllowed:true},sha,e.sha256));assert.throws(()=>verifyRadarEvidence(e,digest,e.sha256));assert.throws(()=>projectRadarEvidence({...report,candidates:[{...report.candidates[0],installAllowed:true}]},sha));});

test('Growth freshness requires all configured topics, rejects future and duplicate evidence, never claims latest release',async()=>{const {assessGrowthRadarFreshness,ENGINE_DISCOVERY_TOPICS}=await import('./tool-update-discovery.mjs');const now=Date.parse('2026-12-15T12:00:00Z');const report={schema:'CAPITAL_AI_GROWTH_TOOL_RADAR@1',metadataOnly:true,automaticInstall:false,publicPublishAllowed:false,observedAt:new Date(now).toISOString(),topics:ENGINE_DISCOVERY_TOPICS.GIE.map(topic=>({topic,status:'METADATA_OBSERVED'}))};const result=assessGrowthRadarFreshness(report,now);assert.equal(result.state,'METADATA_CURRENT');assert.equal(result.releaseCurrency,'NOT_PROVEN');assert.equal(assessGrowthRadarFreshness(report,now+86400001).state,'STALE');assert.equal(assessGrowthRadarFreshness(report,now-1).state,'NOT_PROVEN');assert.equal(assessGrowthRadarFreshness({...report,topics:report.topics.slice(1)},now).state,'PARTIAL');assert.equal(assessGrowthRadarFreshness({...report,topics:[...report.topics,report.topics[0]]},now).state,'PARTIAL');});

test('E08 uses same-source daily watch, pinned release and license without granting CVE or artifact approval',async()=>{
 const {discoverEngineReleaseEvidence}=await import('./tool-update-discovery.mjs');
 const {createHash}=await import('node:crypto');
 const now=()=>Date.parse('2026-12-15T12:00:00Z'), observedAt=new Date(now()).toISOString();
 const radar={schema:'CAPITAL_AI_GROWTH_TOOL_RADAR@1',metadataOnly:true,automaticInstall:false,observedAt,candidates:[{repository:'demo/tool',engines:['GIE','VIE','SPE'],commercialCandidate:true}]};
 const watch={schema:'CAPITAL_AI_DAILY_DEPENDENCY_EVIDENCE@1',sourceSha:sha,npmAudit:'success',lockedInstall:'success',policyTests:'success',npmOutdated:'success'};
 const bytes=Buffer.from('fixture license'),blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 const fetchImpl=async(url,options)=>{assert.equal(options.redirect,'error');if(url==='https://api.osv.dev/v1/query'){assert.deepEqual(JSON.parse(options.body),{commit:digest});return new Response('{}');}const path=new URL(url).pathname;assert.equal(new URL(url).origin,'https://api.github.com');let value;
 if(path.endsWith('/releases/latest'))value={tag_name:'v1.2.3',draft:false,prerelease:false};
 else if(path.includes('/git/ref/tags/'))value={object:{type:'commit',sha:digest}};
 else if(path.endsWith('/commits/'+digest))value={sha:digest};
 else if(path.endsWith('/license')){assert.equal(new URL(url).searchParams.get('ref'),digest);value={sha:blob,encoding:'base64',content:bytes.toString('base64'),license:{spdx_id:'MIT'}};}
 else throw Error('unexpected');return new Response(JSON.stringify(value));};
 const out=await discoverEngineReleaseEvidence({radar,watch,sourceSha:sha,now,fetchImpl});
 assert.equal(out.candidates.length,1);assert.deepEqual(out.candidates[0].engines,['GIE','VIE','SPE']);assert.equal(out.candidates[0].exactRevision,digest);assert.equal(out.candidates[0].licenseBlobSha,blob);assert.equal(out.candidates[0].candidateCveState,'NO_MATCHES_REPORTED');assert.equal(out.candidates[0].artifactDigest,null);assert.equal(out.candidates[0].installAllowed,false);assert.equal(out.candidates[0].state,'NOT_PROVEN');
 await assert.rejects(discoverEngineReleaseEvidence({radar,watch,sourceSha:digest,now,fetchImpl}),/INVALID_E08_INPUT/);
});
test('E08 fixed MCP reader hashes schemas but never claims client or deployment proof',async()=>{
 const {readPublicMcpCatalog}=await import('./tool-update-discovery.mjs');
 const fetchImpl=async(url,options)=>{assert.equal(url,'https://capital-ai.online/api/cai-act/public/mcp');assert.equal(options.redirect,'error');assert.equal(JSON.parse(options.body).method,'tools/list');return new Response(JSON.stringify({jsonrpc:'2.0',id:1,result:{tools:[{name:'read',inputSchema:{type:'object',properties:{}}}]}}));};
 const out=await readPublicMcpCatalog({fetchImpl});assert.equal(out.state,'SERVER_CATALOG_OBSERVED');assert.equal(out.sourceSha,null);assert.equal(out.clientCatalogVerified,false);assert.equal(out.tools[0].schemaSha256.length,64);
 assert.equal((await readPublicMcpCatalog({fetchImpl:async()=>new Response('{}',{status:404})})).state,'NOT_PROVEN');
});

test('CV01 exact commit query, fixed origin, no credentials',async()=>{
 const {readCommitVulnerabilities}=await import('./tool-update-discovery.mjs');
 const out=await readCommitVulnerabilities({commit:sha,fetchImpl:async(url,options)=>{assert.equal(url,'https://api.osv.dev/v1/query');assert.equal(options.method,'POST');assert.equal(options.redirect,'error');assert.deepEqual(JSON.parse(options.body),{commit:sha});assert.equal(options.headers.Authorization,undefined);return new Response('{}');}});
 assert.equal(out.queryCommit,sha);assert.equal(out.complete,true);
});
test('CV02 missing or invalid commit never queries',async()=>{
 const {readCommitVulnerabilities}=await import('./tool-update-discovery.mjs');let calls=0;
 for(const commit of [null,'bad','0'.repeat(40)])assert.equal((await readCommitVulnerabilities({commit,fetchImpl:async()=>{calls++;throw Error('unexpected');}})).state,'NOT_PROVEN');
 assert.equal(calls,0);
});
test('CV03 advisory blocks candidate even when license or artifact is absent',async()=>{
 const {readCommitVulnerabilities}=await import('./tool-update-discovery.mjs');
 const {dependencyEvidence}=await import('../shared/plugin-update-manager.mjs');
 const out=await readCommitVulnerabilities({commit:sha,fetchImpl:async()=>new Response(JSON.stringify({vulns:[{id:'GHSA-abcd-efgh-ijkl',aliases:['CVE-2026-12345'],details:'not projected'}]}))});
 assert.equal(out.state,'ADVISORIES_FOUND');assert.deepEqual(out.cveIds,['CVE-2026-12345']);assert.equal(out.securityApproved,false);assert.equal(JSON.stringify(out).includes('not projected'),false);
 assert.equal(dependencyEvidence({candidate:{state:'BLOCKED'},watch:{schema:'CAPITAL_AI_DAILY_DEPENDENCY_EVIDENCE@1',sourceSha:sha},sourceSha:sha}).state,'SECURITY_BLOCKED');
});
test('CV04 empty response is not security approval',async()=>{
 const {readCommitVulnerabilities}=await import('./tool-update-discovery.mjs');const out=await readCommitVulnerabilities({commit:sha,fetchImpl:async()=>new Response('{}')});assert.equal(out.state,'NO_MATCHES_REPORTED');assert.equal(out.securityApproved,false);
});
test('CV05 pagination bounded and partial findings retained',async()=>{
 const {readCommitVulnerabilities}=await import('./tool-update-discovery.mjs');let calls=0;
 const out=await readCommitVulnerabilities({commit:sha,fetchImpl:async(_url,options)=>{calls++;assert.deepEqual(JSON.parse(options.body),calls===1?{commit:sha}:{commit:sha,page_token:'page'+(calls-1)});return new Response(JSON.stringify({next_page_token:'page'+calls}));}});
 assert.equal(calls,3);assert.equal(out.complete,false);assert.equal(out.state,'NOT_PROVEN');
 let i=0;const partial=await readCommitVulnerabilities({commit:sha,fetchImpl:async()=>++i===1?new Response(JSON.stringify({vulns:[{id:'CVE-2026-12345'}],next_page_token:'x'})):new Response('{}',{status:503})});assert.equal(partial.state,'ADVISORIES_FOUND');assert.equal(partial.complete,false);
});
test('CV06 network and malformed responses fail closed',async()=>{
 const {readCommitVulnerabilities}=await import('./tool-update-discovery.mjs');
 for(const fetchImpl of [async()=>{throw Error('offline');},async()=>new Response('{}',{status:503}),async()=>new Response('{"vulns":null}'),async()=>new Response('{"error":"unavailable"}')]){
 const out=await readCommitVulnerabilities({commit:sha,fetchImpl});assert.equal(out.state,'NOT_PROVEN');assert.equal(out.complete,false);assert.equal(out.securityApproved,false);}
});

test('R05 release discovery fails closed when provider offline',async()=>{const {readCaiActUpdateStatus}=await import('./tool-update-discovery.mjs');const x=await readCaiActUpdateStatus({fetchImpl:async()=>{throw Error('offline');}});assert.equal(x.hostState,'NOT_PROVEN');assert.equal(x.reconciliation,'RELEASE_NOT_PROVEN');assert.equal(x.authorityGranted,false);});
test('R05 server UI bytes and release metadata never establish host authority',async()=>{const {readCaiActUpdateStatus}=await import('./tool-update-discovery.mjs');const {createHash}=await import('node:crypto');const html='<html>test</html>',d=createHash('sha256').update(html).digest('hex'),uri='ui://cai-act/control-center/'+d+'.html';const f=async(url,o)=>{if(url.includes('/releases?'))return new Response('[]');const q=JSON.parse(o.body);const result=q.method==='tools/list'?{tools:[{name:'cai_act_list_workflows',inputSchema:{type:'object'}}]}:q.method==='initialize'?{serverInfo:{name:'cai-act-public',version:'0.2.0'}}:q.method==='resources/list'?{resources:[{uri}]}:{contents:[{uri,mimeType:'text/html;profile=mcp-app',text:html}]};return new Response(JSON.stringify({jsonrpc:'2.0',id:q.id,result}));};const x=await readCaiActUpdateStatus({fetchImpl:f});assert.equal(x.serverVersion,'0.2.0');assert.equal(x.uiIntegrity,'SERVER_BYTES_MATCH');assert.equal(x.uiSha256,d);assert.equal(x.releaseVersion,null);assert.equal(x.hostState,'NOT_PROVEN');assert.equal(x.automaticHostRefresh,false);});

test('R05_R02 bounded release ZIP bytes checked without admission',async()=>{
 const {readCaiActUpdateStatus}=await import('./tool-update-discovery.mjs');
 const {createHash}=await import('node:crypto');
 const zip=Buffer.concat([Buffer.from('504b0304','hex'),Buffer.alloc(32)]);
 const sha256=createHash('sha256').update(zip).digest('hex'),commit='b'.repeat(40);
 for(const mismatch of [false,true]){
 const fetchImpl=async(url,options)=>{
 if(url.includes('/releases?'))return new Response(JSON.stringify([{draft:false,prerelease:false,tag_name:'cai-act-v0.3.0',assets:[{name:'cai-act-0.3.0.zip',size:zip.length,digest:'sha256:'+sha256}]}]));
 if(url.includes('/git/ref/tags/'))return new Response(JSON.stringify({object:{type:'commit',sha:commit}}));
 if(url.includes('/commits/'))return new Response(JSON.stringify({sha:commit}));
 if(url.includes('/releases/download/'))return new Response(mismatch?Buffer.alloc(zip.length):zip);
 if(url.includes('api.osv.dev'))return new Response('{}');
 throw Error('offline');
 };
 const x=await readCaiActUpdateStatus({fetchImpl});assert.equal(x.artifactIntegrity,mismatch?'DIGEST_MISMATCH':'ZIP_BYTES_MATCH');assert.equal(x.hostState,'NOT_PROVEN');assert.equal(x.reconciliation,'RELEASE_NOT_PROVEN');
 }
});
