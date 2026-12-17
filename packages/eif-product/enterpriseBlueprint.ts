/** Offline, non-authorizing enterprise blueprint and workstream handoff prototype.
 * Only public, immutable source references; no network, credentials or runtime activation.
 */
// Lifecycle phase values are pinned with the same immutable source snapshot.
export const SNAPSHOT_LIFECYCLE_PHASES = ["OPPORTUNITY_DISCOVERY","MARKET_BRAND_INTELLIGENCE","BUSINESS_CASE","PRODUCT_ARCHITECTURE","MVP_DEVELOPMENT","EVIDENCE_COMMERCIAL_READINESS","LAUNCH_REVENUE_EVOLUTION"] as const;

export const BLUEPRINT_REPOSITORY = 'SvenKulessa/Capital-AI';
export const BLUEPRINT_SOURCE_SHA = 'cc411742ab82740a133c9bfb401516e257d4aaa7';
export const MODULE_CATALOG = [
  {
    "id": "CAI-EIF",
    "name": "CAI-EIF",
    "purpose": "Framework / Governance as Code",
    "status": "SOURCE_PRESENT",
    "evidence": [
      {
        "path": "AGENTS.md",
        "blobSha": "ff2338acaababf87608a3139137984d2ba95c1cb"
      },
      {
        "path": ".agents/app.prompt.json",
        "blobSha": "e8d6204b473303e44fffc0ad890d69ae267c6cfc"
      },
      {
        "path": ".agents/skills/registry.json",
        "blobSha": "9bbee64392b4a9490521ed6716159083683e84d3"
      },
      {
        "path": "contracts/growth/ADAPTIVE_PRODUCT_LIFECYCLE@1.json",
        "blobSha": "3512ea1c8b293a009cc77d821f0237f6021bbd0c"
      },
      {
        "path": "contracts/trust/SOURCE_PROVENANCE@1.yaml",
        "blobSha": "abdf28657b1e2f615e9d60afc4a72a06a9443ae7"
      }
    ]
  },
  {
    "id": "CAI-ACT",
    "name": "CAI-ACT",
    "purpose": "KI-Prozess- und Softwaremanagement",
    "status": "SOURCE_PRESENT",
    "evidence": [
      {
        "path": "src/components/ChatNextStepActions.tsx",
        "blobSha": "a3fea7b664e2814f996804a7015fdf1113192109"
      },
      {
        "path": "src/contracts/chatNextStepPrompts.ts",
        "blobSha": "6f2024bd1c2c9dc669b123d22e694e3d838f3414"
      }
    ]
  },
  {
    "id": "GIE",
    "name": "GIE",
    "purpose": "Development & Growth Intelligence",
    "status": "SOURCE_PRESENT",
    "evidence": [
      {
        "path": "scripts/growth/growth-intelligence-drafts.mjs",
        "blobSha": "78d9c0e002540da9a0f966e1e791f17f45424bb6"
      }
    ]
  },
  {
    "id": "VIE",
    "name": "VIE",
    "purpose": "Visual Intelligence",
    "status": "SOURCE_PRESENT",
    "evidence": [
      {
        "path": "scripts/growth/growth-intelligence-image-drafts.mjs",
        "blobSha": "c733f735db5c15b15fb5db527d59d66312e40138"
      },
      {
        "path": "shared/hub-branding.mjs",
        "blobSha": "7561e6f024a538d175a6e2fd3b4f2eb0d7666cc7"
      }
    ]
  },
  {
    "id": "SOCIAL",
    "name": "Social Intelligence",
    "purpose": "Content und Distribution",
    "status": "SOURCE_PRESENT",
    "evidence": [
      {
        "path": "server/social-media/provider-adapter.mjs",
        "blobSha": "86234e6ddb98caeedf41a04fddf75179b2b75150"
      }
    ]
  },
  {
    "id": "LEARNING",
    "name": "Learning Intelligence",
    "purpose": "Learning Hub",
    "status": "SOURCE_PRESENT",
    "evidence": [
      {
        "path": "src/features/learning/LearningPortalPage.tsx",
        "blobSha": "0fa33a2394608e49a9f314505f8548fea40bd61b"
      }
    ]
  },
  {
    "id": "NEWS",
    "name": "News Hub",
    "purpose": "News- und Milestone-Lifecycle",
    "status": "SOURCE_PRESENT",
    "evidence": [
      {
        "path": "shared/news-lifecycle.mjs",
        "blobSha": "9568d18ce2285a82b83f93552d7d670b4e004868"
      },
      {
        "path": ".github/workflows/merge-milestones.yml",
        "blobSha": "4590963d70a5b186ee62e02642911284a4a13525"
      }
    ]
  },
  {
    "id": "CAIDS",
    "name": "CAIDS",
    "purpose": "Separate BI/BA-Infrastruktur; Rust-Ingestion vorgesehen",
    "status": "DESIGN_EVIDENCE",
    "evidence": [
      {
        "path": "docs/benchmarks/CHAT-PORTFOLIO-ANALYTICS.md",
        "blobSha": "765ddbe75fef965c7fd671c4b11d3d09b5a05b59"
      }
    ]
  },
  {
    "id": "DATA_PIPELINE",
    "name": "Data Pipeline",
    "purpose": "Geplanter Datenverarbeitungsbaukasten",
    "status": "PLANNED",
    "evidence": []
  },
  {
    "id": "ANALYTICS_TOOLKIT",
    "name": "Analytics Toolkit",
    "purpose": "Geplanter Analysewerkzeugkasten",
    "status": "PLANNED",
    "evidence": []
  }
] as const;
export type ModuleId = typeof MODULE_CATALOG[number]['id'];
export const AGENTS = ['A','B','C','D','SUNNY'] as const;
export const SENDERS = ['OWNER',...AGENTS] as const;
export const HANDOFF_ACTIONS = ['AUDIT','VERIFY','PLAN','IMPLEMENT','MERGE_REVIEW'] as const;
export type AgentId = typeof AGENTS[number];
export type SenderId = typeof SENDERS[number];
export type HandoffAction = typeof HANDOFF_ACTIONS[number];
export type HandoffRequest = { sender:SenderId; recipient:AgentId; action:HandoffAction; subject:{type:'PR'|'ISSUE';number:number}; headSha:string; mainSha:string };
const sha = (v:unknown): v is string => typeof v==='string' && /^[a-f0-9]{40}$/.test(v) && !/^0+$/.test(v);
function exact(v:unknown,keys:readonly string[]): v is Record<string,unknown> {
  return v!==null && typeof v==='object' && !Array.isArray(v) && Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));
}
const oneOf = <T extends string>(v:unknown, values:readonly T[]): v is T => typeof v==='string' && values.includes(v as T);

export function createWorkstreamHandoff(input:unknown) {
  if (!exact(input,['sender','recipient','action','subject','headSha','mainSha'])) throw Error('INVALID_HANDOFF_FIELDS');
  const {sender,recipient,action,subject,headSha,mainSha}=input;
  if (!oneOf(sender,SENDERS)||!oneOf(recipient,AGENTS)||sender===recipient||!oneOf(action,HANDOFF_ACTIONS)||!sha(headSha)||!sha(mainSha)) throw Error('INVALID_HANDOFF_ROUTE');
  if (!exact(subject,['type','number'])||!oneOf(subject.type,['PR','ISSUE'] as const)||typeof subject.number!=='number'||!Number.isSafeInteger(subject.number)||subject.number<1||subject.number>1000000000) throw Error('INVALID_HANDOFF_SUBJECT');
  // Sunny is advisory only under current repository policy. A request never delegates execution rights.
  if (recipient==='SUNNY'&&!oneOf(action,['AUDIT','VERIFY','PLAN'] as const)) throw Error('SUNNY_ADVISORY_ONLY');
  if (action==='MERGE_REVIEW'&&(recipient!=='D'||subject.type!=='PR')) throw Error('MERGE_REVIEW_D_ONLY');
  const request: HandoffRequest={sender,recipient,action,subject:{type:subject.type,number:subject.number},headSha,mainSha};
  return {
    schema:'CAPITAL_AI_WORKSTREAM_HANDOFF@2-CANDIDATE',
    repository:BLUEPRINT_REPOSITORY,
    requestId:[sender,recipient,action,subject.type,subject.number,headSha,mainSha].join(':'),
    request,
    subjectUrl:'https://github.com/'+BLUEPRINT_REPOSITORY+'/'+(subject.type==='PR'?'pull':'issues')+'/'+subject.number,
    senderIdentity:'DECLARED_ONLY',
    sourceAuthentication:'NOT_PROVEN',
    deliveryStatus:'NOT_SENT',
    executionStatus:'NOT_PROVEN',
    authorityGranted:false,
    permissionExpansion:false,
    additionalBudgetEur:0,
  } as const;
}
function canonical(value:unknown):string {
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  if (value!==null&&typeof value==='object') return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical((value as Record<string,unknown>)[k])).join(',')+'}';
  return JSON.stringify(value) ?? 'null';
}
/** Rebuild the closed envelope. No recipient identity, execution or delivery is authenticated by parsing. */
export function parseWorkstreamHandoff(raw:unknown) {
  if (typeof raw!=='string'||raw.length>8192) throw Error('INVALID_HANDOFF_SIZE');
  const input:unknown=JSON.parse(raw);
  if (!input||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(input,'request')) throw Error('INVALID_HANDOFF');
  const rebuilt=createWorkstreamHandoff((input as Record<string,unknown>).request);
  if (canonical(input)!==canonical(rebuilt)) throw Error('HANDOFF_TAMPERED');
  return rebuilt;
}

const relations: ReadonlyArray<readonly [ModuleId,ModuleId,string]> = [
  ['CAI-EIF','CAI-ACT','GOVERNS'],['CAI-EIF','GIE','GOVERNS'],['CAI-EIF','VIE','GOVERNS'],
  ['CAI-EIF','SOCIAL','GOVERNS'],['CAI-EIF','LEARNING','GOVERNS'],['CAI-EIF','DATA_PIPELINE','GOVERNS'],
  ['CAI-EIF','ANALYTICS_TOOLKIT','GOVERNS'],['CAI-EIF','NEWS','GOVERNS'],
  ['CAI-ACT','GIE','TARGET_AGENT_ROUTING'],['CAI-ACT','VIE','TARGET_AGENT_ROUTING'],
  ['GIE','SOCIAL','TARGET_CONTENT_FLOW'],['VIE','SOCIAL','TARGET_ASSET_FLOW'],['GIE','NEWS','TARGET_NEWS_FLOW'],
  ['NEWS','LEARNING','TARGET_LEARNING_FLOW'],['CAI-EIF','CAIDS','PLANNED_RUST_INGESTION_ONLY'],
];
/** Generate a deterministic architecture projection from a verified Git-tree inventory.
 * Evidence proves source presence at the snapshot, not operation, license or customer readiness.
 */
export const CAI_ACT_TARGET_ARCHITECTURE = {
  status:'TARGET_ARCHITECTURE',
  platform:'CAPITAL-AI.online',
  framework:{id:'CAI-EIF',name:'Enterprise Intelligence Framework',purpose:'Governance as Code and process management'},
  product:{id:'CAI-ACT',name:'Action Intelligence Center'},
  coreModules:[
    {id:'PROMPT_INTELLIGENCE',purpose:'Thesaurus and DEEP-oriented prompt optimization'},
    {id:'ENTERPRISE_BLUEPRINT',purpose:'Enterprise architecture and integration blueprints'},
    {id:'INSTALLATION_BUNDLES',purpose:'Installation bundles and orchestrator setup'},
    {id:'ACTION_PLANNING',purpose:'Intelligent task prioritization and receipt-based process planning'},
    {id:'BI_BA',purpose:'Vibe Coding BI and customer-specific BI/BA integration'},
    {id:'AUTOMATION_TO_GTM',purpose:'Automation to Go-to-Market using the existing product lifecycle'},
  ],
  integrations:['GIE','VIE','LEARNING','SPE','CAIDS','ORCHESTER'],
  separateProduct:{id:'ACTI',purpose:'Keyboard app'},
  boundaries:{public:'FIXED_SYNTHETIC_EXAMPLES_ONLY',private:'AUTHORIZED_SERVER_DELIVERY_ONLY',caids:'SEPARATE_DATA_PLANE'},
  evidence:{code:'NOT_PROVEN',ci:'NOT_PROVEN',merge:'NOT_PROVEN',deployment:'NOT_PROVEN',runtime:'NOT_PROVEN'},
  authorityGranted:false,permissionExpansion:false,
  langGraphActivation:false,telemetryEnabled:false,newScheduler:false,additionalBudgetEur:0,
} as const;

export function generateEnterpriseBlueprint(selected:unknown=MODULE_CATALOG.map(x=>x.id)) {
  if (!Array.isArray(selected)||selected.length===0||selected.length>MODULE_CATALOG.length||new Set(selected).size!==selected.length||selected.some(v=>!MODULE_CATALOG.some(x=>x.id===v))) throw Error('INVALID_BLUEPRINT_SELECTION');
  const ids=new Set<ModuleId>(['CAI-EIF',...selected as ModuleId[]]);
  return {
    schema:'CAPITAL_AI_ENTERPRISE_BLUEPRINT@2-CANDIDATE',
    brand:'CAPITAL-AI.online',
    targetArchitecture:CAI_ACT_TARGET_ARCHITECTURE,
    product:'CAI-ACT',
    repository:BLUEPRINT_REPOSITORY,
    sourceSha:BLUEPRINT_SOURCE_SHA,
    evidenceClass:'PINNED_GIT_TREE_SOURCE_PRESENCE',
    lifecycleContract:'CAPITAL_AI_ADAPTIVE_PRODUCT_LIFECYCLE@1',
    lifecyclePhases:[...SNAPSHOT_LIFECYCLE_PHASES],
    agents:[
      {id:'A',role:'TRUST_ORCHESTRATOR'},{id:'B',role:'PLATFORM_ROUTER'},{id:'C',role:'PRODUCT_COMMERCIAL'},
      {id:'D',role:'PR_STEWARD',mergeRole:true},{id:'E',role:'MARKET_EDDY_ANALYTICS'},{id:'SUNNY',role:'ADVISORY_WATCHDOG',mergeRole:false},
    ],
    modules:MODULE_CATALOG.filter(x=>ids.has(x.id)).map(x=>({
      ...x, evidence:x.evidence.map(e=>({...e,sourceSha:BLUEPRINT_SOURCE_SHA,url:'https://github.com/'+BLUEPRINT_REPOSITORY+'/blob/'+BLUEPRINT_SOURCE_SHA+'/'+e.path})),
      runtimeStatus:'NOT_PROVEN', licenseStatus:'NOT_PROVEN', commercialEligible:false,
    })),
    relations:relations.filter(([from,to])=>ids.has(from)&&ids.has(to)).map(([from,to,kind])=>({from,to,kind,status:'TARGET_ARCHITECTURE'})),
    dataPlane:{caids:'SEPARATE_INFRASTRUCTURE_TARGET',integration:'PLANNED_RUST_INGESTION_ONLY',authorityGranted:false},
    delivery:{format:'JSON',commercialStatus:'PRIVATE_DEMO_CANDIDATE',price:null,checkoutEnabled:false,publicationAuthorized:false},
    security:{authorityGranted:false,permissionExpansion:false,liveAgentTransport:'NOT_PROVEN',langGraphActivation:false,additionalBudgetEur:0},
  } as const;
}
