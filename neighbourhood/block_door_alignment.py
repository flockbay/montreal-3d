"""Measure drift at openings between fitting views and a reserved panorama.

The resulting offsets are diagnostics. The reconstruction does not consume
them, since that would transfer information from the audit cameras.
"""

import json

import cv2 as cv
import numpy as np

from neighbourhood.block_entrances import inputs, key
from neighbourhood.block_landmarks import ROOT, WORK, read
from neighbourhood.block_projection_fit import correspondences, detect


def displacement(points, wall, box):
    """Estimate the shift of a box centre from nearby matched façade points."""
    if points is None:
        return None
    centre = np.array(
        [
            (box["x"] + box["w"] / 2 - 0.5) * wall["width"],
            (1 - box["y"] - box["h"] / 2) * wall["h"],
        ]
    )
    source = points[:, 0]
    if np.linalg.norm(source - centre, axis=1).min() > 2:
        return None
    matrix, _ = cv.estimateAffinePartial2D(
        source.copy(), points[:, 1].copy(), ransacReprojThreshold=0.16
    )
    if matrix is None or not np.isfinite(matrix).all():
        return None
    return matrix @ np.append(centre, 1) - centre


def consensus_shift(shifts):
    if len(shifts) != 2 or any(v is None for v in shifts):
        return None
    if np.linalg.norm(np.subtract(*shifts)) > 0.3:
        return None
    return np.mean(shifts, axis=0)


def measure():
    audit = {}
    for row in read(ROOT / "runs/blocks-audit/crops.json"):
        name = row["address"]
        if name not in audit or row["score"] > audit[name]["score"]:
            audit[name] = row
    sources = inputs()
    cameras = {v["id"] for _, rows in sources for v in rows}
    if cameras.intersection(row["id"] for row in audit.values()):
        raise ValueError("Audit and fitting cameras must be disjoint")
    result = []
    for panel, rows in sources:
        name = panel["address"]
        wall = audit.get(name)
        if not wall:
            continue
        target = detect(wall)
        matches = [correspondences(detect(row), target) for row in rows]
        for box in panel["openings"]:
            if box["kind"] != "window":
                continue
            shifts = [displacement(m, wall, box) for m in matches]
            pair = consensus_shift(shifts)
            result.append(
                {
                    "key": key(name, box),
                    "camera": wall["id"],
                    "views": [r["id"] for r in rows],
                    "individual": [
                        v.round(4).tolist() if v is not None else None for v in shifts
                    ],
                    "offset": pair.round(4).tolist() if pair is not None else None,
                }
            )
    return result


if __name__ == "__main__":
    cv.setNumThreads(1)
    readings = measure()
    (WORK / "door-alignment.json").write_text(
        json.dumps(readings, ensure_ascii=False, allow_nan=False) + "\n"
    )
    print(len(readings), sum(r["offset"] is not None for r in readings))
