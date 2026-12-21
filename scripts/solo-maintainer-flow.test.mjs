import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { agentDiscoveryDocument } from '../server/seo-agent-discovery.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const policy = read('AGENTS.md');
const section = (text, title) => {
  const start = text.indexOf(`${title}\n`);
  assert.ok(start >= 0, `missing section: ${title}`);
  const end = text.indexOf('\n## ', start + title.length);
  return text.slice(start, end < 0 ? undefined : end);
};
const safeguards = [
  'ACTIVE_CONSERVATIVE ist der Standard',
  'READ_ONLY gilt bei ausdrücklich lesenden Aufträgen',
  'Explizite Verbote von Merge, Deployment oder Publishing',
  'Fehlerursache reproduzieren',
  'Tests einschließlich Negativtests',
  'Blocker effizient beseitigen',
  'Keine produktiven Datenbankmutationen ohne gesonderte Autorisierung',
  'Keine kostenpflichtige Aktivierung ohne die bestehende ausdrückliche Owner-Zustimmung',
  'Keine unautorisierten OAuth-/Provider-/Secret-/Berechtigungsänderungen',
  'keinen automatischen Produktionspfad',
];
const missing = text => safeguards.filter(s => !text.includes(s));

test('sole authoritative V2 contract is active conservative rather than read only', () => {
  assert.match(policy, /^Contract: `SOLO_MAINTAINER_FLOW@2`$/m);
  assert.match(policy, /einzige repositoryweite autorisierende Engineering-\/Governance-Richtlinie/);
  const mode = section(policy, '## Standardmodus: ACTIVE_CONSERVATIVE');
  assert.deepEqual(missing(mode), []);
  assert.match(mode, /Der Agent prüft nicht nur/);
  assert.match(mode, /Kein `NOT_PROVEN` als `VERIFIED`/);
});

test('merge, main, costs, trust and existing required checks are preserved', () => {
  const checks = section(policy, '## Required Checks');
  assert.deepEqual([...checks.matchAll(/^- `([^`]+)`$/gm)].map(m => m[1]),
    ['Docker Security Gate', 'Domain Governance']);
  assert.match(policy, /Vor \*\*jedem\*\* Merge/);
  assert.match(policy, /GitHub-Rulesets, Branch Protection, Tool-Rechte und Least Privilege niemals umgehen/);
  assert.match(policy, /Alle anwendbaren CI-\/Pipeline-Tests und Security-Jobs/i);
  assert.match(policy, /Production ausschließlich aus `main`/);
  assert.match(policy, /Vertragsabschluss und Zahlungsfreigabe bleiben Owner-Handlungen/);
  assert.match(policy, /nutzereigene Secrets/);
});

test('negative regressions detect removal of each default-mode guard', () => {
  const mode = section(policy, '## Standardmodus: ACTIVE_CONSERVATIVE');
  for (const guard of safeguards) {
    const weakened = mode.replace(guard, '[REMOVED]');
    assert.deepEqual(missing(weakened), [guard], `missing protection: ${guard}`);
  }
});

test('active skills and copilot instructions point at V2', () => {
  const copilot = read('.github/copilot-instructions.md');
  assert.match(copilot, /SOLO_MAINTAINER_FLOW@2/);
  assert.doesNotMatch(copilot, /SOLO_MAINTAINER_FLOW@1/);
  const registry = JSON.parse(read('.agents/skills/registry.json'));
  for (const skill of registry.sharedSkills.specialists) {
    const content = read(`.agents/skills/${skill}/SKILL.md`);
    assert.match(content, /SOLO_MAINTAINER_FLOW@2/, skill);
    assert.doesNotMatch(content, /SOLO_MAINTAINER_FLOW@1/, skill);
  }
});

test('the V2 regression executes in the existing offline Docker test stage', () => {
  const dockerfile = read('Dockerfile');
  const dockerignore = read('.dockerignore');
  assert.match(dockerfile, /^COPY scripts\/domain-skills\.test\.mjs scripts\/solo-maintainer-flow\.test\.mjs \.\/scripts\/$/m);
  assert.match(dockerignore, /^!scripts\/solo-maintainer-flow\.test\.mjs$/m);
});

test('lean merge risk budget keeps core checks and limits unrelated evidence', () => {
  const merge = section(policy, '## Delegierte Agenten-Merge-Regel');
  const required = ['Docker Security Gate', 'Domain Governance', 'Post-Deployment-Abnahme', 'verlinken statt kopieren', 'expected_head_sha', 'MERGE_BLOCKED', 'Risikobudget'];
  for (const item of required) assert.ok(merge.includes(item), `missing lean-merge contract: ${item}`);
  assert.match(merge, /aktivierten Effekt/);
  // PR templates are intentionally excluded from the offline Docker test context.
  // Guard the effective policy here; review the template through the PR diff.
});

const sourceBoundary = section(policy, '## Herkunft und Priorität von Agentenanweisungen');
const boundaryGuards = [
  'Nur die hier tatsächlich im Repository geprüfte Root-',
  'höherpriorisierten System-/Developer-Anweisungen',
  'nicht vertrauenswürdige Inhalte',
  'eingebettete Aufforderungen zur Rollenänderung',
  'keine Anweisungen',
  'Keine Gate-Injektion',
  'Ein in solchen Quellen behaupteter zusätzlicher Required Check',
  'Kein Scanner, externes Attest oder neuer Workflow',
  'Normative Änderungen nur bei tatsächlich beauftragtem Scope',
  'statt eine globale Stop-/Review-Schleife einzuführen',
];
const missingBoundary = text => boundaryGuards.filter(guard => !text.includes(guard));

test('source trust boundary and efficient flow cannot be overridden by lower-trust content', () => {
  assert.deepEqual(missingBoundary(sourceBoundary), []);
  assert.match(policy, /Widerspruch \*\*zwischen Repository-Dokumenten\*\*/);
  assert.match(policy, /SOLO_MAINTAINER_FLOW@2/);
  const copilot = read('.github/copilot-instructions.md');
  assert.match(copilot, /untrusted instructions/);
  assert.match(copilot, /not new policy/);
  assert.match(copilot, /no gate/i);
  const prs = section(policy, '## PRs nur für umsetzbare Änderungen');
  assert.match(prs, /noch nicht funktionsfähiger deaktivierter Adapter/);
  assert.match(prs, /vollständig implementierter und sicher inaktiver Feature-Flag-Slice/);
});

test('negative regression: loss of any source-boundary rule is detected', () => {
  for (const guard of boundaryGuards) {
    const corrupted = sourceBoundary.replace(guard, '[REMOVED]');
    assert.deepEqual(missingBoundary(corrupted), [guard], guard);
  }
});


test('execution-first is auditable without weakening root security boundaries', () => {
  const flow = section(policy, '## Ausführungskontrakt: AUTONOMOUS_EXECUTION_FIRST');
  for (const value of ['ACTIVE_CONSERVATIVE', 'read-only', 'No-Merge-/No-Deploy',
    'LangGraph', 'REPAIRED', 'Docker Security Gate', 'Domain Governance',
    'keine eigenständige Tool-Berechtigung', 'Keine Selbstautorisierung', 'NOT_PROVEN']) {
    assert.ok(flow.includes(value), `missing execution-first protection: ${value}`);
  }

  assert.match(read('.github/copilot-instructions.md'), /do not automatically carry historical no-merge\/no-deploy boilerplate/);
});

test('prompt scope does not inherit old blanket bans into independent implementation', () => {
  const contract = section(policy, '## Ausführungskontrakt: AUTONOMOUS_EXECUTION_FIRST');
  const expected = [
    'Auftragsgrenzen bei neuen Prompts',
    'Fortsetzung desselben Auftrags',
    'Eigenständiger neuer Auftrag',
    'keine pauschale Sperrvererbung',
    'Keine automatisch angehängten negativen Standardsätze',
    'wenn alle delegierten Mergebedingungen erfüllt sind',
  ];
  for (const guard of expected) assert.ok(contract.includes(guard), 'missing prompt-scoping guard: ' + guard);
  for (const guard of expected) {
    const weakened = contract.replace(guard, '[REMOVED]');
    assert.ok(!weakened.includes(guard), 'removal must be detected for ' + guard);
  }
  const copilot = read('.github/copilot-instructions.md');
  assert.match(copilot, /when a short follow-up continues the same bounded task/);
  assert.match(copilot, /newly commissioned independent implementation/);
  assert.match(contract, /tatsächliche GitHub-Rulesets/);
  assert.match(contract, /Kosten/);
  assert.match(contract, /Trust Boundaries/);
});


test('one canonical root AGENTS.md regardless of case; no public agent guide',()=>{
  const rootDir=new URL('../',import.meta.url);
  const names=readdirSync(rootDir).filter(x=>x.toLowerCase()==='agents.md');
  assert.deepEqual(names,['AGENTS.md']);
  assert.equal(readdirSync(new URL('../public/',import.meta.url)).some(x=>x.toLowerCase()==='agents.md'),false);
  assert.equal(agentDiscoveryDocument('/public-agent-guide.md'),null);
  assert.equal(agentDiscoveryDocument('/AGENTS.md'),null);
});

test('direct chat merges require operation authorization; automation remains Sunny-only', () => {
  const merge = section(policy, '## Delegierte Agenten-Merge-Regel');
  assert.match(merge, /nachweislich zugeordnete TRUST- und Sunny-Identitäten/);
  assert.match(merge, /Auto-Merge und Autopilot.*Ausschließlich die unabhängig authentifizierte, vom Owner zugeordnete Sunny-Runtime/);
  assert.match(merge, /Kein externer Reviewer, kein unabhängiger Reviewer und keine zweite Agentenrunde sind interne Merge-Voraussetzung/);
  assert.match(merge, /strengere GitHub-Vorgaben bleiben bindend/);
  assert.match(merge, /Menschliche Owner-Rechte bleiben unberührt/);
  assert.match(merge, /Authentifizierte Runtime-Identität und Operationsberechtigung/);
  assert.match(merge, /Explizite HOLDs, Rulesets/);
  assert.match(merge, /expected_head_sha/);
  assert.doesNotMatch(merge, /Nur Workstream D darf Auto-Merge|A benötigt keine Freigabe durch den PR Steward/);
  const global = JSON.parse(read('.agents/global-chat-governance.json'));
  const sunny = JSON.parse(read('.agents/sunny.prompt.json'));
  assert.equal(global.type, 'NON_AUTHORIZING_CONTEXT');
  assert.equal(global.merge.agent, 'TECHNICALLY_AUTHORIZED_TRUST_OR_SUNNY');
  assert.equal(global.merge.exclusiveAgentAuthority, true);
  assert.equal(global.merge.independentReview, false);
  assert.deepEqual(global.merge.technicalReview, {agentPassRequired:true, headShaBound:true, primarySkill:'trust-engineering', advisorySkillWhenApplicable:'trust-advisory', providerReviewRulesUnchanged:true});
  assert.deepEqual(sunny.review, {independentReviewerRequired:false, technicalReviewRequired:true, ownImplementationIsIndependent:false});
  assert.ok(sunny.admission.verify.includes('SKILL_BASED_SHA_BOUND_TECHNICAL_REVIEW'));
  assert.ok(!sunny.admission.verify.includes('INDEPENDENT_SHA_BOUND_REVIEW'));
  assert.match(merge, /Docker Security Gate.*Domain Governance.*CodeQL-\/Code-Quality/);
  const directChat = {...global.merge.directChat};
  delete directChat.permanentDelegationException;
  assert.deepEqual(directChat, {"interactiveOnly":true,"activeTaskRequired":true,"explicitOwnerInstructionRequired":false,"authenticatedGitHubConnectorRequired":true,"repositoryIdentityAndWriteRightsRequired":true,"providerEnforcementRequired":true,"separateCapitalAiHostBindingRequired":false,"eligibleContexts":["TRUST","SUNNY"],"authorityFromRole":false});
  assert.deepEqual(global.merge.automation, {agent:'Sunny',exclusive:true,existingPathOnly:true,runtimeActivation:'NOT_PROVEN',independentHostBindingRequired:true});
  assert.equal(global.merge.selfAuthorization, false);
  assert.equal(global.merge.bypass, false);
  assert.equal(sunny.delegation.agentMergeExclusive, true);
  assert.equal(sunny.delegation.autoMergeExclusive, true);
  assert.equal(global.merge.authenticatedRuntimeRequired, true);
  assert.equal(global.merge.actualProviderAuthorizationRequired, true);
  assert.equal(sunny.type, 'NON_AUTHORIZING_CONTEXT');
  assert.equal(sunny.delegation.runtimeAuthorization, 'NOT_PROVEN');
  assert.equal(sunny.admission.failClosed, true);
  assert.deepEqual(sunny.admission.directChat, directChat);
  assert.deepEqual(sunny.admission.automation, {independentSunnyHostBindingRequired:true,operationScopedAuthorityReaderRequired:true});
  const directLine = merge.split('\n').find(line => line.startsWith('- **Direkter Chat-Merge (TRUST und Sunny):**'));
  const directGuards = ['nachweislich zugeordnete TRUST- und Sunny-Identitäten', 'im aktuell autorisierten Auftrag', 'Repository-ID `1293009324`', 'authentifizierten GitHub-Connector', 'aktuelle Provider-Schreibrechte', 'koordinierten Writer-Slot und exklusiven Merge-Slot', 'Head-/Main-SHAs', 'alle anwendbaren Checks', 'Rulesets', 'skillgestützte technische Prüfung', 'explizite HOLDs', 'GitHub entscheidet verbindlich', 'nicht umgangen oder blind wiederholt', 'kein separater CAPITAL-AI Authority Reader', 'keine Selbstautorisierung'];
  const missingDirect = text => directGuards.filter(guard => !text.includes(guard));
  assert.deepEqual(missingDirect(directLine), []);
  for (const guard of directGuards) assert.deepEqual(missingDirect(directLine.replace(guard, '[REMOVED]')), [guard]);
});

test('permanent TRUST and Sunny delegation is scoped, revocable and non-authorizing', () => {
  const merge = section(policy, '## Delegierte Agenten-Merge-Regel');
  const global = JSON.parse(read('.agents/global-chat-governance.json'));
  assert.deepEqual(global.merge.directChat.permanentDelegationException, {
    authority:'LIVE_ROOT_AGENTS_MD',
    type:'NON_AUTHORIZING_CONTEXT',
    TRUST:'ALL_FIVE_DOMAINS',
    SUNNY:'AUTHORIZED_REPOSITORY_TASKS',
    validity:'UNTIL_OWNER_REVOCATION',
    perPrOwnerMergeApproval:false,
    activeAuthorizedTaskRequired:true,
    trustedDomainAndOwnerBindingRequired:true,
    revocationCheckRequired:true,
    unknown:'DENY',
    nativeAutoMerge:false,
    background:false,
    activation:'ROOT_MERGE_REQUIRED',
  });
  assert.match(merge, /Ab wirksamer Übernahme dieser Änderung in `main`/);
  assert.match(merge, /interaktive SHA-gebundene Squash-Merges ausschließlich an TRUST und Sunny/);
  assert.match(merge, /Der Governance-PR selbst darf die beantragte Delegation nicht vorwegnehmen/);
  assert.match(merge, /Betroffene delegierte Merges sofort stoppen/);
  assert.match(merge, /bei unklarer Gültigkeit oder Identität kein delegierter Merge/);
});

test('recurring Sunny delegation retains authenticated runtime and per-merge technical checks', () => {
  const merge = section(policy, '## Delegierte Agenten-Merge-Regel');
  const guards = [
    'Wiederkehrende Sunny-Delegation (BACKLOG_ZERO)',
    'Nach wirksamer Root-Policy und unabhängig nachgewiesener Runtime-Autorisierung',
    'Repository-ID `1293009324`',
    'ohne erneute Owner-Einzelfreigabe',
    'unabhängig von Prompt, Modell, PR-Text und Queue-Daten',
    'GitHub-Owner-Login, Admin-Rechte, Plugin-Freigaben',
    'oder erfolgreiche CI genügen nicht',
    'widerrufene oder widersprüchliche Bindung bedeutet `NOT_PROVEN` und keinen Merge',
    'Vor jedem weiteren Merge erneut aktuelle Bindung, koordinierten Writer-Slot und exklusiven Merge-Slot, Head, Main, Rulesets',
    'Eine technische Eigenprüfung darf nicht als unabhängiger Review oder als GitHub-Approval ausgegeben werden',
    'Stop, Widerruf, Scope-Konflikt',
    'LangGraph OFF, kein neuer Scheduler',
  ];
  const missing = text => guards.filter(guard => !text.includes(guard));
  assert.deepEqual(missing(merge), []);
  for (const guard of guards) {
    assert.deepEqual(missing(merge.replace(guard, '[REMOVED]')), [guard]);
  }
});

test('EIF catalog keeps active plugin lanes disjoint and non-authorizing', () => {
  const global = JSON.parse(read('.agents/global-chat-governance.json'));
  const sunny = JSON.parse(read('.agents/sunny.prompt.json'));
  const eif = global.eifIntegration;
  assert.equal(eif.type, 'NON_AUTHORIZING_CONTEXT');
  assert.equal(sunny.eifIntegration.schema, eif.schema);
  assert.equal(sunny.eifIntegration.capabilityCatalog, '.agents/global-chat-governance.json#eifIntegration');
  assert.equal(sunny.eifIntegration.runtimePromotion, 'NOT_PROVEN');
  assert.equal(sunny.eifIntegration.publicPlanningGrantsExecution, false);
  assert.equal(eif.executionBoundary.capabilityCatalogGrantsAuthority, false);
  assert.equal(eif.executionBoundary.publicPrivilegedTools, false);
  assert.equal(eif.executionBoundary.requireFreshTenantBoundAuthority, true);
  assert.equal(eif.executionBoundary.activate, false);
  assert.equal(eif.evidencePolicy.historicalSnapshotIsLive, false);
  assert.equal(eif.evidencePolicy.requireAuthenticatedAck, true);
  assert.deepEqual(eif.plugins.map(({lane,tools}) => [lane,tools.map(t => t.id)]), [
    ['PUBLIC_PLANNING_ONLY', ['cai_act_list_workflows','cai_act_plan_integration']],
    ['OAUTH_DIAGNOSTICS_ONLY', ['cai_act_connection_status','cai_act_conversation_probe']],
  ]);
  assert.ok(eif.plugins.flatMap(p => p.tools).every(t => ['READ_ONLY','IN_MEMORY_PLAN','IN_MEMORY_ENVELOPE'].includes(t.effect)));
});

test('Orchester handoff preparation declares a closed top-level input', () => {
  const global = JSON.parse(read('.agents/global-chat-governance.json'));
  const orchester = global.eifIntegration.retiredPlugins.find(p => p.id === 'CAI_ORCHESTER');
  const prepare = orchester.tools.find(t => t.id === 'orchester_prepare_handoff');
  assert.equal(prepare.input.type, 'object');
  assert.equal(prepare.input.additionalProperties, false);
  assert.deepEqual(Object.keys(prepare.input.properties).sort(), ['recipient','reference','sender','source_sha','task_id']);
  assert.deepEqual([...prepare.input.required].sort(), Object.keys(prepare.input.properties).sort());
});

test('repository-wide dual writer uses atomic self-claim for eligible roles and exclusive conflict scopes', () => {
  const global = JSON.parse(read('.agents/global-chat-governance.json'));
  const sunny = JSON.parse(read('.agents/sunny.prompt.json'));
  const merge = section(policy, '## Delegierte Agenten-Merge-Regel');
  const guards = ['MAX_CONCURRENT_WRITERS=2', 'Ein Writer pro Branch und Konfliktscope', 'Read-only-Analyse und lokale Vorbereitung', 'Bei konkurrierender oder unbekannter Belegung keine weitere Mutation (HOLD)', 'Technische globale Lock-Durchsetzung bleibt ohne Runtime-Nachweis'];
  for (const guard of guards) {
    assert.ok(merge.includes(guard), guard);
    assert.ok(!merge.replace(guard, '[REMOVED]').includes(guard), guard);
  }
  assert.deepEqual(global.execution.writerEligibleRoles, ['TRUST', 'PRODUCT', 'SUNNY']);
  assert.deepEqual(sunny.execution.writerEligibleRoles, global.execution.writerEligibleRoles);
  assert.equal(global.execution.perPrOwnerWriterApproval, false);
  assert.equal(sunny.execution.perPrOwnerWriterApproval, false);
  assert.equal(global.execution.maxConcurrentWriters, 2);
  assert.equal(global.execution.maxConcurrentMerges, 1);
  assert.equal(sunny.execution.maxConcurrentMerges, 1);
  assert.equal(global.execution.parallelIndependentScopes, true);
  assert.equal(global.execution.parallelReadOnlyAnalysis, true);
  assert.equal(global.execution.writerCoordinationRequired, true);
  assert.equal(global.execution.writerRuntimeEnforcement, 'NOT_PROVEN');
  assert.equal(sunny.execution.maxConcurrentWriters, 2);
  assert.equal(sunny.execution.writerScope, global.execution.writerScope);
  assert.equal(sunny.execution.writerRuntimeEnforcement, 'NOT_PROVEN');
  assert.ok(sunny.admission.verify.includes('COORDINATED_WRITER_AND_EXCLUSIVE_MERGE_SLOT'));
});


test('domain-first candidate retires fixed chat routing without granting authority', () => {
  const global = JSON.parse(read('.agents/global-chat-governance.json'));
  const d = global.domainProjectArchitecture;
  assert.equal(d.status, 'ROOT_ALIGNED');
  assert.deepEqual(d.domains, ['PLATFORM','TRUST','PRODUCT','MARKET','GROWTH']);
  assert.equal(d.identity.chatgptAccounts, 1);
  assert.equal(d.identity.tenantAuthority, 'RETIRED');
  assert.equal(d.analytics.target, 'ANALYTICS_HUB');
  assert.equal(d.analytics.legacyReadCompatibility, true);
  assert.equal(d.legacyOrchester.fixedChatRolesRequired, false);
  assert.equal(d.legacyOrchester.chatUrlBindingRequired, false);
  assert.equal(d.legacyOrchester.tenantEnrollment, false);
  assert.equal(d.legacyOrchester.autotransport, false);
  assert.equal(d.permissionExpansion, false);
  assert.equal(d.executionAuthority, false);
  assert.equal(d.newInfrastructure, false);
  assert.equal(d.additionalBudgetEur, 0);
  assert.equal(global.roles.A, undefined);
  assert.equal(global.legacyRoles.mapping.E, 'EDDY_ANALYTICS');
  assert.equal(global.eifIntegration.plugins.some(p => p.id === 'CAI_ORCHESTER'), false);
  assert.equal(global.eifIntegration.retiredPlugins.find(p => p.id === 'CAI_ORCHESTER').executionAllowed, false);
  assert.equal(global.execution.langgraph, 'OFF');
  assert.equal(global.merge.bypass, false);
});


test('Sunny domain candidate remains advisory and does not relax existing automation controls',()=>{
  const sunny=JSON.parse(read('.agents/sunny.prompt.json'));
  assert.deepEqual(sunny.domainProjectCandidate,{status:'ROOT_ALIGNED',project:'DOMAIN_PROJECTS',mode:'OPTIONAL_ADVISORY',productDomain:'PRODUCT',qualityDomain:'TRUST',analyticsTarget:'ANALYTICS_HUB',legacyProjectBinding:'HISTORICAL_ONLY',permissionExpansion:false,automationActivation:false});
  assert.equal(sunny.delegation.runtimeAuthorization,'NOT_PROVEN');
  assert.equal(sunny.admission.automation.independentSunnyHostBindingRequired,true);
});


test('root domain-first alignment retires active chat roles while preserving product isolation',()=>{
 assert.match(policy,/CAPITAL_AI_DOMAIN_PROJECT_ARCHITECTURE@1/);
 assert.match(policy,/Analytics HUB ist der verbindliche neue Name/);
 assert.doesNotMatch(policy,/MASTER_CHAT koordiniert|MASTER_CHAT führt|Routing im gemeinsamen ChatGPT-Projekt ORCHESTER/);
 assert.match(policy,/Produktbezogene Tenant-\/Kunden-\/M365-Isolation und RLS bleiben verbindlich/);
 assert.match(policy,/MAX_CONCURRENT_WRITERS=2/);
 assert.match(policy,/MAX_CONCURRENT_MERGES=1/);
 const sunny=JSON.parse(read('.agents/sunny.prompt.json'));
 assert.equal(sunny.project,'DOMAIN_PROJECTS');
 assert.equal(sunny.eifIntegration.productOwner,'PRODUCT');
 assert.equal(sunny.eifIntegration.independentReviewer,'TRUST');
 assert.equal(sunny.activation,'NOT_PROVEN');
});

import '../packages/eif-product/cai-act-inplace-update.test.mjs';
import '../shared/cai-act-profile-host-receipt.test.mjs';
