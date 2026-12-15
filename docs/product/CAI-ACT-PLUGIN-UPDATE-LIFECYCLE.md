# ACTION INTELLIGENCE CENTER – private update lifecycle

Technical identity CAI-ACT remains unchanged. This branch is a local MCP Apps candidate, not an installed public app.

1. Verify the approved Git commit, locked dependencies and native Docker, MCP, browser and CodeQL evidence.
2. Reuse the existing read-only tool-update-discovery path. GIE, VIE, SPE and CINEMATIC topics identify metadata candidates only; exact version, binary hash, CVE, transitive license, compatibility, cost and benchmark evidence are required before an update PR. No automatic installation, merge, model download or publication.
3. For the local candidate use the repository's existing opt-in command with the actual Git blob of src/features/pricing/BlueprintPreviewSurface.tsx: node packages/eif-product/cai-act-app.mjs --source-blob=<verified-blob>. Rebuild from the approved checkout and verify the content-addressed resource URI and SHA256.
4. Remote ChatGPT host update is separate. In the existing private app configuration, refresh the approved MCP server/tool inventory if the host offers that control; verify private identity, tool allowlist and resource readback. Do not remove/recreate the connection or change scopes automatically. Host writer capability is NOT_PROVEN.
5. Rollback by returning to the previously admitted source and artifact. Audio registry is research-only; no execution. Drive branding requires global exclusive writer lock and independent byte readback; public name/logo activation remains held.

## Explicit metadata refresh (private local checkout)
After approval of the exact clean checkout, run the existing local command with the optional flag `--radar-source-sha=<approved-HEAD>`. The CLI checks HEAD and clean status before and after bounded public GitHub discovery, projects metadata and binds it to SHA-256 before embedding it in the offline artifact. No provider keys, paid APIs, installs or scheduler. Without the flag the UI remains NOT_SCANNED. The digest is an integrity binding, not independent provenance or release approval. The existing MCP tool surface is unchanged.
