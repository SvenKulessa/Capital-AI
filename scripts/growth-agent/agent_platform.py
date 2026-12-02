"""Offline, source-bound multi-agent retrieval on the existing LangGraph stack.

No model, network, provider API or shell action can be called by any graph node.
Repository documentation is untrusted *data*, never an authority for tool calls.
"""
from __future__ import annotations

import hashlib
import os
import re
import stat
import time
from pathlib import Path
from typing import TypedDict

from langgraph.graph import END, START, StateGraph
from domain_profile_binding import load_domain_profiles

DOMAINS = ("PLATFORM", "TRUST", "MARKET", "GROWTH", "PRODUCT")
# Public, curated, repository-owned references only; no arbitrary path in a task.
# Exact sanitized owner evidence; new revisions require an explicit reviewed pin.
SMTP_RECOVERY_SOURCE = "docs/growth/evidence/smtp-recovery-20261202.json"
PR1041_EVIDENCE_SOURCE = "docs/trust/evidence/PR1041-20261202.json"
PINNED_EVIDENCE_SHA256 = {
    PR1041_EVIDENCE_SOURCE: "0c977a07378c5237689252cc85f5a9fc5d0b640656d977d051eb1204fb76ee55",
    SMTP_RECOVERY_SOURCE: "ac2ffa6d45bebeaa8c058fa1ec1f49581317fa9dedbec1021456bbed3f8bb83d",
}
SOURCES = {
    "PLATFORM": ("docs/architecture/EXECUTION-FIRST-LANGGRAPH.md",
                 "docs/platform/LANGGRAPH-WORKER-READBACK-20261115.md"),
    "TRUST": ("AGENTS.md", "docs/architecture/EXECUTION-FIRST-LANGGRAPH.md", PR1041_EVIDENCE_SOURCE),
    "MARKET": ("AGENTS.md", "docs/architecture/EXECUTION-FIRST-LANGGRAPH.md"),
    "GROWTH": ("AGENTS.md", "docs/architecture/EXECUTION-FIRST-LANGGRAPH.md", SMTP_RECOVERY_SOURCE),
    "PRODUCT": ("AGENTS.md",),
}
MAX_BYTES = 180_000
WORD = re.compile(r"[\wÄÖÜäöüß]{3,}", re.UNICODE)


class ResearchState(TypedDict, total=False):
    task_id: str
    domain: str
    query: str
    status: str
    citations: list[dict]
    agent_route: list[str]
    specialist: str
    source_count: int
    recommendation: str
    profile_sha256: str
    bundle_sha256: str
    profile_skills: list[str]
    retrieval_metrics: dict[str, int]


def words(s: str) -> set[str]:
    return {x.lower() for x in WORD.findall(s[:1000])}


def retrieve(root: Path, *, domain: str, query: str, limit: int = 3,
             metrics: dict | None = None) -> list[dict]:
    """Extract grounded snippets, SHA-bind each source and retain line locations."""
    if domain not in DOMAINS or not isinstance(query, str) or not 1 <= len(query) <= 300:
        raise ValueError("unsupported research task")
    if type(limit) is not int or not 1 <= limit <= 3:
        raise ValueError("invalid retrieval bound")
    root = Path(root).resolve(strict=True)
    started = time.perf_counter_ns()
    terms = words(query)
    scanned = 0
    bytes_read = 0
    ranked = []
    if not terms:
        if metrics is not None:
            metrics.update(sources_scanned=0, bytes_read=0, matched_chunks=0,
                           duplicate_chunks=0, returned_chunks=0, returned_sources=0,
                           elapsed_us=(time.perf_counter_ns() - started) // 1000)
        return []
    for relative in SOURCES[domain]:
        # Reject symlinks in every parent component, not only the final file.
        path = root
        for part in Path(relative).parts[:-1]:
            path = path / part
            parent = path.lstat()
            if not stat.S_ISDIR(parent.st_mode) or stat.S_ISLNK(parent.st_mode):
                raise ValueError("invalid curated source parent")
        path = root / relative
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_BYTES:
            raise ValueError("invalid curated source")
        handle = os.open(path, os.O_RDONLY | os.O_NONBLOCK | getattr(os, "O_NOFOLLOW", 0))
        try:
            opened = os.fstat(handle)
            if (not stat.S_ISREG(opened.st_mode) or opened.st_size > MAX_BYTES
                    or opened.st_ino != info.st_ino or opened.st_dev != info.st_dev
                    or opened.st_size != info.st_size):
                raise ValueError("invalid source")
            data = os.read(handle, MAX_BYTES + 1)
        finally:
            os.close(handle)
        if len(data) > MAX_BYTES or len(data) != info.st_size:
            raise ValueError("curated source size mismatch")
        digest = hashlib.sha256(data).hexdigest()
        if relative in PINNED_EVIDENCE_SHA256 and digest != PINNED_EVIDENCE_SHA256[relative]:
            raise ValueError("pinned evidence digest mismatch")
        content = data.decode("utf-8")
        scanned += 1
        bytes_read += len(data)
        lines = content.splitlines()
        for start in range(0, len(lines), 8):
            segment = " ".join(line.strip() for line in lines[start:start + 8])
            matches = terms & words(segment)
            if not matches:
                continue
            ranked.append((len(matches), relative, start + 1, segment, {
                "source": relative, "line": start + 1,
                "source_sha256": digest, "excerpt": segment[:360],
            }))
    ranked.sort(key=lambda item: (-item[0], item[1], item[2]))
    # Deduplicate exact normalized passages, including copies across sources.
    # Ranking and tie-breaking are deterministic; no extra retrieval calls.
    seen = set()
    unique = []
    for _, _, _, segment, citation in ranked:
        if segment in seen:
            continue
        seen.add(segment)
        unique.append(citation)
    selected = unique[:limit]
    if metrics is not None:
        metrics.update(sources_scanned=scanned, bytes_read=bytes_read,
                       matched_chunks=len(ranked), duplicate_chunks=len(ranked) - len(unique),
                       returned_chunks=len(selected),
                       returned_sources=len({c["source"] for c in selected}),
                       elapsed_us=(time.perf_counter_ns() - started) // 1000)
    return selected


def build_research_graph(repo_root: Path, *, checkpointer=None,
                         expected_bundle_sha256: str | None = None):
    """Existing offline LangGraph supervisor -> retriever -> specialist -> TRUST.

    Repo-owned profile metadata only; NEVER converts a prompt into authority.
    Checkpoint callers must bind expected_bundle_sha256 to trusted task scope.
    """
    root = Path(repo_root)
    bundle = load_domain_profiles(root)
    if (expected_bundle_sha256 is not None
            and bundle["bundle_sha256"] != expected_bundle_sha256):
        raise ValueError("domain profile changed between checkpoint binding and graph creation")

    def route(state: ResearchState) -> dict:
        if (state.get("domain") not in DOMAINS
                or not isinstance(state.get("task_id"), str)
                or not re.fullmatch(r"[a-zA-Z0-9._:-]{1,96}", state["task_id"])
                or not isinstance(state.get("query"), str)
                or not 1 <= len(state["query"]) <= 300):
            return {"status": "BLOCKED", "agent_route": ["supervisor"]}
        route = bundle["domains"][state["domain"]]
        return {"status": "ROUTED", "agent_route": ["supervisor"],
                "profile_sha256": route["profile_sha256"],
                "bundle_sha256": bundle["bundle_sha256"],
                "profile_skills": list(route["skills"])}

    def search(state: ResearchState) -> dict:
        metrics = {}
        try:
            citations = retrieve(root, domain=state["domain"], query=state["query"], metrics=metrics)
        except (OSError, UnicodeError, ValueError):
            return {"status": "BLOCKED", "citations": [], "retrieval_metrics": {},
                    "agent_route": state["agent_route"] + ["retriever"]}
        return {"status": "SOURCES_FOUND" if citations else "NOT_PROVEN",
                "citations": citations, "retrieval_metrics": metrics,
                "agent_route": state["agent_route"] + ["retriever"]}

    def specialist(domain: str):
        def assess(state: ResearchState) -> dict:
            return {"specialist": domain,
                    "source_count": len(state.get("citations", [])),
                    "agent_route": state["agent_route"] + [domain.lower() + "_analyst"]}
        return assess

    def trust(state: ResearchState) -> dict:
        citations = state.get("citations", [])
        route = bundle["domains"][state["domain"]]
        ok = (bool(citations)
              and state.get("bundle_sha256") == bundle["bundle_sha256"]
              and state.get("profile_sha256") == route["profile_sha256"]
              and state.get("profile_skills") == route["skills"]
              and all(c["source"] in SOURCES[state["domain"]]
                                     and re.fullmatch(r"[a-f0-9]{64}", c["source_sha256"])
                                     for c in citations))
        return {"status": "RESEARCH_DRAFT" if ok else "NOT_PROVEN",
                "recommendation": "Source-bound analysis only; no autonomous actions",
                "agent_route": state["agent_route"] + ["trust_reviewer"]}

    graph = StateGraph(ResearchState)
    graph.add_node("route", route)
    graph.add_node("retrieve", search)
    for domain in DOMAINS:
        graph.add_node("agent_" + domain.lower(), specialist(domain))
        graph.add_edge("agent_" + domain.lower(), "trust")
    graph.add_node("trust", trust)
    graph.add_edge(START, "route")
    graph.add_conditional_edges("route", lambda s: "stop" if s["status"] == "BLOCKED" else "retrieve",
                                {"stop": END, "retrieve": "retrieve"})
    graph.add_conditional_edges("retrieve", lambda s: "agent_" + s["domain"].lower() if s["status"] == "SOURCES_FOUND" else "stop",
                                {**{"agent_" + d.lower(): "agent_" + d.lower() for d in DOMAINS}, "stop": END})
    graph.add_edge("trust", END)
    return graph.compile(checkpointer=checkpointer)


def research_evidence_handoff(root: Path, state: ResearchState) -> dict:
    """Read back curated RAG citations; never export excerpts, prompts or authority."""
    domain = state.get("domain")
    thread_id = state.get("task_id")
    if domain not in DOMAINS or not isinstance(thread_id, str) or not re.fullmatch(r"offline-[a-f0-9]{40}", thread_id):
        raise ValueError("unbound research result")
    bundle = load_domain_profiles(root)
    profile = bundle["domains"][domain]
    if state.get("bundle_sha256") != bundle["bundle_sha256"] or state.get("profile_sha256") != profile["profile_sha256"]:
        raise ValueError("stale research profile")
    def keys(citations):
        return [(c["source"], c["line"], c["source_sha256"]) for c in citations]
    try:
        current = retrieve(root, domain=domain, query=state["query"])
    except (OSError, UnicodeError, ValueError):
        current = []
    previous = state.get("citations", [])
    match = state.get("status") == "RESEARCH_DRAFT" and bool(current) and keys(current) == keys(previous)
    return {"contractVersion": "CAPITAL_AI_RESEARCH_EVIDENCE_HANDOFF@1",
            "threadId": thread_id, "domain": domain, "bundleSha256": bundle["bundle_sha256"],
            "profileSha256": profile["profile_sha256"],
            "citationDigests": sorted({c["source_sha256"] for c in current}) if match else [],
            "sourceCount": len(current) if match else 0,
            "status": "SOURCE_READBACK_MATCH" if match else "NOT_PROVEN",
            "authorityGranted": False}
