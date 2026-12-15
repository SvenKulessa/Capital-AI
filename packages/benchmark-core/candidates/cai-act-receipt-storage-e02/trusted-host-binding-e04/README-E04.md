# E04 — isolated PG17 provider bridge (local candidate)
PR1300 E09 evidence: HEAD a415115e938dad06facd12134f6f12a5e4fab27e, job 152785633681. Historical AP01–AP12 PASS does not establish E04 native results.

E03 and selected E06 files preserved byte-for-byte; E06 original manifest is historical and refers to more files than copied here. No GitHub or production mutation. The bridge injects the original E03 reader into the original E06 transaction runner, using the existing disposable authority table and advisory lock. Host identity and request grant are synthetic pre-provisioned fixture values; no production provider is authenticated. Grant fields are not derived from the scope passed to readAuthority. The live generation and active state are obtained from the database after lock acquisition.

Cancellation uses an independent disposable admin connection to pg_cancel_backend, scoped by backend PID, start timestamp, application name, role and database. The query and cancellation command both settle before the transaction runner can roll back or release. A failed cancellation denies authorization; the existing fixture's statement/lock deadlines and session cleanup remain necessary. The psql fixture exits on SQL error (ON_ERROR_STOP), so this checks discard/cleanup rather than reusable driver recovery. No claim of production driver cancellation or absolute boundedness for a noncooperative provider. Cancellation of session-identification query itself relies on existing fixture limits. PID identity filtering is a fixture safeguard, not a production cancellation authority.

## Run locally
`node --test e03-original/*.test.mjs pg17-provider-bridge.test.mjs`

## Native test path (not executed locally)
Place this directory under `packages/benchmark-core/candidates/cai-act-receipt-storage-e02/trusted-host-binding-e04/` in a separately authorized draft commit. Do not overwrite any original. Extend the existing workflow in the same shell step AFTER the existing E06 native AP suite and BEFORE container cleanup. The E06 suite initializes the authority fixture; E04 must not initialize it again. Keep the existing CI isolation guard and container labels. Run:

```sh
CAI_PG17_REQUIRE_NATIVE=1 node --test "$root/trusted-host-binding-e04/pg17-provider-bridge.test.mjs"
```

Do not run against production or an arbitrary DSN. HB01–HB05 are native acceptance candidates, not PASS. Local runtime lacks Docker and psql. No workflow mutation, no provider grant, no activation. Existing E06 native test suite is preserved. Native race observation and cancellation behavior require review on actual PG17 CI; timing-sensitive assertions may need a bounded repair after evidence.
