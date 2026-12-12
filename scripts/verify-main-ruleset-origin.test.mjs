import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyMainRuleset } from './verify-main-ruleset.mjs';

const sha = 'a'.repeat(40);
const ruleset = JSON.parse(readFileSync(new URL('../deploy/main-production-ruleset.json', import.meta.url), 'utf8'));
const statusRule = ruleset.rules.find(r => r.type === 'required_status_checks');
const required = statusRule.parameters.required_status_checks;
const checkRuns = required.map(({ context, integration_id }) => ({
  name: context, head_sha: sha, status: 'completed', conclusion: 'success', app: { id: integration_id },
}));
for (const check of required) delete check.integration_id;

test('optional integration_id may be correlated with exact successful GitHub App check runs', () => {
  const report = verifyMainRuleset(ruleset, { sourceSha: sha, checkRuns });
  assert.equal(report.pass, true);
  assert.equal(report.observed.policyAppBound, false);
  assert.equal(report.observed.checkRunAppVerified, true);
});

test('missing check-run provenance does not silently approve an unbound policy', () => {
  assert.equal(verifyMainRuleset(ruleset).pass, false);
  assert.equal(verifyMainRuleset(ruleset, { sourceSha: sha, checkRuns: checkRuns.slice(0, 1) }).pass, false);
});

test('foreign app, wrong SHA and failed check run are rejected', () => {
  for (const change of [
    run => { run.app.id = 999; },
    run => { run.head_sha = 'f'.repeat(40); },
    run => { run.conclusion = 'failure'; },
  ]) {
    const modified = structuredClone(checkRuns); change(modified[0]);
    assert.equal(verifyMainRuleset(ruleset, { sourceSha: sha, checkRuns: modified }).pass, false);
  }
});

test('explicit foreign integration id remains forbidden even if a good check run exists', () => {
  const configured = structuredClone(ruleset);
  configured.rules.find(r => r.type === 'required_status_checks').parameters.required_status_checks[0].integration_id = 999;
  assert.equal(verifyMainRuleset(configured, { sourceSha: sha, checkRuns }).pass, false);
});

test('CodeQL accepts its own App, not the Actions App', () => {
  const modified = structuredClone(checkRuns);
  modified[2].app.id = 15368;
  assert.equal(verifyMainRuleset(ruleset, { sourceSha: sha, checkRuns: modified }).pass, false);
});

test('duplicate current-SHA context and incomplete check are rejected', () => {
  assert.equal(verifyMainRuleset(ruleset, { sourceSha: sha, checkRuns: [...checkRuns, checkRuns[2]] }).pass, false);
  const modified = structuredClone(checkRuns);
  modified[2].status = 'in_progress';
  assert.equal(verifyMainRuleset(ruleset, { sourceSha: sha, checkRuns: modified }).pass, false);
});

test('invalid SHA cannot supply observed origin', () => {
  const runs = checkRuns.map(r => ({ ...r, head_sha: 'main' }));
  assert.equal(verifyMainRuleset(ruleset, { sourceSha: 'main', checkRuns: runs }).pass, false);
});

test('explicit policy binding and observed origin are separate; contradictory evidence denies', () => {
  const configured = JSON.parse(readFileSync(new URL('../deploy/main-production-ruleset.json', import.meta.url), 'utf8'));
  const report = verifyMainRuleset(configured);
  assert.equal(report.pass, true);
  assert.equal(report.observed.policyAppBound, true);
  assert.equal(report.observed.checkRunAppVerified, false);
  const modified = structuredClone(checkRuns);
  modified[2].app.id = 15368;
  assert.equal(verifyMainRuleset(configured, { sourceSha: sha, checkRuns: modified }).pass, false);
});

test('observed provider-shaped live rules distinguish origin from enforcement and remaining drift', () => {
  const live = structuredClone(ruleset);
  live.rules.find(r => r.type === 'required_status_checks').parameters.do_not_enforce_on_create = true;
  const report = verifyMainRuleset(live, { sourceSha: sha, checkRuns });
  assert.equal(report.pass, false);
  assert.equal(report.observed.policyAppBound, false);
  assert.equal(report.observed.checkRunAppVerified, true);
  assert.deepEqual(report.findings, ['checks_not_enforced_on_create']);
});
