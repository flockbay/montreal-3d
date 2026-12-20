"""Infer wall samples and openings from rectified municipal panoramas.

Run from the Montréal 3D checkout after block_projection has written crops.json,
the wall JPEGs and semantic visibility PNGs for each input set.

    export PYTHONPATH="$PWD/runs/layers/packages" HF_HUB_OFFLINE=1
    python=runs/align-dec19/env/bin/python
    "$python" -m neighbourhood.block_features
    "$python" -m neighbourhood.block_features --work runs/blocks-check --compare runs/blocks/features.json
    "$python" -m unittest neighbourhood.block_features_test

features.json uses normalised rectangles from the top left of the wall as
seen from the street. Support counts separate images. Confidence summarises
visibility and repeat detections. The score is not a calibrated probability.

feature-checks.json reserves the second-ranked usable image at each address
with at least three views to compare one versus several fit views. Production
features use all views of that address. For an independent test, --compare
requires disjoint panorama IDs across both sets. feature-comparison.json
compares the supplied fitted rectangles with visible door/window mask pixels
on each test crop containing at least 80 such pixels. Each address gets one
vote via the median per-view IoU. Empty predictions count as zero on visible
test openings. Repeats match same-class detections one-to-one at 25% box IoU.
Colour errors compare unlit RGB swatches with exposure-compensated held-out
samples on a 0 to 255 scale. Both sets share segmentation and exposure models.
These checks measure cross-view consistency, not surveyed physical accuracy.

A shared colour control uses one median RGB swatch across all fitted walls.
The baseline approximates the window grid and palette in street/app/villeray/
model.ts. Comparison excludes 3D trim, inferred panels, lighting and storefront
overlays from both methods. The benchmark runs before viewer postprocessing.
"""

import argparse
import json
import math
import sys
from collections import defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory

import cv2 as cv
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "row"))
from facade_masks import generate, mask_path


def swatch(samples):
    if not samples:
        return None
    rgb = np.rint(np.median(samples, axis=0)).astype(int)
    return "#{:02x}{:02x}{:02x}".format(*rgb)


def casing(rgb, valid, x, y, w, h):
    """A vertical bright or dark stripe on both sides of a pane."""
    if h < 10 or w < 7 or x < 4 or x + w > 124:
        return None
    values = []
    for edge in (x, x + w):
        band = np.s_[y + h // 5 : y + h - h // 5, edge - 4 : edge + 4]
        if valid[band].mean() < 0.75:
            return None
        profile = np.median(rgb[band], axis=0)
        light = profile.mean(1)
        contrast = light.max() - light.min()
        if contrast < 42:
            return None
        if light.max() > 165 and light.max() - np.median(light) > 30:
            values.append(profile[light.argmax()])
        elif light.min() < 62 and np.median(light) - light.min() > 32:
            values.append(profile[light.argmin()])
        else:
            return None
    if np.abs(values[0] - values[1]).max() > 45:
        return None
    return np.mean(values, axis=0)


def observe(key, rgb, probs, labels, width, height, quality):
    """Read against the measured wall bounds. Unknown labels can hide sky or trees."""
    valid = (labels == 1) & (probs[:, :, 5] < 0.4) & (rgb.max(2) > 12)
    wall = valid & (probs[:, :, 1] > 0.66) & (rgb.mean(2) > 33)
    wall = cv.erode(wall.astype("uint8"), np.ones((3, 3), "uint8")).astype(bool)
    wall[:5] = wall[-14:] = False
    wall[:, :4] = wall[:, -4:] = False
    color = np.percentile(rgb[wall], 60, axis=0) if wall.sum() > 220 else None
    opening = probs[:, :, 2:4].sum(2)
    hits = []
    trim = []
    for balcony, field in [(False, opening), (True, probs[:, :, 4])]:
        binary = ((field > (0.32 if balcony else 0.44)) & valid).astype("uint8")
        _, components, stats, _ = cv.connectedComponentsWithStats(binary)
        for i, (x, y, w, h, area) in enumerate(stats[1:], 1):
            wide, tall = w * width / 128, h * height / 128
            if not 0 < x < 128 - w or y <= 0 or area < 0.42 * w * h:
                continue
            mask = components == i
            if balcony:
                if not (
                    1.15 < wide < 9.5 and 0.25 < tall < 2.15 and wide > 1.25 * tall
                ):
                    continue
                kind = "balcony"
            else:
                win, door = probs[mask, 2:4].mean(0)
                kind = "door" if door > win and tall > 1.30 and wide < 1.9 else "window"
                if not (0.38 < wide < 3.8 and 0.70 < tall < 3.65 and wide < 2.1 * tall):
                    continue
            if kind == "window":
                sample = casing(rgb, valid, x, y, w, h)
                if sample is not None:
                    trim.append(sample)
            hits.append(
                {
                    "kind": kind,
                    "rect": np.array([x, y, w, h]) / 128,
                    "strength": float(field[mask].mean() * area / (w * h)),
                }
            )
    return {
        "key": key,
        "hits": hits,
        "trim": trim,
        "color": color,
        "quality": quality,
        "visible": float(valid.mean()),
        "visibility": valid,
        "opening": opening,
    }


def affinity(a, b):
    d = np.minimum(a[:2] + a[2:], b[:2] + b[2:]) - np.maximum(a[:2], b[:2])
    intersection = max(0, d[0]) * max(0, d[1])
    return intersection / min(a[2] * a[3], b[2] * b[3])


def merge(views):
    groups = []
    hits = sorted(
        (
            (hit["strength"] * v["quality"], v["key"], hit)
            for v in views
            for hit in v["hits"]
        ),
        key=lambda row: -row[0],
    )
    for weight, key, hit in hits:
        matching = [
            group
            for group in groups
            if (group[0][2]["kind"] == "balcony") == (hit["kind"] == "balcony")
            and affinity(hit["rect"], group[0][2]["rect"]) > 0.38
        ]
        if not matching:
            groups.append([(weight, key, hit)])
        elif all(key != k for _, k, _ in matching[0]):
            matching[0].append((weight, key, hit))
    boxes = []
    for group in groups:
        weights = np.array([weight for weight, _, _ in group])
        if sum(weights) < 0.20:
            continue
        winner = group[0][2]["kind"]
        if winner != "balcony":
            doors = np.array([hit["kind"] == "door" for _, _, hit in group])
            winner = "door" if np.average(doors, weights=weights) > 0.5 else "window"
        rect = np.average([hit["rect"] for _, _, hit in group], weights=weights, axis=0)
        if any(
            (winner == "balcony") == (box["kind"] == "balcony")
            and affinity(rect, np.array([box[k] for k in "xywh"])) > 0.12
            for box in boxes
        ):
            continue
        boxes.append(
            {
                "kind": winner,
                "support": len(group),
                **{k: round(float(v), 5) for k, v in zip("xywh", rect, strict=True)},
            }
        )
    return sorted(boxes, key=lambda b: (b["y"], b["x"]))


def combine(views):
    if len({v["key"] for v in views}) < len(views):
        raise ValueError("A repeated image cannot corroborate itself")
    views = [v for v in views if v["visible"] > 0.14]
    boxes = merge(views)
    color = swatch([v["color"] for v in views if v["color"] is not None])
    visibility = max((v["visible"] for v in views), default=0.0)
    corroborated = sum(o["support"] > 1 for o in boxes) / max(1, len(boxes))
    confidence = (
        0.35 * visibility
        + 0.25 * (color is not None)
        + 0.15 * min(1, len(boxes) / 4)
        + 0.25 * corroborated
    )
    return {
        "color": color,
        "openings": boxes,
        "trimColor": swatch([t for v in views for t in v["trim"]]),
        "confidence": round(confidence, 3),
        "views": [v["key"] for v in views],
    }


def iou(result, view):
    """Score only visible pixels on a reserved crop, excluding railings."""
    actual = view["opening"] > 0.44
    visible = view["visibility"]
    if (actual & visible).sum() < 80:
        return None
    drawn = np.zeros_like(actual)
    for o in result["openings"]:
        if o["kind"] != "balcony":
            x, y, w, h = [round(128 * o[k]) for k in "xywh"]
            drawn[y : y + h, x : x + w] = True
    return round(
        float((drawn & actual & visible).sum() / ((drawn | actual) & visible).sum()), 4
    )


def expose(bgr, labels):
    pixels = bgr[labels == 1]
    if len(pixels) < 1000:
        return bgr
    median = np.median(pixels.mean(1))
    gamma = np.clip(
        math.log(0.43) / math.log(np.clip(median / 255, 0.01, 0.95)), 0.48, 1.0
    )
    return cv.LUT(bgr, np.rint(255 * (np.arange(256) / 255) ** gamma).astype("uint8"))


def masks(work, rows):
    """Cache by adjusted crop digest, independent of changing camera refinements."""
    cache = work / "masks"
    cache.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=work) as tmp:
        (Path(tmp) / "masks").symlink_to(cache.resolve())
        stage = Path(tmp) / "wall-crops"
        stage.mkdir()
        for i, row in enumerate(rows):
            bgr = cv.imread(str(ROOT / row["file"]))
            labels = cv.imread(str(ROOT / row["mask"]), cv.IMREAD_GRAYSCALE)
            if bgr is None or labels is None or labels.shape != bgr.shape[:2]:
                raise ValueError(row["file"])
            path = stage / f"{i:05}.jpg"
            if not cv.imwrite(str(path), expose(bgr, labels)):
                raise ValueError(path)
            row["semantic"] = mask_path(cache, path)
        if any(not row["semantic"].is_file() for row in rows):
            generate(Path(tmp), ROOT / "runs/semfit")
        for i, row in enumerate(rows):
            row["rgb"] = cv.resize(
                cv.imread(str(stage / f"{i:05}.jpg")),
                (128, 128),
                interpolation=cv.INTER_AREA,
            )[:, :, ::-1]


def repeat_counts(a, b, kind):
    """One-to-one repeated detections of the same type at 25% rectangle IoU."""

    def coords(row):
        return [
            np.array([o[k] for k in "xywh"])
            for o in row["openings"]
            if o["kind"] == kind
        ]

    first, second = coords(a), coords(b)
    pairs = []
    for i, x in enumerate(first):
        for j, y in enumerate(second):
            area = x[2] * x[3]
            area2 = y[2] * y[3]
            hit = affinity(x, y) * min(area, area2)
            ratio = hit / (area + area2 - hit)
            if ratio >= 0.25:
                pairs.append((ratio, i, j))
    used = set()
    matched = set()
    for _, i, j in sorted(pairs, reverse=True):
        if i not in used and j not in matched:
            used.add(i)
            matched.add(j)
    return {"fit": len(first), "test": len(second), "matched": len(matched)}


def tile(target, roof):
    """Approximate model.ts repeating window tile and unlit wall tint.

    The white casing spans x=40..152, y=29..154 of a 192 px canvas.
    Street-level landing offsets and 3D fixtures are outside this approximation.
    """
    palette = [
        "#976b55",
        "#865c49",
        "#a17157",
        "#81503f",
        "#a59f95",
        "#916355",
        "#885541",
        "#c9ad83",
        "#b6b1a8",
        "#c9b798",
    ]
    seed = 1
    for char in target["address"]:
        seed = (seed * 31 + ord(char)) % 104729
    color = (
        "#d7cbb9"
        if target["use"] in ("public", "industrial")
        else palette[(seed + (target["year"] or 0)) % len(palette)]
    )
    width = math.dist(target["a"], target["b"])
    height = (roof.get("pitch") or {}).get("eave", target["h"])
    n = target["floors"] or roof["stories"]
    if not n or not 2.15 < height / n < 5.4:
        n = max(1, int(height / 3.2 + 0.5))
    count = max(1, int(width / 2.55 + 0.5))
    pitch = (height - 0.03) / n
    return {
        "color": color,
        "openings": [
            {
                "kind": "window",
                "x": (i + 40 / 192) / count,
                "y": (0.15 + (j + 29 / 192) * pitch) / height,
                "w": (112 / 192) / count,
                "h": (125 / 192) * pitch / height,
            }
            for i in range(count)
            for j in range(n)
        ],
    }


def overlap(model, views):
    scores = [score for v in views if (score := iou(model, v)) is not None]
    return round(float(np.median(scores)), 4) if scores else None


def color_mae(left, right):
    if not left or not right:
        return None
    a, b = (np.array(list(bytes.fromhex(c[1:])), dtype=int) for c in (left, right))
    return round(float(np.abs(a - b).mean()), 2)


def compare(models, checks, tiles=None):
    """Compare independent panorama groups. Every address has equal weight."""
    seen = {key for model in models for key in model["views"]}
    reserved = {v["key"] for views in checks.values() for v in views}
    if seen & reserved:
        raise ValueError("One or more test images appeared among fit panoramas")
    shared = swatch([list(bytes.fromhex(m["color"][1:])) for m in models if m["color"]])
    details = []
    kinds = ("door", "window", "balcony")
    for model in models:
        address = model["address"]
        views = checks.get(address, [])
        if not views or not model["views"]:
            continue
        test = combine(views)
        baseline = tiles[address] if tiles else None
        error = color_mae(model["color"], test["color"])
        details.append(
            {
                "address": address,
                "test": test["views"],
                "overlap": overlap(model, views),
                "tile_overlap": overlap(baseline, views) if baseline else None,
                "tile_color_mae": color_mae(baseline["color"], test["color"])
                if baseline and error is not None
                else None,
                "color_mae": error,
                "shared_color_mae": color_mae(shared, test["color"])
                if error is not None
                else None,
                "repeats": {k: repeat_counts(model, test, k) for k in kinds},
            }
        )

    def summary(key):
        values = [r[key] for r in details if r[key] is not None]
        return {
            "count": len(values),
            "median": round(float(np.median(values)), 4) if values else None,
        }

    counts = {}
    for kind in kinds:
        stats = [r["repeats"][kind] for r in details]
        counts[kind] = {k: sum(s[k] for s in stats) for k in ("fit", "test", "matched")}
        counts[kind]["addresses"] = sum(s["matched"] > 0 for s in stats)
        counts[kind]["median_per_address"] = (
            float(np.median([s["matched"] for s in stats])) if stats else None
        )
    return {
        "addresses": len(details),
        "fit_panoramas": len(seen),
        "test_panoramas": len(reserved),
        "overlap": summary("overlap"),
        "tile_overlap": summary("tile_overlap"),
        "tile_color_mae": summary("tile_color_mae"),
        "color_mae": summary("color_mae"),
        "shared_color": shared,
        "shared_color_mae": summary("shared_color_mae"),
        "repeats": counts,
        "details": details,
    }


def analyze(targets, rows, work, reserved=None):
    by_address = defaultdict(list)
    for row in rows:
        by_address[row["address"]].append(row)
    masks(work, rows)
    results = []
    checks = []
    for target in targets:
        address = target["address"]
        views = []
        for row in sorted(by_address[address], key=lambda r: -r["score"]):
            if row["score"] < 0.01:
                continue
            labels = cv.resize(
                cv.imread(str(ROOT / row["mask"]), 0),
                (128, 128),
                interpolation=cv.INTER_NEAREST,
            )
            probs = np.load(row["semantic"]).astype("f") / 255
            quality = np.clip(math.sqrt(row["score"]) * 1.4, 0.18, 1.0)
            view = observe(
                row["id"], row["rgb"], probs, labels, row["width"], row["h"], quality
            )
            if view["visible"] > 0.14:
                views.append(view)
        if reserved is not None:
            reserved[address] = views
        result = combine(views)
        results.append({"address": address, **result})
        if len(views) >= 3:
            test = views[1]
            train = [views[0], *views[2:]]
            single = iou(combine(train[:1]), test)
            multi = iou(combine(train), test)
            if single is not None:
                checks.append(
                    {
                        "address": address,
                        "test": test["key"],
                        "train": [v["key"] for v in train],
                        "single": single,
                        "multi": multi,
                    }
                )
    return results, checks


def run(work, reference):
    targets = json.loads((work / "targets.json").read_text())
    rows = json.loads((work / "crops.json").read_text())
    reserved = {} if reference else None
    results, checks = analyze(targets, rows, work, reserved)
    if reference:
        district = json.loads(
            (ROOT / "runs/district/public/district.json").read_bytes()
        )
        roofs = {r["id"]: r for r in district["buildings"]}
        tiles = {row["address"]: tile(row, roofs[row["roof"]]) for row in targets}
        comparison = compare(json.loads(reference.read_text()), reserved, tiles)
        (work / "feature-comparison.json").write_text(
            json.dumps(comparison, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
        )
        print({k: v for k, v in comparison.items() if k != "details"})
    for name, data in [("features.json", results), ("feature-checks.json", checks)]:
        path = work / name
        tmp = path.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(data, ensure_ascii=False, allow_nan=False, indent=2) + "\n"
        )
        tmp.replace(path)
    print(
        len(results),
        "fronts,",
        sum(r["color"] is not None for r in results),
        "colours,",
        sum(bool(r["openings"]) for r in results),
        "with detections",
    )
    if checks:
        print(
            len(checks),
            "checks, median single and multi IoU",
            *[np.median([r[k] for r in checks]) for k in ("single", "multi")],
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, default=ROOT / "runs/blocks")
    parser.add_argument(
        "--compare", type=Path, help="Features fit using separate municipal panoramas"
    )
    args = parser.parse_args()
    run(args.work, args.compare)
