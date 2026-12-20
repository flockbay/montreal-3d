"""Compare apparent wall displacement between survey dates and unrelated walls."""

import json
from collections import defaultdict

import numpy as np

from neighbourhood.block_projection_fit import links
from neighbourhood.block_targets import ROOT


def matches(first, second, control=False):
    left = {r["id"] for r in first}
    if any(r["id"] in left for r in second):
        raise ValueError("Shared camera")
    by_street = defaultdict(set)
    for row in first:
        name = row["address"]
        by_street[name.split(" ", 1)[1]].add(name)
    # Shift by half a street to test accidental agreement on repeating architecture.
    lookup = {}
    for group in by_street.values():
        names = sorted(group)
        if control and len(names) < 2:
            continue
        for i, address in enumerate(names):
            lookup[address] = (
                names[(i + len(names) // 2) % len(names)] if control else address
            )
    inverse = {v: k for k, v in lookup.items()}
    combined = first + [
        {**row, "address": inverse[row["address"]]}
        for row in second
        if row["address"] in inverse
    ]
    best = {}
    for link in links(combined):
        if link["ids"][0] not in left or link["ids"][1] in left:
            continue
        points = np.asarray(link["points"])
        delta = points[:, 1] - points[:, 0]
        offset = np.median(np.linalg.norm(delta, axis=1))
        address = link["address"]
        if address not in best or len(points) > best[address]["points"]:
            best[address] = {
                "address": address,
                "other": lookup[address],
                "ids": link["ids"],
                "points": len(points),
                "shift": round(float(offset), 3),
            }
    return list(best.values())


if __name__ == "__main__":
    work = ROOT / "runs/blocks-newer"
    older = json.loads((ROOT / "runs/blocks-older/crops.json").read_bytes())
    newer = json.loads((work / "crops.json").read_bytes())
    for mode in ["paired", "control"]:
        result = matches(older, newer, mode == "control")
        (work / f"{mode}.json").write_text(
            json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        )
        print(mode, len(result), sum(m["shift"] <= 0.5 for m in result))
