# Retired concepts — archive index

Status: historical evidence, non-authorizing. Source baseline: `3cd9bd8683aa289dcf9566059431b9d9484c9fda`. Root AGENTS.md remains authoritative. No runtime, provider, credentials, permissions, production data, deployment, CI requirements or infrastructure are changed by this archive.

## Relocated historical documents

The documents below are preserved byte-for-byte; their old operational instructions are historical, not current activation guidance.

- [RUSTI-INTELLIGENCE-WORKER-20261129.md](platform/RUSTI-INTELLIGENCE-WORKER-20261129.md) — original `docs/platform/RUSTI-INTELLIGENCE-WORKER-20261129.md`; Git blob `02e04ca795ac3c74f66159bd4589a340020a2261`.
- [RUSTI-CONTROLLED-REBUILD-20261203.md](platform/RUSTI-CONTROLLED-REBUILD-20261203.md) — original `docs/platform/RUSTI-CONTROLLED-REBUILD-20261203.md`; Git blob `dd23324460263ff4ef22a8f6b2985b30b16dfdaa`.
- [TINYFISH-OWNER-READBACK-20261113.md](growth/TINYFISH-OWNER-READBACK-20261113.md) — original `docs/growth/TINYFISH-OWNER-READBACK-20261113.md`; Git blob `edb78be38016955bc343e23b576a346e49abb8bb`.

## Retired PR source references

Closed without merge; original branches and exact heads preserved. These are source archives, not active implementation or evidence of live operation.

- [PR #1043](https://github.com/SvenKulessa/Capital-AI/pull/1043) — superseded by merged #1066; [exact source](https://github.com/SvenKulessa/Capital-AI/tree/a409571ab65e5ae4a65214a46abc8070d638fd90).
- [PR #1075](https://github.com/SvenKulessa/Capital-AI/pull/1075) — hybrid queue / Rusti / LangGraph; [exact source](https://github.com/SvenKulessa/Capital-AI/tree/365bcfb7231fbd17eaf0b75008e62a2e51511e41).
- [PR #1069](https://github.com/SvenKulessa/Capital-AI/pull/1069) — Rusti privileged disk bootstrap; [exact source](https://github.com/SvenKulessa/Capital-AI/tree/3ca7d0b62d6124cc0c480fc4f51408dc812bafbd).
- [PR #1171](https://github.com/SvenKulessa/Capital-AI/pull/1171) — signed LangGraph read-only operation; [exact source](https://github.com/SvenKulessa/Capital-AI/tree/7be624b0d2478b59f68f1140d4c02c70b7da0eb4).

## Retained in place — dependency review required

The following 51 filename-matched paths are a discovery list, not a proof of disuse. Existing build/import/test/security/license references, active contracts, rollback and future SWE/LangGraph or Rust evaluation may require these files. Do not execute or relocate them based on this index. No deletion or change to these paths in this slice.

- [`.github/workflows/langgraph-worker-candidate.yml`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/.github/workflows/langgraph-worker-candidate.yml) — `acaf35d243c5e0881d89fc8c117d161a49ed8827`
- [`.github/workflows/nats-rootless-fixture.yml`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/.github/workflows/nats-rootless-fixture.yml) — `bf9fc6d08137caa525ac07a1d9958e234397a2eb`
- [`.github/workflows/rusti-http-candidate.yml`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/.github/workflows/rusti-http-candidate.yml) — `526a13993c55c2e7e473e20705f9a823e78b3d5e`
- [`.github/workflows/valkey-isolated-acceptance.yml`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/.github/workflows/valkey-isolated-acceptance.yml) — `72684aabe43cd3fb14cac0aef29fcc74f90257ce`
- [`deploy/Dockerfile.langgraph-worker`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/Dockerfile.langgraph-worker) — `11ce9ae0a43ee00331898bfd069cc92d8039f04e`
- [`deploy/Dockerfile.langgraph-worker.dockerignore`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/Dockerfile.langgraph-worker.dockerignore) — `bef32e25ea517585ecb38d80e2142e0e34f4c203`
- [`deploy/Dockerfile.nats`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/Dockerfile.nats) — `2fa0ea6e6de4bfdebe4a2cd79c268ccfbe1ecab0`
- [`deploy/Dockerfile.rusti-http.candidate`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/Dockerfile.rusti-http.candidate) — `1d1be4b147971428482b537dc5785f8f6d0502e5`
- [`deploy/Dockerfile.rusti-v2`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/Dockerfile.rusti-v2) — `8af489a5bf6257f6516a37d3dc8b71741665cbe4`
- [`deploy/Dockerfile.rusti-v2.dockerignore`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/Dockerfile.rusti-v2.dockerignore) — `69845e59ded3c16c9be212eaf159a446adee73e0`
- [`deploy/VALKEY-PUBSUB-NATS-HANDOFF.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/VALKEY-PUBSUB-NATS-HANDOFF.md) — `7bda92965762dc5e7cadd814d88caf9df661d146`
- [`deploy/fetch-nats-release.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/fetch-nats-release.sh) — `fd1dbd14e5450197c04302f43f740844ffef960c`
- [`deploy/nats-entrypoint.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/nats-entrypoint.sh) — `d2cc359afac1e210998153da39026ed47aefd23a`
- [`deploy/nats-server.conf`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/nats-server.conf) — `d387382bd9ed68854b4c8c90d72a1e6a1d782761`
- [`deploy/render-nats.yaml`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/render-nats.yaml) — `b5a22afbb1b35dc174e8e253148e02d8831525b3`
- [`deploy/render-rusti-http.candidate.yaml`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/render-rusti-http.candidate.yaml) — `ff24b2b98fe61eb79e5645a59a3d0c867a6eaefc`
- [`deploy/rusti-http-entrypoint.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/deploy/rusti-http-entrypoint.sh) — `f068d3f53377f2ac78f403f3e668ace744afef79`
- [`docs/architecture/EXECUTION-FIRST-LANGGRAPH.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/architecture/EXECUTION-FIRST-LANGGRAPH.md) — `0527e41c1b7e0db685ab210628a151d9ba522a30`
- [`docs/growth/GOOGLE-MAINTENANCE-LANGGRAPH-20261010.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/growth/GOOGLE-MAINTENANCE-LANGGRAPH-20261010.md) — `5a4c14894c62e738106d346fd5b8c4b86bcb93bb`
- [`docs/licenses/nats-client-license-review.json`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/licenses/nats-client-license-review.json) — `2e04f0e3d53ef12dd87abdc729bbca0a4bee83aa`
- [`docs/platform/LANGGRAPH-ISOLATED-RAG-WORKER.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/platform/LANGGRAPH-ISOLATED-RAG-WORKER.md) — `0a116ced1c46f832840ae6a47e07536addb34ebf`
- [`docs/platform/LANGGRAPH-RUNTIME-OCI-RIGHTS-ADMISSION-20261119.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/platform/LANGGRAPH-RUNTIME-OCI-RIGHTS-ADMISSION-20261119.md) — `43490a0708dec42cb54cb102338424a713acc1f7`
- [`docs/platform/LANGGRAPH-WORKER-OCI-SBOM-ADMISSION-20261119.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/platform/LANGGRAPH-WORKER-OCI-SBOM-ADMISSION-20261119.md) — `8df77ad912f5f794f981883636fabdad84f8a853`
- [`docs/platform/LANGGRAPH-WORKER-READBACK-20261115.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/platform/LANGGRAPH-WORKER-READBACK-20261115.md) — `006fe100e96d3ab216d35ba9296a8ed1b912dad4`
- [`docs/platform/NATS-VALKEY-RUST-PRODUCTION-CORRELATION-20261006.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/platform/NATS-VALKEY-RUST-PRODUCTION-CORRELATION-20261006.md) — `c8ffc148f7aa7db217952a0600587a86a93a7c19`
- [`docs/platform/RUSTI-HTTP-READINESS-CANDIDATE-20261129.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/platform/RUSTI-HTTP-READINESS-CANDIDATE-20261129.md) — `9bd80dfe9d66c864aadf64c611c74a54cc8f1787`
- [`docs/security/NATS-GO-PATCH-20261009.json`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/security/NATS-GO-PATCH-20261009.json) — `7e5cc0cd2aea4b2307ab1fd43d570f9c94713ea3`
- [`docs/security/NATS-SOURCE-SCAN-FIX-20260930.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/security/NATS-SOURCE-SCAN-FIX-20260930.md) — `33a399c8803ae7c1167aab62bf88cffeeda9cc24`
- [`docs/security/evidence/ap-sec-image-20261001/ci-nats-image.public.json`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/security/evidence/ap-sec-image-20261001/ci-nats-image.public.json) — `47b4ff5cf98eed695b7772e9c341a4dea7af1c88`
- [`docs/security/evidence/npm12-architecture-audit-20260930/main-nats-image.json`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/security/evidence/npm12-architecture-audit-20260930/main-nats-image.json) — `7e53421687ccae37ada1aa11412e3f8db109bbf2`
- [`docs/security/evidence/npm12-architecture-audit-20260930/pr-nats-image.public.json`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/security/evidence/npm12-architecture-audit-20260930/pr-nats-image.public.json) — `89a5c25699b01fc27782b2f302c64a51a8bb9785`
- [`docs/security/evidence/rusti-v2-publication-review.json`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/docs/security/evidence/rusti-v2-publication-review.json) — `b904a90c3087aa9bcd482588e8b584255b53cf0c`
- [`infra/valkey/acceptance.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/infra/valkey/acceptance.sh) — `8c366e2bd317583683e5b6fb0c4643293cc636b3`
- [`prompts/013-devicecare-product.md`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/prompts/013-devicecare-product.md) — `89b764b6dd97c6447e70d82c529aa1d2d3be63f6`
- [`scripts/assert-rusti-v2-publication-rights.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/assert-rusti-v2-publication-rights.mjs) — `5ff3115236337e4e4d2a1a8827276d8c3980edfc`
- [`scripts/nats-rootless-contract.test.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/nats-rootless-contract.test.mjs) — `ebc30e4e5f15486969d13cfe8caaf7be40f98090`
- [`scripts/rusti-http-candidate-ci.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/rusti-http-candidate-ci.sh) — `35128329531ab94742d2845dbd843dcf36625d14`
- [`scripts/rusti-mount-readback.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/rusti-mount-readback.sh) — `c8f7e1e4bfa6416842788bdb3acb1b8f3c1ed5f9`
- [`scripts/rusti-snapshot-readback.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/rusti-snapshot-readback.mjs) — `8305751ea5152539c3a37727e208f7cf12c24575`
- [`scripts/rusti-snapshot-readback.test.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/rusti-snapshot-readback.test.mjs) — `ca80d4353485e390d0542f7777442deb14ed44fb`
- [`scripts/rusti-v2-candidate-ci.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/rusti-v2-candidate-ci.sh) — `a0cc0780a9e1287881299f18bc651f75f0ba38f3`
- [`scripts/test-rusti-mount-readback.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/test-rusti-mount-readback.sh) — `0d002cc83457263194338ca143044de49874c1f9`
- [`scripts/test-rusti-v2-handoff.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/test-rusti-v2-handoff.sh) — `43199d81775f47f3afb9452363d2d4745aac189e`
- [`scripts/test-rusti-v2-publication-rights.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/test-rusti-v2-publication-rights.mjs) — `dfcaba646c050d0e86efa9128c73c8b47448fedb`
- [`scripts/tinyfish-owner-readback.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/tinyfish-owner-readback.mjs) — `caeeecf44a8356b3291e7f2e0bc61026b43292a8`
- [`scripts/tinyfish-owner-readback.test.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/tinyfish-owner-readback.test.mjs) — `6e61946dd4ac4a812b68d98feada42ecea0d9848`
- [`scripts/verify-nats-runtime.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/verify-nats-runtime.sh) — `1c12427ebfad0ec0977662e664d5eea4fc8b7eb0`
- [`scripts/verify-rusti-v2-handoff.sh`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/scripts/verify-rusti-v2-handoff.sh) — `62e72894a1483640d6be5304607abfed67c4e0ee`
- [`server/nats-auth.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/server/nats-auth.mjs) — `5e13e17e7e79d25dafa51b1158c8c357d9f2a39e`
- [`server/tinyfish-owner-readback.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/server/tinyfish-owner-readback.mjs) — `67a7bc27bf36cab2a5862a3b91b813e16a9d3c09`
- [`server/tinyfish-owner-readback.test.mjs`](https://github.com/SvenKulessa/Capital-AI/blob/3cd9bd8683aa289dcf9566059431b9d9484c9fda/server/tinyfish-owner-readback.test.mjs) — `4537b2034031b4b6cb8284fb0df82b016dff569a`

## Retention and rollback

Preserve security evidence, license notices, immutable references, migrations, tests and active dependencies. Retire only after reference and ownership checks, a complete source delta and applicable native CI. Restore moved documents with a reviewed revert PR. Do not remove branches or history. Filename search is not a complete dependency graph. This is the first documentation-only slice, not repo-wide removal.
