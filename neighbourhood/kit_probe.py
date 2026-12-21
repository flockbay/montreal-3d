"""Measure held-out slab corners independently of the balcony depth search."""

import json
import os
from pathlib import Path

import numpy as np

from neighbourhood import block_architect_report as report
from neighbourhood import block_avenue, kit, kit_review
from neighbourhood.block_grade import local

WORK = report.WORK / "overnight"
LABELS = Path(__file__).with_suffix(".json")


def stereo(views, points):
    """Intersect two observation rays expressed on the rectified façade plane."""
    if len(views) != 2 or not all(v["registered"] for v in views) or None in points:
        return None
    xy = np.array(points) - np.array([v["shift"] for v in views]) - [0, 400]
    a, b, d = np.array([v["pose"] for v in views]).T
    camera = np.column_stack([200 + 100 * a, 860 - 100 * b])
    slope = (camera - xy) / d[:, None]
    u = xy[1] - xy[0]
    direction = slope[0] - slope[1]
    leverage = float(np.linalg.norm(direction))
    if leverage < 32:
        return None
    z = float((direction @ u) / (direction @ direction))
    miss = float(np.linalg.norm(direction * z - u))
    if not 0.2 <= z <= 3.5 or miss > 16:
        return None
    return {
        "projection": round(z, 3),
        "mismatch": round(miss, 1),
        "baseline": round(leverage / 100, 3),
    }


def view(key, face, width, cid, root):
    src = root / "images" / (cid + ".json")
    meta = report.read(src)
    if str(meta["id"]) != cid:
        raise ValueError("Mismatched camera ID")
    x, d, y = local(np.array([report.projection.camera(meta)[0]]), face)[0]
    if root == kit.AVENUE:
        offset = report.read(root / f"cal-{key}-{cid}.json")[2]
    else:
        offset = report.read(root / f"check-{key}-{cid}.json")["offset"]
    return {
        "id": cid,
        "pose": [x, y, d],
        "shift": [v * width * 100 / report.cal.W for v in (offset or [0, 0])],
        "registered": offset is not None,
    }


def measure(candidate=None):
    sources = block_avenue.frozen()
    kit.check_cameras(sources, kit.RESERVED)
    marks = report.read(kit_review.MARKS)
    previous = report.read(kit_review.FROZEN)
    jobs = {j[2]["address"][:4]: j for j in report.cal.inputs()}
    results = {}
    for k, r in report.read(LABELS).items():
        s = sources[k]
        width = s["width"]
        plan = s["first"] | s["changes"]
        if r["camera"] != s["reserved"]:
            raise ValueError("Evaluation camera changed")
        views = [
            view(k, jobs[k][2], width, cid, root)
            for cid, root in [(r["camera"], kit.AVENUE), (kit.RESERVED[k], kit.WORK)]
        ]
        labels = [r["points"], marks[k]["balcony"]]
        original = previous[k]["parts"]["balcony"]
        indices = [m["index"] for m in original["decks"]]
        initial = {m["index"]: m["before"] for m in original["decks"]}
        if candidate is not None:
            kit_review.rebuild(s, candidate[k])
        changes = (
            (candidate or {})
            .get(k, {})
            .get("parts", {})
            .get("balcony", {})
            .get("decks", [])
        )
        chosen = {m["index"]: m["after"] for m in changes}
        decks = [
            {"before": initial[i], "after": chosen.get(i, initial[i])} for i in indices
        ]
        points = [stereo(views, list(pair)) for pair in zip(*labels, strict=True)]
        compare = {}
        for name, part in [("raw", original), ("candidate", {"decks": decks})]:
            pairs = kit.family("balcony").landmarks(plan, width, part)
            compare[name] = [
                kit_review.distances(v, width, pairs, obs) if v["registered"] else []
                for v, obs in zip(views, labels, strict=True)
            ]
        results[k] = {
            "corners": points,
            "indices": indices,
            "errors": compare,
            "depths": [
                [d["before"][3], prev["after"][3], d["after"][3]]
                for d, prev in zip(decks, original["decks"], strict=True)
            ],
        }
    return results


if __name__ == "__main__":
    os.umask(0o077)
    results = measure(report.read(Path(__file__).with_name("kit_depth_fits.json")))
    WORK.mkdir(exist_ok=True, parents=True)
    (WORK / "balconies.json").write_text(json.dumps(results, indent=2))
    for i in range(2):
        for name in ["raw", "candidate"]:
            errors = [p for row in results.values() for p in row["errors"][name][i]]
            print(i, name, len(errors), np.mean(errors, axis=0))
