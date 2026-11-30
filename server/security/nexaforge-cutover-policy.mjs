// Prepared, deliberately unwired policy. No provider calls or permission changes.
// Inputs must originate from trusted server-side identity and GitHub readback,
// never from request bodies, game roles, prompts or caller-supplied claims.
export function evaluatePreparedCutover({cutover, principal} = {}) {
  if (cutover?.pr !== 1043 || cutover?.merged !== true ||
      cutover?.repository !== 'SvenKulessa/Capital-AI' ||
      !/^[a-f0-9]{40}$/.test(cutover?.mergeSha ?? '') ||
      cutover?.verifiedOnMain !== true) {
    return { state: 'PREPARED', decision: 'NO_AUTHORITY_CHANGE' };
  }
  if (principal?.origin !== 'OWNER_RUNTIME' ||
      principal?.gameLinked !== false ||
      principal?.independentlyAuthorized !== true) {
    return { state: 'CUTOVER', decision: 'DENY' };
  }
  // Never grant access: existing provider IAM must still authorize.
  return { state: 'CUTOVER', decision: 'REQUIRE_EXISTING_IAM' };
}
