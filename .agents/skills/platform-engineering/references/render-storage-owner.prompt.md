# Owner prompt: Render storage and hardware incident

SOLO2 /RESUME /PLATFORM /SECURITY /DEBUG /CORRELATE /VERIFY /EVOLVE

CHECKPOINT=RUSTI_VOLUME_IDENTITY_UNPROVEN
MAIN=LIVE_DISCOVERY
ADDITIONAL_BUDGET_EUR=0
ACOPY=LOCAL_INBOX_ONLY

Read current AGENTS.md, registry and PLATFORM/TRUST skill references. Use the existing Render connector and pinned Render references in render-storage-hardware.md. Prioritize actual volume identity, service/deploy/image mapping, backup/recovery evidence and cgroup limits over cosmetic changes. Reuse PR1072 and PR1075 CI evidence; do not repeat builds or infer production health from CI. Classify owner shell evidence separately from runtime. Use the read-only rusti-mount-readback.sh diagnostic on the already authorized actual instance; do not create an ephemeral billed instance. If emptyDir or mount identity is unproven, retain recovery HOLD, request Render-managed mapping evidence via existing support route and keep the original disk. Never broaden 0777 admission, guess block devices, or mutate root, filesystem, provider, credentials, or deployment from this prompt alone. Compare minimal safe recovery and alternative provider-assisted correction by evidence, risk, actual cost and rollback. Preserve NATS/Provider/Publishing HOLDs. Report code/CI/runtime independently, actual SHA/run, missing evidence and next authorized action. No new orchestration, tool rights, scheduler or Required Checks.
