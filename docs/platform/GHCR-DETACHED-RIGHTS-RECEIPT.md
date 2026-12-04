# Detached rights receipt for the existing GHCR release workflow

The old release job read `license-rights-review.json` from the exact Main SHA
that the file had to attest. Committing a new receipt changes that SHA. The
tracked rights review stays historical and is not edited to approve a release.

The existing manually dispatched release workflow accepts a separate, signed
annotated tag `capital-ai-ghcr-rights-<40-character Main SHA>`. The tag targets
that exact commit and its signed message is one JSON object. The workflow
requires GitHub's valid signature verdict from the exact repository owner
account (numeric ID 84307769), and excludes GitHub-generated signatures. The
reader uses the REST annotated-tag verification verdict because the GraphQL
Tag object exposes no signature field. It additionally verifies the exact signed
payload locally against the owner's registered GPG or SSH signing keys in an
isolated temporary directory. Missing keys or unsupported signatures fail closed.
It
runs the existing authorization checks for the exact source SHA, pinned base,
review status, remaining gates and legal reference. For publishing, the read-only validation job checks and pins the tag object ID
before building. The publish job rechecks that exact object before artifact
download and GHCR login, immediately before the push, and again in the existing
production handoff. The candidate receipt records only its object ID. A missing,
moved or invalid tag fails closed. Normal CI and BuildIdentity are unchanged.

Manual candidate modes require the full expected SHA of current Main.
`prepare_candidate` is read-only with respect to the registry: no rights lookup,
image archive upload, registry credential use or handoff. Its receipt includes
source SHA, Docker archive SHA-256 and linux/amd64 image config digest, but no
registry digest. `publish_candidate` remains off by default and creates no
deployable release. It verifies the byte hash of the same-run scanned Docker
archive before loading it, then verifies the existing manifest and attestations
by digest after the push.

Signed fields:

| Field | Required content |
| --- | --- |
| `schema` | `CAPITAL_AI_GHCR_DETACHED_RIGHTS@1` |
| `repository`, `scope` | `SvenKulessa/Capital-AI`, `GHCR_IMAGE_REDISTRIBUTION` |
| `applicationSourceSha`, `baseImage` | Exact reviewed commit and Dockerfile pin |
| `status`, `deployEligible`, `remainingGates` | Existing rights contract; approval only after the actual rights review, with no remaining gates |
| `legalApproval` | An object containing only `reference`: a public-safe, opaque reference to the real approval |

The Git repository and tags are public. Do not put contracts, customer data,
private URLs, approval details or secrets in a tag. Do not create the tag or
dispatch a release while #913 is on HOLD or sources, license obligations,
provider rights or brand rights are unresolved. A signed technical record
never establishes those rights by itself. Tag creation, registry publication
and Render migration are separate steps. No signature, live release or
provider verification is asserted by local tests.

Rollback is a normal revert of this isolated workflow change; it does not
change any live Render setting, disk, registry image or rights decision.
