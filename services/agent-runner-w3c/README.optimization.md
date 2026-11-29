# Universe 7 optimization v3 — isolated candidate
Source game: SvenKulessa/7UniverseFE at 837a6071af17980afed1de27151ab1af129c59d5. Target: existing /agent-race (no route override). Existing EIF and Agent Race contracts remain authoritative. This crate is a synthetic local prototype, not a migration of the complete game.
 
```sh
cargo fmt --check
cargo check
cargo test
cargo run
```
Visit http://127.0.0.1:8080. Optional local Valkey using docker compose; set U7_CACHE_URL via protected environment, never commit it. Pin dependency/image versions after lockfile generation and security review. No cloud activation.
 
Simulation 20 Hz, watch latest-state mailbox, bounded 64 WS connections, cached snapshots once per second, browser interpolation. AOF cache is evictable; canonical ownership, evidence and checkpoints must use existing durable EIF/DB ledger. No real points. Health only checks local HTTP process; cache and runtime trust separate.
 
Jamba adapter is a policy stub, not MoE inference. Grok prompt is unexecuted. Server-side SVG/HTML projection and local Canvas preview are implemented; WebGL/OffscreenCanvas, Hero Buddy video, owner-authenticated logo entitlement, deep file scanning, skill upload, source asset transfer, physical Android tests, and production game integration are open. Rights-held assets and third-party character publicity remain HOLD. Do not publish or attach to an active Render Blueprint.
 
Targets (not measurements): p95 frame <= 16.7 ms at 60 Hz, cache write <=2/s, zero inference per frame, bounded 64 connection slots; three unique comparable passing runs for benchmark. No fabricated reward.
