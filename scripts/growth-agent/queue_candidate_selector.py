"""Advisory queue selector for the existing host-bound supervisor.
Queue data never grants rights. The executor repeats admission under its lock.
"""
from continuous_pr_supervisor import Candidate
from provider_adapters import REPO, sha, BRANCH_RE
from run_reviewed_pr import (_verify_host_binding, assessment_from_private_file,
                             _PRIVATE_ROOT, TrustedHostBinding)
from auto_loop import Authority
import re


class QueueCandidateSelector:
    def __init__(self, http, *, read_queue, host_binding, authority_reader):
        if (not callable(read_queue) or not callable(authority_reader)
                or not isinstance(host_binding, TrustedHostBinding)):
            raise ValueError("trusted host capabilities required")
        self.http = http
        self.read_queue = read_queue
        self.host_binding = host_binding
        self.authority_reader = authority_reader

    def __call__(self, already_processed):
        if not isinstance(already_processed, frozenset):
            return None
        try:
            _verify_host_binding(self.host_binding)
            report = self.read_queue()
            main = self.http.github("/branches/main")["commit"]["sha"]
            if (not isinstance(report, dict) or not sha(main)
                    or report.get("schema") != "CAPITAL_AI_PR_QUEUE@1"
                    or report.get("authority") != "READ_ONLY_EVIDENCE"
                    or report.get("mergeAuthority") is not False
                    or report.get("mainSha") != main):
                return None
            rows, edges = report.get("queue"), report.get("edges")
            if (not isinstance(rows, list) or len(rows) > 3000
                    or not isinstance(edges, list) or len(edges) > 10000):
                return None
            ids = set()
            for row in rows:
                if (not isinstance(row, dict) or type(row.get("number")) is not int
                        or not 1 <= row["number"] <= 999999 or row["number"] in ids
                        or not sha(row.get("head")) or row.get("base") != main
                        or row.get("mergeAuthority") is not False
                        or not isinstance(row.get("reasons"), list)
                        or any(not isinstance(x, str) for x in row["reasons"])
                        or row.get("state") != ("WAIT_OR_REVIEW" if row["reasons"] else "CANDIDATE_ONLY")):
                    return None
                ids.add(row["number"])
            overlap = set()
            for edge in edges:
                if (not isinstance(edge, dict) or type(edge.get("a")) is not int
                        or type(edge.get("b")) is not int or edge["a"] not in ids
                        or edge["b"] not in ids or edge["a"] == edge["b"]):
                    return None
                overlap.update((edge["a"], edge["b"]))
            for row in rows:
                if (row["number"] in overlap
                        or row["reasons"] not in ([], ["HOLD_NOT_CLEARED"])):
                    continue
                candidate = Candidate(row["number"], row["head"])
                if candidate.key in already_processed:
                    continue
                pr = self.http.github(f"/pulls/{candidate.pr_number}")
                if (pr.get("number") != candidate.pr_number or pr.get("state") != "open"
                        or pr.get("draft") is not False or pr.get("mergeable") is not True
                        or pr.get("mergeable_state") != "clean"
                        or not isinstance(pr.get("title"), str)
                        or not isinstance(pr.get("labels"), list)
                        or any(not isinstance(label, dict) or not isinstance(label.get("name"), str) for label in pr["labels"])
                        or re.search(r"\bHOLD\b", "\n".join([pr["title"], pr.get("body") or "", *[label["name"] for label in pr["labels"]]]), re.I)
                        or not BRANCH_RE.fullmatch(pr.get("head", {}).get("ref") or "")
                        or pr.get("head", {}).get("sha") != candidate.head_sha
                        or pr.get("base", {}).get("sha") != main
                        or pr.get("base", {}).get("ref") != "main"
                        or any(pr.get(side, {}).get("repo", {}).get("id") != 1293009324
                               or pr.get(side, {}).get("repo", {}).get("full_name") != REPO
                               for side in ("head", "base"))):
                    continue
                try:
                    record, assessment = assessment_from_private_file(
                        str(_PRIVATE_ROOT / "approvals" / f"{candidate.pr_number}.json"),
                        pr_number=candidate.pr_number)
                    if (record["head_sha"] != candidate.head_sha or record["base_sha"] != main
                            or not assessment.approved()):
                        continue
                    authority = self.authority_reader(candidate, main)
                    if (not isinstance(authority, Authority) or authority.read_only
                            or not authority.allow_changes or not authority.allow_merge
                            or authority.max_repairs > 2):
                        continue
                    _verify_host_binding(self.host_binding)
                    if self.http.github("/branches/main")["commit"]["sha"] != main:
                        return None
                    return candidate
                except Exception:
                    continue
        except Exception:
            return None
        return None
