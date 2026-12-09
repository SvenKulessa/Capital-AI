"""Bounded SEO evidence projection; no scheduler, permissions or provider writes."""
import re

def project_seo_phases(report, expected_sha=None, *, trusted_deployment=False):
    report = report if isinstance(report, dict) else {}
    runtime = report.get("runtimeIdentity")
    runtime = runtime if isinstance(runtime, dict) else {}
    md = report.get("markdown")
    md = md if isinstance(md, dict) else {}
    valid_sha = isinstance(expected_sha, str) and re.fullmatch(r"[a-f0-9]{40}", expected_sha)
    bound = bool(valid_sha and runtime.get("sourceSha") == expected_sha
                 and runtime.get("status") == "RUNTIME_VERIFIED"
                 and runtime.get("evidence") == "RENDER_DEPLOYMENT_ENVIRONMENT")
    def status(value):
        return value if value in ("PASS", "FAIL") else "NOT_PROVEN"
    return {"E02": status(md.get("status")), "E03": status(report.get("seoStatus")),
            "E06": ("VERIFIED" if trusted_deployment is True else "SOURCE_SHA_MATCH") if bound and md.get("status") == "PASS" and report.get("seoStatus") == "PASS" else "NOT_PROVEN"}

def kpi_status(report):
    if not isinstance(report, dict) or report.get("schema") != "CAPITAL_AI_SEO_AGGREGATE@1" or report.get("property") != "properties/548187678" or report.get("gscProperty") != "sc-domain:capital-ai.online":
        return "NOT_PROVEN"
    windows = report.get("windows")
    if not isinstance(windows, list) or len(windows) != 2:
        return "NOT_PROVEN"
    from datetime import date, timedelta
    ranges = []
    for row, label in zip(windows, ("current", "previous")):
        if not isinstance(row, dict) or row.get("label") != label:
            return "NOT_PROVEN"
        try:
            start, end = date.fromisoformat(row["startDate"]), date.fromisoformat(row["endDate"])
            if (end-start).days != 27:
                return "NOT_PROVEN"
            ranges.append((start,end))
        except (KeyError, ValueError, TypeError):
            return "NOT_PROVEN"
        for key, fields in (("gsc", ("clicks","impressions","ctr","position")), ("ga4", ("sessions","engagedSessions","keyEvents"))):
            values = row.get(key)
            if not isinstance(values, dict) or set(values) != set(fields):
                return "NOT_PROVEN"
            for field in fields:
                v = values[field]
                if type(v) not in (int,float) or not 0 <= v <= 9007199254740991:
                    return "NOT_PROVEN"
                if field not in ("ctr","position") and type(v) is not int:
                    return "NOT_PROVEN"
                if field == "ctr" and v > 1:
                    return "NOT_PROVEN"
        if row["gsc"]["clicks"] > row["gsc"]["impressions"] or row["ga4"]["engagedSessions"] > row["ga4"]["sessions"]:
            return "NOT_PROVEN"
    return "MEASURED" if ranges[1][1] + timedelta(days=1) == ranges[0][0] else "NOT_PROVEN"

def audit_seo(root, *, public_reads=False, google_reads=False, expected_sha=None):
    """Fixed existing readers only. Never return raw subprocess/provider output."""
    import json
    import subprocess
    def read(command, payload=None):
        try:
            r = subprocess.run(command, cwd=root, input=payload, text=True, capture_output=True, timeout=600, check=False)
            if (r.returncode not in (0,1) or (payload is not None and r.returncode != 0)
                    or len(r.stdout) > 1048576):
                return {}
            result = json.loads(r.stdout)
            return result if isinstance(result, dict) else {}
        except (OSError, ValueError, subprocess.TimeoutExpired):
            return {}
    report = read(["node","--experimental-strip-types","scripts/seo-production-readback.mjs","--markdown"]) if public_reads is True else {}
    phases = project_seo_phases(report, expected_sha)
    if google_reads is True:
        request = {"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"seo_aggregate_report","arguments":{}}}
        response = read(["node","scripts/google-maintenance-mcp.mjs"], json.dumps(request)+"\n")
        result = response.get("result")
        phases["E04"] = kpi_status(result.get("structuredContent")) if isinstance(result,dict) and result.get("isError") is False else "NOT_PROVEN"
    else:
        phases["E04"] = "NOT_PROVEN"
    # Local tests cannot attest to native CI or live consent.
    phases["E05"] = "NOT_PROVEN"
    return {key:phases[key] for key in ("E02","E03","E04","E05","E06")}
