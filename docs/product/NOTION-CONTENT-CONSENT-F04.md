# F04 · Isolated Notion Content consent prototype (#756)

Status: synthetic contract only; production remains COPY_ONLY.

Run `node --test server/notion-content-consent.prototype.test.mjs`.
No production import, routing, HTTP call, OAuth exchange, tokens, real data,
database, storage, vault permission or new dependencies. Only fixture-prefixed
identities/targets and injected simulated provider verification are accepted.
The existing user/provider and owner Notion connections remain untouched.

State is random, hashed in memory, bound to verified issuer, user,
session binding, logical dedicated client and exact workspace/page. The
five-minute maximum expires earlier with the session. A same-process
synchronous claim consumes a matched state before checking grant validity;
cross-identity attempts cannot claim it. Replacement consent/disconnect
invalidates prior pending state and local consent. Eligibility also requires an
independently verified **synthetic** provider readback; missing/revoked/foreign
readback invalidates local consent. An expired or restarted
process fails closed. All results say COPY_ONLY, and eligibility is explicitly
not an export receipt. No user note content or grant credentials are stored.

## Production prerequisites (not implemented / not proven)
- Current Main `server/auth.mjs` verify() returns issuer, user/subject, expiry
  and AAL but does not expose a server-derived stable session binding.
  Implement and verify one before any real flow; browser identity or userId
  alone is insufficient.
- Independently verify the currently supported Notion Content OAuth contract,
  distinct client, configured HTTPS callback, CSRF/origin policy, PKCE if
  supported, authenticated provider grant and least actual privileges. The
  logical fixture capability is not a claim about a provider OAuth scope.
- Atomic distributed state consumption / bounded durable replay handling;
  process-local Map is not a production authority.
- Separate encrypted per-user/workspace token vault, no market-vault reuse,
  real provider revocation/rotation and independent backup/restore gates (#664).
- Real permission readback, explicit user-selected server-verified notes and
  revisions, exact page authorization, user action, idempotency, ambiguous
  timeout handling and independent read-after-write. Real images require
  separate private storage/AV/recovery and product acceptance.
- Full security review, real negative tests, mobile/accessibility and owner
  admission. No real OAuth exchange, live UI change or export under F04.

Source context: Main 7ac4ddcf81ba3556bb1acc69503c0af9533998cd;
server/auth.mjs blob feadc1a39768e3aa6222655f90a49f72e0cd205c;
src/components/BuddyStickyNotes.tsx blob f6d832d946a4fb87074665e5fe8b100df7298b61.
