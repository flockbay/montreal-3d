"""Select a municipal-only comparison on four streets alongside Drolet."""

import argparse
import json
import math
import re
from datetime import UTC, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STREETS = [
    "avenue Henri-Julien",
    "rue Berri",
    "avenue De Chateaubriand",
    "rue Saint-Denis",
]


def targets(root=ROOT, *, check=False):
    inputs = root / "runs/coverage-plan/district"
    selection = json.loads((inputs / "selection.json").read_bytes())
    chosen = set(selection["first"] + selection["additional"])
    buildings = json.loads((root / "runs/district/public/district.json").read_bytes())[
        "buildings"
    ]
    roofs = {b["id"]: b for b in buildings}
    result = []
    holdout = []
    for row in json.loads((inputs / "candidates.json").read_bytes()):
        address = row["address"]
        number, street = address.split(" ", 1)
        if street not in STREETS or not re.match("7[34]\\d\\d", number):
            continue
        if check:
            holdout.append(row)
        b = roofs[row["roof"]]
        face = max(
            (f for f in b["faces"] if f["address"] == address),
            key=lambda f: math.dist(f["a"], f["b"]),
        )
        result.append(
            {
                **face,
                "street": street,
                "roof": b["id"],
                "h": b["h"],
                "candidate_ids": sorted(chosen.intersection(row["candidate_ids"])),
            }
        )
    if check:
        from neighbourhood.coverage_selection import choose

        photos = json.loads((inputs / "panoramas.json").read_bytes())

        def bare(k):
            return datetime.fromtimestamp(
                photos[k]["captured_ms"] / 1000, UTC
            ).month in (11, 12, 1, 2, 3, 4)

        groups = []
        for row in holdout:
            other = (
                set(row["frontal_ids"]) - chosen or set(row["candidate_ids"]) - chosen
            )
            if other:
                groups.append({k for k in other if bare(k)} or other)
        extra = set(choose(groups, set()))
        for source, r in zip(holdout, result, strict=True):
            r["candidate_ids"] = sorted(extra.intersection(source["candidate_ids"]))
    return sorted(result, key=lambda r: (STREETS.index(r["street"]), r["address"]))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    dest = ROOT / ("runs/blocks-check" if args.check else "runs/blocks")
    dest.mkdir(exist_ok=True)
    rows = targets(check=args.check)
    (dest / "targets.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2) + "\n"
    )
    ids = list(dict.fromkeys(i for r in rows for i in r["candidate_ids"]))
    (dest / "ids.txt").write_text("\n".join(ids) + "\n")
    print(len(rows), len(ids))
