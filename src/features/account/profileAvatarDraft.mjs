/** Local-only draft. Selection never sends bytes; authenticated transport starts on explicit save. */
const TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_BYTES = 2 * 1024 * 1024;
const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// The server has a closed status/body contract. Do not treat HTTP status alone
// as permission to act again after a mutation with an unknown outcome.
const POST_REJECTIONS = new Map([
  [413, new Set(['image_length_invalid'])],
  [415, new Set(['unsupported_media_type', 'image_signature_mismatch'])],
  [422, new Set(['image_rejected_by_scan'])],
]);
const objectWithKeys = (body, allowed) => body !== null && typeof body === 'object'
  && !Array.isArray(body) && Object.keys(body).every(key => allowed.includes(key));
const matchesError = (body, code) => objectWithKeys(body, ['error'])
  && Object.hasOwn(body, 'error') && body.error === code;
const matchesUploaded = (body, allowHash = false) => objectWithKeys(body,
  allowHash ? ['uploaded', 'avatarUrl', 'sha256'] : ['uploaded', 'avatarUrl'])
  && Object.hasOwn(body, 'uploaded') && body.uploaded === true
  && (!Object.hasOwn(body, 'avatarUrl') || body.avatarUrl === '/api/profile/avatar/current')
  && (!Object.hasOwn(body, 'sha256') || (typeof body.sha256 === 'string' && /^[a-f0-9]{64}$/.test(body.sha256)));
const matchesRemoved = body => objectWithKeys(body, ['removed'])
  && Object.hasOwn(body, 'removed') && body.removed === true;
const matchesRejectedPost = (status, body) => objectWithKeys(body, ['error'])
  && Object.hasOwn(body, 'error') && POST_REJECTIONS.get(status)?.has(body.error) === true;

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
  // A read-only recovery probe never resends a prior mutation or retains its bytes.
  async function recheck() {
    if (closed || pending || !USER_ID.test(subject)) return null;
    admitted = false;
    clear();
    const ctrl = new AbortController();
    pending = ctrl;
    try {
      const result = await fetchImpl('/api/profile/logo', {
        method: 'GET', credentials: 'same-origin', cache: 'no-store', signal: ctrl.signal,
        headers: { 'X-Profile-Subject': subject },
      });
      if (closed || ctrl.signal.aborted) return null;
      const body = await result.json().catch(() => null);
      if (closed || ctrl.signal.aborted) return null;
      // The server binds the expected subject to the authenticated session.
      const uploaded = result.status === 200 && result.ok === true && matchesUploaded(body)
        ? true : result.status === 404 && result.ok === false && matchesError(body, 'avatar_not_found')
        ? false : null;
      if (uploaded === null) return null;
      admitted = true;
      return { uploaded };
    } catch { return null; }
    finally { pending = null; }
  }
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
      // Only a known success or a definitive input rejection is unambiguous.
      // An unknown response must be reconciled via GET before another user mutation.
      const body = await result.json().catch(() => null);
      if (closed || ctrl.signal.aborted) return null;
      const success = result.status === 200 && result.ok === true
        && (remove ? matchesRemoved(body) : matchesUploaded(body, true));
      const rejectedInput = !remove && result.ok === false
        && matchesRejectedPost(result.status, body);
      if (!success && !rejectedInput) admitted = false;
      return result;
    } catch (error) {
      if (closed || ctrl.signal.aborted) return null;
      admitted = false;
      throw error;
    } finally { pending = null; }
  }
  return {
    select, clear, dispose, recheck, isPending: () => pending !== null, save: () => mutate(), remove: () => mutate(true),
    isAvailable: () => admitted && !closed,
  };
}
