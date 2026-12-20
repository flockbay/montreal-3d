"""Select a municipal-only comparison on four streets alongside Drolet."""

import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STREETS = [
    "avenue Henri-Julien",
    "rue Berri",
    "avenue De Chateaubriand",
    "rue Saint-Denis",
]


def targets(root=ROOT):
    inputs = root / "runs/coverage-plan/district"
    selection = json.loads((inputs / "selection.json").read_bytes())
    chosen = set(selection["first"] + selection["additional"])
    buildings = json.loads((root / "runs/district/public/district.json").read_bytes())[
        "buildings"
    ]
    roofs = {b["id"]: b for b in buildings}
    result = []
    for row in json.loads((inputs / "candidates.json").read_bytes()):
        address = row["address"]
        number, street = address.split(" ", 1)
        if street not in STREETS or not re.match("7[34]\\d\\d", number):
            continue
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
    return sorted(result, key=lambda r: (STREETS.index(r["street"]), r["address"]))


if __name__ == "__main__":
    dest = ROOT / "runs/blocks"
    dest.mkdir(exist_ok=True)
    rows = targets()
    (dest / "targets.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2) + "\n"
    )
    ids = list(dict.fromkeys(i for r in rows for i in r["candidate_ids"]))
    (dest / "ids.txt").write_text("\n".join(ids) + "\n")
    print(len(rows), len(ids))
