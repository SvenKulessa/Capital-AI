import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { skillSourceAudit } from './skill-bundles.mjs';
import { advisoryTopology } from '../shared/domain-advisory-routing.mjs';
import { parseChatCommand } from '../src/contracts/chatCommandRouting.mjs';
import { classifyAdaptiveIntent } from '../src/contracts/adaptive-skill-intent.mjs';

const defaultRegistry = JSON.parse(readFileSync(new URL('../.agents/skills/registry.json', import.meta.url), 'utf8'));


const readApplicationProfile = () => JSON.parse(readFileSync(new URL('../.agents/app.prompt.json', import.meta.url), 'utf8'));
const resumePhases = Object.freeze(["CONTEXT_RECOVERY","GOVERNANCE_SYNC","RAG_RETRIEVAL","TASK_CONSOLIDATION","LANGGRAPH_ROUTING","RESEARCH_DECISION","ARCHITECTURE_IMPLEMENTATION","TRUST_QUALITY_TESTS","CI_MERGE_EXISTING_DEPLOY_READBACK","COMMERCIAL_READINESS","EVIDENCE_CHECKPOINT","RETROBENCHMARK","ADAPTIVE_PROMPT","RESUME_OR_STOP"]);
const resumeProfile = Object.freeze({"schema":"CAPITAL_AI_ADAPTIVE_CHAT_RESUME@1","command":"/resume","kind":"NON_AUTHORIZING_CONTEXT","masterPrompt":".ai/prompts/000-execution-first.prompt.md","authority":"AGENTS.md","skillRouter":"scripts/skill-routing.mjs","domainLoop":"solo2DomainLoop","permissionExpansion":false,"runtimeActivation":"NOT_PROVEN"});

// Only an explicit leading chat command selects this non-executing route.
// A caller must recover trusted chat context and revalidate authority before
// consulting historical adapters or starting authorized interactive work.
function selectResumeRoute(task, { domain, app } = {}) {
  if (typeof task !== 'string' || task.length > 8192) {
    throw new TypeError('task must be a string of at most 8192 characters');
  }
  const profile = app ?? readApplicationProfile();
  const commandRoute = parseChatCommand(task, profile.chatCommandRouting);
  if (commandRoute?.kind !== 'resume' || commandRoute.status !== 'ADVISORY_ROUTE') return null;
  if (domain !== undefined && !Object.hasOwn(defaultRegistry.domains, domain)) {
    throw new RangeError('unknown primary domain');
  }
  const route = profile.resumeRouting;
  const loop = profile.solo2DomainLoop;
  if (profile.authority?.source !== 'AGENTS.md' ||
      profile.authority?.permissionExpansion !== false ||
      profile.chatCommandRouting.commands.resume !== resumeProfile.command ||
      loop?.permissionExpansion !== false ||
      loop?.orchestrator !== 'scripts/growth-agent/auto_loop.py' ||
      loop?.offlineResearch !== 'scripts/growth-agent/agent_platform.py' ||
      loop?.durableCheckpoints !== 'scripts/growth-agent/checkpoint_store.py' ||
      !route || Object.keys(route).length !== Object.keys(resumeProfile).length + 1 ||
      Object.entries(resumeProfile).some(([key, value]) => route[key] !== value) ||
      !Array.isArray(route.phases) || route.phases.length !== resumePhases.length ||
      resumePhases.some((phase, index) => route.phases[index] !== phase)) {
    throw new TypeError('invalid non-authorizing resume route');
  }
  return {
    ...resumeProfile, phases: [...resumePhases], commandRoute,
    primaryDomain: domain ?? null,
    status: 'CONTEXT_REVALIDATION_REQUIRED',
    contextRequired: true,
    nextDecision: {
      mode: 'INTERACTIVE_SWE',
      steps: ['READ_CURRENT_GOVERNANCE', 'READ_GITHUB_PR_AND_CI', 'REUSE_VERIFIED_EVIDENCE'],
      historicalWorkerRequired: false,
      workerActivationAllowed: false,
    },
    orchestrator: loop.orchestrator,
    offlineResearch: loop.offlineResearch,
    durableCheckpoints: loop.durableCheckpoints,
    executionStarted: false,
    scope: 'ADVISORY_RESUME_ROUTE_NO_EXECUTION_OR_AUTHORIZATION'
  };
}

function normalizeSkillText(value) {
  return value.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function selectSpecialists(task, { domain, registry } = {}) {
  if (typeof task !== 'string' || task.length > 8192) {
    throw new TypeError('task must be a string of at most 8192 characters');
  }
  if (!registry || !Array.isArray(registry.sharedSkills?.specialists)
      || !registry.specialistRouting || registry.specialistRouting.version !== 'CAPITAL_AI_SPECIALIST_ROUTING@1') {
    throw new TypeError('invalid specialist routing registry');
  }
  if (domain !== undefined && !Object.hasOwn(registry.domains, domain)) {
    throw new RangeError('unknown primary domain');
  }
  const ids = registry.sharedSkills.specialists;
  const signalMap = registry.specialistRouting.signals;
  if (!signalMap || Object.keys(signalMap).length !== ids.length
      || Object.keys(signalMap).some(id => !ids.includes(id))) {
    throw new TypeError('specialist signals must match the shared registry');
  }
  const padded = ` ${normalizeSkillText(task)} `;
  const matched = ids.map((skill, index) => {
    const triggers = signalMap[skill];
    if (!Array.isArray(triggers) || !triggers.length
        || triggers.some(signal => typeof signal !== 'string' || !normalizeSkillText(signal))) {
      throw new TypeError(`invalid signals for ${skill}`);
    }
    return { skill, index, signals: [...new Set(triggers)].filter(signal =>
      padded.includes(` ${normalizeSkillText(signal)} `)) };
  }).filter(entry => entry.signals.length)
    .sort((a, b) => b.signals.length - a.signals.length || a.index - b.index);
  return {
    status: matched.length ? 'MATCHED' : 'REVIEW_REQUIRED',
    primaryDomain: domain ?? null,
    skills: matched.map(entry => entry.skill),
    matchedSignals: matched.map(({ skill, signals }) => ({ skill, signals })),
    scope: 'DETERMINISTIC_TEXT_SIGNALS_ONLY'
  };
}


// Non-authorizing lifecycle routing: canonical terms and phase IDs, not tool commands.
function selectLifecycleRoute(task, {domain} = {}) {
  if(typeof task!=='string'||task.length>8192) throw new TypeError('task must be a string of at most 8192 characters');
  const contract=JSON.parse(readFileSync(new URL('../contracts/growth/IDEA_TO_REVENUE_LIFECYCLE@1.json',import.meta.url),'utf8'));
  const catalog=JSON.parse(readFileSync(new URL('../shared/researched-vocabulary.json',import.meta.url),'utf8'));
  const terms=new Map(catalog.map(t=>[t.id,t]));
  const phaseIds=contract.phases.map(p=>p.id);
  if(contract.authority!=='AGENTS.md'||contract.permissionExpansion!==false||contract.publicPublishAllowed!==false||contract.liveSalesAllowed!==false||phaseIds.join(',')!=='P1,P2,P3,P4,P5,P6,P7'||
    contract.terminology.some(t=>!terms.has(t.vocabularyId)||!t.phases.length||t.phases.some(p=>!phaseIds.includes(p)))) throw new TypeError('invalid lifecycle contract');
  const padded=' '+normalizeSkillText(task)+' ';
  const matched=contract.terminology.filter(t=>{
    const term=terms.get(t.vocabularyId);
    return [term.term,t.seo,...term.thesaurus].some(v=>{
      const n=normalizeSkillText(v);return n.length>=3&&n!=='sql'&&n!=='raci'&&padded.includes(' '+n+' ');
    });
  });
  const change=/\b(?:neue idee|neues produkt|monetarisierung|monetarisieren|product lifecycle|produktlebenszyklus|revenue assurance)\b/.test(padded);
  if(!change&&!matched.length)return null;
  return {schema:contract.schema,status:'ASSESSMENT_REQUIRED',phase:'P1',domain:domain??null,phaseIds,termIds:matched.map(t=>t.vocabularyId),phaseHints:phaseIds.filter(p=>matched.some(t=>t.phases.includes(p))),skill:'revenue-engineering',executionStarted:false,permissionExpansion:false,commercialActivation:false};
}

const projectDomains = Object.freeze(['PLATFORM','TRUST','PRODUCT','MARKET','GROWTH']);

function projectRepositoryRoute(domain, registry, app) {
  const execution = app.projectExecution;
  const domainRoot = `CAPITAL-AI-${domain}`;
  const domainProfile = `${domainRoot}/domain.prompt.json`;
  if (!projectDomains.includes(domain) ||
      registry.promptContracts?.domains?.[domain] !== domainProfile ||
      app.domainPrompts?.[domain] !== domainProfile ||
      execution?.authority !== 'AGENTS.md' ||
      execution?.repository !== 'SvenKulessa/Capital-AI' ||
      execution?.runtimeAuthorizationRequired !== true ||
      execution?.developmentConcurrency !== 'INDEPENDENT_CONFLICT_FREE_BRANCHES' ||
      execution?.serializedWritesPerRepository !== false ||
      execution?.globalWriterSlotsRequired !== false ||
      JSON.stringify(execution?.developmentEligibleRoles) !== JSON.stringify(['TRUST','PLATFORM','PRODUCT','MARKET','GROWTH','SUNNY']) ||
      execution?.maxConcurrentMerges !== 1 ||
      execution?.oneWriterPerSharedTarget !== true) {
    throw new TypeError('invalid repository development route');
  }
  return {
    authority: 'AGENTS.md',
    domainRoot,
    projectBrief: `${domainRoot}/PROJECT.md`,
    domainProfile,
    skillRegistry: '.agents/skills/registry.json',
    branchPattern: `capital-ai-${domain.toLowerCase()}/<zweck>-YYYYMMDD`,
    pullRequestPrefix: `[CAPITAL-AI-${domain}]`,
    developmentDomain: domain,
    mergeWorkstream: 'TECHNICALLY_AUTHORIZED_TRUST_OR_SUNNY',
    developmentConcurrency: execution.developmentConcurrency,
    sharedTargets: 'EXCLUSIVE_CONFLICT_SCOPE_AND_VERIFY_HEAD',
    globalWriterSlotsRequired: execution.globalWriterSlotsRequired,
    maxConcurrentMerges: execution.maxConcurrentMerges,
    scope: 'ADVISORY_ONLY',
    permissionExpansion: false,
  };
}

// Advisory plan only: no agent spawning, tool calls or permission changes.
function selectSkillPlan(task, { domain, relatedDomains = [], registry = defaultRegistry, asOf } = {}) {
  if (typeof task !== 'string' || task.length > 8192) throw new TypeError('task must be a string of at most 8192 characters');
  if (domain !== undefined && !Object.hasOwn(registry.domains, domain)) throw new RangeError('unknown primary domain');
  const app = readApplicationProfile();
  const analyticsRequested = /^\s*(?:ANALYTICS[ _]HUB|WORKSTREAM E EDDY)(?=\s|:|$)/i.test(task);
  const hub = app.analyticsHub;
  const analyticsSkills = analyticsRequested ? ['analytics-intelligence','data-engineering','quant-research','kpi-to-roi-translator'] : [];
  if (analyticsRequested && (hub?.schema !== 'CAPITAL_AI_ANALYTICS_HUB_ROUTING@1' || hub.authority !== 'AGENTS.md' || hub.repository !== 'SvenKulessa/Capital-AI' || hub.kind !== 'NON_AUTHORIZING_CONTEXT' || hub.primaryRouting !== 'DOMAIN_PROJECT' || hub.ownerDomain !== 'MARKET' || hub.identity !== 'SINGLE_OWNER' || hub.internalTenantAuthority !== 'RETIRED' || hub.permissionExpansion !== false || hub.telemetry !== false || hub.langGraph !== false || hub.scheduler !== false || hub.runtimeActivation !== 'NOT_PROVEN' || JSON.stringify(hub.specialists) !== JSON.stringify(analyticsSkills) || analyticsSkills.some(skill=>!registry.domains.MARKET?.ownedSkills?.includes(skill)))) throw new TypeError('invalid Analytics HUB advisory route');
  if (analyticsRequested) {
    // The requested context remains available as an adviser, while MARKET owns the Analytics HUB.
    if (!Array.isArray(relatedDomains) || relatedDomains.length > 4 ||
      new Set(relatedDomains).size !== relatedDomains.length ||
      relatedDomains.some(id => typeof id !== 'string' || id === domain || !Object.hasOwn(registry.domains, id))) {
      throw new RangeError('invalid related advisory domains');
    }
    relatedDomains = [...new Set([...(domain && domain !== 'MARKET' ? [domain] : []), ...relatedDomains.filter(id => id !== 'MARKET')])];
    domain = 'MARKET';
  }
  const specialists = selectSpecialists(task, { domain, registry });
  const commandRoute = parseChatCommand(task, app.chatCommandRouting);
  const resumeRoute = selectResumeRoute(task, { domain, app });
  const lifecycleRoute = selectLifecycleRoute(task, { domain });
  if (!domain) throw new RangeError('primary domain required for a skill plan');
  const routing = registry.taskSkillRouting;
  if (routing?.version !== 'CAPITAL_AI_TASK_SKILL_ROUTING@1' || !routing.signals ||
      typeof routing.signals !== 'object' || Array.isArray(routing.signals)) {
    throw new TypeError('invalid task skill routing registry');
  }
  const padded = ` ${normalizeSkillText(task)} `;
  const extra = [];
  for (const [skill, signals] of Object.entries(routing.signals)) {
    const owner = registry.skillGovernance?.[skill]?.domainOwner;
    if (!registry.domains[owner]?.ownedSkills?.includes(skill) ||
        !Array.isArray(signals) || !signals.length || signals.some(s => typeof s !== 'string' || !normalizeSkillText(s))) {
      throw new TypeError(`invalid task skill: ${skill}`);
    }
    const matched = signals.filter(s => padded.includes(` ${normalizeSkillText(s)} `));
    if (matched.length) extra.push({ skill, signals: matched });
  }
  if (!Array.isArray(relatedDomains) || relatedDomains.length > 4 ||
      new Set(relatedDomains).size !== relatedDomains.length ||
      relatedDomains.some(id => typeof id !== 'string' || id === domain || !Object.hasOwn(registry.domains, id))) {
    throw new RangeError('invalid related advisory domains');
  }
  const topology = registry.advisoryRouting ? advisoryTopology(registry) : [];
  const matchedDomains = topology.filter(({ id }) => id !== domain &&
    registry.advisoryRouting.domains[id].signals.some(signal => padded.includes(' ' + normalizeSkillText(signal) + ' ')))
    .map(({ id }) => id);
  const advisoryDomains = [...new Set([domain, ...relatedDomains, ...matchedDomains])];
  const primary = registry.domains[domain];
  const skills = [...new Set([primary.engineering, primary.advisory,
    ...advisoryDomains.slice(1).map(id => registry.domains[id].advisory),
    ...extra.map(x => x.skill), ...specialists.skills, ...analyticsSkills, primary.presentation])];
  const sourceReviews = registry.skillSourceInventory
    ? skillSourceAudit(registry, asOf).skills.filter(skill => skills.includes(skill.id))
    : undefined;
  return {
    ...specialists,
    ...(commandRoute ? { commandRoute } : {}),
    researchDepth: commandRoute?.researchDepth ?? (task.trim() ? classifyAdaptiveIntent(task).researchDepth : 'R1'),
    ...(resumeRoute ? { resumeRoute } : {}),
    ...(lifecycleRoute ? { lifecycleRoute } : {}),
    ...(sourceReviews ? { sourceReviews } : {}),
    status: commandRoute?.status === 'REVIEW_REQUIRED' ? 'REVIEW_REQUIRED'
      : analyticsRequested || extra.length || specialists.skills.length || advisoryDomains.length > 1 ? 'MATCHED' : 'REVIEW_REQUIRED',
    advisoryDomains,
    repositoryRoute: projectRepositoryRoute(domain, registry, app),
    ...(analyticsRequested ? {analyticsRoute:{target:'ANALYTICS_HUB',ownerDomain:'MARKET',scope:'ADVISORY_ONLY',permissionExpansion:false,executionStarted:false,transportAllowed:false}} : {}),
    advisoryTracks: advisoryDomains.flatMap(id => topology.filter(profile => profile.id === id)),
    agent: primary.chatAgent,
    skills,
    skillFiles: skills.map(skill => `.agents/skills/${skill}/SKILL.md`),
    matchedSignals: [...extra, ...specialists.matchedSignals],
    scope: 'ADVISORY_SKILL_PLAN_NO_EXECUTION_OR_AUTHORIZATION',
  };
}

export { normalizeSkillText, selectSpecialists, selectSkillPlan, selectResumeRoute, selectLifecycleRoute };

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.includes('--help')) {
    process.stdout.write('Usage: node scripts/skill-routing.mjs [--plan] [--domain PRODUCT|MARKET|PLATFORM|TRUST|GROWTH] [--related MARKET,TRUST] <Aufgabentext>\n');
  } else {
    const planIndex = args.indexOf('--plan');
    const plan = planIndex !== -1;
    if (plan) args.splice(planIndex, 1);
    const domainIndex = args.indexOf('--domain');
    let domain;
    if (domainIndex !== -1) {
      domain = args[domainIndex + 1];
      args.splice(domainIndex, 2);
    }
    try {
      const relatedIndex = args.indexOf('--related');
      let relatedDomains = [];
      if (relatedIndex !== -1) {
        if (!plan || !args[relatedIndex + 1]) throw new TypeError('--related requires --plan and a domain list');
        relatedDomains = args[relatedIndex + 1].split(',');
        args.splice(relatedIndex, 2);
      }
      const task = args.join(' ').trim();
      if (!task) throw new TypeError('Aufgabentext fehlt');
      const app = readApplicationProfile();
      const command = parseChatCommand(task, app.chatCommandRouting);
      if (domain !== undefined && !Object.hasOwn(defaultRegistry.domains, domain)) throw new RangeError('unknown primary domain');
      const resume = selectResumeRoute(task, { domain, app });
      if (resume && (!plan || !domain)) {
        process.stdout.write(JSON.stringify(resume, null, 2) + '\n');
      } else if (command && (!plan || !domain)) {
        process.stdout.write(JSON.stringify(command, null, 2) + '\n');
      } else {
        process.stdout.write(JSON.stringify((plan ? selectSkillPlan : selectSpecialists)(task, { domain, relatedDomains, registry: defaultRegistry }), null, 2) + '\n');
      }
    } catch (error) {
      process.stderr.write(error.message + '\n');
      process.exitCode = 2;
    }
  }
}
