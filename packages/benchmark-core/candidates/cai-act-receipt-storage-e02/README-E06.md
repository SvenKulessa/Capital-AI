# Receipt adapter pool integration E06 — inactive review candidate

Source PR1300 HEAD: `3e7ae98af8f7de3e8006e62fc6183692430c82e2`.
The original adapter, migration draft, original SHA256SUMS, Python PG01–PG12
fixture and historical EVIDENCE.yml are not changed. This candidate adds a
separate E06 manifest and extends the existing isolated PG17 workflow.

The composition imports the actual original `validateReceipt` and EDDY
`payloadDigest`, and injects separate READ WRITE / READ ONLY transaction
runners. The original validator, digest and adapter dependencies are pinned
by Git blob ID in the test. The default composition is disabled. A trusted
provider authorizer and independently verified original-evidence reader are
still required; this code does not grant, establish or activate them.

The disposable fixture uses a stable tenant lock key, a shared advisory
transaction lock for both read/write paths, and an exclusive transaction lock
for the revoker. Authority is read in a separate READ COMMITTED statement
**after** lock acquisition. All competing authority mutations must participate
in the same lock protocol. Test-only role grants and fixture authority rows
are initialized only after the existing isolated PG17 preflight and Python
tests; they are not production grants or a migration.

The psql bridge uses PG17 `\bind` / `\g` with UTF-8 byte octal framing and
exact SQL allowlists. It requires the exact pinned image, run/head labels,
local-only socket, no network/ports/binds, read-only container root and tmpfs.
No DSN, additional npm/Python dependency, new workflow, or production wiring.
Native boundary acknowledgments are captured; failed/unknown BEGIN or
ROLLBACK discards the client; COMMIT uncertainty never retries. Cleanup
failure quarantines the same pool object, with a bounded release wait.

## Reproduction

Run in the existing repository checkout (not an arbitrary database):

```sh
root=packages/benchmark-core/candidates/cai-act-receipt-storage-e02
(cd "$root" && sha256sum -c SHA256SUMS && sha256sum -c SHA256SUMS-E06)
CAI_PG17_MODE=OFFLINE CAI_PG17_REQUIRE_NATIVE=0 node --test \
  "$root/transaction-runner-v2.test.mjs" "$root/pg17-adapter-integration.test.mjs"
```

The existing workflow performs the original Node/Python checks and original
PG01–PG12 tests before the new native suite with
`CAI_PG17_REQUIRE_NATIVE=1`. Missing native mode fails rather than silently
skipping it. Native AP01–AP12 include checkout, session affinity, true bind,
parallel claims, post-insert rollback, both uncertain commit outcomes, pool
capacity/late checkout, reader isolation, both lock/revocation orders, cleanup,
original validation and complete receipt tool/readback/dedup/EDDY projection.

Fault injection is explicit. Fixture authority and original evidence are
synthetic, not authenticated production provider proof. Native execution and
production TrustedHostBinding, provider provenance and tenant authorization
remain NOT_PROVEN until actually verified. No merge or activation.
