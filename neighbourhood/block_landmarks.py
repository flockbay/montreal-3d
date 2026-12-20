"""Check visible opening centres against the grid, photo estimates and viewer.

The marks were read on shuffled 400 px square audit crops before overlaying
any predictions. Four fronts in each half of each street's view score ranking
were selected. A missing mark can reflect occlusion or uncertainty, so this
measures how many marked centres have a match and cannot score false positives.
Distances use estimated metres on the projection plane of the wall.
"""

import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
from scipy.optimize import linear_sum_assignment
from scipy.spatial.distance import cdist

from neighbourhood.block_features import tile
from neighbourhood.block_targets import ROOT, STREETS

WORK = ROOT / "runs/blocks"
VARIANTS = ("grid", "all_photos", "selected", "viewer")


def reference(mark, width, height):
    result = []
    for kind in ("window", "door"):
        for x, y in mark[kind + "s"]:
            if not (0 <= x < 400 and 0 <= y < 400):
                raise ValueError("Point outside wall crop")
            result.append((kind, x * width / 400, (400 - y) * height / 400))
    return result


def centres(boxes, width, height):
    return [
        (p["kind"], (p["x"] + p["w"] / 2) * width, (1 - p["y"] - p["h"] / 2) * height)
        for p in boxes
        if p["kind"] in ("window", "door")
    ]


def associate(ref, predicted, radius):
    """Maximize one-to-one spatial matches before minimizing total distance."""
    kinds = [None] * len(ref)
    if not ref or not predicted:
        return kinds
    dist = cdist([p[1:] for p in ref], [p[1:] for p in predicted])
    # One invalid match costs more than every valid distance combined.
    cost = np.where(dist <= radius, dist, (len(ref) + 1) * radius)
    for i, j in zip(*linear_sum_assignment(cost), strict=True):
        if dist[i, j] <= radius:
            kinds[i] = predicted[j][0]
    return kinds


def check_views(marks, audit, fit):
    if fit & {r["camera"] for r in marks}:
        raise ValueError("Shared panorama across fit and marks")
    for row in marks:
        if (row["address"], row["camera"]) not in audit:
            raise ValueError("Missing audit projection")


def read(path):
    return json.loads(path.read_bytes())


def layouts(marks, panels):
    audit = ROOT / "runs/blocks-audit"
    fit = {
        r["id"]
        for group in ("dense", "check")
        for r in read(ROOT / f"runs/blocks-{group}/crops.json")
    }
    fit.update(k for row in panels for k in row["views"])
    check_views(
        marks, {(r["address"], r["id"]) for r in read(audit / "crops.json")}, fit
    )
    targets = {r["address"]: r for r in read(audit / "targets.json")}
    buildings = {
        b["id"]: b
        for b in read(ROOT / "runs/district/public/district.json")["buildings"]
    }
    dense = {r["address"]: r for r in read(ROOT / "runs/blocks-dense/features.json")}
    selected = {r["address"]: r for r in read(WORK / "trial.json")["observations"]}
    viewer = {r["address"]: r for r in panels}
    for mark in marks:
        name = mark["address"]
        wall = targets[name]
        roof = buildings[wall["roof"]]
        width = math.dist(wall["a"], wall["b"])
        eave = (roof.get("pitch") or {}).get("eave", wall["h"])
        grid = centres(tile(wall, roof)["openings"], width, eave)
        yield {
            "address": name,
            "camera": mark["camera"],
            "street": wall["street"],
            "marks": reference(mark, width, wall["h"]),
            "grid": grid,
            "all_photos": centres(dense[name]["openings"], width, wall["h"]),
            "selected": centres(selected[name]["openings"], width, wall["h"]) or grid,
            "viewer": centres(viewer[name]["openings"], width, eave) or grid,
        }


def compare(radius=0.6, panels=None, marks=None):
    if marks is None:
        marks = read(Path(__file__).with_name("block_opening_marks.json"))
    if panels is None:
        panels = read(WORK / "panels.json")
    results = []
    for row in layouts(marks, panels):
        ref = row["marks"]
        results.append(
            {
                "address": row["address"],
                "street": row["street"],
                "camera": row["camera"],
                "actual": [p[0] for p in ref],
                **{key: associate(ref, row[key], radius) for key in VARIANTS},
            }
        )
    return results


def summarize(rows):
    counts = Counter(kind for row in rows for kind in row["actual"])
    out = {
        "sample": len(rows),
        "visible": sum(bool(r["actual"]) for r in rows),
        "windows": counts["window"],
        "doors": counts["door"],
    }
    for key in VARIANTS:
        table = Counter(
            (truth, found)
            for row in rows
            for truth, found in zip(row["actual"], row[key], strict=True)
        )
        out[key] = {
            "positions": sum(n for (_, found), n in table.items() if found),
            **{
                a + "_as_" + b: table[a, b]
                for a in ("door", "window")
                for b in ("door", "window")
            },
        }
    return out


if __name__ == "__main__":
    report = {}
    for radius in (0.35, 0.6, 1.0):
        rows = compare(radius)
        report[radius] = {
            "all": summarize(rows),
            "details": rows,
            **{
                street: summarize([r for r in rows if r["street"] == street])
                for street in STREETS
            },
        }
        print(radius, report[radius]["all"])
    (WORK / "landmark-checks.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n"
    )
