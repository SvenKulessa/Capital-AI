// Read-only consumer of the canonical TRUST HTTP identity projection.
import { projectHealth } from './trust-runtime-readback.mjs';

export function projectLearningHealth(httpStatus, health) {
  const identity = projectHealth(httpStatus, health);
  const runtimeSha = identity.runtimeIdentity.sourceSha;
  const runtimeEvidence = health.runtimeIdentity.evidence === 'RENDER_DEPLOYMENT_ENVIRONMENT'
    ? 'RENDER_DEPLOYMENT_ENVIRONMENT' : 'NOT_PROVEN';
  const renderBuild = identity.renderGitBuildIdentity ?? null;
  const githubBuild = identity.buildIdentity;
  return {
    // Keep the historical report fields for existing log consumers.
    httpStatus: identity.httpStatus,
    sourceSha: runtimeSha,
    identityEvidence: runtimeEvidence,
    buildBound: githubBuild.bound,
    runtimeIdentity: { sourceSha: runtimeSha, evidence: runtimeEvidence },
    renderGitBuildIdentity: renderBuild,
    buildIdentity: githubBuild,
    evidenceType: identity.evidenceType,
    // These are qualifications of public HTTP claims, not admission gates.
    buildQualification: {
      runtime: runtimeSha && runtimeEvidence === 'RENDER_DEPLOYMENT_ENVIRONMENT'
        ? 'HTTP_RUNTIME_SHA_CLAIM_ONLY' : 'NOT_PROVEN_RUNTIME_EVIDENCE',
      renderGitBuild: renderBuild?.matchesRuntime === true
        ? 'RENDER_GIT_SHA_CLAIM_MATCH_ONLY'
        : renderBuild?.matchesRuntime === false
          ? 'NOT_PROVEN_RENDER_SHA_DRIFT' : 'NOT_PROVEN_RENDER_GIT_SHA',
      githubBuild: !githubBuild.bound ? 'NOT_PROVEN_UNBOUND'
        : !runtimeSha ? 'NOT_PROVEN_RUNTIME_SHA_MISSING'
          : githubBuild.sourceSha !== runtimeSha ? 'NOT_PROVEN_BAKED_RUNTIME_SHA_DRIFT'
            : 'HTTP_BOUND_BUILDER_CLAIM_NOT_ATTESTED',
    },
    ociAttestation: 'NOT_PROVEN',
  };
}
