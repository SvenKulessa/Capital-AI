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

from domain_profile_binding import BoundDomainTask, load_domain_profiles

DOMAINS = ("PLATFORM", "TRUST", "MARKET", "GROWTH", "PRODUCT")
# Public, curated, repository-owned references only; no arbitrary path in a task.
# Exact sanitized owner evidence; new revisions require an explicit reviewed pin.
SMTP_RECOVERY_SOURCE = "docs/growth/evidence/smtp-recovery-20261202.json"
PINNED_EVIDENCE_SHA256 = {
    SMTP_RECOVERY_SOURCE: "ac2ffa6d45bebeaa8c058fa1ec1f49581317fa9dedbec1021456bbed3f8bb83d",
}
SOURCES = {
    "PLATFORM": ("docs/architecture/EXECUTION-FIRST-LANGGRAPH.md",
                 "docs/platform/LANGGRAPH-WORKER-READBACK-20261115.md"),
    "TRUST": ("AGENTS.md", "docs/architecture/EXECUTION-FIRST-LANGGRAPH.md"),
    # The MARKET profile is already shipped in the offline worker and bound
    # into checkpoint identity; no additional Docker source or authority.
    "MARKET": ("AGENTS.md", "docs/architecture/EXECUTION-FIRST-LANGGRAPH.md",
               "CAPITAL-AI-MARKET/domain.prompt.json"),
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
                         expected_bundle_sha256: str | None = None,
                         observe_retrieval=None):
    """Existing offline LangGraph supervisor -> retriever -> specialist -> TRUST.

    Repo-owned profile metadata only; NEVER converts a prompt into authority.
    Checkpoint callers must bind expected_bundle_sha256 to trusted task scope.
    """
    from langgraph.graph import END, START, StateGraph

    if observe_retrieval is not None and not callable(observe_retrieval):
        raise ValueError("invalid local retrieval observer")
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
        # Host-local observation, never persisted or derived from recovered state.
        if observe_retrieval is not None:
            observe_retrieval()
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


def unproven_research_result(binding: BoundDomainTask, *, blocked: bool = False) -> dict:
    """Project only trusted task identity; never return a rejected checkpoint."""
    return {"task_id": binding.thread_id, "domain": binding.domain,
            "query": binding.query, "bundle_sha256": binding.bundle_sha256,
            "profile_sha256": binding.profile_sha256, "profile_skills": list(binding.skills),
            "status": "BLOCKED" if blocked else "NOT_PROVEN", "citations": [],
            "source_count": 0, "agent_route": [], "retrieval_metrics": {},
            "recommendation": "Source readback not proven; use a new task identity"}


def readback_research_result(root: Path, state: ResearchState, *, binding: BoundDomainTask) -> dict:
    """Validate complete citations against the original host-bound task and current bytes.

    This is source integrity, not checkpoint authentication or execution authority.
    Never use a query or scope supplied by a recovered checkpoint to select sources.
    """
    if not isinstance(binding, BoundDomainTask) or not binding.matches_state(state):
        raise ValueError("unbound research result")
    bundle = load_domain_profiles(root)
    profile = bundle["domains"][binding.domain]
    if (binding.bundle_sha256 != bundle["bundle_sha256"]
            or binding.profile_sha256 != profile["profile_sha256"]
            or binding.skills != tuple(profile["skills"])):
        raise ValueError("stale research profile")
    rejected = unproven_research_result(binding, blocked=state.get("status") == "BLOCKED")
    if state.get("status") != "RESEARCH_DRAFT":
        return rejected
    previous = state.get("citations")
    if type(previous) is not list or not 1 <= len(previous) <= 3:
        return rejected
    for citation in previous:
        if (type(citation) is not dict
                or set(citation) != {"source", "line", "source_sha256", "excerpt"}
                or type(citation["source"]) is not str or citation["source"] not in SOURCES[binding.domain]
                or type(citation["line"]) is not int or citation["line"] < 1
                or type(citation["source_sha256"]) is not str
                or re.fullmatch(r"[a-f0-9]{64}", citation["source_sha256"]) is None
                or type(citation["excerpt"]) is not str or len(citation["excerpt"]) > 360):
            return rejected
    metrics = {}
    try:
        current = retrieve(root, domain=binding.domain, query=binding.query, metrics=metrics)
    except (OSError, UnicodeError, ValueError):
        return rejected
    route = ["supervisor", "retriever", binding.domain.lower() + "_analyst", "trust_reviewer"]
    recommendation = "Source-bound analysis only; no autonomous actions"
    if (not current or previous != current or state.get("agent_route") != route
            or state.get("specialist") != binding.domain
            or type(state.get("source_count")) is not int or state["source_count"] != len(current)
            or state.get("recommendation") != recommendation):
        return rejected
    # Recompute deterministic metrics; elapsed time belongs to the original graph,
    # not a reproducible source-integrity receipt. Never import arbitrary fields.
    metrics.pop("elapsed_us", None)
    return {**rejected, "status": "RESEARCH_DRAFT", "citations": current,
            "source_count": len(current), "agent_route": route, "specialist": binding.domain,
            "retrieval_metrics": metrics, "recommendation": recommendation}


def research_evidence_handoff(root: Path, state: ResearchState, *, binding: BoundDomainTask) -> dict:
    """Reference-only receipt from a trusted host binding; no excerpts or authority."""
    verified = readback_research_result(root, state, binding=binding)
    citations = verified["citations"]
    match = verified["status"] == "RESEARCH_DRAFT"
    return {"contractVersion": "CAPITAL_AI_RESEARCH_EVIDENCE_HANDOFF@1",
            "threadId": binding.thread_id, "domain": binding.domain, "bundleSha256": binding.bundle_sha256,
            "profileSha256": binding.profile_sha256,
            "citationDigests": sorted({c["source_sha256"] for c in citations}) if match else [],
            "sourceCount": len(citations) if match else 0,
            "status": "SOURCE_READBACK_MATCH" if match else "NOT_PROVEN",
            "authorityGranted": False}


def adaptive_research_decision(*, research_depth: str, verified: dict,
                               prior_draft: bool, retrieval_performed: bool) -> dict:
    """Advisory classification of the existing offline readback, not rights evidence.

    Call only after the current host-bound task and curated sources were checked.
    No caller or checkpoint can authorize external knowledge through this result.
    """
    if type(research_depth) is not str or research_depth not in ("R1", "R2", "R3", "R4"):
        raise ValueError("invalid advisory research depth")
    if type(prior_draft) is not bool or type(retrieval_performed) is not bool:
        raise ValueError("invalid research observation")
    matched = verified.get("status") == "RESEARCH_DRAFT" and bool(verified.get("citations"))
    independent = research_depth in ("R3", "R4")
    if matched:
        if independent:
            action, reason = "INDEPENDENT_REVALIDATION", "HIGH_RISK_SOURCE_READBACK_ONLY"
        elif retrieval_performed:
            action, reason = "RESEARCH", "FRESH_CURATED_RETRIEVAL"
        else:
            action, reason = "REUSE", "CURRENT_CURATED_SOURCE_MATCH"
    elif prior_draft and not retrieval_performed:
        action, reason = "REFRESH", "PREVIOUS_DRAFT_NOT_REVALIDATED"
    else:
        action, reason = "RESEARCH", "NO_USABLE_CURATED_EVIDENCE"
    return {"action": action, "reason": reason, "researchDepth": research_depth,
            "sourceReadback": "SOURCE_READBACK_MATCH" if matched else "NOT_PROVEN",
            "retrievalPerformed": retrieval_performed,
            "independentReviewRequired": independent,
            "newTaskRequired": not matched,
            "knowledgeEvidenceStatus": "NOT_PROVEN", "authorityGranted": False}
