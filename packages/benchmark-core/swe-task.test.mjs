import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SWE_TASK_SCHEMA, gradeSweTask, summarizeSweTasks } from './swe-task.mjs';
import { selectSkillPlan } from '../../scripts/skill-routing.mjs';

const base = 'a'.repeat(40), head = 'b'.repeat(40), hash = 'c'.repeat(64);
// Synthetic observations exercise grading logic; these are not benchmark results.
const sample = () => ({
  id: 'fixture-001', baseSha: base, headSha: head, patchSha256: hash,
  failToPass: ['bug'], passToPass: ['maintenance'],
  baseline: {sha: base, runId: 'baseline-1', logSha256: hash, tests: [{id: 'bug', status: 'FAIL'}, {id: 'maintenance', status: 'PASS'}]},
  candidate: {sha: head, runId: 'candidate-1', logSha256: hash, tests: [{id: 'bug', status: 'PASS'}, {id: 'maintenance', status: 'PASS'}]},
  critique: {status: 'PASS', provenance: 'independent', sha: head, artifactSha256: hash},
  idempotency: {status: 'PASS', sha: head, runId: 'replay-1', logSha256: hash},
  costEur: 0, durationMs: 120,
});
const envelope = (...tasks) => ({schema: SWE_TASK_SCHEMA, tasks});

test('requires actual fail-to-pass and maintenance observations; never claims source verification', () => {
  const actual = gradeSweTask(sample());
  assert.equal(actual.outcome, 'REPORTED_RESOLVED');
  assert.equal(actual.resolvedWithCritique, true);
  assert.equal(actual.evidenceTrust, 'CALLER_SUPPLIED_NOT_INDEPENDENTLY_VERIFIED');
  for (const [phase, index, status] of [['baseline', 0, 'PASS'], ['baseline', 1, 'FAIL'], ['candidate', 0, 'FAIL'], ['candidate', 1, 'FAIL']]) {
    const task = sample(); task[phase].tests[index].status = status;
    assert.equal(gradeSweTask(task).outcome, 'REPORTED_UNRESOLVED');
  }
});

test('skipped, infrastructure-error, unknown and absent required tests cannot resolve', () => {
  for (const phase of ['baseline', 'candidate']) for (const status of ['SKIP', 'ERROR', 'NOT_PROVEN', null]) {
    const task = sample();
    if (status === null) task[phase].tests.pop(); else task[phase].tests[1].status = status;
    assert.equal(gradeSweTask(task).outcome, 'NOT_PROVEN');
  }
});

test('additional failing tests and undeclared regressions prevent resolution', () => {
  const task = sample(); task.candidate.tests.push({id: 'extra', status: 'FAIL'});
  assert.equal(gradeSweTask(task).outcome, 'REPORTED_UNRESOLVED');
  const missing = sample(); missing.baseline.tests.push({id: 'extra', status: 'PASS'});
  assert.equal(gradeSweTask(missing).outcome, 'REPORTED_UNRESOLVED');
});

test('rejects stale/recycled SHA and run binding and malformed contracts', () => {
  const changes = [
    t => {t.baseSha = head;}, t => {t.baseline.sha = head;},
    t => {t.candidate.sha = base;}, t => {t.candidate.runId = t.baseline.runId;},
    t => {t.candidate.tests.push(t.candidate.tests[0]);}, t => {t.failToPass = [];},
    t => {t.passToPass = [];}, t => {t.passToPass = ['bug'];},
    t => {t.candidate.tests[0].status = 'success';}, t => {t.patchSha256 = 'bogus';},
    t => {t.critique.sha = base;}, t => {t.idempotency.sha = base;},
    t => {t.idempotency.runId = t.candidate.runId;},
    t => {t.costEur = -1;}, t => {t.costEur = '0';}, t => {t.durationMs = NaN;},
    t => {delete t.costEur;}, t => {t.critique.provenance = 'certified';},
  ];
  for (const change of changes) { const task = sample(); change(task); assert.throws(() => gradeSweTask(task), TypeError); }
});

test('critique provenance and replay are separate from task resolution', () => {
  const task = sample(); task.critique.provenance = 'author'; task.idempotency.status = 'FAIL';
  const result = gradeSweTask(task);
  assert.equal(result.outcome, 'REPORTED_RESOLVED');
  assert.equal(result.resolvedWithCritique, false);
  assert.equal(result.idempotency, 'FAIL');
  task.critique = {status: 'NOT_PROVEN', provenance: 'none'};
  task.idempotency = {status: 'NOT_PROVEN'};
  assert.equal(gradeSweTask(task).resolvedWithCritique, false);
});

test('denominators include unresolved and unproven tasks; missing costs never become zero', () => {
  const second = sample(); second.id = 'fixture-002'; second.candidate.tests[0].status = 'FAIL';
  second.baseline.runId = 'baseline-2'; second.candidate.runId = 'candidate-2'; second.idempotency.runId = 'replay-2';
  second.costEur = 4;
  const third = sample(); third.id = 'fixture-003'; third.baseline.runId = 'baseline-3'; third.candidate.runId = 'candidate-3';
  third.candidate.tests.pop(); third.idempotency = {status: 'NOT_PROVEN'};
  const result = summarizeSweTasks(envelope(sample(), second, third));
  assert.deepEqual(result.resolved, {numerator: 1, denominator: 3, value: 1 / 3});
  assert.equal(result.notProven, 1);
  assert.equal(result.costPerResolvedTaskEur, 4);
  assert.equal(result.costPerSubmittedTaskEur, 4 / 3);
  assert.equal(result.idempotencyCoverage.value, 2 / 3);
  second.costEur = null;
  assert.equal(summarizeSweTasks(envelope(sample(), second)).totalCostEur, null);
  const empty = summarizeSweTasks(envelope());
  assert.equal(empty.resolved.value, null);
  assert.equal(empty.costPerSubmittedTaskEur, null);
});

test('duplicate task/run observations cannot inflate sample size; output is deterministic', () => {
  assert.throws(() => summarizeSweTasks(envelope(sample(), sample())), /envelope/);
  const second = sample(); second.id = 'fixture-002';
  assert.throws(() => summarizeSweTasks(envelope(sample(), second)), /duplicate run/);
  const input = envelope(sample()), before = structuredClone(input);
  assert.deepEqual(summarizeSweTasks(input), summarizeSweTasks(input));
  assert.deepEqual(input, before);
});

test('real CLI reads only the selected file and returns a sanitized failure on bad input', () => {
  const directory = mkdtempSync(join(tmpdir(), 'swe-task-'));
  try {
    const path = join(directory, 'observations.json');
    const cli = fileURLToPath(new URL('../../scripts/swe-task-metrics.mjs', import.meta.url));
    writeFileSync(path, JSON.stringify(envelope(sample())));
    const ok = spawnSync(process.execPath, [cli, path], {encoding: 'utf8'});
    assert.equal(ok.status, 0); assert.equal(JSON.parse(ok.stdout).resolved.value, 1);
    writeFileSync(path, '{"private":"RAW_SECRET_MARKER"');
    const invalid = spawnSync(process.execPath, [cli, path], {encoding: 'utf8'});
    assert.equal(invalid.status, 2); assert.equal(invalid.stdout, '');
    assert.equal(invalid.stderr, 'INVALID_SWE_TASK_OBSERVATIONS\n');
    assert.ok(!invalid.stderr.includes('RAW_SECRET_MARKER'));
  } finally { rmSync(directory, {recursive: true, force: true}); }
});

test('SWE-bench routes to existing evaluation skill in all domains without changing primary agent', () => {
  const registry = JSON.parse(readFileSync(new URL('../../.agents/skills/registry.json', import.meta.url)));
  for (const domain of Object.keys(registry.domains)) {
    const plan = selectSkillPlan('SWE-bench FAIL_TO_PASS Resolved with Critique', {domain});
    assert.ok(plan.skills.includes('agent-evaluation'));
    assert.equal(plan.agent, registry.domains[domain].chatAgent);
    assert.equal(plan.primaryDomain, domain);
    assert.equal(plan.scope, 'ADVISORY_SKILL_PLAN_NO_EXECUTION_OR_AUTHORIZATION');
  }
  assert.ok(!selectSkillPlan('xswebenchx failtopasser', {domain: 'TRUST'}).skills.includes('agent-evaluation'));
});

test('task queue retains one orchestrator, bounded states, safe source references and acyclic dependencies', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const queue = JSON.parse(readFileSync(join(root, 'contracts/benchmark/swe-task-queue.json')));
  assert.equal(queue.permissionExpansion, false);
  assert.equal(queue.orchestrator, 'scripts/growth-agent/auto_loop.py');
  const ids = queue.tasks.map(task => task.id);
  assert.equal(new Set(ids).size, ids.length);
  const visited = new Set(), active = new Set();
  function visit(task) {
    assert.ok(!active.has(task.id), 'cyclic dependency');
    if (visited.has(task.id)) return;
    active.add(task.id);
    for (const dep of task.dependencies) { assert.ok(ids.includes(dep)); visit(queue.tasks.find(t => t.id === dep)); }
    active.delete(task.id); visited.add(task.id);
  }
  for (const task of queue.tasks) {
    assert.ok(['PROPOSED', 'CODE_TESTED'].includes(task.status));
    if (task.status === 'PROPOSED') assert.equal(task.reproducedDefect, 'NOT_PROVEN');
    else {
      assert.equal(task.reproducedDefect, 'REPRODUCED');
      assert.ok(task.implementationScope && /^docs\/benchmarks\/[a-zA-Z0-9._-]+\.md$/.test(task.evidence));
    }
    assert.ok(task.successCriteria.length && task.estimatedEffort.hours > 0);
    for (const path of task.sourcePaths) {
      assert.match(path, /^[a-zA-Z0-9._/-]+$/);
      assert.ok(!path.startsWith('/') && !path.split('/').includes('..'));
    }
    visit(task);
  }
});

test('finite individual costs cannot overflow aggregate metrics', () => {
  const first = sample(), second = sample();
  first.costEur = Number.MAX_VALUE; second.costEur = Number.MAX_VALUE;
  second.id = 'fixture-002'; second.baseline.runId = 'baseline-2';
  second.candidate.runId = 'candidate-2'; second.idempotency.runId = 'replay-2';
  assert.throws(() => summarizeSweTasks(envelope(first, second)), /cost sum overflow/);
});

// Private host boundary regression suite, within existing domain-skills CI.
import './cai-act-private-host-adapter.test.mjs';
