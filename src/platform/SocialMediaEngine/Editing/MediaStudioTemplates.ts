import {
  MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
  MEDIA_PROJECT_SCHEMA_VERSION,
  type MediaProjectV2,
} from '../Contracts/MediaProject';
import { validateMediaProjectV2 } from '../Contracts/MediaProjectValidation';
import { BRAND_OS_CONTRACT } from '../../../../shared/hub-branding.mjs';
import { BRAND_GLOBE } from '../Visualization/BrandGlobeSpec';
import {
  MEDIA_STUDIO_CANVAS_PRESETS,
  type MediaStudioCanvasPreset,
} from './MediaProjectEditing';

export interface CreateMediaStudioProjectOptions {
  title?: string;
  slug?: string;
  aspectRatio?: MediaStudioCanvasPreset;
  durationSeconds?: number;
}

function assertValid(project: MediaProjectV2, templateName: string): MediaProjectV2 {
  const validation = validateMediaProjectV2(project);
  if (!validation.ok) {
    throw new Error(`${templateName} template is invalid: ${validation.errors.map((error) => error.code).join(', ')}`);
  }
  return project;
}

export function createCapitalAiMediaStudioProject(
  options: CreateMediaStudioProjectOptions = {},
): MediaProjectV2 {
  const fps = 30;
  const durationSeconds = Math.min(60, Math.max(5, Math.round(options.durationSeconds ?? 30)));
  const aspectRatio = options.aspectRatio ?? '16:9';

  return assertValid({
    schemaVersion: MEDIA_PROJECT_SCHEMA_VERSION,
    projectId: 'capital-ai-media-studio-draft',
    slug: options.slug ?? 'capital-ai-media-studio-draft',
    title: options.title ?? 'CAPITAL-AI Media Studio Draft',
    description: 'Deterministic draft project created by the CAPITAL-AI Media Studio MVP.',
    timebase: { numerator: fps, denominator: 1 },
    canvas: structuredClone(MEDIA_STUDIO_CANVAS_PRESETS[aspectRatio]),
    durationFrames: durationSeconds * fps,
    tracks: [
      {
        id: 'graphics-main',
        kind: 'graphics',
        name: 'Primary Story',
        enabled: true,
        layers: [
          {
            id: 'scene-01',
            kind: 'scene',
            name: 'Opening Scene',
            enabled: true,
            range: { startFrame: 0, durationFrames: durationSeconds * fps },
            kicker: 'CAPITAL-AI',
            title: 'QUANTITATIVE INTELLIGENCE',
            body: 'DATA → EVIDENCE → MODELS → RISK → INTELLIGENCE',
            disclaimer: 'Draft preview. Human approval is required before publication.',
          },
        ],
      },
    ],
    assets: [],
    transitions: [],
    renderRecipe: {
      templateId: 'capital-ai-media-studio',
      templateVersion: '1.1.0',
      rendererProfile: 'media-project-v2-preview',
      brandTokenSource: MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
      brandTextMode: 'deterministic',
      networkPolicy: 'offline',
      publishReady: false,
    },
    source: {
      type: 'manual',
      reference: 'media-studio',
    },
    disclosure: {
      defaultDisclaimer: 'Draft preview. Human approval is required before publication.',
      requireAtProjectEdges: true,
    },
    metadata: {
      editor: 'capital-ai-media-studio-mvp',
      draftOnly: true,
      universeIdentity: 'CAPITAL_AI_UNIVERSE@1',
      universeBrandContract: BRAND_OS_CONTRACT,
      visualRule: 'ALL_SEVEN_COLORS_PER_VISUAL',
      podcastCoverRenderer: 'scripts/media/capital_ai_media.py:render_brand_card',
    },
  }, 'Media Studio');
}

/**
 * Canonical coupon-promo draft. It deliberately reuses MediaProjectV2 and the
 * same design-token authority as every other Social Media Engine render.
 * Branding Manifest v6.2 is therefore inherited from the canonical token source:
 * Dark Black + AIF Gold lead generic content; Cyan is reserved for semantic data visualization.
 * No generative image is a template authority for this campaign.
 */
export function createCapitalAiProTrialCouponProject(
  options: CreateMediaStudioProjectOptions = {},
): MediaProjectV2 {
  const fps = 30;
  const durationSeconds = Math.min(30, Math.max(5, Math.round(options.durationSeconds ?? 12)));
  const aspectRatio = options.aspectRatio ?? '1:1';

  return assertValid({
    schemaVersion: MEDIA_PROJECT_SCHEMA_VERSION,
    projectId: 'capital-ai-pro-trial-coupon-draft',
    slug: options.slug ?? 'capital-ai-pro-trial-coupon',
    title: options.title ?? 'CAPITAL-AI · 3 Tage Trial Pro Abonnement',
    description: 'Brand-controlled coupon promo draft for the three-day Pro trial campaign.',
    timebase: { numerator: fps, denominator: 1 },
    canvas: structuredClone(MEDIA_STUDIO_CANVAS_PRESETS[aspectRatio]),
    durationFrames: durationSeconds * fps,
    tracks: [
      {
        id: 'graphics-main',
        kind: 'graphics',
        name: 'Coupon Promo',
        enabled: true,
        layers: [
          {
            id: 'coupon-scene-01',
            kind: 'scene',
            name: '3 Tage Trial',
            enabled: true,
            range: { startFrame: 0, durationFrames: durationSeconds * fps },
            kicker: 'CAPITAL-AI · COUPON PROMO',
            title: '3 TAGE TRIAL · PRO ABONNEMENT',
            body: 'Pro drei Tage testen · Enterprise Universum Scorer · CAPITAL-AI',
            disclaimer: 'Nur Informations- und Bildungszwecke. Keine Anlageberatung oder Empfehlung. Bedingungen des Angebots beachten.',
          },
        ],
      },
    ],
    assets: [],
    transitions: [],
    renderRecipe: {
      templateId: 'capital-ai-pro-trial-coupon',
      templateVersion: '1.1.0',
      rendererProfile: 'media-project-v2-preview',
      brandTokenSource: MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
      brandTextMode: 'deterministic',
      networkPolicy: 'offline',
      publishReady: false,
    },
    source: {
      type: 'manual',
      reference: 'media-studio/coupon-promo/pro-trial-3d',
    },
    disclosure: {
      defaultDisclaimer: 'Nur Informations- und Bildungszwecke. Keine Anlageberatung oder Empfehlung. Bedingungen des Angebots beachten.',
      requireAtProjectEdges: true,
    },
    metadata: {
      editor: 'capital-ai-media-studio-mvp',
      draftOnly: true,
      campaign: 'pro-trial-3d',
      designAuthority: MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
      universeIdentity: 'CAPITAL_AI_UNIVERSE@1',
      universeBrandContract: BRAND_OS_CONTRACT,
      visualRule: 'ALL_SEVEN_COLORS_PER_VISUAL',
    },
  }, 'Pro Trial Coupon');
}


/**
 * An editable, rights-safe homepage product-video story for the native Social
 * Media Engine. Scenes are fully local and renderable without LLM calls.
 * Gemini is the requested voice provider, NOT an attached/generated recording.
 * An audio layer may only be added after a real authenticated synthesis readback,
 * verified asset digest, quota evidence and the existing approval workflow.
 */
/** Versioned image and vector identity for owner-reviewed MediaProject drafts. */
export const CAPITAL_AI_UNIVERSE_BRAND_ASSETS = Object.freeze({
  desktop: 'public/branding/universe/hero-universe-desktop.webp',
  tablet: 'public/branding/universe/hero-universe-tablet.webp',
  mobile: 'public/branding/universe/hero-universe-mobile.webp',
  globe: 'public/branding/universe/hero-universe-globe.webp',
  vector: 'public/branding/universe/hero-universe-orbit.svg',
  website: 'https://capital-ai.online',
  accentGold: '#F5C453',
  license: 'docs/licenses/CAPITAL-AI-UNIVERSE-HERO-20261015.md',
});

export const CAPITAL_AI_LANDING_VOICEOVER_DE = [
  'CAPITAL-AI. Analysen verstehen, statt fremden Signalen blind zu folgen.',
  'Eine vernetzte Welt der Daten, mit transparenten Methoden und nachvollziehbaren Modellen.',
  'Entdecke Blueprint-Bundles für Scoring, Datenmodelle und dokumentierte Analyseabläufe.',
  'Alle gezeigten Scores sind synthetische Demodaten. Keine Live-Signale und keine Anlageberatung.',
  'Blueprint-Vorschau und Learning Portal auf capital-ai.online entdecken.',
].join(' ');

/**
 * Client-safe TTS request that can be passed to the existing server-only
 * createGeminiTtsDraft(request, verifiedApproval, runtimeEnv). Never calls
 * the provider or places its key into browser bundles.
 */
export function createCapitalAiLandingGeminiTtsRequest() {
  return {
    text: CAPITAL_AI_LANDING_VOICEOVER_DE,
    voice: 'Kore',
    style: 'Professional, clear German narration. Calm, warm and factual, with deliberate pauses.',
    maxAudioSeconds: 30,
  } as const;
}

export function createCapitalAiLandingBlueprintVideoProject(): MediaProjectV2 {
  const fps = 30;
  const sceneSeconds = 6;
  const chapters = [
    {
      kicker: 'CAPITAL-AI / HOMEPAGE',
      title: 'MARKTDATEN VERSTEHEN',
      body: 'Finanzanalyse und Methoden verständlich erleben.',
    },
    {
      kicker: 'DESIGN / SEVEN-COLOR UNIVERSE',
      title: 'GLOBALE PERSPEKTIVEN',
      body: 'Cyan · Violett · Gold · Pink · Rosé · Blau · Grün. Originale Datenorbits.'
    },
    {
      kicker: 'CAPITAL-AI / BLUEPRINT BUNDLES',
      title: 'MATHEMATIK ALS PRODUKT',
      body: 'Scoring-Playbooks · Datenmodelle · Evidence · Lernpfade.',
    },
    {
      kicker: 'DEMO / FINANCIAL DISCLOSURE',
      title: 'SCORES SIND DEMODATEN',
      body: 'Synthetische Beispielwerte. Keine Live-Signale oder Performanceversprechen.',
    },
    {
      kicker: 'CAPITAL-AI / NEXT STEP',
      title: 'BLUEPRINTS ENTDECKEN',
      body: 'capital-ai.online/marketscreener/dokumentation · Produktvorschau',
    },
  ] as const;
  const durationFrames = chapters.length * sceneSeconds * fps;
  return assertValid({
    schemaVersion: MEDIA_PROJECT_SCHEMA_VERSION,
    projectId: 'capital-ai-landing-blueprint-video-20261011',
    slug: 'capital-ai-landing-blueprint-video',
    title: 'CAPITAL-AI · Homepage und Blueprint-Bundles',
    description: 'Fünfteiliger, editierbarer 30s-Produktvideo-Entwurf mit originalem Earth-Asset und transparenten Demo-Claims.',
    contentPackageId: 'capital-ai-homepage-blueprint-20261011',
    timebase: { numerator: fps, denominator: 1 },
    canvas: structuredClone(MEDIA_STUDIO_CANVAS_PRESETS['16:9']),
    durationFrames,
    tracks: [
      {
        id: 'landing-earth-artwork',
        kind: 'video',
        enabled: true,
        layers: [{
          id: 'landing-earth-image',
          kind: 'image',
          enabled: true,
          assetRefId: 'landing-earth-reference',
          fit: 'contain',
          range: { startFrame: 0, durationFrames },
        }],
      },
      {
        id: 'landing-scenes',
        kind: 'graphics',
        name: 'Homepage Product Story',
        enabled: true,
        layers: chapters.map((chapter, index) => ({
          id: 'landing-scene-' + String(index + 1).padStart(2, '0'),
          kind: 'scene' as const,
          enabled: true,
          range: { startFrame: index * sceneSeconds * fps, durationFrames: sceneSeconds * fps },
          ...chapter,
          disclaimer: 'DEMO-DATEN · Keine Anlageberatung. Keine Live-Marktdaten oder Kaufzusage.',
        })),
      },
    ],
    assets: [{
      id: 'landing-earth-reference',
      kind: 'image',
      sourceType: 'local-file',
      reference: `public${BRAND_GLOBE.asset}`,
      sha256: BRAND_GLOBE.assetSha256,
      mimeType: 'image/webp',
    }],
    transitions: [],
    renderRecipe: {
      templateId: 'capital-ai-landing-blueprint-promo',
      templateVersion: '1.0.0',
      rendererProfile: 'media-project-v2-preview',
      brandTokenSource: MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
      brandTextMode: 'deterministic',
      networkPolicy: 'offline',
      publishReady: false,
    },
    source: { type: 'manual', reference: 'frontend/src/components/Hero.tsx' },
    disclosure: {
      defaultDisclaimer: 'DEMO-DATEN · Keine Anlageberatung. Keine Live-Marktdaten oder Kaufzusage.',
      requireAtProjectEdges: true,
    },
    metadata: {
      campaign: 'homepage-blueprint-bundles',
      editor: 'capital-ai-media-studio-mvp',
      universeIdentity: 'CAPITAL_AI_UNIVERSE@1',
      universeBrandContract: BRAND_OS_CONTRACT,
      visualRule: 'ALL_SEVEN_COLORS_PER_VISUAL',
      audioProviderRequested: 'GEMINI',
      audioStatus: 'NOT_PROVEN',
      voiceoverLanguage: 'de-DE',
      voiceoverText: CAPITAL_AI_LANDING_VOICEOVER_DE,
      narrationAttached: false,
      geminiTtsGateway: 'server/growth-ai-gateway.ts:createGeminiTtsDraft',
      geminiTtsRequest: createCapitalAiLandingGeminiTtsRequest(),
      humanApprovalRequired: true,
      draftOnly: true,
      sourceRepository: 'SvenKulessa/FRONTEND',
    },
  }, 'Homepage Blueprint Video');
}

/**
 * Four owner-authored Chartanalyse Masterclass chapter openings without Buddy sidebars.
 * Preview-only, zero-provider, and intentionally distinct from long-form masters.
 * Uses the exact same native MediaProjectV2 SocialMediaEngine contract and
 * single source of branding tokens as every other Media Studio candidate.
 */
export const CAPITAL_AI_MASTERCLASS_EPISODES = Object.freeze([
  {
    chapter: 1,
    slug: 'chartanalyse-grundlagen',
    title: 'CHARTANALYSE: GRUNDLAGEN',
    description: 'OHLC, Kerzen und erste Kursanalyse',
    spokenIntroduction: 'Kapitel eins: Chartanalyse Grundlagen. Wir lernen Kerzen, OHLC und die erste systematische Kursanalyse.',
  },
  {
    chapter: 2,
    slug: 'realitaetscheck-chartanalyse',
    title: 'REALITÄTSCHECK CHARTANALYSE',
    description: 'Trendlinien, Zonen und Fehlmuster',
    spokenIntroduction: 'Kapitel zwei: Realitätscheck Chartanalyse. Wir betrachten Trendlinien, Unterstützungen und typische Fehlsignale.',
  },
  {
    chapter: 3,
    slug: 'trend-volumen-ausbrueche',
    title: 'TREND, VOLUMEN UND AUSBRÜCHE',
    description: 'Aktivität, Signale und Kontext',
    spokenIntroduction: 'Kapitel drei: Trend, Volumen und Ausbrüche. Wir prüfen Aktivität und Zusammenhänge statt vorschneller Signale.',
  },
  {
    chapter: 4,
    slug: 'zeitrahmen-und-zoom',
    title: 'ZEITRAHMEN UND ZOOM',
    description: 'Zeitebenen, Kontext und Replay',
    spokenIntroduction: 'Kapitel vier: Zeitrahmen und Zoom. Wir vergleichen Kursbewegungen in mehreren Zeitebenen und achten auf den Kontext.',
  },
] as const);

/**
 * Native 2.5-second silent visual intro project for any reviewed chapter.
 * Audio is metadata/script only: a separate provenance- and listening-reviewed
 * voiceover asset is required before publication. No TTS or provider calls.
 */
export function createCapitalAiMasterclassChapterIntroProject(chapter: 1 | 2 | 3 | 4): MediaProjectV2 {
  const episode = CAPITAL_AI_MASTERCLASS_EPISODES.find((candidate) => candidate.chapter === chapter);
  if (!episode) throw new Error('Invalid masterclass chapter');
  const fps = 30;
  const seconds = 2.5;
  const disclaimer = 'Bildungsinhalt von CAPITAL-AI. Keine Anlageberatung.';
  const base = createCapitalAiMediaStudioProject({
    title: `CAPITAL-AI Masterclass ${chapter}: ${episode.title}`,
    slug: `capital-ai-masterclass-k${String(chapter).padStart(2, '0')}`,
    aspectRatio: '16:9',
    durationSeconds: seconds,
  });
  return assertValid({
    ...base,
    projectId: `capital-ai-masterclass-intro-k${String(chapter).padStart(2, '0')}-v3`, 
    description: `Kapitel ${chapter} – Entwurf. K1 Style-Referenz: Gold, Navy, breite Folienfläche, URL.`, 
    durationFrames: seconds * fps,
    tracks: [{
      id: 'masterclass-graphics',
      kind: 'graphics',
      name: 'CAPITAL-AI Masterclass Opening',
      enabled: true,
      layers: [{
        id: `masterclass-k${String(chapter).padStart(2, '0')}-scene`,
        kind: 'scene',
        name: 'Kapitel Einleitung',
        enabled: true,
        range: { startFrame: 0, durationFrames: seconds * fps },
        kicker: `CAPITAL-AI · MASTERCLASS · KAPITEL ${String(chapter).padStart(2, '0')}`,
        title: episode.title,
        body: `${episode.description} · https://capital-ai.online`,
        disclaimer,
      }],
    }],
    renderRecipe: {
      templateId: 'capital-ai-masterclass-chapter-intro',
      templateVersion: '3.0.0',
      rendererProfile: 'media-project-v2-preview',
      brandTokenSource: MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
      brandTextMode: 'deterministic',
      networkPolicy: 'offline',
      publishReady: false,
    },
    source: { type: 'manual', reference: 'GROWTH/Chartanalyse/Masterclass chapter 01 approved look' },
    disclosure: {
      defaultDisclaimer: disclaimer,
      requireAtProjectEdges: true,
    },
    metadata: {
      editor: 'capital-ai-media-studio-mvp',
      campaign: 'chartanalyse-masterclass-v2',
      chapter,
      designAuthority: MEDIA_PROJECT_BRAND_TOKEN_SOURCE,
      universeIdentity: 'CAPITAL_AI_UNIVERSE@1',
      universeBrandContract: BRAND_OS_CONTRACT,
      visualRule: 'ALL_SEVEN_COLORS_PER_VISUAL',
      podcastCoverRenderer: 'scripts/media/capital_ai_media.py:render_brand_card',
      chapterOneStyleReference: true,
      website: 'https://capital-ai.online',
      audioSource: 'original-source-track-only',
      syntheticIntroAllowed: false,
      sidePanelVisible: false,
      endCardHoldSeconds: 8,
      audioEditPolicy: 'keep-complete-available-source-phrases',
      audioStatus: 'REVIEW_REQUIRED',
      publishReady: false,
      draftOnly: true,
    },
  }, 'Masterclass Intro');
}

/** Eight-second silent end-card contract: no JaJa, no third-party footer. */
export function createCapitalAiMasterclassChapterOutroProject(chapter: 1 | 2 | 3 | 4): MediaProjectV2 {
  const intro = createCapitalAiMasterclassChapterIntroProject(chapter);
  const durationFrames = 8 * 30;
  return assertValid({
    ...intro,
    projectId: `capital-ai-masterclass-outro-k${String(chapter).padStart(2, '0')}-v3`,
    description: `8-second Capital-AI masterclass end-card for chapter ${chapter}; no Buddy side panel`,
    durationFrames,
    tracks: intro.tracks.map(track => ({
      ...track,
      layers: track.layers.map(layer => ({
        ...layer,
        id: `${layer.id}-outro`,
        range: { startFrame: 0, durationFrames },
        kicker: 'CAPITAL-AI · LEARNING HUB',
        title: 'CHARTANALYSE MASTERCLASS',
        body: 'https://capital-ai.online',
        disclaimer: 'Bildungsinhalt. Keine Anlageberatung.',
      })),
    })),
    renderRecipe: { ...intro.renderRecipe, templateId: 'capital-ai-masterclass-endcard', templateVersion: '3.0.0', publishReady: false },
    metadata: { ...intro.metadata, endCardHoldSeconds: 8, synthesizeOutroNarration: false, sidePanelVisible: false, publicationStatus: 'REVIEW_REQUIRED' },
  }, 'Masterclass Outro');
}

export { youtubeDescription as createYouTubeDescription } from '../../../../shared/product-disclaimers.mjs';

/** Offline, silent tour. No publishing or provider authority is added. */
export function createCapitalAiTourVideoProject(): MediaProjectV2 {
 const project = createCapitalAiLandingBlueprintVideoProject();
 const durationFrames = 20 * 30;
 const chapters = [
  {title:'Learning Portal',body:'Eine Elite-Vokabelkarte. Finanzwissen verständlich erklärt.'},
  {title:'Blueprints & Sentiment',body:'Sentiment als grafisches Beispiel. Alle Werte sind Demo.'},
  {title:'Dein privates Lernfeld',body:'Deine Begriffe. Dein Lerntempo. Dein persönliches Lernfeld.'},
  {title:'Hero Buddy',body:'Dein Buddy begleitet dich beim Entdecken.'},
 ];
 return assertValid({...project,projectId:'capital-ai-tour-20261011',slug:'capital-ai-tour',title:'Capital-AI Tour',description:'20 Sekunden, tonlos: Elite-Vokabelkarte, Sentiment-Tachometer mit Greed, persönliches Lernfeld und winkender Buddy.',durationFrames,canvas:structuredClone(MEDIA_STUDIO_CANVAS_PRESETS['9:16']),assets:[],tracks:[{id:'tour-scenes',kind:'graphics',enabled:true,layers:chapters.map((chapter,index)=>({id:`tour-${index+1}`,kind:'scene' as const,enabled:true,kicker:'CAPITAL-AI',...chapter,range:{startFrame:index*150,durationFrames:150},disclaimer:'Bildung und Produktvorschau. Keine Anlageberatung.'}))}],metadata:{...project.metadata,campaign:'capital-ai-tour',audioStatus:'SILENT',draftOnly:true}},'Capital-AI Tour');
}
