#!/usr/bin/env bash
# Read-only verification and stdout blueprint generation. Never deploy or publish.
set -euo pipefail
test "$#" = 3 || { echo 'usage: verify-rusti-v2-handoff.sh IMAGE_REF SOURCE_SHA EXISTING_RENDER_REGISTRY_CREDENTIAL_NAME' >&2; exit 2; }
image="$1"; sha="$2"; credential="$3"
[[ "$image" =~ ^ghcr\.io/svenkulessa/capital-ai-rusti-v2@sha256:[a-f0-9]{64}$ ]] || exit 2
[[ "$sha" =~ ^[a-f0-9]{40}$ ]] || exit 2
[[ "$credential" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$ ]] || exit 2
args=(--repo SvenKulessa/Capital-AI --signer-workflow SvenKulessa/Capital-AI/.github/workflows/build-security.yml --source-digest "$sha" --source-ref refs/heads/main --deny-self-hosted-runners)
gh attestation verify "oci://$image" "${args[@]}" >&2
gh attestation verify "oci://$image" "${args[@]}" --predicate-type https://cyclonedx.org/bom >&2
# The caller must separately approve the plan, registry access, cost and runtime restrictions.
cat <<EOF
# Verified subject digest; manual Blueprint integration autoSync=false required.
previews:
  generation: 'off'
services:
  - type: pserv
    name: capital-ai-rusti-v2
    runtime: image
    region: frankfurt
    plan: 0.5c-512mb
    numInstances: 1
    image:
      url: $image
      creds:
        fromRegistryCreds:
          name: "$credential"
    envVars:
      - key: PORT
        value: "8080"
      - key: RUSTI_HTTP_MODE
        value: offline
      - key: RUSTI_HTTP_TOKEN
        sync: false
EOF
