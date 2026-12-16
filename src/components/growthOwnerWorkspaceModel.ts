import { z } from 'zod';
import publicSurfacePlan from '../data/publicSurfaceDeliveryPlan.json';

export const domains = ['PRODUCT', 'MARKET', 'PLATFORM', 'TRUST', 'GROWTH'] as const;
export const statuses = ['VERIFIED', 'BLOCKED', 'NOT_PROVEN'] as const;
const note = z.string().max(1000);
export const rowSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,60}$/),
  name: z.string().min(1).max(120),
  domain: z.enum(domains),
  priority: z.enum(['P0', 'P1', 'P2']),
  status: z.enum(statuses),
  endpoint: note, auth: note, flow: note, tests: note, error: note,
  dependencies: note, approvals: note, operation: note, next: note, evidence: note,
  origin: z.enum(['OWNER_NOTE', 'GA4_READBACK', 'GSC_READBACK']),
}).strict();
export type GrowthRow = z.infer<typeof rowSchema>;
const snapshotSchema = z.object({
  version: z.number().int().positive(), at: z.iso.datetime(),
  rows: z.array(rowSchema).max(100),
}).strict().refine(v => new Set(v.rows.map(r => r.id)).size === v.rows.length);
export type GrowthSnapshot = z.infer<typeof snapshotSchema>;
const bundleSchema = z.object({
  schema: z.literal('CAPITAL_AI_GROWTH_OWNER_WORKSPACE@1'),
  snapshots: z.array(snapshotSchema).min(1).max(30),
}).strict().refine(b => b.snapshots.every((s, i) => i === 0 || s.version > b.snapshots[i-1].version));

export function makeRow(id: string, name: string, domain: GrowthRow['domain'], next = ''): GrowthRow {
  return { id, name, domain, priority: 'P1', status: 'NOT_PROVEN', endpoint: '', auth: '',
    flow: '', tests: '', error: '', dependencies: '', approvals: '', operation: '',
    next, evidence: '', origin: 'OWNER_NOTE' };
}
export function publicSurfaceRows(): GrowthRow[] {
  return publicSurfacePlan.tasks.map(task => rowSchema.parse({
    ...makeRow('audit-' + task.id.toLowerCase(), task.id + ' · ' + task.name, task.domain as GrowthRow['domain'],
      'Acceptance Criteria und aktuellen CI-/Runtime-Nachweis prüfen'),
    priority: task.id.slice(0,2),
    dependencies: task.dependencies.join(', '),
    operation: 'CAI-PUBLIC-SURFACE@1 · ' + task.milestone + ' · Planung',
    flow: 'Public-safe Roadmap; keine operative Berechtigung',
  }));
}

export function addMissingPublicSurfaceRows(rows: GrowthRow[]): GrowthRow[] {
  const ids = new Set(rows.map(row => row.id));
  return [...rows, ...publicSurfaceRows().filter(row => !ids.has(row.id))];
}

// Export only a fixed, public-safe research task for the existing offline worker.
// Never submit to its inbox or derive authority from edited notes.
export function publicSurfaceResearchTask(id: string) {
  const task = publicSurfacePlan.tasks.find(t => 'audit-' + t.id.toLowerCase() === id);
  if (!task) throw new Error('Unknown audit task');
  return { schema: 'CAPITAL_AI_OFFLINE_RESEARCH@1', task_id: 'CAI-PUBLIC-SURFACE:' + task.id,
    domain: task.domain, query: 'Review repository evidence for CAI-PUBLIC-SURFACE@1 ' + task.id + ' ' + task.name + '. Report gaps; no mutation authority.' };
}

export function billingRecoveryResearchTask() {
  return { schema:'CAPITAL_AI_OFFLINE_RESEARCH@1',task_id:'CAI-664-BILLING',domain:'TRUST',
    query:'Review repository evidence for issue 664 billing metadata, WIF, zero-cost boundary and recovery gaps. Do not infer spend or export authority.' };
}

export function initialRows(): GrowthRow[] {
  return [
    { ...makeRow('ga4', 'GA4 Acquisition', 'GROWTH', 'Owner-Readback ausführen'),
      priority: 'P0', endpoint: '/api/profile/growth-intelligence/ga4-readback',
      flow: 'GA4 → aggregierter Growth Data Layer; getrennt von UMAMI/GSC/Social',
      auth: 'Serverseitiger Owner-Zugriff; Live-Nachweis offen', evidence: 'PR #932: Repository-Integration' },
    makeRow('gsc', 'Google Search Console', 'GROWTH', 'Property und Leserechte verifizieren'),
    makeRow('instagram', 'Instagram Insights', 'GROWTH', 'OAuth und Insights-Leserechte prüfen'),
    makeRow('youtube', 'YouTube Analytics', 'GROWTH', 'OAuth-Scopes und Freigabestatus prüfen'),
    makeRow('umami', 'UMAMI', 'GROWTH', 'Quelle separat abgleichen'),
    { ...makeRow('marketnews', 'Marktnews-Pipeline', 'MARKET', 'Bestehende Evidence referenzieren'),
      flow: 'Read-only Status / Herkunft / Rechte' },
    { ...makeRow('content', 'Content Engine', 'PRODUCT', 'Entwurfs- und Qualitätsstatus referenzieren'),
      flow: 'Read-only Entwurfskoordination; keine Veröffentlichung' },
    makeRow('langgraph', 'LangGraph SOLO2', 'PLATFORM', 'Checkpoint und Workflow-Evidence abgleichen'),
    { ...makeRow('trust', 'Rechte, Consent, Freigaben', 'TRUST', 'Scope- und Rechte-Evidence prüfen'), priority: 'P0' },
    { ...makeRow('x-growth-budget', 'X Growth · Budget', 'GROWTH', 'Kontoweite Freigabe, belastbare Recovery und Runtime-Reservierung verifizieren'),
      priority: 'P0', flow: '30-Tage-Pilot · 20 EUR Obergrenze · keine automatische Aufladung',
      approvals: 'Owner-Kostenfreigabe, aktuelles Guthaben und Kostenobergrenzen separat belegen',
      operation: 'Planung; keine produktive Budgetkontrolle behauptet' },
    { ...makeRow('x-growth-attribution', 'X Growth · Conversion-Funnel', 'GROWTH', 'Kampagnenspezifische GA4-, Supabase- und Stripe-Readbacks abgleichen'),
      priority: 'P1', flow: 'UTM → consentierte Sessions → Registrierungen → bestätigte bezahlte Abos',
      auth: 'Quellen getrennt; keine Kundendaten im Workspace; fehlend ist nicht Null',
      operation: 'Kohorten- und Zuordnungsevidence offen' },
    { ...makeRow('x-growth-graph', 'X Growth · LangGraph', 'PLATFORM', 'Budget- und Conversion-Evidence in bestehende Graph-Review integrieren'),
      priority: 'P1', flow: 'Nur Status-Referenzen, keine Publishing- oder Kostenautorität',
      operation: 'Runtime-Evidence offen' },
    { ...makeRow('cai664-billing','Backup Billing #664','TRUST','Existing main-only billing-readback dispatch; review run evidence; no SQL or new export'),
      priority:'P0',flow:'GitHub OIDC → existing Cloud Operator → BigQuery metadata only',
      approvals:'Additional budget 0 EUR; production DB export blocked',
      operation:'Metadata discovery only; actual and label costs NOT_PROVEN' },
    ...publicSurfaceRows(),
  ];
}
export function appendSnapshot(history: GrowthSnapshot[], rows: GrowthRow[], at: string): GrowthSnapshot[] {
  const next = snapshotSchema.parse({ version: (history.at(-1)?.version ?? 0) + 1, at, rows });
  const snapshots = [...history, next].slice(-30);
  while (snapshots.length > 1 && new TextEncoder().encode(JSON.stringify(snapshots)).length > 4_000_000) snapshots.shift();
  return snapshots;
}
export function importWorkspace(raw: string): GrowthSnapshot[] {
  if (new TextEncoder().encode(raw).length > 5_000_000) throw new Error('Import zu groß');
  const bundle = bundleSchema.parse(JSON.parse(raw));
  // Imported evidence is documentation, never live authority.
  return bundle.snapshots.map(s => ({ ...s, rows: s.rows.map(r => ({
    ...r, origin: 'OWNER_NOTE' as const, status: r.status === 'VERIFIED' ? 'NOT_PROVEN' as const : r.status,
  })) }));
}
export function exportWorkspace(history: GrowthSnapshot[]): string {
  return JSON.stringify(bundleSchema.parse({ schema: 'CAPITAL_AI_GROWTH_OWNER_WORKSPACE@1', snapshots: history }));
}
export function applyOwnerEdit(row: GrowthRow): GrowthRow {
  return rowSchema.parse({ ...row, origin: 'OWNER_NOTE', status: row.status === 'VERIFIED' ? 'NOT_PROVEN' : row.status });
}
const ga4Schema = z.object({
  schema: z.literal('CAPITAL_AI_GROWTH_GA4_READBACK@1'), source: z.literal('GA4_DATA_API'),
  private: z.literal(true), readOnly: z.literal(true), publicPublishAllowed: z.literal(false),
  attributionAuthority: z.literal('SEPARATE_FROM_UMAMI_GSC_SOCIAL'),
  observedAt: z.iso.datetime(), status: z.enum(['PROVIDER_READ_VERIFIED', 'NOT_PROVEN_NO_ROWS']),
  metrics: z.object({ sessions: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    engagedSessions: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER) }).nullable(),
});
export function projectGa4(raw: unknown, row: GrowthRow): GrowthRow {
  const data = ga4Schema.parse(raw);
  if (row.id !== 'ga4') throw new Error('Falsche Quelle');
  if (data.status === 'PROVIDER_READ_VERIFIED' && (!data.metrics || data.metrics.engagedSessions > data.metrics.sessions))
    throw new Error('Ungültige Metriken');
  if (data.status === 'NOT_PROVEN_NO_ROWS' && data.metrics !== null) throw new Error('Widersprüchliche Metriken');
  return { ...row, name: 'GA4 Acquisition', domain: 'GROWTH', endpoint: '/api/profile/growth-intelligence/ga4-readback',
    flow: 'GA4 → aggregierter Growth Data Layer; getrennt von UMAMI/GSC/Social',
    auth: 'Owner-Readback serverseitig bestätigt', origin: 'GA4_READBACK', status: data.metrics ? 'VERIFIED' : 'NOT_PROVEN',
    operation: 'GA4 Readback: ' + data.observedAt,
    evidence: data.metrics ? '7 abgeschlossene Tage: Sessions ' + data.metrics.sessions + ', Engaged Sessions ' + data.metrics.engagedSessions : 'Keine Report-Zeilen; keine gemessene Null',
    error: '', tests: 'Server-Readback-Vertrag geprüft; keine Aussage über andere Quellen',
  };
}

const xCampaignSchema = z.object({
  schema:z.literal('CAPITAL_AI_X_CAMPAIGN_GA4_READBACK@1'),source:z.literal('GA4_DATA_API'),
  private:z.literal(true),readOnly:z.literal(true),publicPublishAllowed:z.literal(false),
  observedAt:z.iso.datetime(),period:z.object({start:z.literal('7daysAgo'),end:z.literal('yesterday'),timeZone:z.string().max(80).nullable()}).strict(),
  campaignId:z.literal('capital-ai-growth-20261120'),contentId:z.literal('CAP-GROW-005'),
  utmSource:z.literal('x'),utmMedium:z.literal('social'),attributionAuthority:z.literal('SESSION_UTM_ONLY'),
  status:z.enum(['PROVIDER_READ_VERIFIED','NOT_PROVEN_NO_ROWS']),
  metrics:z.object({sessions:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),engagedSessions:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)}).strict().nullable(),
  registrations:z.null(),paidSubscriptions:z.null(),
}).strict();
export function projectXCampaignGa4(raw:unknown,row:GrowthRow):GrowthRow {
  const d=xCampaignSchema.parse(raw);
  if(row.id!=='x-campaign')throw Error('Falsche Quelle');
  const verified=d.status==='PROVIDER_READ_VERIFIED',m=d.metrics;
  if(verified?(!m||m.engagedSessions>m.sessions):m!==null)throw Error('Ungültige Kampagnenmetriken');
  return {...row,name:'X Growth · GA4 Kampagne',domain:'GROWTH',origin:'GA4_READBACK',status:verified?'VERIFIED':'NOT_PROVEN',
    endpoint:'/api/profile/growth-intelligence/x-campaign-readback',flow:'GA4 Session-UTM · keine Klick-, Registrierungs- oder Zahlungsbestätigung',
    auth:'Owner-Readback',operation:'GA4 Kampagne: '+d.observedAt,error:'',
    evidence:m?'7 abgeschlossene Tage: '+m.sessions+' Sessions, '+m.engagedSessions+' Engaged Sessions; '+d.campaignId+'/'+d.contentId:'Keine bestätigte Kampagnenzeile; keine gemessene Null',
    tests:'Quellengetrennte Projektion; Registrierungen und zahlende Abos NOT_PROVEN'};
}

const graphSources = ['GA4','GSC','INSTAGRAM','YOUTUBE'] as const;
const graphDigest = z.string().regex(/^[a-f0-9]{64}$/);
const graphSource = z.object({
  source:z.enum(graphSources),
  status:z.enum(['SOURCE_RECORDED_NOT_AUTHENTICATED','BLOCKED_DUPLICATE_SOURCE','NOT_PROVEN_NO_READBACK',
    'BLOCKED_IDENTITY_NOT_CONFIGURED','BLOCKED_IDENTITY_OR_ENVELOPE','BLOCKED_INVALID_PERIOD',
    'NOT_PROVEN_STALE','NOT_PROVEN_INVALID_OR_EMPTY_REPORT','NOT_PROVEN_INVALID_METRICS']),
  transport:z.enum(['DISABLED','AUTH_REQUIRED','RATE_LIMITED','PROVIDER_UNAVAILABLE','INVALID_RESPONSE',
    'IDENTITY_MISMATCH','INCOMPLETE_PERIOD','READ_RESPONSE_RECEIVED']),
  evidenceSha256:graphDigest.nullable(),
}).strict();
const graphHandoff = z.object({
  contractVersion:z.literal('CAPITAL_AI_GROWTH_GRAPH_HANDOFF@1'), engine:z.literal('langgraph'),
  quality:z.enum(['PASS_WITH_GAPS','BLOCKED']), sources:z.array(graphSource).max(4),
  eligibleForDraftReview:z.boolean(), providerAuthentication:z.literal('NOT_PROVEN_BY_GRAPH'),
  attributionEvents:z.array(z.never()).length(0), publicationAllowed:z.literal(false),
  costActivationAllowed:z.literal(false), automaticChanges:z.literal(false),
}).strict();

const conversionGraphHandoff = z.object({
  contractVersion:z.literal('CAPITAL_AI_X_CONVERSION_GRAPH_HANDOFF@1'),
  engine:z.literal('langgraph'), quality:z.enum(['PASS_WITH_GAPS','BLOCKED']),
  nextAction:z.enum(['VERIFY_SOURCE_AND_COHORT','REPAIR_INPUT']),
  providerAuthentication:z.literal('NOT_PROVEN_BY_GRAPH'),
  registrations:z.null(), paidSubscriptions:z.null(), revenueCents:z.null(),
  publicationAllowed:z.literal(false), costActivationAllowed:z.literal(false),
  automaticChanges:z.literal(false),
}).strict();

function projectConversionGraphHandoff(raw:unknown, reportSha:string, rows:GrowthRow[]):GrowthRow[] {
  const data=conversionGraphHandoff.parse(raw);
  if(data.nextAction!==(data.quality==='BLOCKED'?'REPAIR_INPUT':'VERIFY_SOURCE_AND_COHORT'))
    throw Error('Invalid conversion graph report');
  const row:GrowthRow={
    ...makeRow('x-conversion-graph-handoff','X Growth · Conversion-Graph-Import','PLATFORM',
      data.quality==='BLOCKED'?'Graph-Eingabe korrigieren':'Authentifizierte Quellen und vollständige Kohorte separat verifizieren'),
    flow:'Offline-Conversion-Graph → Owner-Dokumentation; keine Live-Metriken',
    operation:'Importierte Conversion-Graph-Qualität: '+data.quality,
    auth:'NOT_PROVEN_BY_GRAPH',
    evidence:'Importdatei SHA-256 '+reportSha,
    approvals:'Keine Publikations-, Kosten- oder Mutationsfreigabe',
    tests:'Registrierungen, zahlende Abos und Umsatz: NOT_PROVEN',
  };
  return [...rows.filter(r=>r.id!==row.id),row];
}

const offlineThread = z.string().regex(/^offline-[a-f0-9]{40}$/);
const hygieneHandoffSchema = z.object({
  contractVersion:z.literal('CAPITAL_AI_HYGIENE_HANDOFF@1'),threadId:offlineThread.nullable(),
  runId:z.string().regex(/^hygiene-[a-f0-9]{64}$/),sourceSha:z.string().regex(/^[a-f0-9]{40}$/),
  observedAt:z.iso.datetime(),scopeDigest:graphDigest,sourceDigest:graphDigest,contentDigest:graphDigest,
  methodId:z.literal('doc-drift-claims-v1'),checked:z.number().int().min(0).max(1000000),
  affected:z.number().int().min(0).max(1000000),missing:z.number().int().min(0).max(1000000),
  score:z.number().int().min(0).max(100).nullable(),coverage:z.union([z.literal(0),z.literal(15)]),
  status:z.literal('NOT_PROVEN'),authorityGranted:z.literal(false),
}).strict().refine(d=>d.runId==='hygiene-'+d.sourceDigest && d.affected<=d.checked &&
  (d.checked===0 ? d.score===null && d.coverage===0 : d.coverage===15 && d.score===Math.round(100*(d.checked-d.affected)/d.checked)));
const researchEvidenceSchema = z.object({
  contractVersion:z.literal('CAPITAL_AI_RESEARCH_EVIDENCE_HANDOFF@1'),threadId:offlineThread,
  domain:z.enum(domains),bundleSha256:graphDigest,profileSha256:graphDigest,
  citationDigests:z.array(graphDigest).max(3),sourceCount:z.number().int().min(0).max(3),
  status:z.enum(['SOURCE_READBACK_MATCH','NOT_PROVEN']),authorityGranted:z.literal(false),
}).strict().refine(d=>new Set(d.citationDigests).size===d.citationDigests.length &&
  (d.status==='SOURCE_READBACK_MATCH' ? d.citationDigests.length>0 && d.citationDigests.length<=d.sourceCount : d.sourceCount===0&&d.citationDigests.length===0));

function upsertEvidenceNote(rows:GrowthRow[], row:GrowthRow, reportSha:string):GrowthRow[] {
  const existing=rows.find(r=>r.id===row.id);
  if(existing?.origin==='OWNER_NOTE'&&existing.status==='NOT_PROVEN'&&existing.evidence===row.evidence &&
    existing.evidence.includes('Import SHA-256 '+reportSha)&&JSON.stringify(existing)===JSON.stringify(row))return rows;
  return [...rows.filter(r=>r.id!==row.id),row];
}

function projectHygieneNote(raw:unknown, reportSha:string, rows:GrowthRow[]):GrowthRow[]{
  const d=hygieneHandoffSchema.parse(raw);
  const row=makeRow('document-hygiene-handoff','Document Hygiene · Offline-Messung','TRUST','Messscope und unabhängigen Readback prüfen');
  return upsertEvidenceNote(rows,{...row,flow:'Claim-Stabilität · kein allgemeiner Hygiene- oder Freigabenachweis',
    operation:'Score '+(d.score??'unbekannt')+' / 100 · Abdeckung '+d.coverage+' % · '+d.observedAt,
    tests:'Geprüft '+d.checked+' · Auffällig '+d.affected+' · Fehlend '+d.missing+' · '+d.methodId,
    dependencies:d.threadId??'Keine Graph-Korrelation',
    evidence:'Import SHA-256 '+reportSha+'; Commit '+d.sourceSha+'; Scope '+d.scopeDigest+'; Report '+d.sourceDigest+'; Content '+d.contentDigest+'; Run '+d.runId,
    auth:'Importierte Messung; Herkunft und Aktualität NOT_PROVEN',approvals:'Keine Mutations-, Merge- oder Verkaufsfreigabe'},reportSha);
}
// The lifecycle payload comes from existing SQLite graph state, never the full state.
const lifecyclePhaseSchema = hygieneHandoffSchema.refine(d=>/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(d.observedAt));
const hygieneLifecycleSchema = z.object({
  schema:z.literal('CAPITAL_AI_HYGIENE_LIFECYCLE@1'),status:z.literal('NOT_PROVEN'),authorityGranted:z.literal(false),
  baseline:lifecyclePhaseSchema.nullable(),final:lifecyclePhaseSchema.nullable(),readback:lifecyclePhaseSchema.nullable(),
  readbackMatch:z.boolean(),comparable:z.boolean(),deltaPoints:z.number().int().min(-100).max(100).nullable(),regression:z.boolean().nullable(),
}).strict();

function projectHygieneLifecycleNote(raw:unknown,reportSha:string,rows:GrowthRow[]):GrowthRow[]{
  const d=hygieneLifecycleSchema.parse(raw);
  const {baseline:b,final:f,readback:r}=d;
  const phases=[b,f,r].filter(p=>p!==null);
  if(new Set(phases.map(p=>p.threadId)).size>1 || (r!==null && f===null))throw Error('Inconsistent lifecycle binding');
  const fields=['sourceSha','scopeDigest','contentDigest','methodId','checked','affected','missing','score','coverage'] as const;
  const match=!!(f && r && r.observedAt>=f.observedAt && r.sourceDigest!==f.sourceDigest && fields.every(k=>f[k]===r[k]));
  const comparable=!!(b && f && match && b.observedAt<f.observedAt && b.sourceDigest!==f.sourceDigest &&
    b.scopeDigest===f.scopeDigest && b.methodId===f.methodId && b.checked===f.checked && b.missing===f.missing &&
    b.score!==null && f.score!==null);
  const delta=comparable && b?.score!=null && f?.score!=null ? f.score-b.score : null;
  if(d.readbackMatch!==match || d.comparable!==comparable || d.deltaPoints!==delta || d.regression!==(delta===null?null:delta<0))
    throw Error('Inconsistent lifecycle measurement');
  const phaseRef=(label:string,p:typeof b)=>p ? label+' '+p.sourceSha+'/'+p.scopeDigest+'/'+p.sourceDigest+'/'+p.contentDigest : label+' fehlt';
  const phaseScore=(label:string,p:typeof b)=>p ? label+' '+(p.score??'unbekannt')+'/100 ('+p.coverage+' %; '+p.observedAt+')' : label+' fehlt';
  const row=makeRow('document-hygiene-lifecycle','Document Hygiene · Lifecycle','TRUST','Messscope und unabhängige Herkunft prüfen');
  return upsertEvidenceNote(rows,rowSchema.parse({...row,
    flow:'Baseline / Final / Readback · Claim-Stabilität, kein allgemeiner Hygiene- oder Freigabenachweis',
    operation:[phaseScore('Baseline',b),phaseScore('Final',f),phaseScore('Readback',r)].join('; '),
    tests:'Readback '+(match?'konsistent':'nicht nachgewiesen')+'; Delta '+(delta===null?'nicht vergleichbar':delta+' Punkte')+'; Regression '+(delta===null?'unbekannt':delta<0?'ja':'nein'),
    dependencies:phases[0]?.threadId??'Keine Graph-Korrelation',
    evidence:['Import SHA-256 '+reportSha,phaseRef('B',b),phaseRef('F',f),phaseRef('R',r)].join('; '),
    auth:'Importierte, nicht unabhängig authentifizierte Messung',
    approvals:'Keine Mutations-, Merge-, Archivaktivierungs- oder Verkaufsfreigabe',
  }),reportSha);
}

function projectResearchEvidenceNote(raw:unknown,reportSha:string,rows:GrowthRow[]):GrowthRow[]{
  const d=researchEvidenceSchema.parse(raw);
  const row=makeRow('research-evidence-handoff','LangGraph · RAG-Evidence','PLATFORM','Quellen und Task-Bindung unabhängig zurücklesen');
  return upsertEvidenceNote(rows,{...row,domain:d.domain,flow:'Offline LangGraph · keine Provider-Autorität',
    operation:'Importierter Graph-Status '+d.status,tests:'Zitierte Abschnitte '+d.sourceCount,
    dependencies:d.threadId,auth:'Importiert, nicht unabhängig authentifiziert',approvals:'Keine Freigabe',
    evidence:'Import SHA-256 '+reportSha+'; Bundle '+d.bundleSha256+'; Profil '+d.profileSha256+'; Quellen '+d.citationDigests.join(', ')},reportSha);
}

/** Untrusted offline status-only report; separate rows never overwrite live owner readbacks. */
export function projectGraphHandoff(raw:string, reportSha:string, rows:GrowthRow[]):GrowthRow[] {
  if(new TextEncoder().encode(raw).length>16384)throw Error('Graph report too large');
  graphDigest.parse(reportSha);
  const parsed=JSON.parse(raw);
  if(parsed?.contractVersion==='CAPITAL_AI_VISUAL_GRAPH_HANDOFF@1'){
    const n=(max:number)=>z.number().int().nonnegative().max(max);
    const result=z.object({contractVersion:z.literal('CAPITAL_AI_VISUAL_GRAPH_HANDOFF@1'),engine:z.literal('langgraph'),
      quality:z.enum(['PASS_WITH_GAPS','BLOCKED']),metrics:z.object({assetCount:z.number().int().min(6).max(8),inputBytes:n(33554432).positive(),selectedBytes:n(33554432).positive(),elapsedMs:n(7200000),repairCycles:z.literal(0)}).strict().nullable(),
      sourceAuthentication:z.literal('NOT_PROVEN_BY_GRAPH'),manualTimeSavedMs:z.null(),publicationAllowed:z.literal(false),costActivationAllowed:z.literal(false),automaticChanges:z.literal(false)}).strict().parse(parsed);
    const m=result.metrics;
    if((result.quality==='BLOCKED')!==(m===null)||(m&&m.selectedBytes>m.inputBytes))throw Error('Invalid visual metrics');
    const row={...makeRow('visual-production','Visual Intelligence · Export-Review','GROWTH','Lokale Artefakte und produktive Ausführung getrennt verifizieren'),
      operation:m?'Importierter Lauf: '+m.assetCount+' Assets · '+m.elapsedMs+' ms (Encoder)':'BLOCKED · kein Messwert',
      flow:'Resvg → Sharp → MediaKit → LangGraph → Owner-Dokumentation',
      tests:'TRUST/QUALITY: '+result.quality,auth:'NOT_PROVEN_BY_GRAPH',
      evidence:'Graph-Bericht SHA-256 '+reportSha+(m?'; PNG '+m.inputBytes+' B → Auswahl '+m.selectedBytes+' B; Reparaturen '+m.repairCycles:''),
      error:'Produktive Laufzeit, Gesamtbetriebskosten und Zeitersparnis NOT_PROVEN'};
    return [...rows.filter(r=>r.id!==row.id),row];
  }
  if(parsed?.contractVersion==='CAPITAL_AI_HYGIENE_HANDOFF@1')return projectHygieneNote(parsed,reportSha,rows);
  if(parsed?.schema==='CAPITAL_AI_HYGIENE_LIFECYCLE@1')return projectHygieneLifecycleNote(parsed,reportSha,rows);
  if(parsed?.contractVersion==='CAPITAL_AI_RESEARCH_EVIDENCE_HANDOFF@1')return projectResearchEvidenceNote(parsed,reportSha,rows);
  if(parsed && typeof parsed==='object' && 'contractVersion' in parsed &&
    parsed.contractVersion==='CAPITAL_AI_X_CONVERSION_GRAPH_HANDOFF@1')
    return projectConversionGraphHandoff(parsed,reportSha,rows);
  if(parsed?.contractVersion==='CAPITAL_AI_SMARTCOPY_CONVERSION_GRAPH_HANDOFF@1'){
    const result=z.object({contractVersion:z.literal('CAPITAL_AI_SMARTCOPY_CONVERSION_GRAPH_HANDOFF@1'),engine:z.literal('langgraph'),productId:z.literal('ai-smartcopy'),
      quality:z.enum(['PASS_WITH_GAPS','BLOCKED']),nextAction:z.enum(['VERIFY_SOURCE_AND_COHORT','REPAIR_INPUT']),providerAuthentication:z.literal('NOT_PROVEN_BY_GRAPH'),
      verifiedMetrics:z.object({paidLicenses:z.null(),revenueCents:z.null(),refunds:z.null()}).strict(),
      publicationAllowed:z.literal(false),costActivationAllowed:z.literal(false),automaticChanges:z.literal(false)}).strict().parse(parsed);
    if((result.quality==='BLOCKED')!==(result.nextAction==='REPAIR_INPUT'))throw Error('Invalid Smartcopy graph status');
    const row={...makeRow('smartcopy-conversion-graph','AI-Smartcopy · Conversion-Review','GROWTH','Authentifizierte Quellen und vollständige Kohorte separat belegen'),
      operation:'Graph-Qualität: '+result.quality,flow:'Offline-Graph · keine Live-KPI oder Lizenzautorität',
      evidence:'Importdatei SHA-256 '+reportSha,auth:'NOT_PROVEN_BY_GRAPH'};
    return [...rows.filter(r=>r.id!==row.id),row];
  }
  const data=graphHandoff.parse(parsed);
  const recorded=data.sources.filter(s=>s.status==='SOURCE_RECORDED_NOT_AUTHENTICATED');
  if(data.quality==='BLOCKED'?(data.sources.length!==0||data.eligibleForDraftReview):
    (data.sources.length!==4||new Set(data.sources.map(s=>s.source)).size!==4||
     data.eligibleForDraftReview!==(recorded.length>0)))throw Error('Invalid graph report');
  for(const s of data.sources){
    const hasRecord=s.status==='SOURCE_RECORDED_NOT_AUTHENTICATED';
    if(hasRecord?(s.evidenceSha256===null||s.transport!=='READ_RESPONSE_RECEIVED'):s.evidenceSha256!==null)
      throw Error('Invalid source digest');
  }
  const updates:GrowthRow[]=[{
    ...makeRow('growth-graph-handoff','Growth LangGraph · Import','PLATFORM','Trusted Runtime und Provider-Readbacks separat verifizieren'),
    operation:'Importierte Graph-Qualität: '+data.quality, flow:'Offline-Graph → Owner-Dokumentation',
    evidence:'Importdatei SHA-256 '+reportSha, auth:'NOT_PROVEN_BY_GRAPH',
  }];
  for(const s of data.sources)updates.push({
    ...makeRow('graph-source-'+s.source.toLowerCase(),s.source+' · Graph-Import','GROWTH','Provider-Identität und Readback separat verifizieren'),
    operation:s.status, auth:s.transport, flow:'Quellengetrennte Graph-Referenz; kein Live-Readback',
    evidence:'Importdatei SHA-256 '+reportSha+(s.evidenceSha256?'; Projektion SHA-256 '+s.evidenceSha256:''),
  });
  // Remove stale graph-import sources on a blocked/new report; preserve every other row.
  return [...rows.filter(r=>r.id!=='growth-graph-handoff'&&!graphSources.some(s=>r.id==='graph-source-'+s.toLowerCase())),...updates];
}

const gscSchema=z.object({
  schema:z.literal('CAPITAL_AI_GROWTH_GSC_READBACK@1'),source:z.literal('GSC_SEARCH_ANALYTICS_API'),
  private:z.literal(true),readOnly:z.literal(true),publicPublishAllowed:z.literal(false),
  attributionAuthority:z.literal('SEPARATE_FROM_GA4_UMAMI_SOCIAL'),property:z.literal('sc-domain:capital-ai.online'),
  observedAt:z.iso.datetime(),status:z.enum(['PROVIDER_READ_VERIFIED','NOT_PROVEN']),
  transport:z.enum(['DISABLED','AUTH_REQUIRED','RATE_LIMITED','PROVIDER_UNAVAILABLE','INVALID_RESPONSE','IDENTITY_MISMATCH','INCOMPLETE_PERIOD','READ_RESPONSE_RECEIVED']),
  period:z.object({startDate:z.iso.date(),endDate:z.iso.date()}).strict().nullable(),
  metrics:z.object({clicks:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    impressions:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    ctr:z.number().min(0).max(1),position:z.number().nonnegative().max(Number.MAX_SAFE_INTEGER)}).strict().nullable(),
  evidenceSha256:graphDigest.nullable(),
}).strict();
export function projectGsc(raw:unknown,row:GrowthRow):GrowthRow {
  const data=gscSchema.parse(raw);
  if(row.id!=='gsc')throw Error('Falsche Quelle');
  const verified=data.status==='PROVIDER_READ_VERIFIED';
  const m=data.metrics,p=data.period;
  if(verified?(!m||!p||!data.evidenceSha256||data.transport!=='READ_RESPONSE_RECEIVED'||
      m.clicks>m.impressions||Math.abs(m.ctr-m.clicks/m.impressions)>1e-12||
      Date.parse(p.endDate)-Date.parse(p.startDate)!==6*86400000||p.endDate>=data.observedAt.slice(0,10)):
      (m!==null||p!==null||data.evidenceSha256!==null))throw Error('Ungültiger GSC-Readback');
  return {...row,origin:'GSC_READBACK',status:verified?'VERIFIED':'NOT_PROVEN',name:'Google Search Console',domain:'GROWTH',
    endpoint:'/api/profile/growth-intelligence/gsc-readback',flow:'GSC → aggregierter Growth Data Layer; keine Attribution',
    auth:data.transport,operation:'GSC Readback: '+data.observedAt,error:verified?'':'Kein bestätigter Report',
    evidence:m&&p?p.startDate+' – '+p.endDate+': Klicks '+m.clicks+', Impressionen '+m.impressions+', CTR '+(m.ctr*100).toFixed(2)+' %, Position '+m.position+'; SHA-256 '+data.evidenceSha256:'',
    tests:'Quellengetrennter serverseitiger Readback; keine Aussage über andere Quellen'};
}


const marketplaceHosts:Record<string,string[]> ={"stripeDirect":["dashboard.stripe.com","docs.stripe.com","stripe.com"],"gumroad":["gumroad.com"],"githubMarketplace":["github.com","docs.github.com"],"microsoftMarketplace":["partner.microsoft.com","learn.microsoft.com"],"awsMarketplace":["aws.amazon.com","docs.aws.amazon.com"],"googleCloudMarketplace":["console.cloud.google.com","docs.cloud.google.com"],"notionMarketplace":["www.notion.com"],"lemonSqueezy":["www.lemonsqueezy.com","docs.lemonsqueezy.com"],"paddle":["www.paddle.com","developer.paddle.com"],"atlassianMarketplace":["marketplace.atlassian.com","developer.atlassian.com"],"googlePlay":["play.google.com","developers.google.com","support.google.com"],"chromeWebStore":["chrome.google.com","developer.chrome.com"],"googleWorkspaceMarketplace":["workspace.google.com","developers.google.com"],"acode":["acode.app","docs.acode.app"],"website":["capital-ai.online","developers.google.com"],"acti":["openacti.com"],"chatgptApps":["developers.openai.com"],"gptStore":["chatgpt.com","help.openai.com"],"notionConnections":["www.notion.com"],"githubReleases":["github.com","docs.github.com"],"mcpRegistry":["registry.modelcontextprotocol.io","github.com"],"npmRegistry":["www.npmjs.com","docs.npmjs.com"],"pypi":["pypi.org","packaging.python.org"],"ghcr":["ghcr.io","docs.github.com"],"vscodeMarketplace":["marketplace.visualstudio.com","code.visualstudio.com"],"rapidApi":["rapidapi.com","docs.rapidapi.com"],"saasHub":["www.saashub.com"],"g2":["www.g2.com","documentation.g2.com"],"capterra":["www.capterra.com","documentation.g2.com"]};
const marketplaceId=z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{1,40}$/);
const marketplaceLink=z.string().max(300).refine(s=>{try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port;}catch{return false;}});
const distributionDay=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(s=>Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s);
const marketplaceRow=z.object({distributionMode:z.enum(["DIRECT_MARKETPLACE","OWN_CHECKOUT","PACKAGE_DISTRIBUTION","DISCOVERY_ONLY","NO_DIGITAL_COMMERCE","RESTRICTED_OR_UNVERIFIED","UNKNOWN"]),productTypes:z.array(z.enum(["WORKFLOW","MCP","PLUGIN","API","CLI","BLUEPRINT","SDK","CONTAINER","MICROSERVICE","SAAS","LEARNING","ANDROID_APP"])).max(8),reviewedOn:distributionDay.nullable(),nextReviewOn:distributionDay.nullable(),policyNote:z.string().min(1).max(300),id:marketplaceId,url:marketplaceLink,source:marketplaceLink,automation:z.enum(['HUMAN_ONLY_SUBMISSION_REQUIRED','API_SUBMISSION_DOCUMENTED','PORTAL_REVIEW','MCP_DRAFT_AND_PUBLISH_DOCUMENTED','PORTAL_CREATE_API_READ','API_CATALOG_DOCUMENTED','API_LISTING_DOCUMENTED','API_EXISTING_APP_EDITS','API_EXISTING_ITEM_RELEASES','NOT_PROVEN','PACKAGE_PUBLISH_DOCUMENTED','RELEASE_API_DOCUMENTED','CI_PUBLISH_DOCUMENTED']),feeNote:z.string().max(250),feeSource:marketplaceLink.nullable(),products:z.array(z.string().regex(/^[a-z0-9-]{1,80}$/)).max(133)}).strict().refine(r=>(r.id!=='saasHub'||r.automation==='HUMAN_ONLY_SUBMISSION_REQUIRED')&&Object.hasOwn(marketplaceHosts,r.id)&&[r.url,r.source,...(r.feeSource?[r.feeSource]:[])].every(s=>marketplaceHosts[r.id].includes(new URL(s).hostname))&&new Set(r.products).size===r.products.length&&new Set(r.productTypes).size===r.productTypes.length&&(r.distributionMode==='UNKNOWN'?r.reviewedOn===null&&r.nextReviewOn===null&&r.productTypes.length===0:r.reviewedOn!==null&&r.nextReviewOn!==null&&r.nextReviewOn>=r.reviewedOn&&r.productTypes.length>0));
const marketplaceCatalogSchema=z.object({schema:z.literal('CAPITAL_AI_MARKETPLACE_CATALOG@2'),state:z.literal('DRAFT_ONLY'),sourceSha256:graphDigest,catalogSha256:graphDigest,rows:z.array(marketplaceRow).length(Object.keys(marketplaceHosts).length),accountAdmission:z.literal('NOT_PROVEN'),costAdmission:z.literal('NOT_PROVEN'),rightsAdmission:z.literal('NOT_PROVEN'),ownerApproval:z.literal('NOT_GRANTED'),publicationAllowed:z.literal(false),providerCalls:z.literal(0),spendCents:z.literal(0)}).strict().refine(c=>new Set(c.rows.map(r=>r.id)).size===c.rows.length);
export type MarketplaceCatalog=z.infer<typeof marketplaceCatalogSchema>;
export function parseMarketplaceCatalog(raw:unknown):MarketplaceCatalog{return marketplaceCatalogSchema.parse(raw);}
export async function marketplaceDraftRow(catalog:MarketplaceCatalog,channelId:string,productId:string):Promise<GrowthRow>{
 const c=parseMarketplaceCatalog(catalog),channel=c.rows.find(r=>r.id===channelId&&r.products.includes(productId));if(!channel)throw Error('MARKETPLACE_UNMAPPED');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([c.catalogSha256,channelId,productId])));
 const key=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
 return {...makeRow('marketplace-draft-'+key.slice(0,32),('Marketplace · '+channelId+' · '+productId).slice(0,120),'GROWTH','Produktartefakt, Rechte, Gebühren und Owner-Freigabe verifizieren'),endpoint:channel.url,operation:'DRAFT_ONLY · OFFLINE_PREVIEW',flow:channel.automation,auth:'Account NOT_PROVEN',approvals:'NOT_GRANTED · keine operative Autorität',evidence:'Catalog SHA-256 '+c.catalogSha256+' · Draft '+key,dependencies:channel.feeNote+' · Kosten NOT_PROVEN · Rechte NOT_PROVEN',tests:'0 Provideraufrufe · keine Preisänderung'};
}

// Explicit owner-session archive transport. No token extraction, background polling or retries.
// The existing server still enforces owner identity, same origin, activation and recovery.
export async function archiveLifecycleWorkspace(history:GrowthSnapshot[], request:typeof fetch=fetch) {
  const raw=exportWorkspace(history);
  const note=history.at(-1)?.rows.find(r=>r.id==='document-hygiene-lifecycle');
  if(!note || note.origin!=='OWNER_NOTE' || note.status!=='NOT_PROVEN')throw Error('LIFECYCLE_NOTE_REQUIRED');
  const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
  const path='/api/profile/growth-intelligence/evidence-history';
  const options:RequestInit={credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/json'}};
  const get=(url:string)=>request(url,{...options,signal:AbortSignal.timeout(20000)});
  const inventory=await get(path);
  if(!inventory.ok)throw Error('ARCHIVE_NOT_READY');
  const data=await inventory.json();
  if(data?.schema!=='CAPITAL_AI_GROWTH_EVIDENCE_ARCHIVE@1'||data.private!==true||data.authority!=='DOCUMENTATION_ONLY'||
     !Array.isArray(data.items)||data.items.length>128||!data.items.every((item:unknown)=>typeof item==='object'&&item!==null&&'id'in item&&typeof item.id==='string'&&/^[a-f0-9]{64}$/.test(item.id)))throw Error('INVALID_ARCHIVE_INVENTORY');
  const exists=data.items.some((item:{id:string})=>item.id===id);
  if(!exists){
    if(data.items.length>=128)throw Error('ARCHIVE_LIMIT');
    const response=await request(path,{...options,method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:raw,signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error('ARCHIVE_WRITE_NOT_PROVEN');
    const receipt=await response.json();
    if(receipt?.archived!==true||receipt.id!==id||receipt.authority!=='DOCUMENTATION_ONLY'||receipt.version!==history.at(-1)?.version)throw Error('INVALID_ARCHIVE_RECEIPT');
  }
  const readback=await get(path+'/file/'+id);
  if(!readback.ok || await readback.text()!==raw)throw Error('ARCHIVE_READBACK_NOT_PROVEN');
  return {id,archived:true,readbackMatch:true,reused:exists,authority:'DOCUMENTATION_ONLY' as const};
}

 
// Local documentation only: no provider, persistence or execution authority.
export const policyDecisionOptions = {
  POLICY_PRECEDENCE: ['KEEP_EXISTING_AUTHORITY','SIMULATE_SELECTIVE_OWNERS','INVESTIGATE'],
  SSR_INITIAL_TIME: ['CHECK_HYDRATION','PLAN_DETERMINISTIC_INITIAL_STATE','DEFER'],
  OWNER_READBACK: ['KEEP_SERVER_AUTHORIZATION','INVESTIGATE'],
  QUALITY_SCOPE: ['PLAN_PR_BOUND_EVIDENCE','DEFER'],
  EIF_REFERENCE: ['REVALIDATE_LIVE_RULES','DEFER'],
  GRAPH_AUTHORITY: ['KEEP_EXISTING_AUTHORITY','INVESTIGATE'],
} as const;
export type PolicyFindingId = keyof typeof policyDecisionOptions;
const policyIds=Object.keys(policyDecisionOptions) as PolicyFindingId[];
const policyReportSchema=z.object({
 schema:z.literal('CAPITAL_AI_POLICY_CONFLICT_ADVISOR@1'),
 authority:z.literal('ADVISORY_ONLY'),scope:z.literal('BUILD_SOURCE_ONLY'),runtime:z.literal('NOT_PROVEN'),
 sourceDigest:z.string().regex(/^[a-f0-9]{64}$/),
 permissionExpansion:z.literal(false),executionAllowed:z.literal(false),
 findings:z.array(z.object({id:z.enum(policyIds),status:z.enum(['SOURCE_SIGNAL','POTENTIAL_CONFLICT','NOT_PROVEN'])}).strict()).length(policyIds.length),
 sourceDigests:z.record(z.string(),z.string().regex(/^[a-f0-9]{64}$/)),
}).strict().refine(v=>policyIds.every((id,i)=>v.findings[i]?.id===id)&&Object.keys(v.sourceDigests).sort().join(',')==='eif,graph,ownerApi,policy,quality,renderEntry,ssr');
export type PolicyReport=z.infer<typeof policyReportSchema>;
export function parsePolicyReport(value:unknown):PolicyReport {return policyReportSchema.parse(value);}
export function policyDecisionRow(report:unknown,selected:Partial<Record<PolicyFindingId,string>>):GrowthRow {
 const clean=parsePolicyReport(report);
 const entries=Object.entries(selected);
 if(!entries.length||entries.length>policyIds.length||entries.some(([id,option])=>!Object.hasOwn(policyDecisionOptions,id)||!(policyDecisionOptions[id as PolicyFindingId] as readonly string[]).includes(option)))throw Error('INVALID_POLICY_DECISION');
 const decisions=policyIds.filter(id=>Object.hasOwn(selected,id)).map(id=>({id,option:selected[id]}));
 const evidence=JSON.stringify({schema:'CAPITAL_AI_OWNER_DECISION_DRAFT@1',sourceDigest:clean.sourceDigest,decisions,authority:'DOCUMENTATION_ONLY',executionAllowed:false});
 return rowSchema.parse({...makeRow('policy-decision-draft','Policy-Entscheidungsentwurf','TRUST','Aktuelle Live-Evidence separat prüfen'),operation:'DRAFT_ONLY · keine Ausführungsautorität',evidence,approvals:'NOT_GRANTED'});
}
