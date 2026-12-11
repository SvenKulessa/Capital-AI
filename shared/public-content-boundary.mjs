// Narrow indicators of internal material, not a general personal-data classifier.
// Return rule IDs only. Legal names, upstream OSS notices and generic education
// remain permissible. A clean result is not editorial or production approval.
const rules = Object.freeze([
  ['PERSONAL_PROFILE_LINK', /github\.com\/SvenKulessa\/?(?=$|[\s"'<>?#])/i],
  ['PERSONAL_PROFILE_LINK', /threads\.net\/@svenkulessa\b/i],
  ['INTERNAL_NEWS_RECORD', /CAPITAL_AI_CONTROL_CENTER_NEWS@1/],
  ['INTERNAL_PILOT_BUDGET', /ownerReportedCreditUsd|Owner-reported \$20 X credit|Owner-Angabe zum Guthaben/],
  ['INTERNAL_PILOT_ENDPOINT', /\/api\/social-media\/x\/(?:article-test|milestone|url-context)(?=$|[\s"'<>?#/])/],
  ['INTERNAL_PILOT_COPY', /capital-ai-first-x-draft|studio-x-first-pilot/],
]);
export function publicContentFindings(text, { surface = 'document' } = {}) {
  if (typeof text !== 'string') throw Error('PUBLIC_CONTENT_TEXT_REQUIRED');
  // Protected-client endpoint names are not secrets. Check exposed document links,
  // while retaining the existing server-only symbol/credential gate for bundles.
  return [...new Set(rules.filter(([id,pattern]) =>
    !(surface === 'bundle' && id === 'INTERNAL_PILOT_ENDPOINT') && pattern.test(text)
  ).map(([id])=>id))];
}
