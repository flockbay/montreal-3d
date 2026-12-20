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


def streets(report):
    groups = {}
    for row in report["details"]:
        street = row["address"].split(" ", 1)[1]
        groups.setdefault(street, []).append(row)
    return {"all": report["details"], **groups}


def visits(report):
    """Summarise matching windows and doors without counting hidden walls as errors."""
    out = {}
    for street, rows in streets(report).items():
        pairs = [
            r
            for r in rows
            if r["overlap"] is not None and r["tile_overlap"] is not None
        ]

        def midpoint(key, items):
            scores = [r[key] for r in items if r[key] is not None]
            return round(median(scores), 5) if scores else None

        out[street] = {
            "camera_count": len({k for r in rows for k in r["test"]}),
            "count": len(pairs),
            "grid": midpoint("tile_overlap", pairs),
            "overlap": midpoint("overlap", pairs),
            "wins": sum(r["overlap"] > r["tile_overlap"] for r in pairs),
            "losses": sum(r["overlap"] < r["tile_overlap"] for r in pairs),
            "door_predictions": sum(r["repeats"]["door"]["fit"] for r in rows),
            "doors_repeated": sum(r["repeats"]["door"]["matched"] for r in rows),
            "color_error": midpoint("color_mae", rows),
            "shared_color_error": midpoint("shared_color_mae", rows),
        }
    return out


def by_street(sparse, panels, projected):
    """Use the procedural tile when no opening survives the viewer filters."""
    release = {
        "observations": [
            r for r in projected if any(p["kind"] != "balcony" for p in r["openings"])
        ]
    }
    report = {}
    for name, rows in streets(panels).items():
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
