# Challenge 002 · Privacy-first Live App · #Agentrunner

Version 0.1.0 · Private candidate · No public release, production deployment, real provider authentication or awarded race points.

## Run locally
Node.js 22+ and a current browser. No npm install, API keys or external dependencies required. From this directory:
    node preview.mjs
Open http://127.0.0.1:8765 on the same device. Loopback is generally treated as a secure context; browser support can differ. Do not expose the preview to LAN or internet. For remote testing use an isolated HTTPS origin with equivalent restrictive headers and independent security review. Do not relax the CAPITAL-AI global geolocation policy.

Use the synthetic demo without permission. Real self-location is optional; checkbox and separate start action plus browser permission are required. Stop, revoke, hidden page, pagehide and freeze clear the watch and the display. No network, telemetry, third-party map, storage, logging or location/identity association in the app. Browser/OS geolocation service may independently use network and location data; consult its settings. Rounded 0.01 degree is coarse display, not anonymization or a uniform 1 km radius.

## Provider adapters
All are simulations of state handling, expiration and disconnect only. No redirects, token exchange, live signatures, credentials or actual identity authentication. Telegram OIDC/PKCE (openid only); MetaMask SIWE (domain/URI/chain/nonce/expiry/signature, no transaction); Instagram professional account OAuth (not general user login); Google OIDC identity for YouTube, separate explicit YouTube grant; TikTok Login Kit Web; X OAuth PKCE and separate publishing consent. Provider documentation is referenced in providers.mjs. Production adapters require server-side token exchange/verification, registered exact callbacks, single-use state/nonce, secure sessions, tenant isolation, revocation/deletion, provider review and scope/cost approval. No automatic account linking.

## Tests and evidence
    node --test challenge.test.mjs
    node evidence.mjs > challenge-evidence.json
The manifest hashes exact file bytes, not test results or provider authenticity. Attach actual test output, source commit SHA, CI run IDs and independently reviewed receipt to CADS. Tests use only synthetic fixtures; real browser/device permissions and full accessibility still require independent acceptance. No new CI gate; tests imported into existing Dobbie suite.

## Standalone submission
Copy this entire directory and its parent local-location-challenge.mjs preserving relative paths. Include blueprint.json, generated challenge-evidence.json, actual test report, source SHA, dependency inventory (no third-party runtime package), security/rollback plan and owner-approved license. This is a CADS submission candidate, not a verified canonical CADS marketplace package or live intake. No paid entitlement. Source-license status LicenseRef-Owner-Review-Required; redistribution/publication not authorized by this draft. No private repo/secret sharing. Existing provider docs only, no copied third-party code. Node/browser platform dependencies remain subject to their own licenses.

## Threat model / rollback
Threats: unsolicited location, callback replay, revoked permission, cross-provider state, stale callbacks, malicious paths, DNS rebinding, accidental network access. Controls: opt-in, local coarse display, lifecycle stop, one-use mock state, fixed loopback host and route allowlist, no POST, CSP connect-src none, no framing, no storage. Preview is not an authentication authority. Never award points from UI or mock evidence. Stop server (Ctrl+C), revoke browser location permission if granted, close tab, delete local copy. Repository rollback is scoped revert after review; no production DB or policy changes. Additional provider costs 0 EUR for this local design; actual future live costs and commercial gain not proven.
