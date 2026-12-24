import { createHash } from 'node:crypto';

// Advisory application control, not a provider-side password policy.
// No network request unless an explicitly supplied transport is invoked.
export async function checkPasswordBreach(password, fetchImpl) {
  const unknown = { status: 'NOT_VERIFIED' };
  if (typeof password !== 'string' || password.length < 14 || password.length > 256 || typeof fetchImpl !== 'function') return unknown;
  const hash = createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const controller = new AbortController();
  let timeout;
  const deadline = new Promise((_, reject) => {
    timeout = setTimeout(() => { controller.abort(); reject(new Error('deadline')); }, 3000);
  });
  const bounded = (promise) => Promise.race([promise, deadline]);
  let reader;
  try {
    const response = await bounded(fetchImpl('https://api.pwnedpasswords.com/range/' + hash.slice(0, 5), {
      method: 'GET', redirect: 'error', signal: controller.signal,
      headers: { 'Add-Padding': 'true', 'Accept': 'text/plain' },
    }));
    if (response.status !== 200 || response.redirected || !response.body) return unknown;
    reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let bytes = 0, body = '';
    for (;;) {
      const { done, value } = await bounded(reader.read());
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 262144) return unknown;
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const lines = body.trim().split(/\r?\n/);
    if (lines.length < 800 || lines.length > 4096) return unknown;
    const seen = new Set();
    let breached = false;
    for (const line of lines) {
      const match = /^([0-9A-F]{35}):([0-9]{1,15})$/.exec(line);
      if (!match || seen.has(match[1])) return unknown;
      seen.add(match[1]);
      if (match[1] === hash.slice(5) && Number(match[2]) > 0) breached = true;
    }
    return { status: breached ? 'BREACHED' : 'NO_MATCH' };
  } catch {
    return unknown;
  } finally {
    clearTimeout(timeout);
    if (reader) { try { void reader.cancel().catch(() => {}); reader.releaseLock(); } catch { /* no sensitive diagnostics */ } }
  }
}
