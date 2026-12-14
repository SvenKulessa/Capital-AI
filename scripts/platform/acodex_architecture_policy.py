"""Shared conservative retention policy; name signals never grant deletion."""
import re
from datetime import date

ARCHITECTURE_MARKERS = ("runner", "ghcr", "rusti", "docker", "container",
                        "publication", "cutover", "startup", "bootstrap",
                        "baseline", "acopy", "rclone", "integrity", "recovery",
                        "pin", "delivery", "render", "deploy", "bridge", "restore")
NAME = re.compile(r"([0-9]{4}-[0-9]{2}-[0-9]{2})_([A-Z]+)_([A-Z]+)_([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)_v([1-9][0-9]*)[.]([a-z0-9]+)", re.ASCII)

def architecture_keep(name):
    return any(marker in name.casefold() for marker in ARCHITECTURE_MARKERS)

def contract_valid(contract):
    return (type(contract) is dict
            and contract.get("schema") == "CAPITAL_AI_ACODE_SHARED_DELIVERY@1"
            and contract.get("filenameConvention") == "YYYY-MM-DD_BEREICH_URSPRUNG_THEMA_vN.erweiterung"
            and contract.get("generatedBy") == "CHATGPT"
            and contract.get("allowedDomains") == ["TRUST", "SECURITY", "PLATFORM", "PRODUCT", "GROWTH", "MARKET"]
            and contract.get("allowedExtensions") == ["sh", "py", "js", "mjs"]
            and contract.get("androidFolder") == "/public/CAPITAL-AI-ACODE-CHATGPT-EXCHANGE/shared")

def name_conforms(name, contract):
    if not contract_valid(contract):
        raise ValueError("NAMING_CONTRACT")
    if not isinstance(name, str) or len(name) > 180:
        return False
    matched = NAME.fullmatch(name)
    if not matched:
        return False
    day, domain, origin, _, _, ext = matched.groups()
    try:
        # JS validator also accepts year zero. Check calendar parity for that year.
        date.fromisoformat(("2000" + day[4:]) if day.startswith("0000") else day)
    except ValueError:
        return False
    return (domain in contract["allowedDomains"] and origin == contract["generatedBy"]
            and ext in contract["allowedExtensions"])
