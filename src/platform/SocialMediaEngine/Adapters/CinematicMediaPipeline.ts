import type { MediaProjectV2 } from '../Contracts/MediaProject';
import { validateMediaProjectV2 } from '../Contracts/MediaProjectValidation';

export const CINEMATIC_ADAPTERS = ['ffmpeg', 'opentimelineio', 'asr', 'tts'] as const;
export type CinematicAdapter = typeof CINEMATIC_ADAPTERS[number];
export const CINEMATIC_POLICY = Object.freeze({
  state: 'DRAFT_ONLY', executionEnabled: false, providerCallsAllowed: false,
  modelDownloadsAllowed: false, publicationAllowed: false, customerDistributionAllowed: false,
  additionalBudgetEur: 0, networkPolicy: 'offline',
} as const);

/** Metadata-only handoff. No executable commands, paths, provider callbacks or model loading. */
export function planCinematicMedia(project: MediaProjectV2, adapter: unknown) {
  if (!CINEMATIC_ADAPTERS.some(id => id === adapter)) throw Error('CINEMATIC_UNKNOWN_ADAPTER');
  if (!validateMediaProjectV2(project).ok || project.renderRecipe.networkPolicy !== 'offline' ||
      project.renderRecipe.publishReady !== false) throw Error('CINEMATIC_INVALID_PROJECT');
  if (project.assets.length !== 0 || project.tracks.some(track => track.kind === 'audio')) {
    throw Error('CINEMATIC_ASSET_ADMISSION_REQUIRED');
  }
  return Object.freeze({ ...CINEMATIC_POLICY, adapter: adapter as CinematicAdapter,
    durationFrames: project.durationFrames, timebase: Object.freeze({ ...project.timebase }),
    projectId: project.projectId, canonicalTimeline: 'MediaProjectV2' as const });
}

/** All execution requests are denied, including requests carrying purported approval. */
export function executeCinematicMedia(_request: unknown): never {
  throw Error('CINEMATIC_RUNTIME_DISABLED');
}
