"""Compare pre-render opening estimates on identical addresses and test views."""

import argparse
import json
from pathlib import Path
from statistics import median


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
        raise ValueError("No common test views")
    for name in scores[0]:
        report[name] = {
            "median": round(median(s[name] for s in scores), 5),
            "wins": sum(s[name] > s["grid"] for s in scores),
            "losses": sum(s[name] < s["grid"] for s in scores),
        }
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("first", type=Path)
    parser.add_argument("dense", type=Path)
    parser.add_argument("release", type=Path)
    args = parser.parse_args()
    print(
        json.dumps(
            compare(
                *(
                    json.loads(p.read_bytes())
                    for p in (args.first, args.dense, args.release)
                )
            ),
            indent=2,
        )
    )
