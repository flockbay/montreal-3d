"""Private block study with one withheld panorama per façade."""

import hashlib
import json
from pathlib import Path

from neighbourhood import block_architect as arch


def check_split(working, reserved):
    used = {camera for group in working.values() for camera in group}
    if (
        set(working) != set(reserved)
        or used.intersection(reserved.values())
        or not all(reserved.values())
    ):
        raise ValueError("Missing or reused evaluation camera")


def digest(first, revision, width):
    models = [arch.construct(p, width) for p in (first, revision)]
    return hashlib.sha256(
        json.dumps(models, sort_keys=True, allow_nan=False).encode()
    ).hexdigest()


def frozen():
    rows = json.loads(Path(__file__).with_suffix(".json").read_text())
    check_split(
        {k: r["working"] for k, r in rows.items()},
        {k: r["reserved"] for k, r in rows.items()},
    )
    for key, r in rows.items():
        first = r["first"]
        if r["signature"] != digest(first, first | r["changes"], r["width"]):
            raise ValueError(f"Drawings changed since the split for {key}")
    return rows
