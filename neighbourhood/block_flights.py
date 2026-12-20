"""Locate exterior flight fragments in rectified municipal photos.

Run python -m neighbourhood.block_flights with dense, check, then compare.
Only the strongest fragment per crop survives. Endpoints are wall fractions
from the top left. Rise is the apparent uphill direction in that photo.
A second camera may see another run or a neighbouring stair. Repeated cues
do not establish lot ownership, exact landings, depths or step counts.
"""

import argparse
import json
import math
from collections import defaultdict
from itertools import combinations

import cv2 as cv
import numpy as np

from neighbourhood.block_features import ROOT, expose

WORK = ROOT / "runs/blocks-flights"


def tread_runs(lines, visible, ppm):
    # Consecutive nosings retain edge polarity even when a flight is foreshortened.
    h, w = visible.shape
    x, y, u, v = lines.T
    top = np.minimum(y, v)
    bottom = np.maximum(y, v)
    dy = bottom - top
    dx = np.abs(x - u)
    edge = (dx > 0.12 * ppm) & (dy > 0.72 * ppm) & (dy > 0.46 * dx) & (dy < 7 * dx)
    if not edge.any():
        return []
    run = (u[edge] - x[edge]) / (v[edge] - y[edge])
    offset = x[edge] - y[edge] * run
    mid = (v + y) / 2
    horizontal = (
        (abs(y - v) < 0.24 * dx)
        & (dx > 0.32 * ppm)
        & (dx < 2.25 * ppm)
        & (mid > 0.34 * h)
        & (mid < 0.99 * h)
    )
    found = []
    for sign in (-1, 1):
        valid = horizontal & ((x - u) * sign > 0)
        ids = np.argsort(mid)
        ids = ids[valid[ids]]
        for i, j in enumerate(ids):
            for k in ids[i + 1 :]:
                gap = mid[k] - mid[j]
                if gap > 0.34 * ppm:
                    break
                if gap < 0.12 * ppm or abs(dx[k] - dx[j]) > 0.27 * ppm:
                    continue
                # Track either the outer left or right edge as it meets a stringer.
                for end in (np.minimum(x, u), np.maximum(x, u)):
                    drift = (end[k] - end[j]) / gap
                    if abs(drift) > 1.85:
                        continue
                    aligned = (
                        (abs(run - drift) < 0.24)
                        & (abs(run * mid[j] + offset - end[j]) < 0.23 * ppm)
                        & (top[edge] < mid[j] + 0.39 * ppm)
                        & (bottom[edge] > mid[j] + 0.48 * ppm)
                    )
                    if not aligned.any():
                        continue
                    steps = [j, k]
                    for step in ids[i + 2 :]:
                        spacing = (mid[step] - mid[steps[-1]]) / gap
                        if spacing > 1.38:
                            break
                        if (
                            spacing < 0.65
                            or abs(end[step] - end[j] - drift * (mid[step] - mid[j]))
                            > 0.17 * ppm
                            or abs(dx[step] - dx[j]) > 0.38 * ppm
                        ):
                            continue
                        steps.append(step)
                    rise = mid[steps[-1]] - mid[j]
                    if len(steps) < 5 or rise < 0.82 * ppm:
                        continue
                    centers = np.column_stack([(x[steps] + u[steps]) / 2, mid[steps]])
                    ix, iy = np.rint(centers).astype(int).T
                    if visible[iy.clip(0, h - 1), ix.clip(0, w - 1)].mean() < 0.5:
                        continue
                    direction = (centers[-1, 0] - centers[0, 0]) / rise
                    found.append(
                        {
                            "cue": "treads",
                            "score": round(float(len(steps) * min(1.4, rise / ppm)), 3),
                            "repeat": len(steps),
                            "rise": "front"
                            if abs(direction) < 0.4
                            else ("left" if direction > 0 else "right"),
                            "top": np.round(centers[0] / [w, h], 4).tolist(),
                            "bottom": np.round(centers[-1] / [w, h], 4).tolist(),
                        }
                    )
    return found


def diagonals(lines, ppm):
    x, y, u, v = lines.T
    left = np.minimum(x, u)
    right = np.maximum(x, u)
    slope = np.divide(v - y, u - x, out=np.zeros_like(x), where=x != u)
    keep = (
        (right - left > 0.25 * ppm)
        & (abs(v - y) > 0.2 * ppm)
        & (abs(slope) > 0.32)
        & (abs(slope) < 2.15)
    )
    result = []
    # Bridge gaps between short collinear pieces cut by posts or branches.
    segments = np.column_stack((left, right, slope, y - slope * x))[keep]
    for start, end, m, c in segments[np.argsort(segments[:, 0])]:
        for i, (a, b, g, j) in enumerate(result):
            if start > b + 0.23 * ppm or end <= b or abs(m - g) > 0.07:
                continue
            if abs((m - g) * start + c - j) < 0.06 * ppm:
                merged = (m * end + c - g * a - j) / (end - a)
                result[i] = (a, end, merged, g * a + j - merged * a)
                break
        else:
            result.append((start, end, m, c))
    return [
        (a, b, g, j)
        for a, b, g, j in result
        if b - a > 0.52 * ppm and abs(g) * (b - a) > 0.44 * ppm
    ]


def pickets(gray, visible, x0, x1, slope, top, gap, ppm):
    # Sample columns between the two inclined edges in world units.
    width = round(x1 - x0)
    u = np.arange(width, dtype="f") + x0
    y = top + slope * u + np.linspace(0.15, 0.82, 18, dtype="f")[:, None] * gap
    x = np.broadcast_to(u, y.shape).astype("f")
    y = y.astype("f")
    if cv.remap(visible, x, y, cv.INTER_NEAREST).mean() < 0.45:
        return 0
    strip = cv.remap(gray, x, y, cv.INTER_LINEAR).astype("f")
    profile = strip.mean(0)
    n = max(2, round(0.062 * ppm))
    light = np.minimum(profile - np.roll(profile, n), profile - np.roll(profile, -n))
    dark = np.minimum(np.roll(profile, n) - profile, np.roll(profile, -n) - profile)
    count = 0
    for values in [light, dark]:
        values[:n] = values[-n:] = 0
        peaks = np.flatnonzero(
            (values > 8)
            & (values >= np.roll(values, 1))
            & (values > np.roll(values, -1))
        )
        intervals = np.diff(peaks) / ppm
        repeats = (intervals > 0.075) & (intervals < 0.33)
        if len(repeats) >= 2 and (repeats[:-1] & repeats[1:]).any():
            count = max(count, int(repeats.sum() + 1))
    return count


def detect(gray, visible, ppm):
    h, w = gray.shape
    visible = visible.astype("uint8")
    lines = cv.createLineSegmentDetector().detect(gray)[0]
    lines = np.empty((0, 4)) if lines is None else lines.reshape(-1, 4)
    result = tread_runs(lines, visible, ppm)
    for a, b in combinations(diagonals(lines, ppm), 2):
        x0 = max(a[0], b[0])
        x1 = min(a[1], b[1])
        if x1 - x0 < 0.57 * ppm or abs(math.atan(a[2]) - math.atan(b[2])) > 0.11:
            continue
        mid = (x0 + x1) / 2
        ys = sorted(line[2] * mid + line[3] for line in [a, b])
        gap = ys[1] - ys[0]
        if not 0.59 * ppm < gap < 1.65 * ppm or not 0.50 < (h - ys[1]) / ppm < 4.10:
            continue
        slope = (a[2] + b[2]) / 2
        start = ys[0] - slope * mid
        n = pickets(gray, visible, x0, x1, slope, start, gap, ppm)
        if n < 3:
            continue
        span = (x1 - x0) / ppm
        rise = abs(slope) * span
        if rise < 0.48:
            continue
        score = float(min(n, 10) * min(1.5, math.sqrt(rise * span)))
        p = [x0 / w, (x0 * slope + start + gap) / h]
        q = [x1 / w, (x1 * slope + start + gap) / h]
        result.append(
            {
                "cue": "pickets",
                "rise": "left" if slope > 0 else "right",
                "score": round(score, 3),
                "repeat": n,
                "top": np.round(p if slope > 0 else q, 4).tolist(),
                "bottom": np.round(q if slope > 0 else p, 4).tolist(),
            }
        )
    return sorted(result, key=lambda hit: -hit["score"])[:1]


def process(row):
    if row["building"] < 0.28 or row["cosine"] < 0.48:
        return []
    im = cv.imread(str(ROOT / row["file"]))
    labels = cv.imread(str(ROOT / row["mask"]), cv.IMREAD_GRAYSCALE)
    if im is None or labels is None or im.shape[:2] != labels.shape:
        return []
    gray = cv.cvtColor(expose(im, labels), cv.COLOR_BGR2GRAY)
    picks = detect(gray, labels == 1, gray.shape[1] / row["width"])
    equalized = cv.createCLAHE(clipLimit=5, tileGridSize=(8, 8)).apply(
        cv.imread(str(ROOT / row["file"]), 0)
    )
    small = cv.resize(equalized, None, fx=0.54, fy=0.54, interpolation=cv.INTER_AREA)
    valid = (
        cv.resize(
            labels, (small.shape[1], small.shape[0]), interpolation=cv.INTER_NEAREST
        )
        == 1
    )
    picks += detect(small, valid, small.shape[1] / row["width"])
    return sorted(picks, key=lambda hit: -hit["score"])[:1]


def run(source):
    crops = json.loads((source / "crops.json").read_text())
    detections = []
    for row in crops:
        for hit in process(row):
            detections.append(
                {"address": row["address"], "id": row["id"], "file": row["file"], **hit}
            )
    return detections


def by_address(hits):
    groups = defaultdict(list)
    for hit in hits:
        groups[hit["address"]].append(hit)
    result = {}
    for key, rows in groups.items():
        votes = {r["rise"] for r in rows}
        result[key] = {
            "rise": rows[0]["rise"] if len(votes) == 1 else None,
            "support": len({r["id"] for r in rows}),
            "cues": sorted({r["cue"] for r in rows}),
            "best": max(rows, key=lambda x: x["score"]),
        }
    return result


def compare(fit, check, train_ids, check_ids):
    if train_ids & check_ids:
        raise ValueError("Shared panoramas across test and fit")
    for detections, cameras in [(fit, train_ids), (check, check_ids)]:
        if any(d["id"] not in cameras for d in detections):
            raise ValueError("Unexpected panorama in detection file")
    first, other = map(by_address, [fit, check])
    common = sorted(first.keys() & other.keys())
    matching = [
        a
        for a in common
        if first[a]["rise"] is not None and first[a]["rise"] == other[a]["rise"]
    ]
    # Camera parallax and switchbacks can shift the strongest fragment.
    offsets = {}
    for a in matching:
        dense, check_hit = first[a]["best"], other[a]["best"]
        offsets[a] = {
            axis: round(
                abs(sum(dense[k][i] - check_hit[k][i] for k in ("top", "bottom"))) / 2,
                4,
            )
            for i, axis in enumerate(("x", "y"))
        }
    return {
        "fit": len(first),
        "test": len(other),
        "both": len(common),
        "fit_conflicts": sum(row["rise"] is None for row in first.values()),
        "same_rise": len(matching),
        "repeated_rise": sorted(
            a for a, row in first.items() if row["support"] >= 2 and row["rise"]
        ),
        "center_displacement": offsets,
        "common": common,
    }


def compare_split():
    groups = []
    sources = []
    for split in ("dense", "check"):
        rows = json.loads((ROOT / f"runs/blocks-{split}/crops.json").read_bytes())
        groups.append(json.loads((WORK / f"{split}.json").read_bytes()))
        sources.append({r["id"] for r in rows})
    report = compare(*groups, *sources)
    (WORK / "comparison.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    )
    print(report)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("split", choices=["dense", "check", "audit", "compare"])
    args = parser.parse_args()
    if args.split == "compare":
        compare_split()
        raise SystemExit()
    cv.setNumThreads(1)
    detections = run(ROOT / ("runs/blocks-" + args.split))
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / (args.split + ".json")).write_text(
        json.dumps(detections, ensure_ascii=False, indent=2) + "\n"
    )
    print(
        len(detections),
        "detections across",
        len({d["address"] for d in detections}),
        "addresses",
    )
