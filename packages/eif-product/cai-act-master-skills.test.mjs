import test from 'node:test';import assert from 'node:assert/strict';import {masterSkills,routeMasterSkills} from './cai-act-master-skills.mjs';
test('30 unique planning skills',()=>{assert.equal(masterSkills.length,30);assert.equal(new Set(masterSkills.map(s=>s.id)).size,30);assert.ok(masterSkills.every(s=>s.availability==='PLANNING_ONLY'));});
test('deterministic routing and mandatory gates',()=>{const r=routeMasterSkills('docker render');assert.equal(r.primary,'cloud');assert.deepEqual(r.mandatory,['security','governance','evidence']);assert.equal(r.authorityGranted,false);assert.equal(routeMasterSkills('unknown').primary,null);});

import {readFileSync} from 'node:fs';
test('provider snapshot covers 285 unique entries with valid planning targets',()=>{const p=JSON.parse(readFileSync(new URL('./master-skills/provider-mapping.json',import.meta.url)));assert.equal(p.entries.length,285);assert.equal(new Set(p.entries.map(e=>e.provider+'/'+e.skill)).size,285);assert.ok(p.entries.every(e=>masterSkills.some(s=>s.id===e.master)&&e.availability==='NOT_PROVEN'));});

test('task-specific provider routing and bounded supporting skills',()=>{const p=JSON.parse(readFileSync(new URL('./master-skills/provider-mapping.json',import.meta.url)));for(const [skill,master] of Object.entries({"render-monitor":"operations","render-debug":"operations","render-mcp":"mcp","render-postgres":"database","render-cron-jobs":"automation","render-workflows":"automation","collect-files-with-request":"workspace","video-transcripts":"media","budget-pacing-allocation":"marketing","schedule-refresh-jobs":"automation","notion-spec-to-implementation":"engineering","figma-spec":"blueprint","validate-data":"quality","market-sizing":"market","convert-to-doc":"document","convert-to-slides":"document","report-to-pdf":"document","event-and-webinar-roi":"marketing","live-dashboards":"data","read-docs":"knowledge","markets-and-filings":"finance","notion-plan-marketing-campaigns":"marketing","manage-schedules":"automation","google-docs":"document","google-slides":"document","figma-design-to-code":"engineering","figma-code-workflows":"engineering","figma-swiftui":"engineering","ads-manager-account-admin":"governance","ads-manager-delivery-recovery":"operations","stripe-connect-required-verification-information":"governance","connect-required-verification-information":"governance","tavily-sdk":"mcp","tavily-monitor":"operations"})){const entries=p.entries.filter(e=>e.skill===skill);for(const e of entries)assert.equal(e.master,master);}for(const e of p.entries){assert.ok(e.supporting.length<=2);assert.ok(e.supporting.every(id=>id!==e.master&&masterSkills.some(s=>s.id===id)));}});

test('all 30 catalog examples route to their own skill', () => {
  for (const { id, example } of masterSkills) assert.equal(routeMasterSkills(example).primary, id, example);
});

const bilingualCases = [
  ['security','Welche SCHWACHSTELLE betrifft die Abhängigkeit?','Assess the vulnerability in this library.'],
  ['governance','Die Freigaberegeln für Änderungen zusammenfassen.','Draft an approval policy for changes.'],
  ['evidence','Die Belegkette für das Ergebnis nachvollziehen.','Gather proof of deployment for the release notes.'],
  ['quality','Einen Abnahmetest für das Formular schreiben.','Define acceptance criteria for the form.'],
  ['legal','Welche Nutzungsrechte sind dokumentiert?','Summarize the license terms and open questions.'],
  ['engineering','Die Fehlerbehebung für das Formular planen.','Fix a bug in the date selector.'],
  ['cloud','Welche Hosting-Varianten sind sinnvoll?','Plan the container image for the service.'],
  ['database','Die Rechte der Datenbank rollenbasiert prüfen.','Review query permissions before launch.'],
  ['mcp','OAuth-Scopes für den Anschluss bewerten.','Review tool schema compatibility.'],
  ['operations','Den Betrieb nach dem Ausfall wiederherstellen.','Triage a production incident from the logs.'],
  ['automation','Den Arbeitslauf zeitgesteuert planen.','Plan a recurring job with a stop rule.'],
  ['prompt','Meine Anweisung umformulieren und kürzen.','Rewrite instructions for an assistant.'],
  ['blueprint','Eine Architekturentscheidung mit Alternativen vorbereiten.','Compare options for the system design.'],
  ['scorer','Ein Bewertungsraster für Anbieter anlegen.','Draft a weighted rubric for the submissions.'],
  ['product','Den Funktionsumfang für den ersten Piloten schärfen.','Set feature priorities for the first pilot.'],
  ['design','Die Oberfläche für Einsteiger skizzieren.','Review the interaction design for onboarding.'],
  ['web','Die Startseite schneller und verständlicher machen.','Improve the landing page for visitors.'],
  ['data','Datenqualität vor der Auswertung prüfen.','Summarize the dataset and its limitations.'],
  ['knowledge','Eine Wissensbasis für das Team strukturieren.','Organize a knowledge base for engineers.'],
  ['learning','Das Lernziel in Übungen zerlegen.','Teach me the basics of data modeling.'],
  ['update','Einen Versionsabgleich der Pakete vorbereiten.','Verify updates before the next rollout.'],
  ['market','Den Zielmarkt für einen neuen Dienst untersuchen.','Estimate the market size for the offer.'],
  ['sales','Ein Verkaufsgespräch vorbereiten.','Qualify leads for the pilot.'],
  ['monetization','Ein Preismodell für die kostenpflichtige Stufe skizzieren.','Compare two paid plan options.'],
  ['marketing','Werbetext für die Kampagne entwerfen.','Outline campaign planning for a new offer.'],
  ['seo','Die Suchintention zu den wichtigsten Seiten prüfen.','Audit search indexing for a new page.'],
  ['media','Ein Storyboard für den Kurzfilm skizzieren.','Write a video script for a walkthrough.'],
  ['finance','Die Kostenrechnung der nächsten Stufe aufstellen.','Create a financial forecast with assumptions.'],
  ['document','Einen Bericht zur Abnahme gliedern.','Export a report for the review.'],
  ['workspace','Eine Datei in den richtigen Ordner einordnen.','Organize files in a shared folder.'],
];
test('DE/EN scenarios cover all skills with at least 90% primary accuracy', () => {
  assert.equal(new Set(bilingualCases.map(([id]) => id)).size, 30);
  const failures = [];
  for (const [id, ...examples] of bilingualCases) for (const example of examples) {
    const actual = routeMasterSkills(example).primary;
    if (actual !== id) failures.push({ id, actual, example });
  }
  assert.ok(failures.length <= 6, JSON.stringify(failures));
  if (failures.length) console.log('Additional scenario misses:', JSON.stringify(failures));
});

test('rejects ties and unknown inputs without discarding the fixed guardrails', () => {
  for (const input of ['cloud design', 'bitte prüfen', '', {}, 'x'.repeat(8193)]) {
    assert.deepEqual(routeMasterSkills(input), {
      primary: null, supporting: [], mandatory: ['security','governance','evidence'],
      execution: 'NOT_EXECUTED', authorityGranted: false,
    });
  }
  assert.equal(routeMasterSkills('CVE').primary, 'security');
  assert.equal(routeMasterSkills('ＣＶＥ').primary, 'security');
});

test('explicit skill overrides recommendation but never creates authority', () => {
  const valid = routeMasterSkills('Docker Render', { primarySkillId: 'learning' });
  assert.equal(valid.primary, 'learning');
  assert.equal(valid.execution, 'NOT_EXECUTED');
  assert.equal(valid.authorityGranted, false);
  assert.equal(routeMasterSkills('Docker', { primarySkillId: 'constructor' }).primary, null);
});

test('Workbench serialization and portable module make the same bounded recommendation', async () => {
  const { runInNewContext } = await import('node:vm');
  const browserRouter = runInNewContext('(' + routeMasterSkills.toString() + ')', { masterSkills });
  const input = 'Docker Render Supabase OAuth Budget';
  assert.equal(JSON.stringify(browserRouter(input)), JSON.stringify(routeMasterSkills(input)));
  assert.ok(browserRouter(input).supporting.length <= 2);
});

test('curated OpenAI names route identically in Workbench and Node, without execution', async () => {
  const { runInNewContext } = await import('node:vm');
  const browser = runInNewContext('(' + routeMasterSkills.toString() + ')', { masterSkills });
  const fixtures = {
    engineering: 'aspnet-core cli-creator gh-address-comments gh-fix-ci migrate-to-codex notion-spec-to-implementation winui-app yeet figma-implement-design',
    mcp: 'chatgpt-apps',
    cloud: 'cloudflare-deploy netlify-deploy render-deploy vercel-deploy',
    prompt: 'define-goal',
    design: 'figma-code-connect-components figma-create-design-system-rules figma-create-new-file figma-generate-design figma-generate-library figma-use figma hatch-pet',
    data: 'jupyter-notebook',
    workspace: 'linear notion-meeting-intelligence',
    knowledge: 'notion-knowledge-capture notion-research-documentation openai-docs',
    document: 'pdf',
    quality: 'playwright-interactive playwright screenshot',
    security: 'security-best-practices security-ownership-map security-threat-model',
    operations: 'sentry',
    media: 'speech transcribe',
  };
  const names = new Set();
  for (const [id, list] of Object.entries(fixtures)) {
    const domain = masterSkills.find(s => s.id === id).domain;
    for (const name of list.split(' ')) {
      names.add(name);
      for (const route of [routeMasterSkills, browser]) {
        assert.equal(route(name).primary, id, name);
        const result = route('$' + name + ' Docker OAuth PDF', { domains: [domain] });
        assert.equal(result.primary, id, name);
        assert.equal(result.authorityGranted, false);
        assert.equal(result.execution, 'NOT_EXECUTED');
        assert.equal(route('$' + name + ' Docker', { domains: [] }).primary, null);
      }
    }
  }
  assert.equal(names.size, 39);
});

test('explicit names respect restrictions, length and manual overrides', () => {
  for (const input of ['$constructor Docker', '$__proto__', '$gh-fix-ci-extra Docker',
    '$gh-fix-ci ' + 'x'.repeat(8192)]) assert.equal(routeMasterSkills(input).primary, null);
  assert.equal(routeMasterSkills('$gh-fix-ci PDF', { domains: ['WORKSPACE'] }).primary, null);
  assert.equal(routeMasterSkills('$gh-fix-ci', { primarySkillId: 'learning' }).primary, 'learning');
  assert.equal(routeMasterSkills('  $GH-FIX-CI\nDocker').primary, 'engineering');
});

test('common tasks route without a catalog identifier', () => {
  for (const [goal, id] of [
    ['Bitte die fehlgeschlagenen Checks prüfen und CI reparieren', 'engineering'],
    ['Erstelle ein Bedrohungsmodell', 'security'],
    ['Mobile Ansicht testen', 'quality'],
    ['Ein ChatGPT Plugin planen', 'mcp'],
    ['OpenAI Dokumentation lesen', 'knowledge'],
    ['Auf Render bereitstellen', 'cloud'],
    ['Fix failing checks', 'engineering'],
    ['Prepare a threat model', 'security'],
  ]) assert.equal(routeMasterSkills(goal).primary, id, goal);
});
