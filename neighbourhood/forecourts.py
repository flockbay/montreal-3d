"""Clip entrance surfaces in metres. Only rings and finish IDs reach the viewer."""

import gzip
import json
import zlib
from collections import Counter

import numpy as np
import rasterio
import shapely as sh

from neighbourhood import area
from neighbourhood import district as d

PUBLIC = area.PUBLIC
FINISHES = [
    t["name"]
    for t in json.loads(
        (d.ROOT / "street/app/villeray/ground-materials.json").read_text()
    )
] + ["lawn"]


def finish(rgb, depth, key, vote):
    """Use colour families for likely surfaces, stable variants for ambiguous paving."""
    pixels = np.asarray(rgb, float)
    r, g, b = pixels.T
    green = ((2 * g - r - b > 19) & (g - r > 6) & (g - b > 10)).mean()
    if green > 0.32 or (vote == "green" and (green > 0.08 or g.mean() < 110)):
        return "lawn"
    if ((r - g > 15) & (g - b > 4) & (r > 85)).mean() > 0.4:
        return "brick"
    if green > 0.13 and depth > 2.4 and vote != "paved":
        return "mulch" if key % 4 == 0 else "lawn"
    if g.mean() < 90:
        if depth < 3 or vote == "paved":
            return "aggregate"
        # Deep shadow is weak colour evidence. Keep planting where green survives.
        if green > 0.055 or (g - r).mean() > 10:
            return "lawn"
        return ("stone", "pavers", "gravel", "slab", "gravel", "aggregate")[key % 6]
    if depth < 2.35 and np.ptp(g) > 55 and green < 0.15:
        return "aggregate"
    if g.mean() > 160:
        return "slab"
    if (r - b).mean() > 10:
        return "gravel" if key % 2 else "pavers"
    return ("slab", "pavers", "aggregate", "blocks", "slab", "stone", "pavers")[key % 7]


def corner(a, b, depth, walks):
    """Close narrow seams along side streets without expanding over adjoining lots."""
    along = (b - a) / np.linalg.norm(b - a)
    outward = np.array([along[1], -along[0]])

    def join(end, direction):
        extension = end + direction * 0.48
        for walk in walks:
            if walk.intersects(sh.LineString([end, extension])) and walk.intersects(
                sh.LineString(
                    [end + outward * depth * 0.6, extension + outward * depth * 0.6]
                )
            ):
                return extension
        return end

    return join(a, -along), join(b, along)


def outline(a, b, depth, obstacles):
    dx, dz = b - a
    n = np.array([dz, -dx]) / np.hypot(dx, dz)
    step = n * (depth + 0.9)
    area = sh.Polygon([a, b, b + step, a + step])
    for obstacle in obstacles:
        if area.intersects(obstacle):
            area = area.difference(obstacle)
    return area


def panorama_votes(faces):
    """Require two fitted cameras to agree on a planted or paved strip. Only the filmed block has any."""
    work = d.ROOT / "runs/city-only"
    if not (work / "block.json").exists():
        return {}
    plan = json.loads((d.ROOT / "ios/App/Drolet.json").read_text())
    a, b = plan["axis"]
    points = np.array([((np.asarray(f["a"]) + f["b"]) / 2) for f in faces])
    offset = points - [plan["origin"][0] - d.E, d.N - plan["origin"][1]]
    x, y = (offset @ np.array([[a, -b], [-b, -a]])).T
    # Side walls on crossing streets can be inside the camera envelope.
    normal = np.asarray([f["b"] for f in faces]) - np.asarray([f["a"] for f in faces])
    parallel = abs(normal @ [a, -b]) > 0.96 * np.linalg.norm(normal, axis=1)
    ids = np.flatnonzero(
        parallel & (x > 8) & (x < 240) & (abs(y) < 21) & (abs(y) > 8.3)
    )
    if not len(ids):
        return {}
    from row.city_panorama import project

    observations = {i: [] for i in ids}
    for camera in json.loads((work / "block.json").read_text()):
        mask = np.load(work / (camera["key"] + ".npy"), mmap_mode="r")
        for i in ids:
            if abs(x[i] - camera["pose"][0]) > 14:
                continue
            xx, yy = np.meshgrid(
                x[i] + np.linspace(-1.3, 1.3, 9),
                np.sign(y[i]) * np.linspace(8.05, min(10, abs(y[i]) - 0.1), 6),
            )
            u, v = project(xx, yy, 0.1, camera["pose"], camera["heading"])
            scores = (
                mask[
                    ((2 * v - 0.5) * mask.shape[0])
                    .astype(int)
                    .clip(0, mask.shape[0] - 1),
                    (u * mask.shape[1]).astype(int),
                ].mean((0, 1))
                / 255
            )
            if scores[4] > 0.26 and scores[3] + scores[4] > 0.41:
                observations[i].append("paved")
            elif scores[1] > 0.32:
                observations[i].append("green")
    return {
        i: c
        for i, views in observations.items()
        for c, count in Counter(views).most_common(1)
        if count >= 2 and count > len(views) * 0.6
    }


def build():
    with gzip.open(PUBLIC / "district/district.bin") as src:
        data = json.load(src)
    faces = sorted(
        [f for b in data["buildings"] for f in b["faces"] if f["setback"] >= 0.25],
        key=lambda f: f["setback"],
    )
    # Match the viewer's fronts for buildings without an address-level parcel cut.
    # Named parcels have priority where two proposed patches overlap.
    for building in data["buildings"]:
        if building["faces"]:
            continue
        ring = building["rings"][0]
        for i, depth in enumerate(building["front"]):
            if depth >= 0.25:
                faces.append(
                    {
                        "a": ring[i],
                        "b": ring[(i + 1) % len(ring)],
                        "setback": depth,
                        "address": str(building["id"]),
                    }
                )
    barriers = [
        sh.make_valid(sh.Polygon(v[0], v[1:]))
        for v in [
            *data["walk"],
            *data["road"],
            *data["junction"],
            *(b["rings"] for b in data["buildings"]),
        ]
    ]
    tree = sh.STRtree(barriers)
    votes = panorama_votes(faces)
    print("Panorama votes", Counter(votes.values()), flush=True)
    with rasterio.open(d.WORK / "elevation/aerial.tif") as src:
        image = src.read([1, 2, 3])
    rows = []
    pieces = []
    for i, f in enumerate(faces):
        a, b = np.array(f["a"]), np.array(f["b"])
        width = np.linalg.norm(b - a)
        u = (b - a) / width
        n = np.array([u[1], -u[0]])
        depth = f["setback"]
        left, right = a - u * 0.48, b + u * 0.48
        bounds = sh.Polygon(
            [left, right, right + n * (depth + 0.9), left + n * (depth + 0.9)]
        )
        near = tree.query(bounds, predicate="intersects")
        left, right = corner(
            a, b, depth, [barriers[k] for k in near if k < len(data["walk"])]
        )
        area = outline(left, right, depth, [barriers[k] for k in near])
        for patch in sh.get_parts(area):
            if patch.area < 0.32 or patch.distance(sh.LineString([a, b])) > 0.18:
                continue
            grid = (
                np.linspace(0.1, 0.9, 9)[:, None, None] * (b - a)
                + a
                + n * np.linspace(0.12, 0.88, 6)[:, None] * depth
            ).reshape(-1, 2)
            grid = grid[sh.contains_xy(patch, *grid.T)]
            if len(grid) < 3:
                continue
            col, row = (~src.transform) * (grid[:, 0] + d.E, d.N - grid[:, 1])
            rgb = image[
                :,
                row.astype(int).clip(0, src.height - 1),
                col.astype(int).clip(0, src.width - 1),
            ].T
            name = finish(rgb, depth, zlib.crc32(f["address"].encode()), votes.get(i))
            rows.append(
                [
                    FINISHES.index(name),
                    round(float(np.arctan2(u[1], u[0])), 4),
                    *np.round((a + b) / 2, 2),
                    depth,
                ]
            )
            pieces.append(patch)
    # At corner lots two streets can claim the same ground.
    index = sh.STRtree(pieces)
    surfaces = []
    for i, area in enumerate(pieces):
        for k in index.query(area, predicate="intersects"):
            if k < i:
                area = area.difference(pieces[k])
        for part in sh.get_parts(area):
            if part.area < 0.32:
                continue
            shape = sh.set_precision(part, 0.01)
            for poly in sh.get_parts(shape):
                if poly.area < 0.32:
                    continue
                rings = [
                    np.round(np.array(ring.coords)[:-1], 2).tolist()
                    for ring in [poly.exterior, *poly.interiors]
                ]
                surfaces.append([*rows[i], rings])
    print(len(surfaces), Counter(FINISHES[r[0]] for r in surfaces))
    (PUBLIC / "greenery/yards.bin").write_bytes(
        gzip.compress(json.dumps(surfaces, separators=(",", ":")).encode(), mtime=0)
    )


if __name__ == "__main__":
    build()
