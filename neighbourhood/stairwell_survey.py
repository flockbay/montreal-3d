"""Measure a run of repeated entrances and shortlist related Villeray roof profiles.

All dimensions are metres. X runs to the right as viewed from the street.
Front depth is positive towards the street. A gap between roof returns is
evidence for a recess, not a measurement of the wall behind a balcony.
"""

import itertools
import json
from pathlib import Path

import numpy as np

from neighbourhood.block_grade import EAST, LAS, NORTH, ROOT, local

STUDY = "7416–7420 avenue De Chateaubriand"
DISTRICT = ROOT / "runs/district/public/district.json"


def returns(points, lo, hi):
    pts = points[(points[:, 2] >= lo) & (points[:, 2] < hi)]
    pts = pts[pts[:, 0].argsort()]
    groups = np.split(pts, np.where(np.diff(pts[:, 0]) > 0.55)[0] + 1)
    return [
        {
            "start": round(float(p[0, 0]), 2),
            "end": round(float(p[-1, 0]), 2),
            "front": round(float(np.quantile(p[:, 1], 0.98)), 2),
            "height": round(float(np.median(p[:, 2])), 2),
            "n": len(p),
        }
        for p in groups
        if len(p) >= 7 and p[-1, 0] - p[0, 0] > 0.6
    ]


def survey_cloud(face):
    import laspy

    rows = []
    with laspy.open(LAS) as las:
        if las.header.parse_crs().to_epsg() != 2950:
            raise ValueError("Expected NAD83(CSRS) / MTM 8")
        for p in las.chunk_iterator(500000):
            east, north = np.asarray(p.x) - EAST, NORTH - np.asarray(p.y)
            a, b = face["b"]
            keep = (abs(east - a) < 40) & (abs(north - b) < 40)
            if keep.any():
                rows.append(
                    np.column_stack(
                        [
                            east[keep],
                            north[keep],
                            np.asarray(p.z)[keep],
                            np.asarray(p.classification)[keep],
                        ]
                    )
                )
    return local(np.concatenate(rows), face)


def buildings():
    return json.loads(DISTRICT.read_bytes())["buildings"]


def measure():
    face = next(f for b in buildings() for f in b["faces"] if f["address"] == STUDY)
    x, z, h, code = survey_cloud(face).T
    run = (x >= -0.2) & (x <= 26.3)
    ground = run & (z > 3.3) & (z < 6) & (code == 2)
    grade = np.polyfit(x[ground], h[ground], 1)
    y = h - np.polyval(grade, x)
    p = np.column_stack([x, z, y])
    roof = p[run & (z > -8) & (z < 1) & (y > 12.2)]
    wings = returns(p[run & (z > -0.2) & (z < 1.6)], 10.3, 11.35)
    for w in wings:
        part = roof[(roof[:, 0] > w["start"] + 0.3) & (roof[:, 0] < w["end"] - 0.3)]
        w["upperEaveFront"] = round(float(np.quantile(part[:, 1], 0.995)), 2)
    flights = returns(p[run & (z > 1.4) & (z < 3.2) & (x > 3) & (x < 22.6)], 2.0, 4.45)
    return {
        "origin": STUDY,
        "grade": grade.round(4).tolist(),
        "ridge": round(float(np.quantile(roof[:, 2], 0.9)), 2),
        "wings": wings,
        "flights": flights,
        "decks": returns(p[run & (z > 0.1) & (z < 1.6)], 7.3, 8.0),
        "landing": returns(p[run & (z > 0.1) & (z < 1.6)], 4.5, 4.9),
    }


def distance(choices, templates):
    return np.min(
        np.stack([np.abs(choices - t).mean(axis=(-2, -1)) for t in templates]), axis=0
    )


def grid():
    """Elevation above ground on the district's metre grid."""
    import rasterio

    with (
        rasterio.open(ROOT / "data/surface.tif") as surface,
        rasterio.open(ROOT / "data/ground.tif") as ground,
    ):
        if (
            surface.transform != ground.transform
            or surface.crs != ground.crs
            or surface.crs.to_epsg() != 2950
        ):
            raise ValueError("Surface and terrain grids must share the MTM 8 frame")
        y = surface.read(1, masked=True) - ground.read(1, masked=True)
        return surface.transform, y.filled(np.nan)


def profiles(faces, offsets, transform, heights):
    start = np.array([f["b"] for f in faces])
    end = np.array([f["a"] for f in faces])
    delta = end - start
    t = delta / np.linalg.norm(delta, axis=1)[:, None]
    n = np.column_stack([-t[:, 1], t[:, 0]])
    center = (start + end) / 2
    # Allow a cross-street shift because the mapped roof and the brick face
    # need not be flush. Callers centre the profile on each entrance.
    x = (
        np.arange(-4, 5)[None, None, None, :, None]
        + offsets[:, 0][None, :, None, None, None]
    )
    z = (
        np.arange(-3, 4)[None, None, :, None, None]
        + offsets[:, 1][None, :, None, None, None]
    )
    coords = (
        center[:, None, None, None, :]
        + x * t[:, None, None, None, :]
        + z * n[:, None, None, None, :]
    )
    c, r = (~transform) @ (coords[..., 0] + EAST, NORTH - coords[..., 1])
    valid = (c >= 0) & (c < heights.shape[1]) & (r >= 0) & (r < heights.shape[0])
    result = np.full(valid.shape, np.inf, dtype="f")
    result[valid] = heights[r[valid].astype(int), c[valid].astype(int)]
    return np.nan_to_num(result, nan=100.0, posinf=100.0)


def search():
    rows = buildings()
    source = next(b for b in rows if any(f["address"] == STUDY for f in b["faces"]))
    first = next(f for f in source["faces"] if f["address"] == STUDY)
    xf, y = grid()
    # Three gap centres along one continuous survey baseline.
    wing = measure()["wings"]
    centers = np.array(
        [(w["end"] + v["start"]) / 2 for w, v in itertools.pairwise(wing)]
    )
    shift = np.linalg.norm(np.subtract(first["a"], first["b"])) / 2
    templates = profiles(
        [first], np.column_stack([centers - shift, 1.2 + 0.01 * centers]), xf, y
    )[0]
    items = [
        (b["id"], f)
        for b in rows
        if b["id"] != source["id"]
        for f in b["faces"]
        if f["use"] == "residential"
        and 5 <= np.linalg.norm(np.subtract(f["a"], f["b"])) <= 18
    ]
    offsets = np.array([(a, b) for a in range(-2, 3) for b in [-0.5, 0.5, 1.5]])
    ranked = []
    for i in range(0, len(items), 256):
        group = items[i : i + 256]
        p = profiles([f for _, f in group], offsets, xf, y)
        # A lower opening between two taller wings must have measured returns.
        gap = np.mean(p[:, :, 3, 3:6], axis=2)
        left = np.mean(p[:, :, 3, :3], axis=2)
        right = np.mean(p[:, :, 3, 6:], axis=2)
        ok = (
            (np.minimum(left, right) > gap + 1.5)
            & (gap > 2.0)
            & (gap < 8)
            & (np.max(p, axis=(2, 3)) < 19)
        )
        dist = np.where(ok, distance(p, templates), np.inf)
        for (key, f), scores in zip(group, dist):
            j = scores.argmin()
            if np.isfinite(scores[j]):
                ranked.append(
                    {
                        "roof": key,
                        "address": f["address"],
                        "status": "unverified",
                        "profileMAE": round(float(scores[j]), 3),
                        "offset": offsets[j].tolist(),
                    }
                )
    short = {}
    for row in sorted(ranked, key=lambda r: r["profileMAE"]):
        short.setdefault(row["roof"], row)
    return {
        "checked": len(items),
        "screenedRoofs": len(short),
        "candidates": list(short.values())[:10],
    }


if __name__ == "__main__":
    result = {"survey": measure(), "shortlist": search()}
    Path(__file__).with_suffix(".json").write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n"
    )
