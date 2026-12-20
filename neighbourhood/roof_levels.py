"""Test steps across shared assessment boundaries against withheld survey marks."""

import itertools
import json
import sqlite3
from collections import defaultdict

import numpy as np
import rasterio
import shapely as sh
from shapely.affinity import affine_transform
from shapely.ops import split

from neighbourhood.district import OUT, WORK, E, N, layer
from neighbourhood.elevation import layer as records
from neighbourhood.elevation import load_grids, sample

DEST = WORK / "levels"


def world(rings):
    return affine_transform(sh.Polygon(rings[0], rings[1:]), [1, 0, 0, -1, E, N])


def cuts(footprint, lots):
    # Shared parcel boundaries can stop just short of overhanging eaves.
    candidates = {}
    for lot in lots:
        if footprint.intersection(lot).area < 25:
            continue
        for part in sh.get_parts(footprint.intersection(lot.boundary)):
            if part.geom_type != "LineString":
                continue
            pts = sh.get_coordinates(part.simplify(0.15))
            for a, b in itertools.pairwise(pts):
                length = np.linalg.norm(b - a)
                if length < 5 or not footprint.contains(sh.Point((a + b) / 2)):
                    continue
                key = tuple(sorted((tuple(a.round(2)), tuple(b.round(2)))))
                side = (b - a) / length * 1.6
                candidates[key] = sh.LineString([a - side, b + side])
    return [candidates[k] for k in sorted(candidates)]


def partition(footprint, lines):
    parts = [footprint]
    for line in lines:
        next_parts = []
        for geom in parts:
            if not line.crosses(geom):
                next_parts.append(geom)
                continue
            blocks = list(split(geom, line).geoms)
            if len(blocks) == 2 and all(
                p.area >= 25 and p.buffer(-1.25).area > 4 for p in blocks
            ):
                next_parts.extend(blocks)
            else:
                next_parts.append(geom)
        parts = next_parts
    return parts


def level(values):
    if len(values) < 15:
        return None
    center = np.median(values)
    if np.median(abs(values - center)) > 0.55:
        return None
    return float(center)


def fit(footprint, lots, xy, heights):
    valid = (heights >= 1.5) & (heights < 65)
    xy, heights = xy[valid], heights[valid]
    if len(heights) < 30 or np.ptp(np.percentile(heights, [2, 98])) < 1.4:
        return []
    steps = []
    for line in cuts(footprint, lots):
        a, b = sh.get_coordinates(line)
        dx, dy = (b - a) / np.linalg.norm(b - a)
        t, d = ((xy - a) @ [[dx, -dy], [dy, dx]]).T
        band = (t > 1.6) & (t < line.length - 1.6)
        left = level(heights[band & (d > 0.8) & (d < 5)])
        right = level(heights[band & (d < -0.8) & (d > -5)])
        if left is not None and right is not None and abs(left - right) >= 1.4:
            steps.append(line)
    if not steps:
        return []
    parts = partition(footprint, steps)
    if len(parts) < 2:
        return []
    predicted = []
    for part in parts:
        values = heights[sh.contains_xy(part.buffer(-0.7), *xy.T)]
        h = level(values)
        if h is None:
            return []
        predicted.append((part, h))
    return predicted if np.ptp([h for _, h in predicted]) >= 1.4 else []


def score(levels, marks, baseline, bias):
    x, y, target = np.array(marks).T
    predicted = np.full(len(x), baseline, dtype=float)
    for part, h in levels:
        predicted[sh.contains_xy(part, x, y)] = h
    return abs(baseline + bias - target), abs(predicted + bias - target)


def marks(geometries, ground, transform):
    points, _, values = zip(*layer("elevations", "elevation"))
    xy = sh.get_coordinates(points)
    r, c = rasterio.transform.rowcol(transform, *xy.T)
    h = values - ground[r, c]
    pts, roofs = sh.STRtree(geometries).query(points, predicate="within")
    result = defaultdict(list)
    for j, i in zip(pts, roofs):
        if 1.5 <= h[j] < 65:
            result[i].append((*xy[j], float(h[j])))
    return result


def summary(rows):
    if not rows:
        return {"roofs": 0}
    result = {"roofs": len(rows), "marks": sum(len(r["flat"]) for r in rows)}
    for key in ["flat", "levels", "served"]:
        errors = np.concatenate([r[key] for r in rows])
        result[key] = {
            "per_roof": round(float(np.mean([np.mean(r[key]) for r in rows])), 3),
            "per_mark": round(float(np.mean(errors)), 3),
            "p90": round(float(np.quantile(errors, 0.9)), 3),
            "within1": int(np.sum(errors <= 1)),
        }
    delta = np.array([np.mean(r["flat"]) - np.mean(r["levels"]) for r in rows])
    result.update(gained=int((delta > 0.05).sum()), lost=int((delta < -0.05).sum()))
    return result


def build():
    buildings = json.loads((OUT / "district.json").read_text())["buildings"]
    geometry = [world(b["rings"]) for b in buildings]
    ground, surface, geo = load_grids()
    with sqlite3.connect(f"file:{WORK}/lots/assessments.gpkg?mode=ro", uri=True) as db:
        tree = sh.STRtree([g for g, _ in records(db, "assessments", "fid")])
    predictions = {}
    baseline = {}
    for i, (b, g) in enumerate(zip(buildings, geometry, strict=True)):
        if "pitch" in b or g.area < 60 or not g.is_valid:
            continue
        core = g.buffer(-0.9)
        if core.area < 30:
            continue
        z, xy = sample(core, geo, surface, locations=True)
        valid = z[(z >= 1.5) & (z < 65)]
        if len(valid) < 30:
            continue
        baseline[i] = float(np.median(valid))
        lots = tree.geometries[tree.query(g, predicate="intersects")]
        if len(lots) < 2:
            continue
        levels = fit(g, lots, xy, z)
        if levels:
            predictions[i] = levels

    # The reference survey enters only after every partition has been fixed.
    observed = marks(geometry, ground, geo)
    residuals = [
        np.median(np.array(observed[i])[:, 2]) - v
        for i, v in baseline.items()
        if i not in predictions and observed[i]
    ]
    bias = float(np.median(residuals))
    proposal = {}
    rows = []
    for i, levels in predictions.items():
        b = buildings[i]
        proposal[b["id"]] = [
            {"wkt": sh.to_wkt(p, rounding_precision=6), "height": round(h + bias, 3)}
            for p, h in levels
        ]
        if not observed[i]:
            continue
        flat, trial = score(levels, observed[i], baseline[i], bias)
        rows.append(
            {
                "id": b["id"],
                "address": b["addresses"][:1],
                "use": b["use"],
                "drolet": any("rue Drolet" in a for a in b["addresses"]),
                "parts": len(levels),
                "area": round(geometry[i].area),
                "flat": flat.tolist(),
                "levels": trial.tolist(),
                "served": abs(np.array(observed[i])[:, 2] - b["h"]).tolist(),
            }
        )
    metrics = {
        "offset": round(bias, 3),
        "calibration": len(residuals),
        "candidates": len(predictions),
        "parts": sum(map(len, predictions.values())),
        "all": summary(rows),
        "outside_drolet": summary([r for r in rows if not r["drolet"]]),
        "drolet": summary([r for r in rows if r["drolet"]]),
        "commercial": summary([r for r in rows if r["use"] == "commercial"]),
        "large": summary([r for r in rows if r["area"] >= 1000]),
    }
    DEST.mkdir(exist_ok=True)
    for name, data in [("metrics", metrics), ("proposals", proposal), ("checks", rows)]:
        (DEST / f"{name}.json").write_text(json.dumps(data, indent=2, allow_nan=False))
    print(json.dumps(metrics))


if __name__ == "__main__":
    build()
