"""Explicit Rusti bootstrap or offline LangGraph candidate; no signing authority."""
import os
import sys

RUSTI = "/usr/local/bin/capital-ai-provider-bridge"
OFFLINE = "/app/scripts/growth-agent/worker_service.py"


def main():
    if len(sys.argv) != 1:
        raise SystemExit("INTELLIGENCE_ARGUMENT_NOT_ADMITTED")
    mode = os.environ.get("CAI_WORKER_MODE", "bootstrap")
    if mode == "bootstrap":
        # Never pass legacy/provider credentials to the inert binary.
        os.execve(RUSTI, [RUSTI], {"PATH": "/usr/local/bin:/usr/bin:/bin",
                                  "CAI_WORKER_MODE": "bootstrap"})
    if mode != "offline":
        raise SystemExit("INTELLIGENCE_MODE_NOT_ADMITTED")
    if any(k.startswith("NATS_") and v for k, v in os.environ.items()):
        raise SystemExit("LEGACY_NATS_ENV_NOT_ADMITTED")
    if os.environ.get("CAI_CONTROLLER_ENABLED", "false") != "false":
        raise SystemExit("CONTROLLER_ISOLATION_NOT_PROVEN")
    # Check the intended missing-mount boundary before importing or executing the worker.
    if os.environ.get("CAPITAL_AI_OFFLINE_WORKER_ENABLED") != "true":
        raise SystemExit("OFFLINE_WORKER_DISABLED")
    if not os.path.ismount("/var/lib/capital-ai-agent"):
        raise SystemExit("persistent worker mount not proven")
    # Existing worker independently enforces actual mount, owner, mode and provider credential denial.
    os.execv(sys.executable, [sys.executable, OFFLINE, "--serve"])


if __name__ == "__main__":
    main()
