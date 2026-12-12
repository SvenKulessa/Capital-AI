import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REQUIRED_CONTEXT = 'Docker Security Gate';
const REQUIRED_APPS = Object.freeze({
  'Docker Security Gate': 15368,
  'Domain Governance': 15368,
  CodeQL: 57789,
});
const SHA = /^[a-f0-9]{40}$/;
const list = value => Array.isArray(value) ? value : [];
const own = (object, key) => Object.hasOwn(object, key);

function targetsMain(ruleset) {
  const include = list(ruleset?.conditions?.ref_name?.include);
  return include.includes('refs/heads/main') || include.includes('~DEFAULT_BRANCH');
}

export function verifyMainRuleset(ruleset, { sourceSha = null, checkRuns = [] } = {}) {
  const rules = list(ruleset?.rules);
  const types = new Set(rules.map(rule => rule?.type));
  const status = rules.find(rule => rule?.type === 'required_status_checks');
  const requiredChecks = list(status?.parameters?.required_status_checks);
  const contexts = requiredChecks.map(item => item?.context);
  const findings = [];
  const validSource = typeof sourceSha === 'string' && SHA.test(sourceSha);
  const originEvidence = requiredChecks.map(check => {
    const context = check?.context;
    const expectedApp = own(REQUIRED_APPS, context) ? REQUIRED_APPS[context] : null;
    const explicitApp = expectedApp !== null && check?.integration_id === expectedApp;
    const appMismatch = check?.integration_id != null && !explicitApp;
    const observed = validSource ? list(checkRuns).filter(run =>
      run?.name === context && run?.head_sha === sourceSha) : [];
    const matchingCheck = expectedApp !== null && observed.length === 1 &&
      observed[0].app?.id === expectedApp && observed[0].status === 'completed' &&
      observed[0].conclusion === 'success';
    const conflictingCheck = observed.length > 0 && !matchingCheck;
    return { context, expectedApp, explicitApp, appMismatch, matchingCheck, conflictingCheck };
  });
  const completeContexts = contexts.length === Object.keys(REQUIRED_APPS).length &&
    new Set(contexts).size === contexts.length &&
    Object.keys(REQUIRED_APPS).every(context => contexts.includes(context));
  const policyAppBound = completeContexts && originEvidence.every(item => item.explicitApp);
  const checkRunAppVerified = completeContexts && originEvidence.every(item => item.matchingCheck);
  // A matching run is evidence of observed origin, not proof of provider enforcement.
  const originVerified = completeContexts && originEvidence.every(item =>
    !item.appMismatch && !item.conflictingCheck && (item.explicitApp || item.matchingCheck));

  if (ruleset?.name !== 'main-production-protection') findings.push('unexpected_name');
  if (ruleset?.target !== 'branch') findings.push('target_not_branch');
  if (ruleset?.enforcement !== 'active') findings.push('not_active');
  if (!targetsMain(ruleset)) findings.push('main_not_targeted');
  if (!Array.isArray(ruleset?.conditions?.ref_name?.exclude) ||
      ruleset.conditions.ref_name.exclude.length) findings.push('main_exclusions_present');
  if (!Array.isArray(ruleset?.bypass_actors) || ruleset.bypass_actors.length !== 0) findings.push('bypass_present');
  if (types.size !== rules.length) findings.push('duplicate_rule_type');
  if (!types.has('deletion')) findings.push('deletion_not_blocked');
  if (!types.has('non_fast_forward')) findings.push('non_fast_forward_not_blocked');
  if (!types.has('required_linear_history')) findings.push('linear_history_not_required');
  const pr = rules.find(rule => rule?.type === 'pull_request')?.parameters;
  const methods = list(pr?.allowed_merge_methods);
  if (methods.length !== 1 || methods[0] !== 'squash') findings.push('linear_merge_method_missing');
  if (!types.has('pull_request')) findings.push('pull_request_not_required');
  if (!pr || !Number.isSafeInteger(pr.required_approving_review_count) ||
      pr.required_approving_review_count < 0 ||
      !['dismiss_stale_reviews_on_push', 'require_code_owner_review',
        'required_review_thread_resolution', 'require_extra_approval_for_unattributed_changes']
        .every(key => pr[key] === true)) findings.push('review_policy_incomplete');
  if (!status) findings.push('required_status_checks_missing');
  if (status && status.parameters?.strict_required_status_checks_policy !== true) findings.push('strict_checks_disabled');
  // Preserve the existing stricter recovery target. Provider drift is not auto-accepted.
  if (status && status.parameters?.do_not_enforce_on_create !== false) findings.push('checks_not_enforced_on_create');
  if (!contexts.includes(REQUIRED_CONTEXT)) findings.push('docker_security_gate_not_required');
  if (!completeContexts) findings.push('required_check_contexts_mismatch');
  if (!originVerified) findings.push('required_check_identity_unbound');
  const scan = rules.find(rule => rule?.type === 'code_scanning')?.parameters;
  if (!list(scan?.code_scanning_tools).some(tool => tool?.tool === 'CodeQL' &&
      ['medium_or_higher', 'all'].includes(tool.security_alerts_threshold) &&
      tool.alerts_threshold === 'errors_and_warnings')) findings.push('code_scanning_policy_incomplete');
  if (rules.find(rule => rule?.type === 'code_quality')?.parameters?.severity !== 'warnings')
    findings.push('code_quality_policy_incomplete');

  return {
    schemaVersion: 1,
    pass: findings.length === 0,
    requiredContext: REQUIRED_CONTEXT,
    findings,
    observed: {
      id: ruleset?.id ?? null,
      name: ruleset?.name ?? null,
      enforcement: ruleset?.enforcement ?? null,
      bypassActors: ruleset?.bypass_actors ?? null,
      requiredContexts: contexts,
      policyAppBound,
      checkRunAppVerified,
      originEvidence,
      ruleTypes: [...types].sort(),
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = process.argv[2];
  if (!file) throw new Error('Ruleset JSON path required');
  const report = verifyMainRuleset(JSON.parse(readFileSync(file, 'utf8')));
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exitCode = 1;
}
