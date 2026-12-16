import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import skillRegistry from '../../../.agents/skills/registry.json' with { type: 'json' };
import { buildChatFollowUps, classifyChatDomain, serializeChatFollowUp, CHAT_BRAND } from '../chatNextStepPrompts';
import { ChatNextStepActions } from '../../components/ChatNextStepActions';
import { openHeroBuddy, takePendingHeroBuddyOpen } from '../../components/heroBuddyEvents';

test('the chat windows share three short labelled copy actions with screenreader feedback', () => {
  const html = renderToStaticMarkup(React.createElement(ChatNextStepActions, {
    task: 'Behebe den Chat Layout Fehler auf Mobilgeräten.',
    compact: true,
  }));
  assert.match(html, /Nächste Schritte/);
  assert.equal((html.match(/Prompt kopieren<\/button>/g) || []).length, 3);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /min-h-11/);
  assert.match(html, /role="status"/);
  assert.match(html, /focus-visible:outline/);
});

test('an empty task does not fabricate follow-up actions', () => {
  assert.deepEqual(buildChatFollowUps('   '), []);
  assert.equal(renderToStaticMarkup(React.createElement(ChatNextStepActions, { task: '' })), '');
});

test('task signals select registered skills without claiming connection or approval', () => {
  const steps = buildChatFollowUps('GA4 Attribution und Instagram Social Content Kampagne erstellen');
  assert.equal(steps.length, 3);
  assert.ok(steps.every(step => step.domain === 'GROWTH'));
  assert.ok(steps.every(step => step.skills.includes('growth-engineering')));
  assert.ok(steps.some(step => step.skills.includes('analytics-intelligence')));
  assert.ok(steps.every(step => step.prompt.includes('src/platform/SocialMediaEngine')));
  assert.ok(steps.every(step => step.prompt.includes('kein ungeprüftes Publishing')));
  assert.ok(steps.every(step => step.prompt.includes('LangGraph')));
  assert.ok(steps.every(step => step.prompt.includes('MULTI') === false));
});

test('registered skills resolve to canonical metadata, not guessed plugins or a second authority', () => {
  const domain = classifyChatDomain('Prüfe OAuth tenant isolation beim Docker Deploy');
  assert.equal(domain, 'TRUST');
  for (const task of [
    'Implementiere UI und Screenreader in Chat',
    'Risikoprüfung mit DSGVO und Secrets',
    'Render Docker Security Gate',
    'X Social Content Engine Kampagne',
    'Portfolio Backtest',
  ]) {
    const results = buildChatFollowUps(task);
    assert.equal(results.length, 3);
    assert.deepEqual(results.map(result => result.id), ['execute', 'audit', 'verify']);
    assert.ok(results.every(result => result.skills.every(skill =>
      Object.hasOwn(skillRegistry.skillGovernance, skill) && result.prompt.includes('.agents/skills/' + skill + '/SKILL.md'))));
    assert.ok(results.every(result => result.prompt.includes('Root-AGENTS.md')));
  }
});

test('untrusted credential-shaped text is removed and follow-up copying never performs privileged actions', () => {
  const steps = buildChatFollowUps('Bitte nutze token=ghp_abcdefgh1234567890 für meine Chat App');
  assert.equal(steps.length, 3);
  assert.ok(steps.every(step => step.prompt.includes('[SECRET_ENTFERNT]')));
  assert.ok(steps.every(step => !step.prompt.includes('ghp_abcdefgh1234567890')));
  assert.ok(steps.every(step => step.prompt.includes('Keine neuen Kosten')));
  assert.ok(steps.every(step => step.prompt.includes('GitHub-Rulesets')));
});


test('Social channel intent is not hijacked by incidental OAuth or GitHub words', () => {
  assert.equal(classifyChatDomain('Instagram Kampagne mit OAuth Verbindung und GitHub Evidence'), 'GROWTH');
  assert.equal(classifyChatDomain('Erstelle Beitrag auf X und prüfe die API Kosten'), 'GROWTH');
  assert.equal(classifyChatDomain('Repariere Copy Button im Chatfenster und prüfe GitHub CI'), 'PRODUCT');
  assert.equal(classifyChatDomain('Prüfe OAuth tenant isolation beim Docker Deploy'), 'TRUST');
});

test('B2B campaigns use canonical revenue skill and platform-specific social safety contract', () => {
  const scenarios = [
    {task:'Instagram B2B Lead Funnel mit Consent und OAuth Kampagne', required:['INSTAGRAM:', 'B2B:', 'revenue-engineering/SKILL.md']},
    {task:'Erstelle Beitrag auf X mit URL und Asset', required:['X:', 'Owner-OAuth', 'Publisher-Receipt']},
    {task:'Erstelle YouTube Video Kampagne als Entwurf', required:['YOUTUBE:', 'OAuth-Scopes', 'Private-Upload']},
  ];
  for (const {task,required} of scenarios) {
    const steps = buildChatFollowUps(task);
    assert.equal(steps.length, 3);
    assert.equal(steps[0].domain, 'GROWTH');
    for (const term of required) assert.ok(steps[0].prompt.includes(term), task + ' missing ' + term);
    assert.match(steps[0].prompt, /Draft → Review → Asset-Provenance\/SHA-256/);
    assert.match(steps[0].prompt, /kein.*Publishing/i);
    assert.match(steps[0].prompt, /tatsächlich.*Apps/i);
    assert.match(steps[1].prompt, /ausschließlich read-only/);
  }
});

test('pure SEO routing does not invent a social publisher workflow', () => {
  const steps = buildChatFollowUps('Verbessere canonical URLs und sitemap SEO');
  assert.equal(steps[0].domain, 'GROWTH');
  assert.ok(steps[0].skills.includes('seo-engineering'));
  assert.ok(!steps[0].prompt.includes('Publisher-Receipt'));
  assert.ok(!steps[0].prompt.includes('Draft → Review → Asset-Provenance'));
});

test('explicit read-only scope wins over apparent mutating verbs', () => {
  for (const task of [
    'Nur prüfen, nicht implementieren: repariere gegebenenfalls später die OAuth-Konfiguration.',
    'read-only Audit der Social Content Engine, implementiere jetzt nichts.',
    'Keine Änderungen: Bitte Fix und Deployment evaluieren.',
  ]) {
    const steps = buildChatFollowUps(task);
    assert.equal(steps[0].label, 'Read-only prüfen und belegen');
    assert.match(steps[0].prompt, /Untersuche ausschließlich read-only/);
    assert.ok(!steps[0].prompt.includes('Reproduziere den konkreten Fehler, implementiere'));
    assert.ok(!steps[0].prompt.includes('bei belegter Mergefreigabe regulär squash-mergen'));
  }
});

test('a requested read-only adapter remains an authorized implementation task', () => {
  const steps = buildChatFollowUps('Implementiere einen read-only Adapter für GA4 mit Negativtests');
  assert.equal(steps[0].label, 'Fehler beheben und validieren');
  assert.match(steps[0].prompt, /Reproduziere den konkreten Fehler, implementiere/);
});

test('recognizable tokens from multiple providers are not repeated into the clipboard prompt', () => {
  // Assemble synthetic tokens only in memory. Never embed a scanner-matching
  // contiguous credential fixture into a shipped source or Docker build layer.
  const letters = ['abcdefgh', 'ijklmnop', '123456'].join('');
  const secrets = [
    ['github', '_pat_', letters].join(''),
    ['gh', 'p_', letters].join(''),
    ['sk', '_live_', letters].join(''),
    ['sk', '-proj-', letters].join(''),
    ['AI', 'za', letters, '789012345'].join(''),
    ['xo', 'xb-', '123456789012', '-', '123456789012'].join(''),
    ['AK', 'IA', 'ABCDEFGHIJKLMNOP'].join(''),
  ];
  for (const secret of secrets) {
    const steps = buildChatFollowUps('Bitte kopiere ' + secret + ' in den Kampagnen-Prompt.');
    assert.equal(steps.length, 3);
    assert.ok(steps.every(s => s.prompt.includes('[SECRET_ENTFERNT]')), 'secret prefix ' + secret.slice(0, 5));
    assert.ok(steps.every(s => !s.prompt.includes(secret)), 'secret leak ' + secret.slice(0, 5));
  }
});

test('lazy JaJa open events are replayed once, including a click before module mount', () => {
  assert.equal(takePendingHeroBuddyOpen(), false);
  openHeroBuddy();
  assert.equal(takePendingHeroBuddyOpen(), true);
  assert.equal(takePendingHeroBuddyOpen(), false);
});


test('Universe-7 role identity and JSON copy are deterministic and non-authorizing', () => {
  for (const domain of ['PRODUCT','MARKET','PLATFORM','TRUST','GROWTH'] as const) {
    const steps = buildChatFollowUps('Prüfe token=example-not-a-real-secret und Architektur',domain);
    assert.equal(steps[0].brand.profileId,CHAT_BRAND.domains[domain].id);
    assert.equal(steps[1].brand.role,'QUALITY');
    assert.equal(steps[1].brand.accent,CHAT_BRAND.palette.green);
    const json = JSON.parse(serializeChatFollowUp(steps[0]));
    assert.equal(json.schema,'CAPITAL_AI_CHAT_FOLLOWUP@1');
    assert.equal(json.domain,domain);
    assert.equal(json.permissionExpansion,false);
    assert.equal(json.executionStatus,'NOT_PROVEN');
    assert.deepEqual(json.skillIds,steps[0].skills);
    assert.equal(json.prompt,steps[0].prompt);
    assert.ok(!json.prompt.includes('example-not-a-real-secret'));
    const html = renderToStaticMarkup(React.createElement(ChatNextStepActions,{task:'Architektur prüfen',domain}));
    assert.match(html,new RegExp('data-brand-profile="'+CHAT_BRAND.domains[domain].id+'"'));
    assert.match(html,/Maschinenlesbare Prompts/);
    assert.match(html,/data-agent-role="QUALITY"/);
    for (const color of Object.values(CHAT_BRAND.palette)) assert.ok(html.includes(color));
  }
});


test('optimized copy-only follow-ups keep canonical slash commands and familiar bounded focus labels', () => {
  const normal = buildChatFollowUps('Implementiere Chat Layout mit Negativtests', 'PRODUCT');
  assert.match(normal[0].prompt, /^\/solo2 · /);
  assert.match(normal[1].prompt, /^\/audit \/quality · /);
  assert.match(normal[2].prompt, /^\/audit \/verify · /);
  const resumed = buildChatFollowUps('SOLO2 /RACE3 /RESUME /SECURITY · CHECKPOINT=V1', 'TRUST');
  assert.match(resumed[0].prompt, /^\/resume \/security · /);
  const plan = buildChatFollowUps('/resume /plan /implement · MERGE=HOLD', 'PLATFORM');
  assert.match(plan[0].prompt, /^\/plan \/resume · /);
  assert.match(plan[0].prompt, /ohne Implementation/);
  assert.match(plan[0].prompt, /MERGE=HOLD/);
  assert.ok(!plan[0].prompt.includes('regulär squash-mergen'));
  const audit = buildChatFollowUps('/solo2 /audit repariere OAuth', 'TRUST');
  assert.match(audit[0].prompt, /^\/audit \/security · /);
  assert.match(audit[0].prompt, /ausschließlich read-only/);
  const health = buildChatFollowUps('/healthz RuntimeIdentity', 'PLATFORM');
  assert.match(health[0].prompt, /^\/healthz · /);
  for (const step of [...normal,...resumed,...plan,...audit,...health]) {
    assert.match(step.prompt, /Slash-Labels vergeben keine Rechte/);
    assert.equal(JSON.parse(serializeChatFollowUp(step)).permissionExpansion, false);
  }
});


test('follow-up copying preserves machine restrictions and fails read-only on a truncated owner scope', () => {
  const plan = buildChatFollowUps('/resume /implement · PLAN_ONLY · MERGE=HOLD', 'PLATFORM');
  assert.match(plan[0].prompt, /^\/plan \/resume · /);
  assert.ok(plan.every(s => !s.prompt.includes('regulär squash-mergen')));
  const read = buildChatFollowUps('/resume /implement · MODE=READ_ONLY · MERGE=HOLD', 'PLATFORM');
  assert.match(read[0].prompt, /^\/audit \/resume · /);
  assert.match(read[0].prompt, /ausschließlich read-only/);
  const held = buildChatFollowUps('/solo2 Implementiere den Router · MERGE=HOLD · BUILD=HOLD · TESTS=HOLD', 'PLATFORM');
  assert.match(held[0].prompt, /^\/solo2 · /);
  assert.ok(!held[0].prompt.includes('regulär squash-mergen'));
  assert.match(held[0].prompt, /ausschließlich nachweislich zulässige Tests und CI-Schritte/);
  const long = buildChatFollowUps('/solo2 Implementiere Router ' + 'x'.repeat(800) + ' · MERGE=HOLD', 'PLATFORM');
  assert.match(long[0].prompt, /^\/audit · /);
  assert.match(long[0].prompt, /Eingabe gekürzt/);
  assert.ok(long.every(s => !s.prompt.includes('regulär squash-mergen')));
});

import { createWorkstreamHandoff, parseWorkstreamHandoff, generateEnterpriseBlueprint, BLUEPRINT_SOURCE_SHA, MODULE_CATALOG } from '../../../packages/eif-product/enterpriseBlueprint';
import pinnedLifecycle from '../../../contracts/growth/ADAPTIVE_PRODUCT_LIFECYCLE@1.json' with { type: 'json' };
const handoffFixture={sender:'D',recipient:'SUNNY',action:'AUDIT',subject:{type:'PR',number:1193},headSha:'a'.repeat(40),mainSha:'b'.repeat(40)};
test('CAI-ACT canonical advisory handoff roundtrips without execution rights',()=>{
  const h=createWorkstreamHandoff(handoffFixture);
  assert.deepEqual(parseWorkstreamHandoff(JSON.stringify(h)),h);
  assert.equal(h.authorityGranted,false); assert.equal(h.permissionExpansion,false);
  assert.equal(h.deliveryStatus,'NOT_SENT'); assert.equal(h.senderIdentity,'DECLARED_ONLY');
  assert.match(h.subjectUrl,/\/pull\/1193$/);
  for(const patch of [{recipient:'D'},{recipient:'UNKNOWN'},{action:'IMPLEMENT'},{headSha:'0'.repeat(40)},{mainSha:'latest'},{subject:{type:'PR',number:0}},{authorityGranted:true},{token:'fixture'}]) assert.throws(()=>createWorkstreamHandoff({...handoffFixture,...patch}));
});
test('handoff merge review is request-only and restricted to D',()=>{
  assert.equal(createWorkstreamHandoff({...handoffFixture,sender:'A',recipient:'D',action:'MERGE_REVIEW'}).authorityGranted,false);
  assert.throws(()=>createWorkstreamHandoff({...handoffFixture,recipient:'B',action:'MERGE_REVIEW'}));
  assert.throws(()=>createWorkstreamHandoff({...handoffFixture,sender:'A',recipient:'D',action:'MERGE_REVIEW',subject:{type:'ISSUE',number:1193}}));
  const h=createWorkstreamHandoff(handoffFixture);
  for(const p of [{authorityGranted:true},{deliveryStatus:'DELIVERED'},{executionStatus:'VERIFIED'},{additionalBudgetEur:1},{requestId:'forged'}]) assert.throws(()=>parseWorkstreamHandoff(JSON.stringify({...h,...p})));
});
test('enterprise blueprint is deterministic source snapshot, not production admission',()=>{
  const b=generateEnterpriseBlueprint();
  assert.deepEqual(b,generateEnterpriseBlueprint());
  assert.equal(b.sourceSha,BLUEPRINT_SOURCE_SHA);
  assert.equal(b.modules.length,MODULE_CATALOG.length);
  assert.ok(b.modules.every(x=>x.runtimeStatus==='NOT_PROVEN'&&!x.commercialEligible));
  assert.ok(b.modules.flatMap(x=>x.evidence).every(x=>x.sourceSha===BLUEPRINT_SOURCE_SHA&&/^[a-f0-9]{40}$/.test(x.blobSha)&&x.url.includes(BLUEPRINT_SOURCE_SHA)));
  assert.deepEqual(b.lifecyclePhases,pinnedLifecycle.phases);
  assert.equal(b.lifecyclePhases.length,7);
  assert.equal(b.security.liveAgentTransport,'NOT_PROVEN');
  assert.equal(b.delivery.checkoutEnabled,false);
  const subset=generateEnterpriseBlueprint(['CAIDS']);
  assert.deepEqual(subset.modules.map(x=>x.id),['CAI-EIF','CAIDS']);
  assert.ok(subset.relations.every(e=>subset.modules.some(x=>x.id===e.from)&&subset.modules.some(x=>x.id===e.to)));
  for(const invalid of [[],['UNKNOWN'],['GIE','GIE'],'GIE']) assert.throws(()=>generateEnterpriseBlueprint(invalid));
});
test('enterprise blueprint v2 separates target architecture from runtime and ACTI',()=>{
  const b=generateEnterpriseBlueprint();
  assert.equal(b.schema,'CAPITAL_AI_ENTERPRISE_BLUEPRINT@2-CANDIDATE');
  assert.equal(b.brand,'CAPITAL-AI.online');
  const a=b.targetArchitecture;
  assert.equal(a.status,'TARGET_ARCHITECTURE');
  assert.equal(a.framework.id,'CAI-EIF');
  assert.equal(a.product.id,'CAI-ACT');
  assert.equal(a.separateProduct.id,'ACTI');
  assert.deepEqual(a.coreModules.map(x=>x.id),['PROMPT_INTELLIGENCE','ENTERPRISE_BLUEPRINT','INSTALLATION_BUNDLES','ACTION_PLANNING','BI_BA','AUTOMATION_TO_GTM']);
  assert.deepEqual(a.integrations,['GIE','VIE','LEARNING','SPE','CAIDS','ORCHESTER']);
  assert.deepEqual(b.agents.map(x=>[x.id,x.role]),[['A','TRUST_ORCHESTRATOR'],['B','PLATFORM_ROUTER'],['C','PRODUCT_COMMERCIAL'],['D','PR_STEWARD'],['E','MARKET_EDDY_ANALYTICS'],['SUNNY','ADVISORY_WATCHDOG']]);
  assert.ok(Object.values(a.evidence).every(x=>x==='NOT_PROVEN'));
  assert.equal(a.authorityGranted,false);
  assert.equal(a.permissionExpansion,false);
  assert.equal(a.langGraphActivation,false);
  assert.equal(a.telemetryEnabled,false);
  assert.equal(a.newScheduler,false);
  assert.equal(a.additionalBudgetEur,0);
  assert.equal(a.boundaries.public,'FIXED_SYNTHETIC_EXAMPLES_ONLY');
  assert.equal(a.boundaries.private,'AUTHORIZED_SERVER_DELIVERY_ONLY');
  assert.equal(a.boundaries.caids,'SEPARATE_DATA_PLANE');
  assert.throws(()=>generateEnterpriseBlueprint(['ACTI']));
  assert.throws(()=>createWorkstreamHandoff({...handoffFixture,recipient:'E'}));
});
test('shared public chat does not expose the internal blueprint or workstream export',()=>{
  const html=renderToStaticMarkup(React.createElement(ChatNextStepActions,{task:'Enterprise Architektur prüfen'}));
  assert.doesNotMatch(html,/Workstream-Handoff und Enterprise Blueprint|Handoff-JSON kopieren|Blueprint-JSON kopieren|PINNED_GIT_TREE_SOURCE_PRESENCE/);
  assert.match(html,/data-chat-copy-status/);
  assert.match(html,/data-chat-json-actions/);
});

import { BlueprintGeneratorPreview, buildPublicBlueprintExample, createSyntheticBlueprintPdf } from '../../features/pricing/BlueprintGeneratorPreview';
test('public blueprint projection contains only fixed example output fields',()=>{
  const b=buildPublicBlueprintExample('consulting',['summary','risk'],'MANIFEST');
  assert.deepEqual(Object.keys(b),['title','example','outputFormat','status','sections']);
  assert.equal(b.status,'SYNTHETIC_PREVIEW_ONLY');
  assert.equal(b.sections.length,2);
  assert.throws(()=>buildPublicBlueprintExample('consulting',['internal' as never],'MANIFEST'));
  assert.doesNotMatch(JSON.stringify(b),/blobSha|sourceSha|AGENTS\.md|GITHUB|SSR|orchestrat/i);
  const html=renderToStaticMarkup(React.createElement(BlueprintGeneratorPreview));
  assert.match(html,/Manifest-Beispiel/); assert.match(html,/PDF-Layoutvorschau/);
  assert.doesNotMatch(html,/blobSha|sourceSha|Workstream-Handoff|AGENTS\.md/);
});


test('synthetic PDF uses only selected fixed example text and actual PDF bytes',async()=>{
  const pdf=await createSyntheticBlueprintPdf('consulting',['summary','risk']);
  const raw=pdf.output();
  assert.match(raw,/^%PDF-/);
  assert.match(raw,/SYNTHETISCHES BEISPIEL/);
  assert.match(raw,/Executive Summary/);
  assert.match(raw,/Risiko & Compliance/);
  for (const forbidden of ['Action Items','blobSha','sourceSha','AGENTS.md','http://','https://']) assert.ok(!raw.includes(forbidden));
  assert.equal(pdf.getNumberOfPages(),1);
  assert.ok(Math.abs(pdf.internal.pageSize.getWidth()-210)<0.1);
  assert.ok(Math.abs(pdf.internal.pageSize.getHeight()-297)<0.1);
  assert.ok(raw.includes('Kundenauftrag'));
  assert.ok(raw.includes('gegliedert'));
  assert.ok(raw.includes('Offene Anforderungen'));
  assert.ok(pdf.output('arraybuffer').byteLength<100000);
});
test('synthetic PDF rejects invalid and empty selections',async()=>{
  for(const [example,sections] of [['unknown',['summary']],['consulting',[]],['consulting',['summary','summary']],['consulting',['internal']]] as const) {
    await assert.rejects(()=>createSyntheticBlueprintPdf(example as never,[...sections] as never));
  }
});

test('all fixed examples fit A4 and preserve German Latin-1 text',async()=>{
  const pdf=await createSyntheticBlueprintPdf('operations',['summary','metrics','process','risk','actions']);
  const raw=pdf.output();
  assert.equal(pdf.getNumberOfPages(),1);
  assert.ok(raw.includes('Verbesserungsprojekt'));
  assert.ok(raw.includes('erhält'));
  assert.ok(raw.includes('klären'));
  assert.ok(raw.includes('Nächste Schritte'));
  assert.ok(!raw.includes('→'));
});
