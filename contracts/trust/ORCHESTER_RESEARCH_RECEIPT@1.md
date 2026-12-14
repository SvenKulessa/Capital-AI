# ORCHESTER_RESEARCH_RECEIPT@1-CANDIDATE

Non-authorizing companion to contracts/trust/RESEARCH_EVIDENCE@1.yaml. Reuse its experiment, claim, license, dataset and cost evidence references rather than copying content. Existing Knowledge Projection exports the isolated receipt projector; existing callers and persistence remain unchanged. No runtime activation.

The trusted host must authenticate tenant/repository/domain before reading; provide a coherent complete immutable history, current source/retraction/license status, independent review evidence, redaction and global run-dedup evidence. A caller-supplied snapshot is not trusted. The projector is a reference-only gate, not a database, review system or signature verifier. Its digest is SHA-256 over a fixed ordered field array, not RFC 8785. History is versioned, supersedes binds predecessor digest, revoked history cannot be resurrected, stale/current-source mismatch requires revalidation. Duplicate run detection within a history is local; cross-history atomic dedup is a host prerequisite, not implemented. Review/source/rights assertions require independently authenticated host adapters. No raw prompts, raw chats or PII may enter the trusted history; the host must redact them. No production write/readback or global uniqueness is claimed.

## Source screening (2026-12-13)
Reference-only original summaries, no imported code, paper text, datasets or figures. Source bytes and exhaustive retraction registries not verified. All adoption remains CANDIDATE; no empirical benefit claimed. See existing research index candidate PR1247 (not merged dependency).

- Magentic-One: https://arxiv.org/abs/2411.04468v1 — preprint; CC BY 4.0 link; bounded replanning hypothesis.
- Reflexion: https://arxiv.org/abs/2303.11366v4 — NeurIPS 2023 https://proceedings.neurips.cc/paper/2023/hash/1b44b878bb782e6954cd888628510e90-Abstract-Conference.html ; arXiv CC BY 4.0 link; evidence-bound lessons, not raw reflection storage.
- A-MEM: https://arxiv.org/abs/2502.12110v11 — NeurIPS 2025 https://papers.nips.cc/paper_files/paper/2025/hash/19909c36f51abc4856b4560aff3d36d6-Abstract-Conference.html ; arXiv nonexclusive distribution only; linked immutable revisions hypothesis.
- Reflective RAG: https://aclanthology.org/2026.findings-acl.648/ — ACL Findings, anthology CC BY 4.0; retrieval revalidation hypothesis.
- Self-Routing RAG: https://aclanthology.org/2026.findings-aacl.28/ — ACL index confirmed, full primary page unavailable in this run; rights and version not independently verified.
- WorkflowArena: https://arxiv.org/abs/2611.12856v1 — preprint, CC BY-NC-SA 4.0; no commercial dataset reuse admitted; design own fixture corpus.
- Agent Workflows: https://arxiv.org/abs/2612.03811 — original page unavailable; exclude until validated.
- Anthropic: https://www.anthropic.com/research/building-effective-agents — engineering article, published 2024-12-19, tooling caveat; no code or text reuse permission asserted.
- PROV-O: https://www.w3.org/TR/prov-o/ — W3C Recommendation 2013-04-30, document terms; revision/invalidation pattern only.
- SLSA: https://slsa.dev/spec/v1.2/verifying-artifacts — approved v1.2, Community Specification License 1.0; digest does not substitute for trusted signature/identity.

No source retraction clearance, commercial code license clearance, or actual host persistence inferred. Baseline: existing Knowledge Projection unchanged. Candidate tests exercise synthetic receipt history only. Independent review by another authorized workstream required. P0 security/backlog/transport unchanged; no scheduler, database, vector store, telemetry, LangGraph or cost activation.
