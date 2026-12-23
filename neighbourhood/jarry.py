"""Map Parc Jarry's paths, shoreline and historical park furniture."""

import gzip
import json
import math
import sys
from pathlib import Path
import cv2 as cv
import numpy as np
import rasterio
import shapely as sh
from scipy.spatial import cKDTree
from shapely.ops import nearest_points

from neighbourhood.district import OUT, WORK, layer, local, loops
from neighbourhood.ground import bake

DIR = WORK / "jarry"
VIEW = DIR / "view"


def path_surface(lines):
    """Cap paired open edges at path entrances and keep the connected paved network."""
    tips = np.array(
        [xy for g in lines if not g.is_closed for xy in (g.coords[0], g.coords[-1])]
    )
    distances, indices = cKDTree(tips).query(tips, k=2)
    bridges = []
    for i, (_, j) in enumerate(indices):
        if i < j and indices[j, 1] == i and 0.00001 < distances[i, 1] < 22:
            bridges.append(sh.LineString([tips[i], tips[j]]))
    edges = sh.union_all([*lines, *bridges], grid_size=0.001)
    return max(sh.get_parts(sh.polygonize(sh.get_parts(edges))), key=lambda p: p.length)


def surfaces():
    paths = sh.from_wkb((DIR / "CARTO-VOI-PASSAGE-PIETON.wkb").read_bytes())
    water = sh.from_wkb((DIR / "CARTO-DRA-EAU-JOUR.wkb").read_bytes())
    (pond,) = sh.get_parts(
        sh.polygonize(sh.get_parts(sh.union_all(sh.get_parts(water))))
    )
    return path_surface(sh.get_parts(paths)), pond


def facing(point, paths):
    target = nearest_points(point, paths.boundary)[1]
    sign = -1 if point.within(paths) else 1
    return math.atan2(sign * (target.x - point.x), sign * (point.y - target.y))


def furniture(paths, pond):
    places = {k: [] for k in ["BNC", "FAB", "TPN", "POU", "SUV"]}
    for point, _, code, active in layer("park_furniture", "Element", "Actif"):
        if code not in places or active != "O" or point.within(pond):
            continue
        angle = facing(point, paths)
        places[code].append([round(v, 3) for v in (*local(point.x, point.y), angle)])
    return places


def contrast(paths):
    """Compare alignment to image gradients at the mapped edges and shifted controls."""
    with rasterio.open(WORK / "elevation/aerial.tif") as src:
        x, y, u, v = paths.bounds
        window = (
            rasterio.windows.from_bounds(x - 10, y - 10, u + 10, v + 10, src.transform)
            .round_offsets()
            .round_lengths()
        )
        r, g, b = src.read(window=window).astype("float32")
        grey = (r + g + b) / 3 - np.clip((g - r) * 2, -20, 20)
        gy, gx = np.gradient(cv.GaussianBlur(grey, (0, 0), 1.4))
        edges = np.hypot(gx, gy)
        xy = sh.get_coordinates(
            sh.line_interpolate_point(paths.boundary, np.arange(0, paths.length, 1))
        )
        rows, cols = rasterio.transform.rowcol(src.window_transform(window), *xy.T)
    scores = {
        (i, j): float(np.mean(edges[rows + j, cols + i]))
        for i in range(-6, 7)
        for j in range(-6, 7)
    }
    return {
        "points": len(rows),
        "strongest": max(scores, key=scores.get),
        "edge": scores[0, 0],
        "shifted": float(
            np.mean([scores[i, j] for i, j in [(0, 6), (0, -6), (6, 0), (-6, 0)]])
        ),
    }


def build(around):
    paths, pond = surfaces()
    items = furniture(paths, pond)
    stats = {
        "paths_m2": round(paths.area),
        "pond_m2": round(pond.area),
        "contrast": contrast(paths),
        "items": {k: len(v) for k, v in items.items()},
    }
    data = json.loads((OUT / "district.json").read_text())
    data["jarry"] = {"pond": loops(pond), "paths": loops(paths), "items": items}
    VIEW.mkdir(exist_ok=True)
    raw = json.dumps(
        data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()
    (VIEW / "district.bin").write_bytes(gzip.compress(raw, 6, mtime=0))
    (DIR / "metrics.json").write_text(json.dumps(stats, indent=2))
    print(stats, flush=True)
    bake(around, VIEW)


if __name__ == "__main__":
    build(Path(sys.argv[1]))
