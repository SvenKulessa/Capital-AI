import type { MediaProjectV2 } from '../Contracts/MediaProject';
import { planCinematicMedia } from './CinematicMediaPipeline';

export const AUDIO_CANDIDATE_TASKS = Object.freeze({
  "zonos3-mini": "tts",
  "ming-3-tts": "tts",
  "voxcpm2": "tts",
  "moss-soundeffect-2": "effect",
  "ace-step-1.5": "music",
  "moss-tts-1.5": "tts"
} as const);
export type AudioCandidate = keyof typeof AUDIO_CANDIDATE_TASKS;
export interface AudioEvidence {
  revision?: string;
  artifactSha256?: string;
  observedSha256?: string;
  codeLicense?: string;
  modelLicense?: string;
  dependencyInventorySha256?: string;
  commercialRights?: string;
}
const sha256 = /^[a-f0-9]{64}$/;
const revision = /^[a-f0-9]{40}$/;
const allowedLicenses = new Set(['MIT','Apache-2.0','BSD-2-Clause','BSD-3-Clause','ISC']);
/** Diagnostics only. Caller evidence is not authority; no execution path exists. */
export function inspectAudioEvidence(e: AudioEvidence) {
  const blockers: string[] = [];
  if (!revision.test(e.revision ?? '')) blockers.push('REVISION');
  if (!sha256.test(e.artifactSha256 ?? '')) blockers.push('ARTIFACT_SHA256');
  if (!sha256.test(e.observedSha256 ?? '') || e.observedSha256 !== e.artifactSha256) blockers.push('HASH_MATCH');
  if (!allowedLicenses.has(e.codeLicense ?? '') || !allowedLicenses.has(e.modelLicense ?? '')) blockers.push('LICENSE');
  if (!sha256.test(e.dependencyInventorySha256 ?? '')) blockers.push('DEPENDENCIES');
  if (e.commercialRights !== 'VERIFIED') blockers.push('COMMERCIAL_RIGHTS');
  return Object.freeze({ blockers: Object.freeze(blockers), evidenceShapeComplete: blockers.length === 0, admitted: false });
}
export function planAudioCandidate(project: MediaProjectV2, id: unknown) {
  if (typeof id !== 'string' || !Object.hasOwn(AUDIO_CANDIDATE_TASKS, id)) throw Error('AUDIO_UNKNOWN_CANDIDATE');
  const task = AUDIO_CANDIDATE_TASKS[id as AudioCandidate];
  const plan = planCinematicMedia(project, task === 'tts' ? 'tts' : 'ffmpeg');
  return Object.freeze({ ...plan, candidate: id, task, admitted: false, state: 'RESEARCH_ONLY' as const });
}
export function executeAudioCandidate(_request: unknown): never {
  throw Error('AUDIO_RUNTIME_DISABLED');
}
