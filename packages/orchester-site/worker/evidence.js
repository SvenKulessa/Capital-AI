// Verified, minimized source snapshot. Never represents live runtime or future refresh.
export const INITIAL_EVIDENCE = {
  "schema": "CAI_EIF_INTEGRATION_EVIDENCE@1",
  "trackedPRs": [
    {
      "number": 1216,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1216",
      "state": "DRAFT",
      "headSha": "13aa1a146172bf0645d2210981b2ef81a08a7092",
      "workflows": {
        "total": 6,
        "passed": 6
      },
      "required": "VERIFIED"
    },
    {
      "number": 1229,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1229",
      "state": "DRAFT",
      "headSha": "14fa875ab576b31f34635df603a1eb0feab756be",
      "workflows": {
        "total": 5,
        "passed": 5
      },
      "required": "VERIFIED"
    },
    {
      "number": 1231,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1231",
      "state": "OPEN",
      "headSha": "b0e014aeb3bfb7b6c558f252793b9537d074817d",
      "workflows": {
        "total": 3,
        "passed": 3
      },
      "required": "VERIFIED"
    }
  ],
  "taskId": "CAI-ORCHESTER-SITE-INTEGRATION-E04",
  "observedAt": "2026-12-13T11:41:30.631Z",
  "mainSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
  "method": {
    "version": "EVIDENCE_STAGE_COVERAGE@1",
    "description": "Nachweisquote = VERIFIED-Kriterien / 5. Alle fünf Kategorien zählen gleich. Unbekannte Kriterien bleiben im Nenner. Keine Zeit-, Aufwands- oder Gesamtsystemschätzung. COMPLETED erfordert zusätzlich die vollständige Engine-Abnahme.",
    "denominator": 5
  },
  "engines": [
    {
      "id": "CAI-ACT",
      "name": "CAI-ACT in CAI-EIF",
      "subtitle": "Governance & Action Intelligence",
      "pr": 1216,
      "extra": [
        "packages/eif-product/enterpriseBlueprint.ts",
        "packages/eif-product/cai-act-app.mjs"
      ],
      "sourceSha": "13aa1a146172bf0645d2210981b2ef81a08a7092",
      "mainSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "criteria": [
        {
          "stage": "CODE",
          "state": "VERIFIED",
          "reason": "Vertraglich referenzierte Quellen vorhanden; belegt Quellumfang, keine vollständige Funktionsabnahme.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/src/components/ChatNextStepActions.tsx",
            "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/src/contracts/chatNextStepPrompts.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/packages/eif-product/enterpriseBlueprint.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/packages/eif-product/cai-act-app.mjs"
          ]
        },
        {
          "stage": "CI",
          "state": "VERIFIED",
          "reason": "Docker Security Gate, Domain Governance und CodeQL am exakten SHA erfolgreich.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/runs/150975947076",
            "https://github.com/SvenKulessa/Capital-AI/runs/150975946980",
            "https://github.com/SvenKulessa/Capital-AI/runs/150976056463"
          ]
        },
        {
          "stage": "MERGE",
          "state": "BLOCKED",
          "reason": "Kandidat ist nicht gemergt.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/pull/1216"
          ]
        },
        {
          "stage": "DEPLOYMENT",
          "state": "NOT_PROVEN",
          "reason": "Kein autorisierter komponentenspezifischer Provider-Deploy-/Image-Readback. Health-SHA genügt nicht.",
          "refs": []
        },
        {
          "stage": "RUNTIME",
          "state": "NOT_PROVEN",
          "reason": "Kein vollständiger Engine-Abnahme-Receipt aus der geschützten CAI-EIF-Schnittstelle.",
          "refs": []
        }
      ],
      "sources": [
        {
          "path": "src/components/ChatNextStepActions.tsx",
          "sha": "6bd803ac55c10269cdfe39fecf01c346998fb5c8",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/src/components/ChatNextStepActions.tsx"
        },
        {
          "path": "src/contracts/chatNextStepPrompts.ts",
          "sha": "6f2024bd1c2c9dc669b123d22e694e3d838f3414",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/src/contracts/chatNextStepPrompts.ts"
        },
        {
          "path": "packages/eif-product/enterpriseBlueprint.ts",
          "sha": "45f7094cce761add4540f9963aacb2d5c34ff7bd",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/packages/eif-product/enterpriseBlueprint.ts"
        },
        {
          "path": "packages/eif-product/cai-act-app.mjs",
          "sha": "e75122d6223d5bbd6e5deff1b3a1c4a2bdd6704b",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/13aa1a146172bf0645d2210981b2ef81a08a7092/packages/eif-product/cai-act-app.mjs"
        }
      ],
      "progress": {
        "verified": 2,
        "required": 5,
        "unknown": 2,
        "percent": 40,
        "status": "PARTIAL",
        "fullAcceptance": false
      },
      "contract": "packages/eif-product/enterpriseBlueprint.ts",
      "contractUrl": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/packages/eif-product/enterpriseBlueprint.ts",
      "acceptance": [
        "Quellumfang gemäß MODULE_CATALOG und Root-/Registry-Bindung",
        "Alle aktiven Pflichtchecks am selben Komponenten-SHA",
        "Aktuelle Main-Integration oder explizit bestätigter Kandidaten-Merge",
        "Komponentenspezifische Deployment-/Image-Provenienz",
        "Vollständige Runtime-Abnahme mit Autoritäts- und Sicherheitsnachweisen"
      ],
      "declaredBlockers": []
    },
    {
      "id": "GIE",
      "name": "GIE",
      "subtitle": "Growth Intelligence",
      "sourceSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "mainSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "criteria": [
        {
          "stage": "CODE",
          "state": "VERIFIED",
          "reason": "Vertraglich referenzierte Quellen vorhanden; belegt Quellumfang, keine vollständige Funktionsabnahme.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/growth/growth-intelligence-drafts.mjs"
          ]
        },
        {
          "stage": "CI",
          "state": "NOT_PROVEN",
          "reason": "Alle Pflichtchecks müssen eindeutig am selben SHA und mit erwartetem App-Ursprung vorliegen.",
          "refs": []
        },
        {
          "stage": "MERGE",
          "state": "VERIFIED",
          "reason": "Referenzierte Quellen auf dem frisch gelesenen Main; keine Aussage über spätere offene PRs.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/commit/d3c0e817073871afaca811d72695f47b6bf64f09"
          ]
        },
        {
          "stage": "DEPLOYMENT",
          "state": "NOT_PROVEN",
          "reason": "Kein autorisierter komponentenspezifischer Provider-Deploy-/Image-Readback. Health-SHA genügt nicht.",
          "refs": []
        },
        {
          "stage": "RUNTIME",
          "state": "NOT_PROVEN",
          "reason": "Kein vollständiger Engine-Abnahme-Receipt aus der geschützten CAI-EIF-Schnittstelle.",
          "refs": []
        }
      ],
      "sources": [
        {
          "path": "scripts/growth/growth-intelligence-drafts.mjs",
          "sha": "8a75c4d15ea27123ec4ec0c317aca334899788c2",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/growth/growth-intelligence-drafts.mjs"
        }
      ],
      "progress": {
        "verified": 2,
        "required": 5,
        "unknown": 3,
        "percent": 40,
        "status": "PARTIAL",
        "fullAcceptance": false
      },
      "contract": "packages/eif-product/enterpriseBlueprint.ts",
      "contractUrl": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/packages/eif-product/enterpriseBlueprint.ts",
      "acceptance": [
        "Quellumfang gemäß MODULE_CATALOG und Root-/Registry-Bindung",
        "Alle aktiven Pflichtchecks am selben Komponenten-SHA",
        "Aktuelle Main-Integration oder explizit bestätigter Kandidaten-Merge",
        "Komponentenspezifische Deployment-/Image-Provenienz",
        "Vollständige Runtime-Abnahme mit Autoritäts- und Sicherheitsnachweisen"
      ],
      "declaredBlockers": []
    },
    {
      "id": "VIE",
      "name": "VIE",
      "subtitle": "Visual Intelligence",
      "sourceSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "mainSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "criteria": [
        {
          "stage": "CODE",
          "state": "VERIFIED",
          "reason": "Vertraglich referenzierte Quellen vorhanden; belegt Quellumfang, keine vollständige Funktionsabnahme.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/growth/growth-intelligence-image-drafts.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/shared/hub-branding.mjs"
          ]
        },
        {
          "stage": "CI",
          "state": "NOT_PROVEN",
          "reason": "Alle Pflichtchecks müssen eindeutig am selben SHA und mit erwartetem App-Ursprung vorliegen.",
          "refs": []
        },
        {
          "stage": "MERGE",
          "state": "VERIFIED",
          "reason": "Referenzierte Quellen auf dem frisch gelesenen Main; keine Aussage über spätere offene PRs.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/commit/d3c0e817073871afaca811d72695f47b6bf64f09"
          ]
        },
        {
          "stage": "DEPLOYMENT",
          "state": "NOT_PROVEN",
          "reason": "Kein autorisierter komponentenspezifischer Provider-Deploy-/Image-Readback. Health-SHA genügt nicht.",
          "refs": []
        },
        {
          "stage": "RUNTIME",
          "state": "NOT_PROVEN",
          "reason": "Kein vollständiger Engine-Abnahme-Receipt aus der geschützten CAI-EIF-Schnittstelle.",
          "refs": []
        }
      ],
      "sources": [
        {
          "path": "scripts/growth/growth-intelligence-image-drafts.mjs",
          "sha": "3ef4a734a489a802210a7a03da8b518b21139b51",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/growth/growth-intelligence-image-drafts.mjs"
        },
        {
          "path": "shared/hub-branding.mjs",
          "sha": "7561e6f024a538d175a6e2fd3b4f2eb0d7666cc7",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/shared/hub-branding.mjs"
        }
      ],
      "progress": {
        "verified": 2,
        "required": 5,
        "unknown": 3,
        "percent": 40,
        "status": "PARTIAL",
        "fullAcceptance": false
      },
      "contract": "packages/eif-product/enterpriseBlueprint.ts",
      "contractUrl": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/packages/eif-product/enterpriseBlueprint.ts",
      "acceptance": [
        "Quellumfang gemäß MODULE_CATALOG und Root-/Registry-Bindung",
        "Alle aktiven Pflichtchecks am selben Komponenten-SHA",
        "Aktuelle Main-Integration oder explizit bestätigter Kandidaten-Merge",
        "Komponentenspezifische Deployment-/Image-Provenienz",
        "Vollständige Runtime-Abnahme mit Autoritäts- und Sicherheitsnachweisen"
      ],
      "declaredBlockers": []
    },
    {
      "id": "SOCIAL",
      "name": "Social Platform Engine",
      "subtitle": "Content, Assets & Distribution",
      "sourceSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "mainSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "criteria": [
        {
          "stage": "CODE",
          "state": "VERIFIED",
          "reason": "Vertraglich referenzierte Quellen vorhanden; belegt Quellumfang, keine vollständige Funktionsabnahme.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Contracts/MediaProject.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Contracts/MediaProjectValidation.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Editing/MediaProjectEditing.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Editing/MediaStudioTemplates.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Visualization/PlanningVisual.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Visualization/D3PlanningVisualAdapter.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Visualization/PlanningVisualMediaProjectAdapter.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Publishing/MediaProjectPublisherBridge.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/contentEngine.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/growth-ai-gateway.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/contentSocialPackage.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/socialPublisherAdapter.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/contentSocialAttribution.ts",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-adapter.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-store.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-publish.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-execution.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-readback.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-external-readback.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/asset-readback.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/oauth-callback.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/media/capital_ai_media.py",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/media/render_content_assets.py",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-media-tool-admission.yaml",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/docs/licenses/SOCIAL-MEDIA-ENGINE-PRODUCT-LICENSE.md",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/finance-social-market-source-target-manifest.json",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-tool-license-evidence-20261006.json",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/docs/licenses/SOCIAL-MEDIA-ENGINE-THIRD-PARTY-NOTICES.md",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/deploy/social-media/ffmpeg-build-profile.json",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-renderer-worker-evidence-20261008.json",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-core-port-provenance-20261008.json",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-publishing-cutover-provenance-20261008.json",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/public/branding/asset-pack/meta/social-render-tokens.json",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/supabase/migrations/20261008113000_social_provider_store.sql",
            "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/social-provider-db-smoke.sh"
          ]
        },
        {
          "stage": "CI",
          "state": "NOT_PROVEN",
          "reason": "Alle Pflichtchecks müssen eindeutig am selben SHA und mit erwartetem App-Ursprung vorliegen.",
          "refs": []
        },
        {
          "stage": "MERGE",
          "state": "VERIFIED",
          "reason": "Referenzierte Quellen auf dem frisch gelesenen Main; keine Aussage über spätere offene PRs.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/commit/d3c0e817073871afaca811d72695f47b6bf64f09"
          ]
        },
        {
          "stage": "DEPLOYMENT",
          "state": "NOT_PROVEN",
          "reason": "Kein autorisierter komponentenspezifischer Provider-Deploy-/Image-Readback. Health-SHA genügt nicht.",
          "refs": []
        },
        {
          "stage": "RUNTIME",
          "state": "NOT_PROVEN",
          "reason": "Kein vollständiger Engine-Abnahme-Receipt aus der geschützten CAI-EIF-Schnittstelle.",
          "refs": []
        }
      ],
      "sources": [
        {
          "path": "src/platform/SocialMediaEngine/Contracts/MediaProject.ts",
          "sha": "0a1245ba19b120992637d26a0c7a226383d2f2ed",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Contracts/MediaProject.ts"
        },
        {
          "path": "src/platform/SocialMediaEngine/Contracts/MediaProjectValidation.ts",
          "sha": "633c8d9ec9c42b99063a16e31e8f9d669f84c377",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Contracts/MediaProjectValidation.ts"
        },
        {
          "path": "src/platform/SocialMediaEngine/Editing/MediaProjectEditing.ts",
          "sha": "68896b533d7c974aa499dc27ccabe9b60d8683d6",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Editing/MediaProjectEditing.ts"
        },
        {
          "path": "src/platform/SocialMediaEngine/Editing/MediaStudioTemplates.ts",
          "sha": "805c7b79af1c183f694fe63ee1a17dc1a325937a",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Editing/MediaStudioTemplates.ts"
        },
        {
          "path": "src/platform/SocialMediaEngine/Visualization/PlanningVisual.ts",
          "sha": "f2de63c8d9ad3e792f5fe98129325384240ce23f",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Visualization/PlanningVisual.ts"
        },
        {
          "path": "src/platform/SocialMediaEngine/Visualization/D3PlanningVisualAdapter.ts",
          "sha": "f92cb1802d0440100cb8741a045b3509d2df658d",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Visualization/D3PlanningVisualAdapter.ts"
        },
        {
          "path": "src/platform/SocialMediaEngine/Visualization/PlanningVisualMediaProjectAdapter.ts",
          "sha": "c3098cd132b1cf6841c280156a17b145faf33b31",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Visualization/PlanningVisualMediaProjectAdapter.ts"
        },
        {
          "path": "src/platform/SocialMediaEngine/Publishing/MediaProjectPublisherBridge.ts",
          "sha": "1b4d993b1f60a0a1940aaf261f3626c73ae6e1c4",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/platform/SocialMediaEngine/Publishing/MediaProjectPublisherBridge.ts"
        },
        {
          "path": "src/contracts/contentEngine.ts",
          "sha": "a147f3427536d86ad05aca8adc442ac8d340e454",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/contentEngine.ts"
        },
        {
          "path": "server/growth-ai-gateway.ts",
          "sha": "de880156cdd958396145eae6e6e319dbdcf36ede",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/growth-ai-gateway.ts"
        },
        {
          "path": "src/contracts/contentSocialPackage.ts",
          "sha": "e3af1aafa890b0cd66cd0aa764a3b45126845070",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/contentSocialPackage.ts"
        },
        {
          "path": "src/contracts/socialPublisherAdapter.ts",
          "sha": "81b71cd600b7c72e9adb8fddc7ef3bff862f9622",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/socialPublisherAdapter.ts"
        },
        {
          "path": "src/contracts/contentSocialAttribution.ts",
          "sha": "fbe35a953897a79d11b01ad01f4809b514388477",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/src/contracts/contentSocialAttribution.ts"
        },
        {
          "path": "server/social-media/provider-adapter.mjs",
          "sha": "86234e6ddb98caeedf41a04fddf75179b2b75150",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-adapter.mjs"
        },
        {
          "path": "server/social-media/provider-store.mjs",
          "sha": "e21074659e97db9e5131d9f5306f9e5d2ed0983d",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-store.mjs"
        },
        {
          "path": "server/social-media/provider-publish.mjs",
          "sha": "95e723a40e01caf353419e7850d7479e76a796a2",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-publish.mjs"
        },
        {
          "path": "server/social-media/provider-execution.mjs",
          "sha": "35e17e064523beb0df156382add704cd5e67cf3c",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-execution.mjs"
        },
        {
          "path": "server/social-media/provider-readback.mjs",
          "sha": "06be79735c4c3072aac8cd442b8507e5614e33c8",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-readback.mjs"
        },
        {
          "path": "server/social-media/provider-external-readback.mjs",
          "sha": "02eed5d20db8f739b48ddf41f43e4531a3fd0920",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/provider-external-readback.mjs"
        },
        {
          "path": "server/social-media/asset-readback.mjs",
          "sha": "3bbe75fe3cb2122209ffe8a64e7b2c590b0d21b0",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/asset-readback.mjs"
        },
        {
          "path": "server/social-media/oauth-callback.mjs",
          "sha": "5de4a966ee7324a1af05dc8d1b0db584cf01df62",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/server/social-media/oauth-callback.mjs"
        },
        {
          "path": "scripts/media/capital_ai_media.py",
          "sha": "dbf87b66d5827373ee69a4e7d5952a447d337a68",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/media/capital_ai_media.py"
        },
        {
          "path": "scripts/media/render_content_assets.py",
          "sha": "14cc8758bc7169e2cfab81b55b08e81fea3f26bf",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/media/render_content_assets.py"
        },
        {
          "path": "CAPITAL-AI-GROWTH/social-media-tool-admission.yaml",
          "sha": "838ebf94fe52828728286540d3ae3cba2196e2b8",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-media-tool-admission.yaml"
        },
        {
          "path": "docs/licenses/SOCIAL-MEDIA-ENGINE-PRODUCT-LICENSE.md",
          "sha": "58c09eed0a7344edf72dcff33d21e247c2812436",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/docs/licenses/SOCIAL-MEDIA-ENGINE-PRODUCT-LICENSE.md"
        },
        {
          "path": "CAPITAL-AI-GROWTH/finance-social-market-source-target-manifest.json",
          "sha": "528f1fafccdce1581526d3635ead57f9a73750e2",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/finance-social-market-source-target-manifest.json"
        },
        {
          "path": "CAPITAL-AI-GROWTH/social-tool-license-evidence-20261006.json",
          "sha": "a79aab5b67144893f84f96c89d9917cfa4caa822",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-tool-license-evidence-20261006.json"
        },
        {
          "path": "docs/licenses/SOCIAL-MEDIA-ENGINE-THIRD-PARTY-NOTICES.md",
          "sha": "a703709c978d54bdf8e863353dfced791f6c1d14",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/docs/licenses/SOCIAL-MEDIA-ENGINE-THIRD-PARTY-NOTICES.md"
        },
        {
          "path": "deploy/social-media/ffmpeg-build-profile.json",
          "sha": "718d984009742036b9a15755632fc29740e51a92",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/deploy/social-media/ffmpeg-build-profile.json"
        },
        {
          "path": "CAPITAL-AI-GROWTH/social-renderer-worker-evidence-20261008.json",
          "sha": "c3ca965461adf91cb5ddcbbff462fad511a0b490",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-renderer-worker-evidence-20261008.json"
        },
        {
          "path": "CAPITAL-AI-GROWTH/social-core-port-provenance-20261008.json",
          "sha": "a43dae4361fdccb102dca9a1bbc73de9937b1349",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-core-port-provenance-20261008.json"
        },
        {
          "path": "CAPITAL-AI-GROWTH/social-publishing-cutover-provenance-20261008.json",
          "sha": "6f20fad4c525c86723c4134b71ef424c1c40251a",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-publishing-cutover-provenance-20261008.json"
        },
        {
          "path": "public/branding/asset-pack/meta/social-render-tokens.json",
          "sha": "bef7b2393ba09e6fd0671450786c320147ae233a",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/public/branding/asset-pack/meta/social-render-tokens.json"
        },
        {
          "path": "supabase/migrations/20261008113000_social_provider_store.sql",
          "sha": "e3ed81d80bcc73f35a261a7165068213ab4b2153",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/supabase/migrations/20261008113000_social_provider_store.sql"
        },
        {
          "path": "scripts/social-provider-db-smoke.sh",
          "sha": "dc932c970f903d35e8e40529d35f9d9a2510c636",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/scripts/social-provider-db-smoke.sh"
        }
      ],
      "progress": {
        "verified": 2,
        "required": 5,
        "unknown": 3,
        "percent": 40,
        "status": "BLOCKED",
        "fullAcceptance": false
      },
      "contract": "CAPITAL-AI-GROWTH/social-engine-completion-gate.json",
      "contractUrl": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/CAPITAL-AI-GROWTH/social-engine-completion-gate.json",
      "acceptance": [
        "All required Social runtime artifacts exist in the target architecture.",
        "All deterministic renderer artifacts exist and their license/build gates are admitted.",
        "Required license/provenance/cutover evidence artifacts exist.",
        "Social tool license evidence status is explicitly POINT_4_PASS.",
        "Provider activation, when requested, is backed by current scope/API/rights and completion-readback evidence.",
        "Work package no longer declares the Finance scoring/data follow-up BLOCKED.",
        "No missing, failed or partial evidence is represented as PASS."
      ],
      "declaredBlockers": [
        "Point 4 remains fail-closed by explicit owner instruction; social-tool license evidence is not POINT_4_PASS.",
        "Social Core and deterministic renderer are implemented on stacked PR #302; latest terminal Docker/renderer CI remains to be evaluated.",
        "Publishing/distribution code cutover is implemented on the current stacked branch by converging Finance semantics into existing Capital-AI authorities; provider defaults remain IMPLEMENTED_DISABLED.",
        "No provider has been enabled or externally published by this work.",
        "Finance scoring/data follow-up remains blocked until Social completion PASS.",
        "Social publisher adapters remain IMPLEMENTED_DISABLED and POINT_4 remains BLOCKED."
      ]
    },
    {
      "id": "AB",
      "name": "A ↔ B Transport",
      "subtitle": "Authentifizierter Pilot",
      "pr": 1229,
      "extra": [
        "shared/cai-act-events.mjs",
        "server/cai-act-events.test.mjs"
      ],
      "sourceSha": "14fa875ab576b31f34635df603a1eb0feab756be",
      "mainSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
      "criteria": [
        {
          "stage": "CODE",
          "state": "VERIFIED",
          "reason": "Vertraglich referenzierte Quellen vorhanden; belegt Quellumfang, keine vollständige Funktionsabnahme.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/blob/14fa875ab576b31f34635df603a1eb0feab756be/shared/cai-act-events.mjs",
            "https://github.com/SvenKulessa/Capital-AI/blob/14fa875ab576b31f34635df603a1eb0feab756be/server/cai-act-events.test.mjs"
          ]
        },
        {
          "stage": "CI",
          "state": "VERIFIED",
          "reason": "Docker Security Gate, Domain Governance und CodeQL am exakten SHA erfolgreich.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/runs/151022530332",
            "https://github.com/SvenKulessa/Capital-AI/runs/151022530570",
            "https://github.com/SvenKulessa/Capital-AI/runs/151022690249"
          ]
        },
        {
          "stage": "MERGE",
          "state": "BLOCKED",
          "reason": "Kandidat ist nicht gemergt.",
          "refs": [
            "https://github.com/SvenKulessa/Capital-AI/pull/1229"
          ]
        },
        {
          "stage": "DEPLOYMENT",
          "state": "NOT_PROVEN",
          "reason": "Kein autorisierter komponentenspezifischer Provider-Deploy-/Image-Readback. Health-SHA genügt nicht.",
          "refs": []
        },
        {
          "stage": "RUNTIME",
          "state": "NOT_PROVEN",
          "reason": "Getrennte Zielchats, Live-Roundtrip und ausgeführter ACK fehlen.",
          "refs": []
        }
      ],
      "sources": [
        {
          "path": "shared/cai-act-events.mjs",
          "sha": "20331096d886f5827de442026c0db744a9100f1b",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/14fa875ab576b31f34635df603a1eb0feab756be/shared/cai-act-events.mjs"
        },
        {
          "path": "server/cai-act-events.test.mjs",
          "sha": "b6b835c38d345f43b3cd39c660c048efe84f0a95",
          "state": "VERIFIED",
          "url": "https://github.com/SvenKulessa/Capital-AI/blob/14fa875ab576b31f34635df603a1eb0feab756be/server/cai-act-events.test.mjs"
        }
      ],
      "progress": {
        "verified": 2,
        "required": 5,
        "unknown": 2,
        "percent": 40,
        "status": "BLOCKED",
        "fullAcceptance": false
      },
      "contract": "packages/eif-product/enterpriseBlueprint.ts",
      "contractUrl": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/packages/eif-product/enterpriseBlueprint.ts",
      "acceptance": [
        "Quellumfang gemäß MODULE_CATALOG und Root-/Registry-Bindung",
        "Alle aktiven Pflichtchecks am selben Komponenten-SHA",
        "Aktuelle Main-Integration oder explizit bestätigter Kandidaten-Merge",
        "Komponentenspezifische Deployment-/Image-Provenienz",
        "Vollständige Runtime-Abnahme mit Autoritäts- und Sicherheitsnachweisen"
      ],
      "declaredBlockers": []
    }
  ],
  "security": [
    {
      "id": "SEC01",
      "severity": "HIGH",
      "finding": "Fehlende authentifizierte Zielchat-Identität",
      "state": "OPEN",
      "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926",
      "observedOn": "2026-12-13"
    },
    {
      "id": "SEC02",
      "severity": "HIGH",
      "finding": "SHA256 bindet Referenz-, nicht tatsächliche Artefaktbytes",
      "state": "OPEN",
      "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926",
      "observedOn": "2026-12-13"
    },
    {
      "id": "SEC03",
      "severity": "HIGH",
      "finding": "Persistierter ACK beweist keine Chat-Ausführung/Empfang durch A",
      "state": "OPEN",
      "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926",
      "observedOn": "2026-12-13"
    },
    {
      "id": "SEC04",
      "severity": "MEDIUM",
      "finding": "Callback-Host geschützt, aber Endpoint-Bindung/HTTPS-Abnahme fehlen",
      "state": "OPEN",
      "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926",
      "observedOn": "2026-12-13"
    },
    {
      "id": "SEC05",
      "severity": "MEDIUM",
      "finding": "Race zwischen Subscription-Verifikation und Unsubscribe",
      "state": "OPEN",
      "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926",
      "observedOn": "2026-12-13"
    },
    {
      "id": "SEC06",
      "severity": "MEDIUM",
      "finding": "Fehlende Retention/Quoten/Bereinigung",
      "state": "OPEN",
      "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926",
      "observedOn": "2026-12-13"
    },
    {
      "id": "SEC07",
      "severity": "MEDIUM",
      "finding": "Commit vor Webhook ohne persistente Outbox/vollständige Recovery",
      "state": "OPEN",
      "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926",
      "observedOn": "2026-12-13"
    }
  ],
  "openPRs": [
    {
      "number": 1232,
      "title": "[CAPITAL-AI-PLATFORM] CAI-EIF Integration Control Center mit belegten Fortschrittsquoten",
      "headSha": "73a61009c43ae20d8fc2f1c9a672e3656b43e370",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1232"
    },
    {
      "number": 1231,
      "title": "[CAPITAL-AI-TRUST] ORCHESTER-Projektbindung und P0 A/B Governance konsolidieren",
      "headSha": "b0e014aeb3bfb7b6c558f252793b9537d074817d",
      "draft": false,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1231"
    },
    {
      "number": 1229,
      "title": "[CAPITAL-AI-PLATFORM] CAI-ACT MCP Events für A/B mit persistenten Claims und Ergebnis-ACK anbinden",
      "headSha": "14fa875ab576b31f34635df603a1eb0feab756be",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1229"
    },
    {
      "number": 1228,
      "title": "[CAPITAL-AI-TRUST] Restrict EDDY evidence routes and correlate A2A ACK bindings",
      "headSha": "26ecec510edb14c876c92a914c85d93524314ffe",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1228"
    },
    {
      "number": 1227,
      "title": "[CAPITAL-AI-PRODUCT] Harden revenue playbooks and B2B onboarding evidence",
      "headSha": "ccfcbdd1958762401ac6ec35fea0969744b0845c",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1227"
    },
    {
      "number": 1226,
      "title": "[CAPITAL-AI-PRODUCT] Preserve unknown GA4 Learning cohorts and coverage",
      "headSha": "18fae6a826235e4688334c6b92ce851a103c7257",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1226"
    },
    {
      "number": 1225,
      "title": "[CAPITAL-AI-TRUST] Correlate main ruleset check origins and protection drift",
      "headSha": "d3a7bf49e221a0aaa4fb4a6756cd2c9a2a9c1778",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1225"
    },
    {
      "number": 1224,
      "title": "[CAPITAL-AI-TRUST] Harden gate diagnosis workflow provenance and permissions",
      "headSha": "8366383dcb1d5d03b672fddfd0b04c95f6eb8981",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1224"
    },
    {
      "number": 1223,
      "title": "[CAPITAL-AI-PLATFORM] GA4 empty dimension compatibility",
      "headSha": "11076744fa99cac87f9cc1a0408fcbba8b088253",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1223"
    },
    {
      "number": 1222,
      "title": "[CAPITAL-AI-PLATFORM] AcodeX cleaner root and file mode hardening",
      "headSha": "ccb690ea5dff8fddf98f2806d025622c9fbd3a17",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1222"
    },
    {
      "number": 1221,
      "title": "[CAPITAL-AI-TRUST] Draft-to-ready admission for existing PR automation",
      "headSha": "e06518d1fa113798eaf8df66a43fe4b875e14b41",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1221"
    },
    {
      "number": 1220,
      "title": "[CAPITAL-AI-TRUST] GitHub-native shadow replay reservation prototype",
      "headSha": "3c3668f1293cb1f8c1cf61873e944b0154cb4f92",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1220"
    },
    {
      "number": 1219,
      "title": "[CAPITAL-AI-MARKET] EDDY Workstream E analytics enterprise routing",
      "headSha": "69679202d7eded243194b3cbee3b482be99893e3",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1219"
    },
    {
      "number": 1216,
      "title": "[CAPITAL-AI-PRODUCT] CAI-ACT isolated MCP Apps UI candidate",
      "headSha": "13aa1a146172bf0645d2210981b2ef81a08a7092",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1216"
    },
    {
      "number": 1214,
      "title": "[CAPITAL-AI-PLATFORM] Learning-Runtime- und Build-Nachweise trennen",
      "headSha": "699f18776ec1dc81b7ef5e505803d3b853e0b630",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1214"
    },
    {
      "number": 1213,
      "title": "[CAPITAL-AI-TRUST] roadmap milestone draft from PR #1201",
      "headSha": "0f5d9ce8b15dac0b98b7e3db31a47ecaddc5369b",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1213"
    },
    {
      "number": 1209,
      "title": "[CAPITAL-AI-MARKET] Vocabulary als plattformübergreifenden Karteikasten mit Pro-Freischaltung vorbereiten",
      "headSha": "81f862b6314a108075b4b56d162c32e29607c474",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1209"
    },
    {
      "number": 1206,
      "title": "[CAPITAL-AI-PRODUCT] Isolate historical YouTube demo verification",
      "headSha": "821e4b32a24e314c430ca872a12ef2d07c734625",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1206"
    },
    {
      "number": 1204,
      "title": "[CAPITAL-AI-GROWTH] Deterministic advisory brand-name scoring",
      "headSha": "b4a7077d1eb36c1ec9abeb16c7a9cbc7de158a75",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1204"
    },
    {
      "number": 1193,
      "title": "[CAPITAL-AI-TRUST] Owner-only RULESET PAT read-only audit",
      "headSha": "651d7295f412e28e5f6041f6c95c0c6f3ecda9c1",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1193"
    },
    {
      "number": 1191,
      "title": "[CAPITAL-AI-MARKET] KPI-to-ROI translator and evidence-bound reporting",
      "headSha": "dd8ac9196237afc97fb71e5ef499e2e0e350014e",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1191"
    },
    {
      "number": 1189,
      "title": "[CAPITAL-AI-TRUST] Architecture Cleaner Drive metadata E19",
      "headSha": "d7e1b95fdfa53ac4b0f91bd9981231d1a1e749b2",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1189"
    },
    {
      "number": 1187,
      "title": "[CAPITAL-AI-TRUST] combined milestone draft from PR #1173",
      "headSha": "3c33197eb0ad74d6dd90cb7193166863706a71f2",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1187"
    },
    {
      "number": 1186,
      "title": "[CAPITAL-AI-PLATFORM] Hadolint-Pilot für zwei Worker-Dockerfiles",
      "headSha": "9a566e94160bb618b291a0e466ae8d4dce397de9",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1186"
    },
    {
      "number": 1169,
      "title": "[CAPITAL-AI-PRODUCT] Owner Operations 3D work package analytics",
      "headSha": "10201e44b86f4510078a986ea0ffa7e5398f0e18",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1169"
    },
    {
      "number": 1161,
      "title": "[CAPITAL-AI-TRUST] roadmap milestone draft from PR #1159",
      "headSha": "92d53d0e1b0d61ec9dd26d48724456923284bbce",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1161"
    },
    {
      "number": 1102,
      "title": "[CAPITAL-AI-TRUST] Consolidated milestone draft — Action Intelligence, LangGraph and RAG",
      "headSha": "a89e11205b2dcf365e5eb006a91a6eba3c8a77aa",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1102"
    },
    {
      "number": 1059,
      "title": "[CAPITAL-AI-MARKET] Seeded offline Quant Research contracts and Rust/TS parity",
      "headSha": "9fbcba45ffb26fdd132f3f1c1226c29d8f801d8c",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1059"
    },
    {
      "number": 1051,
      "title": "[CAPITAL-AI-PLATFORM] Self-hosted Valkey: isolated security and recovery acceptance",
      "headSha": "988fe9085ecd516b4a749139fc21f9e8b2f9eaae",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1051"
    },
    {
      "number": 1049,
      "title": "[CAPITAL-AI-TRUST] Advisory EIF GIE policy conflict review",
      "headSha": "f780b999ec106935609bcb21df65d26fba763bec",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1049"
    },
    {
      "number": 1048,
      "title": "[CAPITAL-AI-GROWTH] Stage Learning entitlement revocation and durable tombstones",
      "headSha": "177541f991c8cc1845019934c8c0b508a4bee248",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1048"
    },
    {
      "number": 1032,
      "title": "[CAPITAL-AI-PRODUCT] Universe 7 shared brand projection candidate",
      "headSha": "9df53352c20ce42b9a0eb7ff5225d77b095b0732",
      "draft": false,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/1032"
    },
    {
      "number": 981,
      "title": "[CAPITAL-AI-PLATFORM] Open-source GitHub MCP and local browser adapters for AcodeX",
      "headSha": "7b3fc5f701d034cce57f9fa5bf339f34d2657d4b",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/981"
    },
    {
      "number": 916,
      "title": "[CAPITAL-AI-GROWTH] SmartClip Stripe-Sandbox mit Checkout-, Lizenz- und Refund-Gates",
      "headSha": "f3ac4a30996a97b1cd6ae885140c0fb714154613",
      "draft": false,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/916"
    },
    {
      "number": 914,
      "title": "[CAPITAL-AI-GROWTH] Twenty Cloud CRM – read-only Content Bridge (Salesforce-Ablösung)",
      "headSha": "36d258376c59e32d7d1d10ce60a7d76e7d679b66",
      "draft": false,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/914"
    },
    {
      "number": 913,
      "title": "[CAPITAL-AI-PLATFORM] GHCR→Render Offline-Cutover mit fail-closed Rights- und Trust-Preflight",
      "headSha": "57b4297929a1eaac631d47f8cd416ce75c43ba71",
      "draft": true,
      "url": "https://github.com/SvenKulessa/Capital-AI/pull/913"
    }
  ],
  "prInventoryComplete": true,
  "sources": [
    {
      "name": "Main",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Main-Tree",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "PR #1229",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Social-Abnahmevertrag",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "PR #1231",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Engine-Katalog",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Main-Ruleset",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "PR #1216",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Main CI",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Workflows PR #1231",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Pflichtchecks PR #1231",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Workflows PR #1229",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Pflichtchecks PR #1229",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Quellen PR #1216",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Quellen PR #1229",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Pflichtchecks PR #1216",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Workflows PR #1216",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Offene PRs Seite 1",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Render /healthz",
      "state": "PARTIAL",
      "reason": "Selbstauskunft des Health-Endpunkts; kein Engine-Abnahme-Receipt."
    },
    {
      "name": "HEAD-Readback PR #1231",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "HEAD-Readback PR #1229",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "HEAD-Readback PR #1216",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    },
    {
      "name": "Main-Readback",
      "state": "VERIFIED",
      "reason": "GitHub read-only API"
    }
  ],
  "health": {
    "state": "HTTP_RECEIVED",
    "reportedSha": "d3c0e817073871afaca811d72695f47b6bf64f09",
    "attestation": "NOT_PROVEN",
    "reason": "Selbstauskunft des Health-Endpunkts; kein Engine-Abnahme-Receipt."
  },
  "roundtrip": {
    "status": "NOT_PROVEN",
    "ack": "NOT_PROVEN",
    "targetA": "NOT_PROVEN",
    "targetB": "NOT_PROVEN",
    "source": "https://github.com/SvenKulessa/Capital-AI/pull/1229#issuecomment-7671132926"
  },
  "hosting": {
    "remaining": "NOT_PROVEN",
    "diskGb": 5,
    "note": "5 GB ist die konfigurierte Render-Disk, kein Sites-Restkontingent. Der Sites-Connector liefert keinen Kontingent-Restwert."
  },
  "activation": "HOLD",
  "privateReadback": {
    "status": "NOT_PROVEN",
    "path": "/api/profile/growth-intelligence/engine-readback",
    "reason": "Bestehender Owner-Endpunkt benötigt eigene autorisierte Sitzung. Keine Site-Cookies oder Identitäten dorthin weitergereicht."
  },
  "policy": [
    {
      "path": "AGENTS.md",
      "blob": "b6605aa83095187c30042b714ed9dbf69de8b457",
      "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/AGENTS.md"
    },
    {
      "path": ".agents/app.prompt.json",
      "blob": "3a1ab5cca7546a3d3bb838faeb6657521cc5b741",
      "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/.agents/app.prompt.json"
    },
    {
      "path": ".agents/skills/registry.json",
      "blob": "9bbee64392b4a9490521ed6716159083683e84d3",
      "url": "https://github.com/SvenKulessa/Capital-AI/blob/d3c0e817073871afaca811d72695f47b6bf64f09/.agents/skills/registry.json"
    }
  ]
};
