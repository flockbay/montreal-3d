"""Rank weak municipal views for visual review before planning a Frontage walk."""

import argparse
import json
from collections import defaultdict

import cv2 as cv
import numpy as np

from neighbourhood.block_targets import ROOT


def verticals(gray, wall):
    """Typical deviation of long vertical features from plumb, in degrees."""
    lines = cv.createLineSegmentDetector(cv.LSD_REFINE_NONE).detect(gray)[0]
    if lines is None:
        return None
    x, y, u, v = lines.reshape(-1, 4).T
    length = np.hypot(u - x, v - y)
    angle = np.degrees(np.arctan2(abs(x - u), abs(y - v)))
    valid = (
        wall[((y + v) / 2).astype(int), ((x + u) / 2).astype(int)]
        & (length > 24)
        & (angle < 40)
    )
    if valid.sum() < 4:
        return None
    return round(float(np.median(angle[valid])), 2)


def measure(row):
    gray = cv.imread(str(ROOT / row["file"]), cv.IMREAD_GRAYSCALE)
    mask = cv.imread(str(ROOT / row["mask"]), cv.IMREAD_GRAYSCALE)
    if gray is None or mask is None or mask.shape != gray.shape:
        raise ValueError("Incomplete projection")
    wall = mask == 1
    light = float(np.percentile(gray[wall], 75)) if wall.any() else 0
    foliage = float((mask == 2).mean())
    lean = verticals(gray, wall)
    exposure = min(1, light / 75)
    visibility = min(1, float(wall.mean()) / 0.75)
    geometry = 0.65 if lean is None else 1 / (1 + (lean / 9) ** 2)
    frontal = min(1, max(0, row["cosine"]) / 0.85)
    factors = {
        "foliage" if foliage > 0.18 else "little visible wall": visibility,
        "dark": exposure,
        "few edges" if lean is None else "slanted edges": geometry,
        "oblique": frontal,
    }
    clarity = exposure * visibility * geometry * frontal
    return {
        "id": row["id"],
        "wall": round(float(wall.mean()), 3),
        "light": round(light, 2),
        "foliage": round(foliage, 3),
        "lean": lean,
        "clarity": round(clarity, 5),
        "issue": min(factors, key=factors.get) if clarity < 0.55 else "clear",
    }


def rank(views):
    ids = {r["id"] for r in views}
    if len(ids) != len(views):
        raise ValueError("Each camera can vote only once")
    ordered = sorted(views, key=lambda r: (-r["clarity"], r["id"]))
    if not views:
        return {"score": 0, "cameras": [], "best": None, "issue": "missing"}
    best = ordered[0]
    second = ordered[1]["clarity"] if len(ordered) > 1 else 0
    return {
        "score": round(0.75 * best["clarity"] + 0.25 * second, 5),
        "cameras": sorted(ids),
        "best": best,
        "issue": best["issue"],
    }


def inspect(work):
    groups = defaultdict(list)
    for row in json.loads((work / "crops.json").read_bytes()):
        groups[row["address"]].append(measure(row))
    results = {}
    for f in json.loads((work / "features.json").read_bytes()):
        name = f["address"]
        results[name] = {**rank(groups[name]), "confidence": f["confidence"]}
    return results


def singles(crops, ranks):
    groups = defaultdict(list)
    for row in crops:
        groups[row["address"]].append(row)
    base = []
    selected = []
    for name, rows in groups.items():
        base.append(max(rows, key=lambda r: r["score"]))
        selected.append(next(r for r in rows if r["id"] == ranks[name]["best"]["id"]))
    return base, selected


def evaluate(ranks, report):
    fit = {i for r in ranks.values() for i in r["cameras"]}
    test = {i for row in report["details"] for i in row["test"]}
    if fit & test:
        raise ValueError("Camera reused for evaluation")
    results = {}
    for name in ("score", "confidence"):
        # Allocate the same review budget before looking at test outcomes.
        order = sorted(ranks, key=lambda a: (ranks[a][name], a))
        review = set(order[: round(len(order) / 4)])
        groups = {}
        for label, keep in [("review", True), ("other", False)]:
            sample = [
                r
                for r in report["details"]
                if r["address"] in ranks
                and (r["address"] in review) == keep
                and r["overlap"] is not None
                and r["tile_overlap"] is not None
            ]
            groups[label] = {
                "scored": len(sample),
                "low": sum(r["overlap"] < 0.1 for r in sample),
                "losses": sum(r["overlap"] < r["tile_overlap"] for r in sample),
                "median": round(float(np.median([r["overlap"] for r in sample])), 4)
                if sample
                else None,
            }
        results[name] = groups
    return results


def recapture(targets, initial, *additional):
    """Group hard-to-see frontages after checking the remaining cameras for alternatives."""
    persistent = {}
    alternate = {}
    streets = defaultdict(list)
    for row in targets:
        name = row["address"]
        if initial[name]["issue"] == "clear":
            continue
        options = [q[name] for q in (initial, *additional)]
        best = max(options, key=lambda r: r["best"]["clarity"] if r["best"] else -1)
        if best["issue"] == "clear":
            alternate[name] = best["best"]["id"]
            continue
        persistent[name] = {"issue": best["issue"], "best": best["best"]}
        streets[row["street"]].append(row)
    segments = []
    for street, rows in streets.items():
        # The pilot blocks are straight. Merge gaps shorter than a pair of Montréal lots.
        vectors = np.array([np.subtract(r["b"], r["a"]) for r in rows])
        axis = np.linalg.svd(vectors, full_matrices=False)[2][0]
        if axis[0] < 0:
            axis = -axis
        intervals = sorted(
            (*sorted(np.array([r["a"], r["b"]]) @ axis), r["address"]) for r in rows
        )
        end = -np.inf
        for a, b, address in intervals:
            if a - end > 20:
                start = a
                segment = {"street": street, "addresses": []}
                segments.append(segment)
            end = max(end, b)
            segment["addresses"].append(address)
            segment["metres"] = round(float(end - start), 1)
    return {
        "persistent": persistent,
        "alternate": alternate,
        "segments": sorted(segments, key=lambda r: -len(r["addresses"])),
    }


def paired(first, second):
    before = {r["address"]: r for r in first}
    pairs = []
    for row in second:
        old = before.get(row["address"])
        if not old:
            continue
        if old["test"] != row["test"]:
            raise ValueError("Mismatched check cameras")
        if old["overlap"] is not None and row["overlap"] is not None:
            pairs.append((old["overlap"], row["overlap"]))
    return {
        "paired": len(pairs),
        "wins": sum(x < y for x, y in pairs),
        "losses": sum(x > y for x, y in pairs),
        "medians": np.median(pairs, axis=0).tolist() if pairs else None,
    }


def compare_single(source, checks):
    from neighbourhood import block_features

    def inputs(path):
        return [
            json.loads((path / f"{name}.json").read_bytes())
            for name in ("targets", "crops")
        ]

    rows, crops = inputs(source)
    ranks = json.loads((source / "quality.json").read_bytes())
    models = [
        block_features.analyze(rows, group, source)[0]
        for group in singles(crops, ranks)
    ]
    for check in checks:
        target = ROOT / "runs" / ("blocks-" + check)
        reserved = {}
        block_features.analyze(*inputs(target), target, reserved)
        reports = [
            block_features.compare(model, reserved)["details"] for model in models
        ]
        (target / "single-quality.json").write_text(
            json.dumps(reports, ensure_ascii=False) + "\n"
        )
        print(check, paired(*reports))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--single",
        action="store_true",
        help="Compare one selected photo per address using the saved ranks",
    )
    args = parser.parse_args()
    cv.setNumThreads(2)

    def scan(group):
        folder = ROOT / "runs" / ("blocks-" + group)
        ranks = inspect(folder)
        (folder / "quality.json").write_text(
            json.dumps(ranks, ensure_ascii=False, indent=2) + "\n"
        )
        return ranks

    for name, checks in [("dense", ["check", "audit"]), ("older", ["newer"])]:
        source = ROOT / "runs" / ("blocks-" + name)
        if args.single:
            compare_single(source, checks)
            continue
        ranks = scan(name)
        extras = []
        for check in checks:
            target = ROOT / "runs" / ("blocks-" + check)
            outcomes = source / "eval" if check == "check" else target
            report = json.loads((outcomes / "feature-comparison.json").read_bytes())
            metrics = evaluate(ranks, report)
            (outcomes / "quality-score.json").write_text(
                json.dumps(metrics, indent=2) + "\n"
            )
            print(check, metrics)
            extras.append(scan(check))
        plan = recapture(
            json.loads((source / "targets.json").read_bytes()), ranks, *extras
        )
        (source / "recapture.json").write_text(
            json.dumps(plan, indent=2, ensure_ascii=False) + "\n"
        )
        print(name, len(plan["persistent"]), len(plan["alternate"]))
