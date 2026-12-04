// Offline grading of caller-supplied observations. Never executes tests or grants rights.
import { createHash } from 'node:crypto';

export const SWE_TASK_SCHEMA = 'CAPITAL_AI_SWE_TASK_OBSERVATIONS@1';
const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,159}$/.test(value);
const statuses = new Set(['PASS', 'FAIL', 'SKIP', 'ERROR', 'NOT_PROVEN']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const unique = values => new Set(values).size === values.length;
const ratio = (numerator, denominator) => ({ numerator, denominator, value: denominator ? numerator / denominator : null });

function validateRun(run) {
  if (!object(run) || !id(run.runId) || !sha(run.sha) || !digest(run.logSha256) ||
      !Array.isArray(run.tests) || !unique(run.tests.map(test => test?.id)) ||
      run.tests.some(test => !object(test) || !id(test.id) || !statuses.has(test.status))) {
    throw new TypeError('invalid test observation');
  }
}

export function gradeSweTask(task) {
  if (!object(task) || !id(task.id) || !sha(task.baseSha) || !sha(task.headSha) ||
      task.baseSha === task.headSha || !digest(task.patchSha256) ||
      !Array.isArray(task.failToPass) || !task.failToPass.length ||
      !Array.isArray(task.passToPass) || !task.passToPass.length ||
      !unique([...task.failToPass, ...task.passToPass]) ||
      [...task.failToPass, ...task.passToPass].some(test => !id(test))) {
    throw new TypeError('invalid SWE task contract');
  }
  validateRun(task.baseline);
  validateRun(task.candidate);
  if (task.baseline.sha !== task.baseSha || task.candidate.sha !== task.headSha ||
      task.baseline.runId === task.candidate.runId) throw new TypeError('stale or reused run binding');
  for (const key of ['costEur', 'durationMs']) {
    if (task[key] !== null && (typeof task[key] !== 'number' || !Number.isFinite(task[key]) || task[key] < 0)) {
      throw new TypeError('cost and duration must be non-negative numbers or null');
    }
  }
  if (!object(task.critique) || !['PASS', 'FAIL', 'NOT_PROVEN'].includes(task.critique.status) ||
      !['author', 'independent', 'none'].includes(task.critique.provenance) ||
      (task.critique.status !== 'NOT_PROVEN' &&
       (!digest(task.critique.artifactSha256) || task.critique.sha !== task.headSha))) {
    throw new TypeError('invalid critique observation');
  }
  if (!object(task.idempotency) || !['PASS', 'FAIL', 'NOT_PROVEN'].includes(task.idempotency.status) ||
      (task.idempotency.status !== 'NOT_PROVEN' &&
       (!id(task.idempotency.runId) || !sha(task.idempotency.sha) || task.idempotency.sha !== task.headSha ||
        !digest(task.idempotency.logSha256) ||
        [task.baseline.runId, task.candidate.runId].includes(task.idempotency.runId)))) {
    throw new TypeError('invalid idempotency observation');
  }
  const before = new Map(task.baseline.tests.map(test => [test.id, test.status]));
  const after = new Map(task.candidate.tests.map(test => [test.id, test.status]));
  const expectations = [...task.failToPass.map(test => [test, 'FAIL']), ...task.passToPass.map(test => [test, 'PASS'])];
  const missing = expectations.some(([test]) => [before.get(test), after.get(test)]
    .some(status => !status || ['SKIP', 'ERROR', 'NOT_PROVEN'].includes(status)));
  const baselineMismatch = expectations.some(([test, status]) => before.get(test) !== status);
  // Regressions outside the declared maintenance set count too.
  const extraRegression = task.baseline.tests.some(test => test.status === 'PASS' && after.get(test.id) !== 'PASS');
  const candidateFailure = task.candidate.tests.some(test => test.status !== 'PASS');
  const resolved = !missing && !baselineMismatch && !extraRegression && !candidateFailure &&
    expectations.every(([test]) => after.get(test) === 'PASS');
  return {
    id: task.id,
    outcome: resolved ? 'REPORTED_RESOLVED' : missing ? 'NOT_PROVEN' : 'REPORTED_UNRESOLVED',
    resolvedWithCritique: resolved && task.critique.status === 'PASS' && task.critique.provenance === 'independent',
    idempotency: task.idempotency.status,
    costEur: task.costEur,
    durationMs: task.durationMs,
    tests: ratio(task.candidate.tests.filter(test => test.status === 'PASS').length, task.candidate.tests.length),
    baseSha: task.baseSha, headSha: task.headSha,
    evidenceTrust: 'CALLER_SUPPLIED_NOT_INDEPENDENTLY_VERIFIED',
  };
}

export function summarizeSweTasks(input) {
  if (!object(input) || input.schema !== SWE_TASK_SCHEMA || !Array.isArray(input.tasks) ||
      !unique(input.tasks.map(task => task?.id))) throw new TypeError('invalid observations envelope');
  const tasks = input.tasks.map(gradeSweTask);
  // One baseline/candidate/replay run cannot be recycled across tasks.
  const runs = input.tasks.flatMap(task => [task.baseline.runId, task.candidate.runId,
    ...(task.idempotency.status === 'NOT_PROVEN' ? [] : [task.idempotency.runId])]);
  if (!unique(runs)) throw new TypeError('duplicate run across tasks');
  const resolved = tasks.filter(task => task.outcome === 'REPORTED_RESOLVED').length;
  const costsKnown = tasks.length > 0 && tasks.every(task => task.costEur !== null);
  const totalCostEur = costsKnown ? tasks.reduce((sum, task) => sum + task.costEur, 0) : null;
  if (totalCostEur !== null && !Number.isFinite(totalCostEur)) throw new TypeError('cost sum overflow');
  const measuredReplays = tasks.filter(task => task.idempotency !== 'NOT_PROVEN');
  return {
    schema: 'CAPITAL_AI_SWE_TASK_METRICS@1',
    scope: 'INTERNAL_REPO_TASKS_NOT_OFFICIAL_SWE_BENCH',
    inputSha256: createHash('sha256').update(JSON.stringify(input)).digest('hex'),
    evidenceTrust: 'CALLER_SUPPLIED_NOT_INDEPENDENTLY_VERIFIED',
    permissionExpansion: false,
    resolved: ratio(resolved, tasks.length),
    resolvedWithCritique: ratio(tasks.filter(task => task.resolvedWithCritique).length, tasks.length),
    notProven: tasks.filter(task => task.outcome === 'NOT_PROVEN').length,
    idempotency: ratio(measuredReplays.filter(task => task.idempotency === 'PASS').length, measuredReplays.length),
    idempotencyCoverage: ratio(measuredReplays.length, tasks.length),
    totalCostEur,
    costPerSubmittedTaskEur: costsKnown ? totalCostEur / tasks.length : null,
    costPerResolvedTaskEur: costsKnown && resolved ? totalCostEur / resolved : null,
    tasks,
  };
}
