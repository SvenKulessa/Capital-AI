/** Local-only draft. Selection never sends bytes; authenticated transport starts on explicit save. */
const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 2 * 1024 * 1024;
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createAvatarDraft(subject, { url = URL, fetchImpl = fetch } = {}) {
  let selected = null, preview = null, closed = false, pending = null;
  let admitted = false;
  const clear = () => {
    selected = null;
    if (preview) url.revokeObjectURL(preview);
    preview = null;
  };
  const dispose = () => {
    closed = true; admitted = false; clear(); pending?.abort();
  };
  const select = file => {
    if (closed || !admitted || pending) return null;
    clear();
    if (!file || !TYPES.has(file.type) || file.size < 1 || file.size > MAX_BYTES) return null;
    try { preview = url.createObjectURL(file); }
    catch { return null; }
    selected = file;
    return preview;
  };
  async function mutate(remove = false) {
    if (closed || !admitted || pending || !USER_ID.test(subject) || (!remove && !selected)) return null;
    const file = selected;
    clear();
    const ctrl = new AbortController();
    pending = ctrl;
    try {
      const headers = { 'X-Profile-Subject': subject };
      if (!remove) headers['Content-Type'] = file.type;
      const result = await fetchImpl(remove ? '/api/profile/logo' : '/api/profile/upload-logo', {
        method: remove ? 'DELETE' : 'POST',
        credentials: 'same-origin', cache: 'no-store', signal: ctrl.signal,
        headers, ...(remove ? {} : {body: file}),
      });
      if (closed || ctrl.signal.aborted) return null;
      if ([401, 403, 409, 503].includes(result.status)) admitted = false;
      return result;
    } catch (error) {
      if (closed || ctrl.signal.aborted) return null;
      admitted = false;
      throw error;
    } finally { pending = null; }
  }
  return {
    select, clear, dispose, save: () => mutate(), remove: () => mutate(true),
    admit: () => { if (!closed && USER_ID.test(subject)) admitted = true; },
    isAvailable: () => admitted && !closed,
  };
}
