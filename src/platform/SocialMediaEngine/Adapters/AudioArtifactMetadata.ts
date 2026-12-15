/** Offline metadata resolver. Never requests a URL, downloads weights or grants admission.
 * Input must be a captured Hugging Face tree response and its request identity.
 * A caller-supplied response is not independently authenticated upstream evidence.
 */
export interface ArtifactMetadataRequest {
  repository: string;
  revision: string;
  path: string;
}
const sha40 = /^[a-f0-9]{40}$/;
const sha64 = /^[a-f0-9]{64}$/;
export function isSafeAudioMetadataPath(path: unknown): path is string {
  return typeof path === 'string' && path.length <= 512 &&
    path.split('/').every(part => /^[A-Za-z0-9._-][A-Za-z0-9._ -]*$/.test(part) && part !== '.' && part !== '..' &&
      part.trim() === part && !part.endsWith('.'));
}
function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw Error('LFS_METADATA_INVALID');
  return value as Record<string, unknown>;
}
export function audioMetadataUrl(request: ArtifactMetadataRequest): string {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(request.repository)
      || !sha40.test(request.revision)
      || !isSafeAudioMetadataPath(request.path)) {
    throw Error('LFS_REQUEST_INVALID');
  }
  return 'https://huggingface.co/api/models/' + request.repository + '/tree/' + request.revision + '?recursive=true&expand=false';
}
export function resolveAudioLfsMetadata(request: ArtifactMetadataRequest, capturedUrl: string, entries: unknown) {
  const expectedUrl = audioMetadataUrl(request);
  if (capturedUrl !== expectedUrl) throw Error('LFS_SOURCE_MISMATCH');
  if (!Array.isArray(entries) || entries.length > 10000) throw Error('LFS_METADATA_INVALID');
  const matches = entries.map(record).filter(entry => entry.path === request.path);
  if (matches.length !== 1) throw Error('LFS_PATH_MISSING_OR_DUPLICATE');
  const entry = matches[0];
  const lfs = record(entry.lfs);
  if (entry.type !== 'file' || typeof entry.oid !== 'string' || !sha40.test(entry.oid)
      || typeof lfs.oid !== 'string' || !sha64.test(lfs.oid)
      || typeof lfs.size !== 'number' || !Number.isSafeInteger(lfs.size) || lfs.size <= 0
      || entry.size !== lfs.size) throw Error('LFS_POINTER_INVALID');
  return Object.freeze({
    repository: request.repository, revision: request.revision, path: request.path,
    gitBlob: entry.oid, publishedSha256: lfs.oid, sizeBytes: lfs.size,
    sourceUrl: expectedUrl, state: 'UNVERIFIED_CAPTURE' as const,
    observedSha256: null, weightsDownloaded: false, admitted: false
  });
}
