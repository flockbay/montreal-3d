"""Check photo references and rendered evidence for each edited frontage."""

from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import gzip
import json

from neighbourhood.avenue_review import WORK, digest, read

SIGNOFF = Path(__file__).with_suffix(".json")
FOLDER = WORK / "fences"
CAPTURE = FOLDER / "final"


def drawings(payload):
    grouped = defaultdict(list)
    for row in json.loads(gzip.decompress(payload)):
        if row["name"].endswith("avenue De Chateaubriand"):
            grouped[row["name"][:4]].append(row)
    return {
        k: sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
        for k, rows in grouped.items()
    }


def pending(before, candidate, decisions):
    return sorted(
        k
        for k, fingerprint in candidate.items()
        if before.get(k) != fingerprint
        and (
            decisions.get(k, {}).get("drawing") != fingerprint
            or decisions.get(k, {}).get("decision") != "accept"
        )
    )


def renders(k, answer):
    return {
        name: digest(CAPTURE / "compare" / name)
        for name in [
            f"{k}-{answer[k]['city']}{suffix}.png" for suffix in ("", "-garden")
        ]
    }


def check(previous, payload, decisions):
    before, candidate = drawings(previous), drawings(payload)
    changed = pending(before, candidate, {})
    missing = pending(before, candidate, decisions)
    if not changed or not (CAPTURE / "renders.json").exists():
        return changed
    receipt = read(CAPTURE / "renders.json")
    if receipt["facades"] != sha256(payload).hexdigest():
        return changed
    answer = read(CAPTURE / "answer.json")
    sites = read(WORK / "gardens/sites.json")
    for k in changed:
        if k in missing:
            continue
        record = decisions[k]
        evidence = set(record.get("evidence", []))
        images = renders(k, answer)
        if (
            len(evidence) < 2
            or not evidence.issubset(sites[k]["cameras"])
            or not record.get("note")
            or record.get("renders") != images
            or any(
                receipt["images"].get(name) != value for name, value in images.items()
            )
        ):
            missing.append(k)
    return sorted(missing)


def require_review(previous, payload, preview):
    candidate = drawings(payload)
    changed = pending(drawings(previous), candidate, {})
    if not changed:
        return
    FOLDER.mkdir(parents=True, exist_ok=True)
    missing = check(previous, payload, read(SIGNOFF) if SIGNOFF.exists() else {})
    queue = {k: dict(drawing=candidate[k], needsReview=k in missing) for k in changed}
    (FOLDER / "queue.json").write_text(json.dumps(queue, indent=2))
    if missing and not preview:
        raise ValueError("Visual review required for " + ", ".join(missing))
