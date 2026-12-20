import { createHash } from 'node:crypto';
import { WEBSITE_CONTENT_BACKGROUND_POOL_V1 } from './websiteBackgroundTemplates.ts';

/** Use a stable content ID, never a title, URL, build time, viewer or session. Persist the returned ID. */
export function assignWebsiteContentBackground(contentId) {
  if (typeof contentId !== 'string' || !/^[a-z0-9][a-z0-9:-]{0,159}$/.test(contentId)) {
    throw new Error('WEBSITE_CONTENT_ID_INVALID');
  }
  const pool = WEBSITE_CONTENT_BACKGROUND_POOL_V1;
  const limit = 256 - (256 % pool.length);
  for (let round = 0; ; round++) {
    const bytes = createHash('sha256').update('website-background:1:' + round + ':' + contentId).digest();
    const draw = bytes.find(value => value < limit);
    if (draw !== undefined) return pool[draw % pool.length];
  }
}
