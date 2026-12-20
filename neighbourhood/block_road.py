"""Locate municipal surveys against mapped road and sidewalk boundaries."""

import argparse
import json
from itertools import combinations
from pathlib import Path

import cv2 as cv
import numpy as np
import shapely as sh

from neighbourhood import block_projection as walls
from neighbourhood.block_projection_fit import yaw
from neighbourhood.block_projection_street import frame, views
from neighbourhood.block_targets import ROOT

SCALE = 4
SIZE = 16
SEARCH = 35
LATERAL = 7


def fronts(work, street):
    return [
        r
        for r in json.loads((work / "targets.json").read_bytes())
        if r["street"] == street
    ]


def street_frame(rows):
    edges = np.array([np.subtract(r["a"], r["b"]) for r in rows])
    return frame(np.median(np.degrees(np.arctan2(edges[:, 0], -edges[:, 1])) % 180))


class Roads:
    def __init__(self):
        data = json.loads((ROOT / "runs/district/public/district.json").read_bytes())
        self.lines = []
        for k, value in [("road", -1), ("junction", -1), ("walk", 1)]:
            for poly in data[k]:
                rings = [np.asarray(r) for r in poly]
                self.lines.append((rings, value, rings[0].min(0), rings[0].max(0)))
        self.low = np.array([r[2] for r in self.lines])
        self.high = np.array([r[3] for r in self.lines])

    def tile(self, center, axes):
        half = np.array([SIZE + SEARCH, SIZE + LATERAL]) * SCALE
        result = np.zeros(tuple(2 * half[::-1] + 1), "f")
        radius = np.linalg.norm(half) / SCALE
        nearby = np.where(
            ((self.low <= center + radius) & (self.high >= center - radius)).all(1)
        )[0]
        for i in nearby:
            rings, value, _, _ = self.lines[i]
            lines = [
                np.rint((r - center) @ axes.T * SCALE + half).astype("i") for r in rings
            ]
            cv.fillPoly(result, lines, value)
        return result


def scores(tile, observed):
    return cv.matchTemplate(tile, observed, cv.TM_CCORR_NORMED)


def ground_grid(work, meta, axes, side):
    key = meta["id"]
    pose, heading = walls.camera(meta)
    gray = cv.imread(
        str(work / "images" / (key + ".jpg")), cv.IMREAD_REDUCED_GRAYSCALE_4
    )
    normals, lengths = walls.line_planes(gray)
    bearing = np.degrees(np.arctan2(axes[0, 0], -axes[0, 1]))
    heading = yaw(normals @ meta["tilt"], lengths, bearing, heading)

    xy = np.stack(np.meshgrid(side, side), axis=-1) @ axes
    u, v = walls.project(xy, 0.0, np.array([0, 0, pose[2]]), heading)
    leveled = meta["tilt"][2, 2] < 0.95
    return xy, u, v, leveled


def observation(work, meta, axes):
    key = meta["id"]
    side = np.arange(-SIZE * SCALE, SIZE * SCALE + 1) / SCALE
    xy, u, v, leveled = ground_grid(work, meta, axes, side)
    if not leveled:
        u, v = walls.source_uv(u, v, meta["tilt"])
    mask = np.load(
        work / ("level-visibility" if leveled else "visibility") / (key + ".npy")
    )
    values = (mask[:, :, 4].astype("f") - mask[:, :, 3]) / 255
    ground = walls.sample(values, u.astype("f"), v.astype("f"))
    radius = np.linalg.norm(xy, axis=-1)
    ground[(radius < 1.35) | (radius > SIZE)] = 0
    return ground


def bars(image):
    # Isolate light painted bars roughly parallel to the cross street.
    kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, (13, 13))
    contrast = cv.morphologyEx(image, cv.MORPH_TOPHAT, kernel)
    bright = np.uint8((contrast > 23) & (image > 75))
    bright = cv.morphologyEx(bright, cv.MORPH_OPEN, np.ones((6, 2), "uint8"))
    _, _, stats, centres = cv.connectedComponentsWithStats(bright)
    keep = (
        (stats[:, 2] >= 3)
        & (stats[:, 2] <= 12)
        & (stats[:, 3] > 14)
        & (stats[:, 3] <= 52)
    )
    points = (centres[keep] - 275) * 0.08
    clusters = []
    for x, y in sorted(points.tolist()):
        near = [
            c
            for c in clusters
            if 0.4 < x - c[-1][0] < 1.45 and abs(y - c[-1][1]) < 0.55
        ]
        if near:
            min(near, key=lambda c: abs(y - c[-1][1])).append((x, y))
        else:
            clusters.append([(x, y)])
    for c in clusters:
        if (
            len(c) >= 7
            and c[-1][0] - c[0][0] >= 4.5
            and np.std(np.diff(np.array(c)[:, 0])) < 0.26
        ):
            yield np.mean(c, axis=0), len(c)


def stripes(work, meta, axes):
    side = np.arange(-275, 276) * 0.08
    _, u, v, _ = ground_grid(work, meta, axes, side)
    raw = cv.imread(
        str(work / "images" / (meta["id"] + ".jpg")), cv.IMREAD_REDUCED_GRAYSCALE_2
    )
    uv = walls.source_uv(u.astype("f"), v.astype("f"), meta["tilt"])
    image = walls.sample(raw, *uv)
    pairs = []
    for (a, n), (b, m) in combinations(bars(image), 2):
        if abs(a[0] - b[0]) < 2.5 and 8 < abs(a[1] - b[1]) < 23:
            pairs.append((min(n, m), (a + b) * 0.5))
    if pairs:
        return max(pairs, key=lambda item: item[0])[1]
    return None


def intersections():
    data = json.loads((ROOT / "runs/district/public/district.json").read_bytes())
    shapes = [sh.Polygon(poly[0], poly[1:]) for poly in data["junction"]]
    whole = sh.union_all(shapes, grid_size=0.05)
    return sh.get_coordinates(sh.centroid(sh.get_parts(whole)))


def crossing_anchor(work, meta, axes, centres):
    seen = stripes(work, meta, axes)
    if seen is None:
        return None
    pose, _ = walls.camera(meta)
    expected = (centres - pose[:2]) @ axes.T
    indices = np.flatnonzero((abs(expected[:, 0]) < 55) & (abs(expected[:, 1]) < 12))
    if len(indices) != 1:
        return None
    i = indices[0]
    return {
        "camera": meta["id"],
        "junction": centres[i].tolist(),
        "predicted": expected[i].tolist(),
        "observed": seen.tolist(),
        "correction": (expected[i] - seen).tolist(),
    }


def relative(earlier, later, axes):
    if earlier["junction"] != later["junction"]:
        raise ValueError("Crossings belong to different junctions")
    return np.subtract(later["correction"], earlier["correction"]) @ axes


def crossing_check(work, street, centres):
    rows = fronts(work, street)
    axes = street_frame(rows)
    result = []
    for meta in walls.segment(work, rows, False):
        anchor = crossing_anchor(work, meta, axes, centres)
        if anchor:
            result.append(anchor)
    return result


def reproject(work, street, earlier, later, destination):
    batch = fronts(work, street)
    offset = relative(earlier, later, street_frame(batch))
    frames = walls.segment(work, batch, False)
    if len({f["sequence"] for f in frames}) != 1:
        raise ValueError("A single crossing only anchors one camera sequence")
    shifts = {f["id"]: [*offset, 0, 0] for f in frames}
    cameras = {f["id"]: np.asarray(walls.camera(f)[0]) + [*offset, 0] for f in frames}
    choices = views(batch, cameras)
    destination.mkdir()
    for sub in ["images", "visibility", "level-visibility"]:
        (destination / sub).symlink_to(work / sub, target_is_directory=True)
    (destination / "targets.json").write_text(json.dumps(batch, ensure_ascii=False))
    (destination / "shifts.json").write_text(json.dumps(shifts))
    walls.run(destination, False, shifts, candidates=choices)


def audit(work, street, roads):
    rows = fronts(work, street)
    axes = street_frame(rows)
    middle = np.mean([r["a"] for r in rows], axis=0)
    positions = []
    for meta in walls.segment(work, rows, False):
        pose, _ = walls.camera(meta)
        center = np.array(pose[:2])
        tile = roads.tile(center, axes)
        image = observation(work, meta, axes)
        surface = scores(tile, image)
        along, across = (center - middle) @ axes.T
        positions.append((along, across, surface))
    positions.sort(key=lambda r: r[0])
    return positions


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("street")
    parser.add_argument("--project", type=Path)
    args = parser.parse_args()
    cv.setNumThreads(2)
    roads = Roads()
    centres = intersections()
    visits = []
    for group in ("older", "newer"):
        work = ROOT / "runs" / ("blocks-" + group)
        result = audit(work, args.street, roads)
        station, cross, surfaces = zip(*result, strict=True)
        out = work / (args.street.split()[-1] + "-road.npz")
        np.savez_compressed(out, along=station, across=cross, scores=surfaces)
        fits = crossing_check(work, args.street, centres)
        visits.append(fits)
        out.with_suffix(".json").write_text(json.dumps(fits, indent=2) + "\n")
        print(group, len(result), np.round([m["correction"] for m in fits], 2))

    if args.project:
        if any(len(v) != 1 for v in visits):
            parser.error("Expected one clear crossing per visit")
        reproject(
            ROOT / "runs/blocks-newer",
            args.street,
            visits[0][0],
            visits[1][0],
            args.project.resolve(),
        )
