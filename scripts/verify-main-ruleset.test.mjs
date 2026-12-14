import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyMainRuleset } from './verify-main-ruleset.mjs';

function validRuleset() {
  return JSON.parse(readFileSync(new URL('../deploy/main-production-ruleset.json', import.meta.url), 'utf8'));
}

test('accepts the exact fail-closed main protection contract', () => {
  const report = verifyMainRuleset(validRuleset());
  assert.equal(report.pass, true);
  assert.deepEqual(report.findings, []);
});

test('rejects bypass actors', () => {
  const ruleset = validRuleset();
  ruleset.bypass_actors = [{ actor_id: 1, actor_type: 'OrganizationAdmin', bypass_mode: 'always' }];
  assert.ok(verifyMainRuleset(ruleset).findings.includes('bypass_present'));
});

test('rejects non-strict or missing Docker Security Gate checks', () => {
  const ruleset = validRuleset();
  const status = ruleset.rules.find(rule => rule.type === 'required_status_checks');
  status.parameters.strict_required_status_checks_policy = false;
  status.parameters.required_status_checks = [];
  const findings = verifyMainRuleset(ruleset).findings;
  assert.ok(findings.includes('strict_checks_disabled'));
  assert.ok(findings.includes('docker_security_gate_not_required'));
});

test('rejects direct-push escape hatches', () => {
  const ruleset = validRuleset();
  ruleset.rules = ruleset.rules.filter(rule => !['pull_request', 'non_fast_forward'].includes(rule.type));
  const findings = verifyMainRuleset(ruleset).findings;
  assert.ok(findings.includes('pull_request_not_required'));
  assert.ok(findings.includes('non_fast_forward_not_blocked'));
});

test('rejects missing linear history and merge-only configuration', () => {
  const ruleset = validRuleset();
  ruleset.rules = ruleset.rules.filter(rule => rule.type !== 'required_linear_history');
  ruleset.rules.find(rule => rule.type === 'pull_request').parameters.allowed_merge_methods = ['merge'];
  const findings = verifyMainRuleset(ruleset).findings;
  assert.ok(findings.includes('linear_history_not_required'));
  assert.ok(findings.includes('linear_merge_method_missing'));
});


test('rejects a required check from an unbound or different app identity', () => {
  for (const integrationId of [undefined, 999]) {
    const ruleset = validRuleset();
    ruleset.rules.find(r => r.type === 'required_status_checks').parameters.required_status_checks[0].integration_id = integrationId;
    assert.ok(verifyMainRuleset(ruleset).findings.includes('required_check_identity_unbound'));
  }
});

test('rejects exclusions that can remove main from the protection scope', () => {
  const ruleset = validRuleset(); ruleset.conditions.ref_name.exclude = ['refs/heads/main'];
  assert.ok(verifyMainRuleset(ruleset).findings.includes('main_exclusions_present'));
});

test('contract fixes all three check origins and preserves stricter create protection', () => {
  const rules = validRuleset().rules;
  const status = rules.find(r => r.type === 'required_status_checks').parameters;
  assert.deepEqual(status.required_status_checks, [
    { context: 'Docker Security Gate', integration_id: 15368 },
    { context: 'Domain Governance', integration_id: 15368 },
    { context: 'CodeQL', integration_id: 57789 },
  ]);
  assert.equal(status.do_not_enforce_on_create, false);
  assert.equal(rules.find(r => r.type === 'pull_request').parameters.require_code_owner_review, true);
});

test('missing, duplicate or unrecognized required contexts are rejected', () => {
  for (const change of [
    c => c.pop(),
    c => c.push({ ...c[0] }),
    c => { c[2].context = 'Untrusted'; },
  ]) {
    const ruleset = validRuleset();
    change(ruleset.rules.find(r => r.type === 'required_status_checks').parameters.required_status_checks);
    assert.ok(verifyMainRuleset(ruleset).findings.includes('required_check_contexts_mismatch'));
  }
});

test('live create exception remains an explicit finding, not a silently weakened target', () => {
  const ruleset = validRuleset();
  ruleset.rules.find(r => r.type === 'required_status_checks').parameters.do_not_enforce_on_create = true;
  assert.deepEqual(verifyMainRuleset(ruleset).findings, ['checks_not_enforced_on_create']);
});

test('review, scanner and quality policy weakenings are rejected', () => {
  for (const [type, change, finding] of [
    ['pull_request', p => { p.require_code_owner_review = false; }, 'review_policy_incomplete'],
    ['pull_request', p => { p.require_extra_approval_for_unattributed_changes = false; }, 'review_policy_incomplete'],
    ['pull_request', p => { p.dismiss_stale_reviews_on_push = false; }, 'review_policy_incomplete'],
    ['pull_request', p => { p.required_review_thread_resolution = false; }, 'review_policy_incomplete'],
    ['code_scanning', p => { p.code_scanning_tools[0].security_alerts_threshold = 'high_or_higher'; }, 'code_scanning_policy_incomplete'],
    ['code_quality', p => { p.severity = 'errors'; }, 'code_quality_policy_incomplete'],
  ]) {
    const ruleset = validRuleset();
    change(ruleset.rules.find(r => r.type === type).parameters);
    assert.ok(verifyMainRuleset(ruleset).findings.includes(finding));
  }
});

test('missing bypass or exclusion evidence and duplicate rule types fail closed', () => {
  const ruleset = validRuleset();
  delete ruleset.bypass_actors;
  delete ruleset.conditions.ref_name.exclude;
  ruleset.rules.push({ type: 'deletion' });
  const findings = verifyMainRuleset(ruleset).findings;
  for (const name of ['bypass_present', 'main_exclusions_present', 'duplicate_rule_type']) assert.ok(findings.includes(name));
});
