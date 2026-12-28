"""Parc du Mont-Royal, in the near tiles of the island. Run after island.land trees."""

from collections import defaultdict
import gzip
import json
import math
import pickle

import numpy as np
import osmium
import pandas as pd
import pyogrio
from pyproj import Transformer
from scipy.spatial import cKDTree
import shapely as sh
from shapely.affinity import affine_transform
from shapely.ops import nearest_points

from neighbourhood.island.frame import E, N, NEAR, ROOT, WORK
from neighbourhood.island.openmap import EXTRACT

CITY = ROOT / "runs/areas/city"
OUT = ROOT / "street/public/mont-royal"
PROJECTION = Transformer.from_crs(4326, 2950, always_xy=True)
EQUIPMENT = {
    "BNC": "BNC", "TPN": "TPN", "POU": "POU", "FAB": "FAB", "SUV": "SUV", "BOL": "bollard",
    "BPL": "planter", "ESI": "sign", "MAN": "feeder", "BAL": "swings", "MJE": "tower",
    "GRI": "climber", "ETO": "carousel", "ERS": "spring", "MUE": "panel",
}


def local(shape):
    return affine_transform(shape, [1, 0, 0, -1, -E, N])


def records(park):
    """The island's extract also carries individual lamps, handrails and counts of treads."""
    lamps, paths = [], []
    water = None
    stream = osmium.FileProcessor(str(EXTRACT)).with_locations("sparse_mem_array")
    for item in stream.with_filter(osmium.filter.KeyFilter("highway", "water")):
        road = item.tags.get("highway")
        if item.is_node():
            if road == "street_lamp":
                p = local(sh.Point(PROJECTION.transform(item.location.lon, item.location.lat)))
                if park.contains(p):
                    lamps.append(p)
            continue
        if not item.is_way() or not item.nodes or not item.nodes[0].location.valid():
            continue
        lake = item.id == 4320372
        if not lake and road not in ("footway", "pedestrian", "path", "steps", "track", "cycleway"):
            continue
        first = item.nodes[0].location
        if not (-73.63 < first.lon < -73.57 and 45.48 < first.lat < 45.53):
            continue
        points = [PROJECTION.transform(n.lon, n.lat) for n in item.nodes if n.location.valid()]
        if len(points) < 2:
            continue
        line = local(sh.LineString(points))
        if lake:
            water = sh.Polygon(line)
            continue
        tags = dict(item.tags)
        if tags.get("footway") in ("crossing", "sidewalk") or tags.get("area") == "yes" or "tunnel" in tags:
            continue
        for part in sh.get_parts(line.intersection(park)):
            if part.length > 0.1:
                paths.append((part, tags))
    return water, lamps, paths


def width(tags):
    if tags.get("width", "").replace(".", "", 1).isdigit():
        return min(8, max(0.8, float(tags["width"])))
    if "Olmsted" in tags.get("name", ""):
        return 5
    return {"steps": 2, "path": 1.4, "track": 3.5}.get(tags["highway"], 2.4)


def surface(tags):
    material = tags.get("surface", "")
    if material == "asphalt":
        return "paved"
    if material.startswith("concrete") or material in ("sett", "paving_stones", "paved"):
        return "walk"
    if material in ("ground", "earth", "dirt", "wood", "woodchips") or (not material and tags["highway"] == "path"):
        return "bare"
    return "path"


def furniture(tiles, boundary, water, lamps, paths):
    lines = [line for line, _ in paths]
    index = sh.STRtree(lines)
    rows = pyogrio.read_dataframe(CITY / "mobilierurbaingp.zip", encoding="utf-8")
    for row in rows[(rows.Actif == "O") & rows.within(boundary)].itertuples():
        kind = EQUIPMENT.get(row.Element)
        if not kind:
            continue
        if kind == "BNC" and row.Materiau == "pierre":
            kind = "stoneBench"
        point = local(row.geometry)
        line = lines[index.nearest(point)]
        if kind in ("stoneBench", "BNC") and point.distance(water) < 12:
            line = water.boundary
        target = nearest_points(point, line)[1]
        angle = math.atan2(target.x - point.x, target.y - point.y)
        x, z = point.coords[0]
        tiles[int(x // NEAR), int(z // NEAR)]["items"][kind].append([round(x, 2), round(z, 2), round(angle, 3)])
    for p in lamps:
        tiles[int(p.x // NEAR), int(p.y // NEAR)]["items"]["lamp"].append([round(p.x, 2), round(p.y, 2), 0])


def forest(tiles, boundary, paths):
    with (WORK / "trees.pickle").open("rb") as file:
        survey = pickle.load(file)
    rows = pd.read_csv(CITY / "arbres-publics.csv", usecols=["Longitude", "Latitude", "Essence_latin", "DHP"], low_memory=False)
    rows = rows.dropna(subset=["Longitude", "Latitude"])
    rows = rows[rows.Longitude.between(-73.63, -73.57) & rows.Latitude.between(45.48, 45.53)]
    stems = cKDTree(np.column_stack(PROJECTION.transform(rows.Longitude, rows.Latitude)))
    kinds = rows.Essence_latin.fillna("").to_numpy()
    girth = pd.to_numeric(rows.DHP, errors="coerce").fillna(0).to_numpy()
    # The laser locates a crown, which can reach across a trail from either side.
    trails = sh.STRtree([line.buffer(width(tags) * 0.45) for line, tags in paths])
    east, north = survey["at"].T
    for k in np.flatnonzero(sh.contains_xy(boundary, east, north)):
        x, z = east[k] - E, N - north[k]
        i, j = int(x // NEAR), int(z // NEAR)
        tile = tiles[i, j]
        species = tile["species"]
        kind, diameter = -1, 0
        if survey["listed"][k]:
            gap, a = stems.query([east[k], north[k]])
            if gap < 0.1 and kinds[a]:
                if kinds[a] not in species:
                    species.append(kinds[a])
                kind, diameter = species.index(kinds[a]), int(max(0, girth[a]))
        elif len(trails.query(sh.Point(x, z), predicate="within")):
            kind = -2
        tile["trees"].append([round((x - i * NEAR) * 10), round((z - j * NEAR) * 10), round(survey["tall"][k] * 5), kind, diameter])


def understorey(tiles, park, paths, water):
    """Sample patches of low growth only in cells where leaves cover most of the ground."""
    with np.load(WORK / "elevation/ville-marie.npz") as survey:
        shade, (left, top) = survey["share"], survey["corner"]
    clear = sh.STRtree([line.buffer(width(tags) / 2 + 2) for line, tags in paths] + [water.buffer(2)])
    # A small clump is an estimate. Its exact plants are hidden from the survey.
    for (i, j), tile in tiles.items():
        x, y = i * 64 - left, j * 64 - top
        cover = shade[y : y + 64, x : x + 64].copy()
        z, u = np.indices(cover.shape)
        west, north = i * NEAR, j * NEAR
        cover[~sh.contains_xy(park, west + u * 8 + 4, north + z * 8 + 4)] = 0
        tile["shade"] = cover.flatten().tolist()
        rng = np.random.default_rng(i * 100 + j)
        samples = []
        objects = [a[:2] for values in tile["items"].values() for a in values]
        nearby = cKDTree(objects) if objects else None
        for row, col in zip(*np.nonzero(cover > 190)):
            if rng.random() > 0.21:
                continue
            a, b = int(col * 80 + rng.integers(12, 68)), int(row * 80 + rng.integers(12, 68))
            spot = sh.Point(west + a / 10, north + b / 10)
            if nearby and nearby.query(spot.coords[0])[0] < 2.5:
                continue
            if not len(clear.query(spot, predicate="within")) and park.contains(spot):
                samples.append([a, b])
        tile["understorey"] = samples


def main():
    areas = pyogrio.read_dataframe(CITY / "espace_vert.json").to_crs(2950)
    boundary = areas[(areas.NUM_INDEX == "0225-000") & (areas.Type == "Parc")].geometry.union_all()
    park = local(boundary)
    sh.prepare(park)
    water, lamps, paths = records(park)
    tiles = defaultdict(lambda: dict(items=defaultdict(list), paths=[], steps=[], shore=[], trees=[], species=[]))
    furniture(tiles, boundary, water, lamps, paths)
    forest(tiles, boundary, paths)
    understorey(tiles, park, paths, water)
    for (i, j), tile in tiles.items():
        west, north = i * NEAR, j * NEAR
        square = sh.box(west, north, west + NEAR, north + NEAR)
        margin = square.buffer(5)

        def points(line):
            return [[round(x, 2), round(z, 2)] for x, z in line.coords]

        for line, tags in paths:
            if not line.intersects(margin):
                continue
            for part in sh.get_parts(line.intersection(margin)):
                if part.length > 0.1:
                    tile["paths"].append([surface(tags), width(tags), points(part)])
            if tags["highway"] == "steps":
                count = tags.get("step_count", "")
                spacing = line.length / int(count) if count.isdigit() and int(count) else 0.36
                for part in sh.get_parts(line.intersection(square)):
                    if part.length > 0.25:
                        tile["steps"].append([width(tags), round(spacing, 3), tags.get("surface") == "wood", tags.get("handrail") == "yes", points(part)])
        tile["shore"] = [points(part) for part in sh.get_parts(water.boundary.intersection(square)) if part.length > 0.1]
    OUT.mkdir(exist_ok=True)
    for (i, j), tile in sorted(tiles.items()):
        data = json.dumps(tile, separators=(",", ":"), allow_nan=False).encode()
        (OUT / f"{i}_{j}.bin").write_bytes(gzip.compress(data, mtime=0))
    print(sorted(tiles))
    print({k: sum(len(t[k]) for t in tiles.values()) for k in ("paths", "steps", "trees")})


if __name__ == "__main__":
    main()
