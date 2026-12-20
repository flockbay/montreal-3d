"""Compare façade opening masks on identical addresses and test views."""

import argparse
import json
from pathlib import Path
from statistics import median


class NoCommonViews(ValueError):
    pass


def compare(sparse, dense, release):
    first = {r["address"]: r for r in sparse["details"]}
    kept = {r["address"] for r in release["observations"] if r["openings"]}
    scores = []
    for row in dense["details"]:
        old = first.get(row["address"])
        if not old:
            continue
        if old["test"] != row["test"] or old["tile_overlap"] != row["tile_overlap"]:
            raise ValueError("Inconsistent evaluation set")
        if None in (row["tile_overlap"], row["overlap"], old["overlap"]):
            continue
        grid = row["tile_overlap"]
        scores.append(
            {
                "grid": grid,
                "first": old["overlap"],
                "dense": row["overlap"],
                "kept": row["overlap"] if row["address"] in kept else grid,
            }
        )
    report = {"paired": len(scores)}
    if not scores:
        raise NoCommonViews("No common test views")
    for name in scores[0]:
        report[name] = {
            "median": round(median(s[name] for s in scores), 5),
            "wins": sum(s[name] > s["grid"] for s in scores),
            "losses": sum(s[name] < s["grid"] for s in scores),
        }
    return report


def by_street(sparse, panels, projected):
    """Use the procedural tile when no opening survives the viewer filters."""
    release = {
        "observations": [
            r for r in projected if any(p["kind"] != "balcony" for p in r["openings"])
        ]
    }
    groups = {}
    for row in panels["details"]:
        street = row["address"].split(" ", 1)[1]
        groups.setdefault(street, []).append(row)
    report = {}
    for name, rows in [("all", panels["details"]), *groups.items()]:
        try:
            result = compare(sparse, {"details": rows}, release)
        except NoCommonViews:
            result = {"paired": 0}
        result.pop("dense", None)
        report[name] = result
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first", type=Path)
    parser.add_argument("dense", type=Path)
    parser.add_argument("release", type=Path)
    parser.add_argument(
        "--panels",
        action="store_true",
        help="Use viewer panels from street/block-layout.mjs and group results by street",
    )
    args = parser.parse_args()
    score = by_street if args.panels else compare
    print(
        json.dumps(
            score(
                *(
                    json.loads(p.read_bytes())
                    for p in (args.first, args.dense, args.release)
                )
            ),
            indent=2,
        )
    )
