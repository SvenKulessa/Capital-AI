FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS crypto-base
LABEL org.opencontainers.image.source=https://github.com/SvenKulessa/Capital-AI
# Use patched OpenSSL, zlib and libxml2 packages from stable Alpine 3.24.
# One crypto-base layer supplies build, production-deps and runtime; no edge repositories.
# Fail closed when stable Alpine patches for CVE-2026-124709 / CVE-2026-107493 or CVE-2026-11979 are unavailable.
# Fail closed on older BusyBox package-family builds (CVE-2026-124747 and CVE-2026-38755).
RUN apk add --no-cache 'libcrypto3>=3.5.9-r2' 'libssl3>=3.5.9-r2' 'zlib>=1.4-r0' 'libxml2>=2.13.9-r5' \
    'busybox>=1.38.0-r13' 'busybox-binsh>=1.38.0-r13' 'ssl_client>=1.38.0-r13' \
    && apk info -v zlib libcrypto3 libssl3 libxml2 busybox busybox-binsh ssl_client

FROM crypto-base AS build-source
WORKDIR /app
RUN npm install --global npm@12.2.0 --ignore-scripts --no-audit --no-fund \
    && rm -rf /usr/local/lib/node_modules/corepack /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn* /usr/local/bin/pnpm* /root/.npm
COPY deploy/npm-security-patches/package.json deploy/npm-security-patches/package-lock.json /opt/npm-security-patches/
COPY deploy/social-media/ffmpeg-build-profile.json ./deploy/social-media/ffmpeg-build-profile.json
COPY scripts/harden-npm-toolchain.mjs /opt/harden-npm-toolchain.mjs
RUN npm ci --prefix /opt/npm-security-patches --ignore-scripts --no-audit --no-fund \
    && node /opt/harden-npm-toolchain.mjs /usr/local/lib/node_modules/npm /opt/npm-security-patches/node_modules \
    && rm -rf /opt/npm-security-patches /opt/harden-npm-toolchain.mjs /root/.npm
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund \
    && rm -rf /root/.npm /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
# GA4 provider plane: build the pinned official MCP into an isolated venv.
# Transitive pins keep known remediated versions inside the scanned image.
RUN apk add --no-cache 'python3>=3.14.11-r0' 'py3-pip>=26.1.2-r0' \
    && python3 -m venv /opt/ga4-mcp \
    && /opt/ga4-mcp/bin/pip install --no-cache-dir analytics-mcp==0.7.0 google-adk==2.14.0 opentelemetry-api==1.45.2 opentelemetry-sdk==1.45.2 msgpack==1.2.3 urllib3==2.8.0 \
    && /opt/ga4-mcp/bin/pip check \
    && /opt/ga4-mcp/bin/python -c "from importlib.metadata import version; assert version('google-adk') == '2.14.0'; assert version('opentelemetry-api') == version('opentelemetry-sdk') == '1.45.2'" \
    && test -x /opt/ga4-mcp/bin/analytics-mcp \
    && /opt/ga4-mcp/bin/python -c "import pathlib,shutil,site; patterns=('pip','pip-*.dist-info','setuptools','setuptools-*.dist-info','_distutils_hack','pkg_resources','wheel','wheel-*.dist-info'); [shutil.rmtree(target, ignore_errors=True) for root in map(pathlib.Path, site.getsitepackages()) for pattern in patterns for target in root.glob(pattern)]" \
    && rm -rf /root/.cache \
    && rm -f /opt/ga4-mcp/bin/pip /opt/ga4-mcp/bin/pip3 /opt/ga4-mcp/bin/pip3.* \
    && apk del py3-pip \
    && /opt/ga4-mcp/bin/python -c "import analytics_mcp,msgpack,urllib3; import google.analytics.admin_v1beta; import google.analytics.data_v1beta; assert msgpack.version == (1, 2, 3); assert urllib3.__version__ == '2.8.0'" \
    && test -x /opt/ga4-mcp/bin/analytics-mcp

# All subsequent validation is offline. Node's script runner needs no npm/cache transport.
# Remove the installer itself, including vulnerable bundled http-cache-semantics, before validation.
COPY index.html vite.config.ts tsconfig.json OPEN_SOURCE_LICENSES.md ./
COPY AGENTS.md ./AGENTS.md
# The offline branding/3D regression tests inspect these two non-secret build contracts.
# Include them in build only; the final runtime image receives neither file.
COPY Dockerfile .dockerignore ./
# Offline isolation tests verify the actual dedicated production manifests, without installing them in build.
COPY deploy/runtime/package.json deploy/runtime/package-lock.json ./deploy/runtime/
COPY .agents/skills ./.agents/skills
# Scoped build-only machine-readable prompts for the existing offline test suite.
COPY .agents/app.prompt.json ./.agents/app.prompt.json
COPY .agents/global-chat-governance.json .agents/sunny.prompt.json ./.agents/
# Build-only offline Drive routing contract (the runtime image does not receive these files).
COPY .agents/contracts/acode-shared-delivery.json .agents/contracts/drive-artifact-routing.json ./.agents/contracts/
COPY CAPITAL-AI-PRODUCT/domain.prompt.json CAPITAL-AI-PRODUCT/PROJECT.md ./CAPITAL-AI-PRODUCT/
COPY CAPITAL-AI-MARKET/domain.prompt.json CAPITAL-AI-MARKET/PROJECT.md ./CAPITAL-AI-MARKET/
COPY CAPITAL-AI-PLATFORM/domain.prompt.json CAPITAL-AI-PLATFORM/PROJECT.md ./CAPITAL-AI-PLATFORM/
COPY CAPITAL-AI-TRUST/domain.prompt.json CAPITAL-AI-TRUST/PROJECT.md ./CAPITAL-AI-TRUST/
COPY CAPITAL-AI-GROWTH/domain.prompt.json CAPITAL-AI-GROWTH/PROJECT.md ./CAPITAL-AI-GROWTH/
COPY .github/agents ./.github/agents
COPY .github/copilot-instructions.md ./.github/copilot-instructions.md
COPY src ./src
COPY ["Chat Buddy/src", "./Chat Buddy/src"]
COPY ["Chat Buddy/README.md", "./Chat Buddy/README.md"]
COPY CAPITAL-AI-PRODUCT/badge.svg ./CAPITAL-AI-PRODUCT/badge.svg
COPY CAPITAL-AI-TRUST/badge.svg ./CAPITAL-AI-TRUST/badge.svg
COPY CAPITAL-AI-MARKET/badge.svg ./CAPITAL-AI-MARKET/badge.svg
COPY CAPITAL-AI-GROWTH/badge.svg ./CAPITAL-AI-GROWTH/badge.svg
# DRAFT_ONLY Growth Intelligence source snapshot; required for offline contract tests.
COPY CAPITAL-AI-GROWTH/growth-intelligence/content-plan-v1.json ./CAPITAL-AI-GROWTH/growth-intelligence/content-plan-v1.json
COPY CAPITAL-AI-PLATFORM/badge.svg ./CAPITAL-AI-PLATFORM/badge.svg
COPY contracts ./contracts
COPY packages/benchmark-core ./packages/benchmark-core
COPY scripts/pr-queue.mjs scripts/pr-shadow-admission.mjs ./scripts/
# Build-only offline Workstream E tests; no receipt data or runtime transport.
COPY scripts/analytics/workstream-e/prompt.contract.json scripts/analytics/workstream-e/handoff.mjs scripts/analytics/workstream-e/handoff.test.mjs scripts/analytics/workstream-e/receipt-normalization.mjs scripts/analytics/workstream-e/chat-receipt-mapping.mjs scripts/analytics/workstream-e/chat-receipt-mapping.test.mjs ./scripts/analytics/workstream-e/
COPY packages/eif-product ./packages/eif-product
COPY scripts/analytics/workstream-e/golden-vectors.json scripts/analytics/workstream-e/golden-vectors.test.mjs ./scripts/analytics/workstream-e/
COPY apps/cads-github-app/marketplace-plans.production.json apps/cads-github-app/github-app-registration.production.example.json ./apps/cads-github-app/
COPY documentary/evidence ./documentary/evidence
COPY generated/documentary ./generated/documentary
COPY public/branding/capital-ai-logo.jpg ./public/branding/capital-ai-logo.jpg
COPY public/branding/products/terminalcopy.webp ./public/branding/products/terminalcopy.webp
COPY public/branding/asset-pack ./public/branding/asset-pack
COPY public/branding/badges ./public/branding/badges
COPY public/branding/social ./public/branding/social
COPY public/branding/universe ./public/branding/universe
# MediaKit v5 first-party Learning Universe vectors (hash-bound in registry).
COPY public/branding/learning-universe ./public/branding/learning-universe
# Ship the approved JaJa avatar used by src/components/HeroBuddy.tsx.
COPY public/assets/jaja-avatar-transparent.webp ./public/assets/jaja-avatar-transparent.webp
COPY public/assets/ny-skyline-hell.jpg ./public/assets/ny-skyline-hell.jpg
COPY public/assets/editorial-backgrounds ./public/assets/editorial-backgrounds
COPY assets-src/editorial-backgrounds ./assets-src/editorial-backgrounds
COPY scripts/growth/materialize-wallpaper-pool.mjs scripts/growth/gie-wallpaper.mjs scripts/growth/gie-wallpaper.test.mjs scripts/growth/materialize-wallpaper-pool.test.mjs ./scripts/growth/
COPY docs/branding/gie-wallpaper.json docs/branding/universe7-media-routing.json ./docs/branding/
COPY docs/growth/WEBSITE-CONTENT-BACKGROUNDS.md ./docs/growth/WEBSITE-CONTENT-BACKGROUNDS.md
COPY prompts/022-branding-director.md ./prompts/022-branding-director.md
COPY public/fonts ./public/fonts
COPY public/learning/editorial/news-milestone.svg ./public/learning/editorial/news-milestone.svg
COPY public/learning/editorial/chart-accessibility-20261010.svg ./public/learning/editorial/chart-accessibility-20261010.svg
COPY public/learning/editorial/x-api-kostenbewusst-20261106.svg ./public/learning/editorial/x-api-kostenbewusst-20261106.svg
COPY public/learning/charts ./public/learning/charts
# Original first-party Instagram draft SVGs, required by offline integrity tests and Vite build.
COPY public/learning/social ./public/learning/social
COPY public/learning/videos ./public/learning/videos
COPY public/bootstrap-failure.js ./public/bootstrap-failure.js
COPY public/youtube-private-upload.js ./public/youtube-private-upload.js
COPY public/datenschutz ./public/datenschutz
COPY public/agb ./public/agb
COPY public/impressum ./public/impressum
COPY server/historical-analytics-demo.mjs server/learning-inquiry.mjs server/learning-simulator.mjs server/learning-simulator.test.mjs server/index.mjs server/seo-agent-discovery.mjs server/advisor.ts server/http-security.mjs server/security-headers.mjs server/api-rate-policy.mjs server/mta-sts.mjs server/mta-sts.test.mjs server/well-known.mjs server/well-known.test.mjs server/locale-html.test.mjs server/shadow-evidence-store.mjs server/auth-security.mjs server/auth-security.test.mjs ./server/
COPY server/founder-access.mjs server/founder-access.test.mjs server/private-knowledge-vault.mjs server/private-knowledge-api.mjs server/private-knowledge-vault.test.mjs server/blueprint-private-cloud.mjs server/blueprint-private-cloud.test.mjs server/blueprint-commerce.mjs server/blueprint-commerce.test.mjs server/prompt-injection-guard.mjs server/prompt-injection-guard.test.mjs server/billing-catalog.mjs server/vocabulary-checkout.mjs server/vocabulary-game.mjs server/select-due-vocabulary.mjs server/vocabulary-quant-pro-index.mjs server/vocabulary-checkout.test.mjs server/vocabulary-game.test.mjs server/select-due-vocabulary.test.mjs server/enterprise-trial.test.mjs server/enterprise-trial.mjs server/purchase-receipt.mjs server/purchase-receipt.test.mjs server/smartcopy-sandbox-readback.mjs server/smartcopy-sandbox-readback.test.mjs server/subscription-checkout.mjs server/subscription-checkout.test.mjs server/cads-marketplace.mjs server/cads-marketplace.test.mjs server/cads-commerce.mjs server/cads-commerce.test.mjs server/benchmark-runs.mjs server/benchmark-runs.test.mjs server/benchmark-store.mjs server/benchmark-store.test.mjs server/public-artifact-policy.mjs server/public-artifact-policy.test.mjs ./server/
COPY server/smartclip-sandbox-commerce.mjs server/smartclip-sandbox-commerce.test.mjs server/smartclip-client-pairing.mjs server/smartclip-image-local.mjs server/smartclip-image-local.test.mjs ./server/
COPY server/skill-routing-catalog.mjs ./server/
COPY server/repository-tool-catalog.mjs server/repository-tool-catalog.test.mjs server/tool-update-discovery.mjs server/tool-update-discovery.test.mjs server/tool-catalog-assessment.mjs server/tool-catalog-assessment.test.mjs server/chat-buddy-keys.mjs server/chat-buddy-learn.mjs server/buddy-gemini-byok.mjs server/buddy-gemini-byok.test.mjs server/chat-buddy-learn.test.mjs ./server/
COPY server/password-auth-isolation.test.mjs server/learning-isolation.test.mjs server/advisor-security.test.mjs server/auth.test.mjs server/account-avatar.test.mjs server/profile-provider-avatar.test.mjs server/profile-avatar-upload.test.mjs server/profile-avatar-clamav.test.mjs server/historical-analytics-demo.test.mjs ./server/
COPY server/agent-operations-pilot.mjs server/agent-operations-pilot-store.mjs server/agent-operations-pilot.test.mjs server/agent-operations-pilot-store.test.mjs ./server/
COPY server/provider-query-state.mjs server/private-provider-query.mjs server/private-provider-query.test.mjs server/provider-query-state.test.mjs ./server/
COPY server/render-owner-dashboard.mjs server/render-owner-dashboard.test.mjs ./server/
COPY server/openai-provider.mjs server/openai-provider.test.mjs server/growth-owner-evidence-api.mjs server/growth-owner-evidence-archive.mjs server/growth-owner-evidence-archive.test.mjs server/growth-owner-engine-readback.mjs server/growth-owner-engine-readback.test.mjs server/growth-provider-read.mjs server/growth-gsc-readback.mjs ./server/
COPY scripts/growth/owner-engine-snapshot.mjs ./scripts/growth/
COPY scripts/github-analysis-policy.mjs ./scripts/github-analysis-policy.mjs
COPY scripts/growth-agent/auto_loop.py ./scripts/growth-agent/auto_loop.py
# Offline SWE-task metrics CLI exercised by the existing npm test suite.
COPY scripts/swe-task-metrics.mjs ./scripts/swe-task-metrics.mjs
COPY server/evidence-dashboard-readback.mjs server/acodex-p1-v2-archive.mjs server/evidence-dashboard-readback.test.mjs ./server/
COPY server/issue-intelligence.mjs server/issue-lifecycle.mjs server/issue-lifecycle.test.mjs server/issue-intelligence.test.mjs server/issue-intelligence-e03.test.mjs ./server/
COPY server/kpi-to-roi-runtime.mjs server/kpi-to-roi-host.mjs server/kpi-to-roi-translator.mjs server/unit-economics-source-adapters.mjs server/unit-economics-reconciliation.mjs server/unit-economics-readmodel.mjs ./server/
COPY server/google-analytics-mcp.mjs server/google-analytics-readback.mjs server/google-analytics-readback.test.mjs server/tinyfish-owner-readback.mjs ./server/
COPY server/growth-ai-gateway.ts server/growth-ai-gateway.test.ts ./server/
COPY server/oauth-consent.mjs server/oauth-consent.test.mjs server/cai-act-oauth-admission.mjs server/cai-act-oauth-admission.test.mjs server/cai-act-role-binding.test.mjs server/cai-act-events.test.mjs ./server/
COPY scripts/agent-operations-pilot-migration.test.mjs ./scripts/
COPY scripts/oauth-client-isolation.test.mjs ./scripts/
COPY supabase/migrations/20261113152000_oauth_client_default_deny.sql ./supabase/migrations/
COPY supabase/migrations/20261213211500_cai_act_oauth_connection.sql ./supabase/migrations/
COPY server/social-media/youtube-token-resolver.mjs server/social-media/youtube-private-upload.mjs server/social-media/youtube-oauth-start.mjs server/social-media/youtube-oauth-exchange.mjs server/social-media/youtube-account-status.mjs server/social-media/provider-adapter.mjs server/social-media/youtube-runtime.test.mjs server/social-media/youtube-oauth.test.mjs server/social-media/provider-adapter.test.mjs server/social-media/provider-store.mjs server/social-media/provider-store.test.mjs server/social-media/provider-readback.mjs server/social-media/provider-readback.test.mjs server/social-media/oauth-callback.mjs server/social-media/oauth-callback.test.mjs server/social-media/x-oauth-start.mjs server/social-media/x-oauth-start.test.mjs server/social-media/x-oauth-exchange.mjs server/social-media/x-oauth-exchange.test.mjs server/social-media/x-account-status.mjs server/social-media/x-account-status.test.mjs server/social-media/x-publish-account-status.mjs server/social-media/x-publish-isolation.test.mjs server/social-media/x-edge-client.mjs server/social-media/x-edge-client.test.mjs server/social-media/x-edge-vault.test.mjs server/social-media/owner-token-refresh.mjs server/social-media/owner-token-refresh.test.mjs server/social-media/x-article-test.mjs server/social-media/x-article-test.test.mjs server/social-media/x-milestone-post.mjs server/social-media/x-milestone-post.test.mjs server/social-media/x-url-context.mjs server/social-media/x-url-context.test.mjs server/social-media/asset-readback.mjs server/social-media/asset-readback.test.mjs server/social-media/provider-external-readback.mjs server/social-media/provider-external-readback.test.mjs server/social-media/provider-publish.mjs server/social-media/provider-publish.test.mjs server/social-media/instagram-carousel.mjs server/social-media/instagram-carousel.test.mjs server/social-media/instagram-oauth-start.mjs server/social-media/instagram-oauth-exchange.mjs server/social-media/instagram-account-status.mjs server/social-media/instagram-oauth.test.mjs server/social-media/facebook-oauth-start.mjs server/social-media/facebook-oauth-exchange.mjs server/social-media/facebook-account-status.mjs server/social-media/facebook-oauth.test.mjs server/social-media/provider-execution.mjs server/social-media/google-neural2-tts.mjs server/social-media/google-neural2-tts.test.mjs ./server/social-media/
COPY scripts/cads-marketplace-migration.test.mjs scripts/cads-marketplace-production-manifest.test.mjs scripts/provider-query-guard-migration.test.mjs scripts/billing-catalog.test.mjs scripts/stripe-catalog-readback.test.mjs scripts/stripe-three-purchase-e2e.mjs scripts/stripe-three-purchase-e2e.test.mjs scripts/stripe-subscription-sync-migration.test.mjs scripts/benchmark-ledger-migration.test.mjs scripts/benchmark-cost-calibration.test.mjs scripts/blueprint-evidence-contract.test.mjs scripts/supabase-auth-config.mjs scripts/supabase-auth-config.test.mjs scripts/seo-content-manifest.test.mjs scripts/seo-source-provenance-drift.test.mjs scripts/refresh-seo-source-provenance.mjs scripts/merge-milestone.mjs scripts/merge-milestone-pr-plan.mjs scripts/merge-milestone.test.mjs scripts/seo-metadata.test.mjs scripts/seo-production-readback.mjs scripts/seo-production-readback.test.mjs scripts/locale-policy.test.mjs scripts/finance-source-target-manifest.test.mjs scripts/validate-finance-source-target-manifest.mjs scripts/social-engine-completion-gate.test.mjs scripts/validate-social-engine-completion-gate.mjs ./scripts/
COPY supabase/email-templates ./supabase/email-templates
COPY supabase/migration-candidates/20261118180000_agent_operations_pilot_durable_ledger.sql ./supabase/migration-candidates/
COPY supabase/migrations/20261013042915_learning_simulator_private_scenarios.sql supabase/migrations/20261013030655_youtube_private_upload_jobs.sql supabase/migrations/20261005010039_legal_policy_evidence_store_isolated.sql supabase/migrations/20261005155500_fix_registration_consent_null.sql supabase/migrations/20261006072600_sync_stripe_subscription_catalog_v2.sql supabase/migrations/20261009104641_enforce_subscription_price_authority.sql supabase/migrations/20261006080124_benchmark_run_usage_ledger.sql supabase/migrations/20261006131500_enable_binance_user_provider_vault.sql supabase/migrations/20261006210500_cads_marketplace_paid_entitlements.sql supabase/migrations/20261007214554_provider_query_guard.sql supabase/migrations/20261008181500_private_user_analysis_bindings.sql ./supabase/migrations/
COPY supabase/proposals/provider_query_guard.sql ./supabase/proposals/provider_query_guard.sql
COPY scripts/documentation-drift.mjs scripts/documentation-drift.test.mjs ./scripts/
COPY scripts/domain-skills.test.mjs scripts/solo-maintainer-flow.test.mjs ./scripts/
COPY scripts/ten-pr-github-evidence.mjs scripts/ten-pr-github-evidence.test.mjs ./scripts/
COPY scripts/universe-hero.test.mjs ./scripts/universe-hero.test.mjs
# Shared SOLO2 profile: CLI and negative tests execute in the existing offline build stage.
COPY scripts/solo2-config.mjs scripts/solo2-config.test.mjs ./scripts/
COPY scripts/platform/drive-artifact-router.mjs scripts/platform/drive-artifact-router.test.mjs scripts/platform/drive-artifact-delivery.mjs scripts/platform/drive-artifact-delivery.test.mjs scripts/platform/drive-create-lease.mjs ./scripts/platform/
COPY scripts/navigation.test.mjs scripts/skill-routing.test.mjs scripts/skill-routing.mjs scripts/a2a-workstream-policy.mjs scripts/skill-routing-evaluation.mjs scripts/skill-routing-cases.json scripts/skill-routing-challenges.json ./scripts/
COPY scripts/vocabulary-quest-cards.test.mjs ./scripts/
COPY scripts/skill-bundles.mjs ./scripts/
# Required by npm test in this offline build stage; contains synthetic-only fixtures.
COPY scripts/market-blueprint-demo.test.mjs ./scripts/market-blueprint-demo.test.mjs
COPY scripts/screener-blueprint-preview.test.mjs ./scripts/screener-blueprint-preview.test.mjs
COPY scripts/qa/screener-blueprint-reset-browser.mjs ./scripts/qa/screener-blueprint-reset-browser.mjs
COPY scripts/qa/profile-avatar-freshclam-staging.sh scripts/qa/profile-avatar-freshclam-staging.test.mjs ./scripts/qa/
COPY scripts/cads-growth-quality.test.mjs ./scripts/cads-growth-quality.test.mjs
COPY scripts/masterclass-templates.test.mjs ./scripts/masterclass-templates.test.mjs
COPY supabase/migrations/20261014205919_youtube_owner_revocation_cleanup.sql ./supabase/migrations/
COPY scripts/youtube-privacy-revocation-db.sql ./scripts/
COPY scripts/static-legal-routes.test.mjs ./scripts/static-legal-routes.test.mjs
COPY scripts/generate-jaja-3d.mjs ./scripts/generate-jaja-3d.mjs
COPY scripts/export-mail-templates.mjs scripts/mail-templates.test.mjs ./scripts/
COPY scripts/branding-assets.test.mjs scripts/license-evidence.mjs scripts/license-evidence.test.mjs scripts/social-tool-license-evidence.test.mjs scripts/validate-social-tool-license-evidence.mjs scripts/frontend-security.test.mjs scripts/product-accessibility-browser.mjs scripts/verify-browser-boundary.mjs scripts/validate-frontend-boundaries.mjs scripts/validate-contract-suites.mjs scripts/validate-growth-contracts.mjs scripts/validate-evidence-hardening.mjs scripts/generate-documentary.mjs scripts/benchmark-scoring-capacity.mjs ./scripts/
COPY scripts/media ./scripts/media
COPY scripts/growth/visual-export.mjs scripts/growth/visual-export-integration.test.mjs ./scripts/growth/
COPY scripts/growth/growth-intelligence-image-drafts.mjs scripts/growth/growth-intelligence-image-drafts.test.mjs scripts/growth/growth-intelligence-drafts.mjs scripts/growth/growth-intelligence-drafts.test.mjs scripts/growth/next-round-planner.mjs scripts/growth/next-round-planner.test.mjs ./scripts/growth/
COPY scripts/growth/product-channel-intelligence.mjs scripts/growth/product-channel-intelligence.test.mjs scripts/growth/product-market-research.mjs scripts/growth/product-market-research.test.mjs ./scripts/growth/
COPY scripts/growth/adaptive-product-lifecycle.mjs scripts/growth/adaptive-product-lifecycle.test.mjs ./scripts/growth/
COPY scripts/growth/cai-act-organic-gtm.mjs ./scripts/growth/
COPY docs/product/MONETIZABLE-PRODUCT-REGISTRY.md ./docs/product/MONETIZABLE-PRODUCT-REGISTRY.md
COPY docs/product/vie-audio-registry.json ./docs/product/vie-audio-registry.json
COPY docs/product/milestone-news-archive-1275.json ./docs/product/milestone-news-archive-1275.json
COPY docs/product/cai-act-news-editorial-archive-1275.json ./docs/product/cai-act-news-editorial-archive-1275.json
# Offline branded-context drafts and tests (alongside canonical Growth image drafts).
COPY scripts/growth/brand-kit-graph-drafts.mjs scripts/growth/brand-kit-graph-drafts.test.mjs ./scripts/growth/
COPY scripts/growth/social-trend-projection.mjs scripts/growth/social-trend-projection.test.mjs ./scripts/growth/
COPY scripts/growth/viral-product-drafts.mjs scripts/growth/viral-product-drafts.test.mjs scripts/growth/viral-content-engine.mjs scripts/growth/viral-content-engine.test.mjs ./scripts/growth/
COPY scripts/growth/viral-template-cache.mjs scripts/growth/viral-template-cache.test.mjs ./scripts/growth/
COPY scripts/growth/screener-learning-loop.test.mjs scripts/growth/learning-content-draft.mjs scripts/growth/social-release-candidate.mjs scripts/growth/social-release-candidate.test.mjs scripts/growth/pr-merge-social-batch.mjs scripts/growth/pr-merge-social-batch.test.mjs scripts/growth/firecrawl-client.mjs scripts/growth/firecrawl-client.test.mjs scripts/growth/social-pipeline-graphic.mjs scripts/growth/news-to-learning.mjs scripts/growth/news-to-learning.test.mjs scripts/growth/news-to-learning.integration.test.mjs scripts/growth/home-editorial-edition.mjs scripts/growth/home-editorial-edition.test.mjs ./scripts/growth/
COPY scripts/generate-chart-learning.tsx ./scripts/generate-chart-learning.tsx
COPY server/learning-inquiry.test.mjs ./server/learning-inquiry.test.mjs
COPY scripts/activate-learning-measurement.mjs scripts/activate-learning-measurement.test.mjs scripts/generate-cookie-storage-notice.mjs ./scripts/
COPY scripts/social-provider-db-smoke.sh ./scripts/social-provider-db-smoke.sh
COPY supabase/migrations/20261008113000_social_provider_store.sql ./supabase/migrations/20261008113000_social_provider_store.sql
COPY supabase/migrations/20261013105500_youtube_private_deleted_receipt_recovery.sql ./supabase/migrations/20261013105500_youtube_private_deleted_receipt_recovery.sql
COPY supabase/migrations/20261013110247_youtube_private_deleted_receipt_recovery.sql ./supabase/migrations/20261013110247_youtube_private_deleted_receipt_recovery.sql
COPY scripts/youtube-private-receipt-recovery-db.sql ./scripts/youtube-private-receipt-recovery-db.sql
COPY supabase/migrations/20261013035202_capital_social_owner_token_refresh.sql supabase/migrations/20261013153200_x_article_test_once.sql ./supabase/migrations/
COPY supabase/migrations/20261117122000_x_publish_oauth_client_isolation.sql ./supabase/migrations/
COPY supabase/functions/capital-social-x-vault/index.ts ./supabase/functions/capital-social-x-vault/index.ts
COPY supabase/functions/vocabulary-license/verify.mjs ./supabase/functions/vocabulary-license/verify.mjs
COPY apps/vocabulary/tests/companion.test.mjs ./apps/vocabulary/tests/companion.test.mjs
COPY supabase/migrations/20261011231207_capital_ai_private_blueprint_bucket_fail_closed.sql ./supabase/migrations/
COPY supabase/migrations/20261012194631_capital_ai_private_blueprint_commerce_tables_v1.sql supabase/migrations/20261012194652_capital_ai_private_blueprint_rpc_shell_v1.sql supabase/migrations/20261012194709_capital_ai_private_blueprint_rpc_full_v1.sql supabase/migrations/20261013002248_blueprint_contract_confirmation_receipt_20261013.sql ./supabase/migrations/
COPY shared ./shared
COPY server/compact-bundle-checkout.test.mjs ./server/
COPY server/compact-release-admission.test.mjs server/compact-private-delivery.test.mjs ./server/
COPY supabase/migrations/20261219075400_compact_commerce_entitlements.sql ./supabase/migrations/
COPY server/compact-bundle-checkout.mjs server/compact-release-admission.mjs server/compact-private-delivery.mjs ./server/
COPY contracts/private-provider-query-operations.json ./contracts/private-provider-query-operations.json
COPY CAPITAL-AI-GROWTH/finance-social-market-source-target-manifest.json CAPITAL-AI-GROWTH/social-engine-completion-gate.json CAPITAL-AI-GROWTH/social-media-tool-admission.yaml CAPITAL-AI-GROWTH/FINANCE-SOCIAL-MARKET-MIGRATION-WORKPACKAGE-20261005.yaml ./CAPITAL-AI-GROWTH/
COPY CAPITAL-AI-GROWTH/social-tool-license-evidence-20261006.json ./CAPITAL-AI-GROWTH/social-tool-license-evidence-20261006.json
COPY CAPITAL-AI-GROWTH/social-renderer-worker-evidence-20261008.json ./CAPITAL-AI-GROWTH/social-renderer-worker-evidence-20261008.json
COPY CAPITAL-AI-GROWTH/social-core-port-provenance-20261008.json CAPITAL-AI-GROWTH/social-publishing-cutover-provenance-20261008.json ./CAPITAL-AI-GROWTH/
COPY server/market.mjs server/market-spot-ingestion.mjs server/spot-provider-wire.mjs server/spot-feed-lifecycle.mjs server/private-market-batch.mjs server/private-market-cache.mjs server/open-source-market-policy.mjs server/ecb-reference-rates.mjs server/ecb-reference-rates.LICENSE.txt server/ecb-reference-rates.test.mjs server/auth.mjs server/password-blocklist.test.mjs server/account-avatar.mjs server/profile-provider-avatar.mjs server/profile-avatar-upload.mjs server/profile-avatar-clamav.mjs server/user-provider-vault.mjs server/user-analysis-bindings.mjs server/user-provider-vault.test.mjs server/user-analysis-bindings.test.mjs server/kraken-order-dry-run.mjs server/kraken-order-dry-run.test.mjs server/uniswap-trading.mjs server/uniswap-trading.test.mjs ./server/
COPY docs/business/MONETIZATION-DEEPSCAN-LEGAL-MATRIX-20261008.md ./docs/business/MONETIZATION-DEEPSCAN-LEGAL-MATRIX-20261008.md
COPY docs/security/BYOK-USER-PRIVATE-DATA.md ./docs/security/BYOK-USER-PRIVATE-DATA.md
COPY docs/licenses ./docs/licenses
COPY docs/security/evidence/license-rights-review.json ./docs/security/evidence/license-rights-review.json
COPY docs/security/evidence/stripe-catalog-readback-20261006.json ./docs/security/evidence/stripe-catalog-readback-20261006.json
COPY docs/security/evidence/benchmark-cost-calibration-20261006.json ./docs/security/evidence/benchmark-cost-calibration-20261006.json
COPY docs/market-data/PRODUCTION-WEB-01-MARKET-20261005.yaml ./docs/market-data/PRODUCTION-WEB-01-MARKET-20261005.yaml
COPY docs/market-data/evidence/source-rights-admission-ecb-reference-rates-20261005.json ./docs/market-data/evidence/source-rights-admission-ecb-reference-rates-20261005.json
COPY docs/market-data/evidence/source-admission-ecb-reference-rates-20261006.json docs/market-data/evidence/instrument-manifest-20261005.json ./docs/market-data/evidence/
COPY scripts/ecb-reference-admission.test.mjs ./scripts/ecb-reference-admission.test.mjs
COPY scripts/license-engine.mjs ./scripts/license-engine.mjs
# Offline createApp integration tests require the same runtime module closure.
COPY server/historical-analytics-demo.mjs server/learning-inquiry.mjs server/learning-simulator.mjs server/index.mjs server/seo-agent-discovery.mjs server/market.mjs server/market-spot-ingestion.mjs server/spot-provider-wire.mjs server/spot-feed-lifecycle.mjs server/private-market-batch.mjs server/private-market-cache.mjs server/open-source-market-policy.mjs server/ecb-reference-rates.mjs server/auth.mjs server/password-blocklist.mjs server/account-avatar.mjs server/profile-provider-avatar.mjs server/profile-avatar-upload.mjs server/profile-avatar-clamav.mjs server/auth-security.mjs server/subscription-entitlements.mjs server/user-provider-vault.mjs server/user-analysis-bindings.mjs server/provider-query-state.mjs server/private-provider-query.mjs server/kraken-order-dry-run.mjs server/uniswap-trading.mjs server/telegram.mjs server/privacy.mjs server/http-security.mjs server/security-headers.mjs server/api-rate-policy.mjs server/mta-sts.mjs server/well-known.mjs server/scorer-proxy.mjs server/scorer-bus.mjs server/observability.mjs server/cads-observability.mjs server/vocabulary-checkout.mjs server/vocabulary-game.mjs server/select-due-vocabulary.mjs server/vocabulary-quant-pro-index.mjs server/enterprise-trial.mjs server/subscription-checkout.mjs server/cads-marketplace.mjs server/cads-commerce.mjs server/benchmark-runs.mjs server/benchmark-store.mjs server/public-artifact-policy.mjs server/chat-buddy-keys.mjs server/chat-buddy-learn.mjs server/buddy-gemini-byok.mjs ./server/
COPY server/agent-operations-pilot.mjs server/agent-operations-pilot-store.mjs ./server/
COPY server/infrastructure.mjs server/scorer-bus.mjs ./server/
COPY server/market-spot-ingestion.test.mjs ./server/
COPY server/spot-provider-wire.test.mjs server/spot-feed-lifecycle.test.mjs server/private-market-batch.test.mjs server/private-market-cache.test.mjs ./server/
COPY scripts/merge-milestone-news-policy.mjs scripts/merge-milestone-news-policy.test.mjs ./scripts/
COPY .github/workflows/daily-dependency-security-watch.yml .github/workflows/merge-milestones.yml ./.github/workflows/
COPY scripts/daily-dependency-watch.test.mjs ./scripts/
# Source-only independent review test must exist in the offline build stage.
COPY scripts/independent-review-manifest.mjs scripts/independent-review-manifest.test.mjs ./scripts/
# The root npm test suite includes picomatch runtime isolation checks in this build stage.
COPY scripts/picomatch-runtime-isolation.test.mjs ./scripts/
COPY scripts/social-hub-navigation.test.mjs ./scripts/
# News Hub runtime modules (exact local import closure).
COPY server/news-hub-api.mjs server/news-hub-sync.mjs ./server/

# Production compilation and evidence are independent of the CI-only regression stage.
FROM build-source AS build
# Runtime evidence is generated from this exact offline production build.
RUN --network=none node scripts/license-evidence.mjs \
    && node --run build \
    && node --import tsx scripts/growth/owner-engine-snapshot.mjs > /app/growth-owner-engine-snapshot.json \
    && node scripts/verify-browser-boundary.mjs \
    && CAPITAL_AI_BENCHMARK_ENV=isolated-nonproduction node --import tsx scripts/benchmark-scoring-capacity.mjs > /app/scoring-capacity.json

FROM build-source AS ci-validation
COPY server/news-hub-api.test.mjs server/news-hub-sync.test.mjs ./server/
COPY server/news-ingest/tier1.mjs server/news-ingest/tier1.test.mjs ./server/news-ingest/
COPY supabase/migrations/20270102040000_news_hub_sync.sql ./supabase/migrations/
RUN --network=none node --test server/news-hub-api.test.mjs server/news-hub-sync.test.mjs server/news-ingest/tier1.test.mjs
COPY scripts/trust/governance-v6/contracts.json scripts/trust/governance-v6/acceptance.test.mjs ./scripts/trust/governance-v6/
RUN --network=none node --test scripts/trust/governance-v6/acceptance.test.mjs
COPY server/sec-edgar-fundamentals.mjs server/sec-edgar-fundamentals.test.mjs ./server/
RUN --network=none node --test server/sec-edgar-fundamentals.test.mjs
RUN --network=none node --test scripts/growth/adaptive-product-lifecycle.test.mjs server/buddy-gemini-byok.test.mjs server/profile-provider-avatar.test.mjs scripts/social-hub-navigation.test.mjs \
    && node --test src/components/buddyFrontendPrompt.test.mjs scripts/daily-dependency-watch.test.mjs scripts/static-legal-routes.test.mjs server/google-analytics-readback.test.mjs server/evidence-dashboard-readback.test.mjs server/issue-lifecycle.test.mjs server/issue-intelligence.test.mjs server/issue-intelligence-e03.test.mjs server/repository-tool-catalog.test.mjs server/tool-update-discovery.test.mjs packages/eif-product/plugin-update-manager.test.mjs server/tool-catalog-assessment.test.mjs \
    && node --test scripts/mail-templates.test.mjs server/mta-sts.test.mjs server/well-known.test.mjs server/auth-security.test.mjs server/password-blocklist.test.mjs server/account-avatar.test.mjs scripts/supabase-auth-config.test.mjs scripts/seo-content-manifest.test.mjs scripts/seo-source-provenance-drift.test.mjs \
    && node --test apps/vocabulary/tests/companion.test.mjs \
    && node --test scripts/seo-production-readback.test.mjs \
    && node --test scripts/locale-policy.test.mjs server/locale-html.test.mjs \
    && node --import tsx --test src/i18n/messages.test.ts src/i18n/landingSectionCopy.test.ts src/i18n/legalAvailability.test.ts src/i18n/accountWorkspaceCopy.test.ts src/i18n/authCopy.test.ts \
    && node --test server/growth-owner-evidence-archive.test.mjs server/founder-access.test.mjs server/private-knowledge-vault.test.mjs server/blueprint-private-cloud.test.mjs server/blueprint-commerce.test.mjs server/historical-analytics-demo.test.mjs server/prompt-injection-guard.test.mjs server/vocabulary-checkout.test.mjs server/vocabulary-game.test.mjs server/subscription-checkout.test.mjs server/cads-marketplace.test.mjs server/cads-commerce.test.mjs server/benchmark-runs.test.mjs server/benchmark-store.test.mjs server/public-artifact-policy.test.mjs scripts/cads-marketplace-migration.test.mjs scripts/cads-marketplace-production-manifest.test.mjs scripts/provider-query-guard-migration.test.mjs scripts/billing-catalog.test.mjs \
    && node --test server/smartclip-sandbox-commerce.test.mjs server/smartclip-image-local.test.mjs \
    && node --test server/agent-operations-pilot.test.mjs server/agent-operations-pilot-store.test.mjs scripts/agent-operations-pilot-migration.test.mjs \
    && node --test server/user-provider-vault.test.mjs server/user-analysis-bindings.test.mjs server/private-provider-query.test.mjs server/provider-query-state.test.mjs server/kraken-order-dry-run.test.mjs server/uniswap-trading.test.mjs scripts/stripe-catalog-readback.test.mjs scripts/stripe-three-purchase-e2e.test.mjs scripts/benchmark-ledger-migration.test.mjs scripts/benchmark-cost-calibration.test.mjs \
    && node --import tsx --test server/advisor-security.test.mjs scripts/blueprint-evidence-contract.test.mjs \
    && node --import tsx --test scripts/merge-milestone.test.mjs scripts/merge-milestone-news-policy.test.mjs scripts/growth/pr-merge-social-batch.test.mjs scripts/growth/firecrawl-client.test.mjs \
    && node --test scripts/growth/gie-wallpaper.test.mjs scripts/growth/materialize-wallpaper-pool.test.mjs \
    && node --test scripts/branding-assets.test.mjs \
    && CAPITAL_AI_REQUIRE_INSTALLED_LICENSE_EVIDENCE=true node --test scripts/license-evidence.test.mjs \
    && node scripts/license-evidence.mjs \
    && node --import tsx --test scripts/frontend-security.test.mjs \
    && node --run lint && node --run test
COPY --from=build /app/dist ./dist
RUN --network=none node --import tsx --test server/growth-owner-engine-readback.test.mjs server/openai-provider.test.mjs

FROM crypto-base AS production-deps
WORKDIR /runtime
COPY deploy/runtime/package.json deploy/runtime/package-lock.json ./
RUN npm ci --omit=dev --include=optional --ignore-scripts --no-audit --no-fund \
    && node --input-type=module -e "import sharp from 'sharp'; const raw=await sharp({create:{width:1,height:1,channels:4,background:'#000000'}}).png().toBuffer(); if(!raw.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) process.exit(1)" \
    && rm -rf /root/.npm
# Exercise the exact existing runtime pin, without a new dependency or required check.
COPY scripts/growth/visual-export.mjs scripts/growth/visual-export.test.mjs ./scripts/growth/
RUN node --test scripts/growth/visual-export.test.mjs

# Reuse the existing build source and development dependencies read-only; the runtime Sharp pin remains local to this stage.
WORKDIR /app
RUN --network=none --mount=from=build,source=/app,target=/app,ro NODE_PATH=/runtime/node_modules node --import tsx --test scripts/growth/visual-export-integration.test.mjs
WORKDIR /runtime

# Keep historical transport fixtures in build/CI, never in the final runtime layers.
FROM build AS runtime-benchmark
RUN --network=none test -f /app/packages/benchmark-core/candidates/cai-act-events-historical.mjs \
    && rm /app/packages/benchmark-core/candidates/cai-act-events-historical.mjs \
    && test ! -e /app/packages/benchmark-core/candidates/cai-act-events-historical.mjs \
    && test ! -L /app/packages/benchmark-core/candidates/cai-act-events-historical.mjs

FROM crypto-base AS runtime
ENV NODE_ENV=production PORT=10000
WORKDIR /app
RUN apk add --no-cache 'sqlite-libs>=3.54.1-r1' 'python3>=3.14.11-r0' 'clamav-daemon=1.4.7-r0' 'freshclam=1.4.7-r0' \
    && mkdir -p /run/clamav /var/lib/clamav \
    && chown -R 1000:1000 /run/clamav /var/lib/clamav \
    && chmod 0700 /run/clamav /var/lib/clamav
COPY deploy/profile-avatar/clamd.conf deploy/profile-avatar/freshclam.conf ./deploy/profile-avatar/
COPY ["Chat Buddy/README.md", "./Chat Buddy/README.md"]
COPY --from=build /app/dist ./dist
COPY --from=build /app/CAPITAL-AI-PRODUCT/badge.svg ./CAPITAL-AI-PRODUCT/badge.svg
COPY docs/licenses/CAPITAL-AI-VOCABULARY-BADGE-CUSTOMER-LICENSE-1.0.md ./docs/licenses/CAPITAL-AI-VOCABULARY-BADGE-CUSTOMER-LICENSE-1.0.md
COPY docs/licenses/CAPITAL-AI-BLUEPRINT-COMPANY-LICENSE-1.0.md ./docs/licenses/CAPITAL-AI-BLUEPRINT-COMPANY-LICENSE-1.0.md
COPY --from=build /app/scoring-capacity.json ./evidence/scoring-capacity.json
COPY --from=build /app/growth-owner-engine-snapshot.json ./evidence/growth-owner-engine-snapshot.json
COPY --from=build /app/packages/eif-product/policy-review.mjs /app/packages/eif-product/k01-interface.mjs /app/packages/eif-product/cai-act-private-workbench.mjs /app/packages/eif-product/cai-act-private-workbench.assets.mjs /app/packages/eif-product/cai-act-master-skills.mjs /app/packages/eif-product/enterpriseBlueprint.ts /app/packages/eif-product/plugin-update-manager.mjs ./packages/eif-product/
COPY --from=build /app/src/features/analysis/scorerMethodology.ts ./src/features/analysis/scorerMethodology.ts
COPY --from=runtime-benchmark /app/packages/benchmark-core ./packages/benchmark-core
COPY --from=build /app/scripts/pr-queue.mjs /app/scripts/pr-shadow-admission.mjs ./scripts/
COPY --from=build /app/contracts/private-provider-query-operations.json ./contracts/private-provider-query-operations.json
COPY server/founder-access.mjs server/private-knowledge-vault.mjs server/private-knowledge-api.mjs server/blueprint-private-cloud.mjs server/blueprint-commerce.mjs server/historical-analytics-demo.mjs server/learning-inquiry.mjs server/learning-simulator.mjs server/index.mjs server/seo-agent-discovery.mjs server/market.mjs server/market-spot-ingestion.mjs server/spot-provider-wire.mjs server/spot-feed-lifecycle.mjs server/private-market-batch.mjs server/private-market-cache.mjs server/open-source-market-policy.mjs server/ecb-reference-rates.mjs server/auth.mjs server/password-blocklist.mjs server/account-avatar.mjs server/profile-provider-avatar.mjs server/profile-avatar-upload.mjs server/profile-avatar-clamav.mjs server/auth-security.mjs server/subscription-entitlements.mjs server/user-provider-vault.mjs server/user-analysis-bindings.mjs server/provider-query-state.mjs server/private-provider-query.mjs server/kraken-order-dry-run.mjs server/uniswap-trading.mjs server/telegram.mjs server/privacy.mjs server/http-security.mjs server/security-headers.mjs server/api-rate-policy.mjs server/mta-sts.mjs server/well-known.mjs server/scorer-proxy.mjs server/scorer-bus.mjs server/observability.mjs server/cads-observability.mjs server/vocabulary-checkout.mjs server/vocabulary-game.mjs server/select-due-vocabulary.mjs server/vocabulary-quant-pro-index.mjs server/enterprise-trial.mjs server/subscription-checkout.mjs server/cads-marketplace.mjs server/cads-commerce.mjs server/benchmark-runs.mjs server/benchmark-store.mjs server/public-artifact-policy.mjs server/chat-buddy-keys.mjs server/chat-buddy-learn.mjs server/buddy-gemini-byok.mjs ./server/
COPY server/news-hub-api.mjs server/news-hub-sync.mjs ./server/
# Render's nonsecret Git commit is a separate, unattested build claim.
# Never impersonate the GitHub Actions builder or OCI attestation.
ARG RENDER_GIT_COMMIT
COPY scripts/write-runtime-identity.mjs /tmp/write-runtime-identity.mjs
RUN node /tmp/write-runtime-identity.mjs render-git "${RENDER_GIT_COMMIT:-}" \
    && rm /tmp/write-runtime-identity.mjs
COPY server/purchase-receipt.mjs server/smartcopy-sandbox-readback.mjs ./server/
COPY server/agent-operations-pilot.mjs server/agent-operations-pilot-store.mjs ./server/
COPY .agents/skills/registry.json ./.agents/skills/registry.json
COPY scripts/skill-routing.mjs scripts/skill-bundles.mjs ./scripts/
COPY src/contracts/chatCommandRouting.mjs src/contracts/adaptive-skill-intent.mjs ./src/contracts/
COPY contracts/growth/IDEA_TO_REVENUE_LIFECYCLE@1.json ./contracts/growth/IDEA_TO_REVENUE_LIFECYCLE@1.json
COPY .agents/app.prompt.json ./.agents/app.prompt.json
COPY server/skill-routing-catalog.mjs ./server/
COPY server/openai-provider.mjs server/render-owner-dashboard.mjs server/evidence-dashboard-readback.mjs server/acodex-p1-v2-archive.mjs server/growth-owner-evidence-api.mjs server/growth-owner-evidence-archive.mjs server/growth-owner-engine-readback.mjs server/growth-provider-read.mjs server/growth-gsc-readback.mjs ./server/
COPY server/issue-intelligence.mjs server/issue-lifecycle.mjs ./server/
COPY server/kpi-to-roi-runtime.mjs server/kpi-to-roi-host.mjs server/kpi-to-roi-translator.mjs server/unit-economics-source-adapters.mjs server/unit-economics-reconciliation.mjs server/unit-economics-readmodel.mjs ./server/
COPY server/google-analytics-mcp.mjs server/google-analytics-readback.mjs server/tinyfish-owner-readback.mjs ./server/
COPY --from=build /opt/ga4-mcp /opt/ga4-mcp
COPY docs/licenses/googleanalytics-google-analytics-mcp-Apache-2.0.txt ./licenses/Google-Analytics-MCP-Apache-2.0.txt
COPY server/oauth-consent.mjs server/cai-act-oauth-admission.mjs ./server/
COPY server/social-media/youtube-token-resolver.mjs server/social-media/youtube-private-upload.mjs server/social-media/youtube-oauth-start.mjs server/social-media/youtube-oauth-exchange.mjs server/social-media/youtube-account-status.mjs server/social-media/provider-adapter.mjs server/social-media/provider-store.mjs server/social-media/oauth-callback.mjs server/social-media/x-oauth-start.mjs server/social-media/x-oauth-exchange.mjs server/social-media/x-account-status.mjs server/social-media/x-publish-account-status.mjs server/social-media/x-edge-client.mjs server/social-media/owner-token-refresh.mjs server/social-media/x-article-test.mjs server/social-media/x-milestone-post.mjs server/social-media/x-url-context.mjs server/social-media/provider-readback.mjs server/social-media/provider-external-readback.mjs server/social-media/provider-publish.mjs server/social-media/asset-readback.mjs server/social-media/instagram-carousel.mjs server/social-media/instagram-oauth-start.mjs server/social-media/instagram-oauth-exchange.mjs server/social-media/instagram-account-status.mjs server/social-media/facebook-oauth-start.mjs server/social-media/facebook-oauth-exchange.mjs server/social-media/facebook-account-status.mjs server/social-media/provider-execution.mjs ./server/social-media/
COPY --from=production-deps /runtime/node_modules ./node_modules
COPY server/repository-tool-catalog.mjs server/tool-update-discovery.mjs server/tool-catalog-assessment.mjs ./server/
COPY server/infrastructure.mjs ./server/
COPY server/billing-catalog.mjs ./server/
COPY scripts/verify-private-brokers.mjs ./scripts/
COPY --from=build /app/supabase/email-templates/capital-ai-auth-email-shell.html ./supabase/email-templates/capital-ai-auth-email-shell.html
COPY src/i18n/messages.ts src/i18n/landingSectionCopy.ts ./src/i18n/
COPY shared ./shared
COPY server/compact-bundle-checkout.mjs server/compact-release-admission.mjs server/compact-private-delivery.mjs ./server/
COPY docs/licenses/node-v26.15.1-LICENSE.txt ./licenses/Node-LICENSE.txt
COPY server/ecb-reference-rates.LICENSE.txt ./licenses/ECB-Reference-Rate-Adapter-MIT.txt
RUN rm -rf /usr/local/lib/node_modules/corepack /usr/local/bin/corepack /usr/local/bin/pnpm* /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn* /usr/local/bin/yarn* \
    && chmod -R a-w /app /opt/ga4-mcp
USER 1000:1000
# Final-image absence and retained-module regression; no network or data volume.
RUN --network=none test ! -e /app/server/sec-edgar-fundamentals.mjs \
    && test ! -L /app/server/sec-edgar-fundamentals.mjs \
    && test ! -e /app/server/sec-edgar-fundamentals.test.mjs \
    && test ! -L /app/server/sec-edgar-fundamentals.test.mjs \
    && test ! -e /app/scripts/sec-edgar-fundamentals.mjs \
    && test ! -L /app/scripts/sec-edgar-fundamentals.mjs
RUN --network=none test ! -e /app/packages/benchmark-core/candidates/cai-act-events-historical.mjs \
    && test ! -L /app/packages/benchmark-core/candidates/cai-act-events-historical.mjs \
    && test -f /app/shared/cai-act-events.mjs \
    && test -f /app/packages/benchmark-core/cai-act-receipt-intelligence.mjs \
    && echo 'SO06: historical transport absent from runtime; retained modules present'
# Isolated real clamd EICAR protocol test; test-only DB is removed in the same layer.
RUN --mount=type=bind,source=scripts/qa/profile-avatar-clamd-smoke.mjs,target=/tmp/profile-avatar-clamd-smoke.mjs,readonly \
    node /tmp/profile-avatar-clamd-smoke.mjs
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz',{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server/index.mjs"]
