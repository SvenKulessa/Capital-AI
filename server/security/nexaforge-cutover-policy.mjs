// Prepared, deliberately unwired policy. No provider calls or permission changes.
// Inputs must originate from trusted server-side identity and GitHub readback,
// never from request bodies, game roles, prompts or caller-supplied claims.
// G1: PR 1066 supersedes the unmerged, nonconforming PR 1043.
// verifiedMergeSha must be the exact commit verified by the trusted main-ancestry adapter.
// This pure evaluator does not authenticate receipts or perform the ancestry check itself.
export function evaluatePreparedCutover({cutover, principal} = {}) {
  if (cutover?.pr !== 1066 || cutover?.merged !== true ||
      cutover?.repository !== 'SvenKulessa/Capital-AI' ||
      cutover?.baseRef !== 'main' ||
      typeof cutover?.mergeSha !== 'string' ||
      !/^[a-f0-9]{40}$/.test(cutover.mergeSha) ||
      /^0{40}$/.test(cutover.mergeSha) ||
      cutover?.verifiedOnMain !== true ||
      cutover?.verifiedMergeSha !== cutover.mergeSha) {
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
