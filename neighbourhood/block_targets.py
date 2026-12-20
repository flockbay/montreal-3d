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


def targets(root=ROOT, *, check=False, streets=STREETS):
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
        if street not in streets or not re.match("7[34]\\d\\d", number):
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
    return sorted(result, key=lambda r: (streets.index(r["street"]), r["address"]))


def weighted_views(rows, candidates, photos):
    from neighbourhood.coverage_plan import MTM

    weights = {}
    for i, (r, keys) in enumerate(zip(rows, candidates, strict=True)):
        (x, z), (u, v) = r["a"], r["b"]
        width = math.hypot(u - x, v - z)
        for key in keys:
            p = photos[key]
            e, n = MTM.transform(p["lon"], p["lat"])
            dx = e - 295300 - (x + u) / 2
            dz = 5045000 - n - (z + v) / 2
            d = math.hypot(dx, dz)
            cosine = (dx * (v - z) - dz * (u - x)) / (width * d)
            leafless = datetime.fromtimestamp(p["captured_ms"] / 1000, UTC).month in (
                11,
                12,
                1,
                2,
                3,
                4,
            )
            quality = (
                max(0, cosine) ** 5 * min(1, d / 8, 18 / d) * (1 if leafless else 0.6)
            )
            weights.setdefault(key, {})[i] = quality
    return weights


def dense(rows, reserved, root=ROOT):
    """Allocate an equal second image budget, favouring front-on winter views."""
    inputs = root / "runs/coverage-plan/district"
    data = {
        row["address"]: row
        for row in json.loads((inputs / "candidates.json").read_bytes())
    }
    photos = json.loads((inputs / "panoramas.json").read_bytes())
    excluded = {key for r in reserved for key in r["candidate_ids"]}
    chosen = {key for r in rows for key in r["candidate_ids"]}
    candidates = [
        set(data[r["address"]]["frontal_ids"]) - excluded - chosen for r in rows
    ]
    weights = weighted_views(rows, candidates, photos)
    totals = [0.3] * len(rows)
    for _ in range(min(len(chosen), len(weights))):
        key = max(
            weights,
            key=lambda k: (sum(w / totals[i] for i, w in weights[k].items()), k),
        )
        chosen.add(key)
        for i, w in weights.pop(key).items():
            totals[i] += w
    return [
        {
            **r,
            "candidate_ids": sorted(
                chosen.intersection(data[r["address"]]["candidate_ids"])
            ),
        }
        for r in rows
    ]


def audit(rows, reserved, root=ROOT):
    """Allocate up to 40 unused frontal photos after the layout policy is frozen."""
    from neighbourhood.coverage_selection import choose

    excluded = {k for r in rows + reserved for k in r["candidate_ids"]}
    fronts = json.loads(
        (root / "runs/coverage-plan/district/candidates.json").read_bytes()
    )
    candidates = {r["address"]: set(r["frontal_ids"]) - excluded for r in fronts}
    groups = [candidates[r["address"]] for r in rows if candidates[r["address"]]]
    chosen = set(choose(groups, set())[:40])
    return [
        {**r, "candidate_ids": sorted(chosen.intersection(candidates[r["address"]]))}
        for r in rows
    ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--check", action="store_true")
    group.add_argument("--dense", action="store_true")
    group.add_argument("--audit", action="store_true")
    args = parser.parse_args()
    dest = ROOT / ("runs/blocks-check" if args.check else "runs/blocks")
    rows = targets(check=args.check)
    if args.dense or args.audit:
        reserved = targets(check=True)
        rows = dense(rows, reserved)
        dest = ROOT / "runs/blocks-dense"
    if args.audit:
        rows = audit(rows, reserved)
        dest = ROOT / "runs/blocks-audit"
    dest.mkdir(exist_ok=True)
    (dest / "targets.json").write_text(
        json.dumps(rows, ensure_ascii=False, indent=2) + "\n"
    )
    ids = list(dict.fromkeys(i for r in rows for i in r["candidate_ids"]))
    (dest / "ids.txt").write_text("\n".join(ids) + "\n")
    print(len(rows), len(ids))
