"""The parts that the city is built in: its sociological neighbourhoods, cut where one is larger than a map.

    uv run --with geopandas python -m neighbourhood.quarters cut          work out the parts again
    python -m neighbourhood.quarters                                       every part, its size and whether it is listed
    python -m neighbourhood.quarters "Rosemont 1"                          its entry for areas.json

A map has room for 4096 by 3584 m, and an area is built with a strip of its neighbours in view. A quarter that
does not fit is cut along its streets into as few parts of like size as do, and they are numbered. The cuts are kept in
`quarters.json`, because the city's file of streets changes and the edge of a built area must not.
Places are in EPSG:2950.
"""

import json
import sys
import unicodedata
from functools import cache

import numpy as np
import shapely as sh
from pyproj import Transformer

from neighbourhood.area import AREAS, CITY, ROOT
from neighbourhood.city import fetch, fetch_resource

QUARTERS = CITY / "quartiers-sociologiques.geojson"
PARTS = ROOT / "neighbourhood/quarters.json"
SIZE = (4096, 3584)
# How far an area looks over the edge into its neighbours: the whole street there and the corners behind it.
STRIP = 150
FIT = (SIZE[0] - 2 * STRIP, SIZE[1] - 2 * STRIP)
# The lattice that the heights of all maps share: a corner and a step.
LATTICE, STEP = (295300, 5045000), 8
# Square metres of a part at most: more would not leave a phone's memory again as fast as it came.
MOST = 7e6
# A cut may lie these shares of the quarter's area away from parts of one size, if it is straighter there.
LEEWAYS = (0.08, 0.03, 0)


def published():
    """The city's file of its quarters, which the first build on a machine fetches."""
    return fetch_resource("quartiers-sociologiques", "9f68405f-c658-42e1-a786-cb43a29e344e", QUARTERS.name)


@cache
def whole():
    """The outline of every quarter of the city."""
    turn = Transformer.from_crs(4326, 2950, always_xy=True).transform
    found = {}
    for f in json.loads(published().read_text())["features"]:
        if f["geometry"]:
            q = sh.transform(sh.geometry.shape(f["geometry"]), lambda c: np.stack(turn(c[:, 0], c[:, 1]), 1))
            found[f["properties"]["Q_sociologique"]] = q if q.is_valid else solid(sh.make_valid(q))
    return found


@cache
def outlines():
    """The outline of every part of the city, by the name that areas.json calls its `quartier`."""
    kept = json.loads(PARTS.read_text())
    found = {}
    for name, shape in whole().items():
        if name not in kept:
            found[name] = shape
            continue
        left, parts = shape, []
        for rings in kept[name]:
            part = sh.union_all([sh.make_valid(sh.Polygon(ring)) for ring in rings])
            parts.append(left.intersection(part))
            left = left.difference(part)
        # A cut is kept to the centimetre, so threads of the outline stay behind along it. Each goes to the part it touches.
        threads, bodies = [], []
        for p in sh.get_parts(left):
            (threads if p.area < 0.5 * p.length else bodies).append(p)
        for thread in threads:
            near = max(range(len(parts)), key=lambda i: thread.buffer(0.1).intersection(parts[i]).area)
            parts[near] = parts[near].union(thread)
        parts.append(sh.union_all(bodies))
        found |= {f"{name} {i}": solid(part) for i, part in enumerate(parts, 1)}
    return found


def solid(shape):
    """The surfaces of a shape, without lines and slivers."""
    parts = [q for p in sh.get_parts(shape) for q in sh.get_parts(p) if q.geom_type == "Polygon" and q.area > 1]
    return parts[0] if len(parts) == 1 else sh.MultiPolygon(parts)


def fits(shape):
    x0, y0, x1, y1 = shape.bounds
    return x1 - x0 <= FIT[0] and y1 - y0 <= FIT[1]


def bearing(streets):
    """The angle that most metres of street run along or across."""
    ends = [np.diff(sh.get_coordinates(s), axis=0) for s in streets]
    steps = np.concatenate(ends) if ends else np.array([[1.0, 0.0]])
    turn = np.exp(4j * np.arctan2(steps[:, 1], steps[:, 0])) * np.hypot(*steps.T)
    return np.angle(turn.sum()) / 4


def blocks(shape, streets):
    """The shape in pieces between its streets."""
    lines = [shape.boundary, *streets]
    faces = sh.get_parts(sh.polygonize(sh.get_parts(sh.node(sh.multilinestrings(sh.get_parts(sh.line_merge(sh.union_all(lines))))))))
    return np.array([f for f in faces if shape.contains(f.representative_point())], object)


class Blocks:
    """The blocks of a shape and the metres of edge that every two of them share."""

    def __init__(self, shape, streets):
        self.shapes = blocks(shape, streets)
        self.area = sh.area(self.shapes)
        self.middle = sh.get_coordinates(sh.centroid(self.shapes))
        if len(self.shapes) < 2:
            return
        a, b = sh.STRtree(self.shapes).query(self.shapes, predicate="intersects")
        a, b = a[a < b], b[a < b]
        shared = sh.length(sh.intersection(sh.boundary(self.shapes[a]), sh.boundary(self.shapes[b])))
        self.a, self.b, self.shared = a[shared > 0.1], b[shared > 0.1], shared[shared > 0.1]

    def edge(self, group):
        """Metres between blocks of different groups."""
        return self.shared[group[self.a] != group[self.b]].sum()

    def pieces(self, group):
        """The number of the connected piece that each block is in."""
        same = group[self.a] == group[self.b]
        a, b, name = self.a[same], self.b[same], np.arange(len(group))
        while True:
            low = np.minimum(name[a], name[b])
            before = name.copy()
            np.minimum.at(name, a, low)
            np.minimum.at(name, b, low)
            if (name == before).all():
                return name

    def connected(self, group):
        """The groups, with every piece that is cut off from its group handed to the one that it touches most."""
        group = group.copy()
        for _ in range(8):
            piece = self.pieces(group)
            size = np.bincount(piece, self.area, len(group))
            main = {g: max(set(piece[group == g]), key=lambda k: size[k]) for g in set(group)}
            loose = [k for k in set(piece) if k not in main.values()]
            if not loose:
                break
            for k in loose:
                touch = np.zeros(group.max() + 1)
                for own, other in ((self.a, self.b), (self.b, self.a)):
                    at = (piece[own] == k) & (piece[other] != k)
                    np.add.at(touch, group[other[at]], self.shared[at])
                if touch.any():
                    group[piece == k] = touch.argmax()
        return group


def across(town, angle, count, leeway):
    """The blocks in so many groups of like size, one behind the other in the direction of an angle."""
    at = town.middle @ np.array([np.cos(angle), np.sin(angle)])
    order = np.argsort(at)
    share = np.cumsum(town.area[order]) / town.area.sum()
    limits = []
    for k in range(1, count):
        near = np.nonzero(np.abs(share - k / count) <= leeway)[0]
        if not len(near):
            near = [int(np.argmin(np.abs(share - k / count)))]
        # The straightest of the cuts about there.
        limits.append(min((at[order[i]] + 0.01 for i in near), key=lambda v: town.edge(at > v)))
    return town.connected(np.searchsorted(np.sort(limits), at))


def halved(shape, streets):
    """A field without streets to cut along: straight through its middle."""
    x0, y0, x1, y1 = shape.bounds
    wide = (x1 - x0) / FIT[0] > (y1 - y0) / FIT[1]
    half = sh.box(x0, y0, (x0 + x1) / 2, y1) if wide else sh.box(x0, y0, x1, (y0 + y1) / 2)
    return [part for side in (shape.intersection(half), shape.difference(half)) for part in cut(solid(side), streets)]


def merged(parts):
    """The parts with each small one joined to the neighbour that it shares most edge with, where both fit on one map."""
    parts = list(parts)
    while True:
        parts.sort(key=sh.area)
        for part in parts:
            others = [o for o in parts if o is not part and fits(sh.union_all([part, o])) and part.area + o.area < MOST]
            if others:
                near = max(others, key=lambda o: (part.buffer(1).intersection(o).area, -part.distance(o)))
                parts = [p for p in parts if p is not part and p is not near] + [solid(sh.union_all([part, near], grid_size=0.001))]
                break
        else:
            return parts


def cut(shape, streets):
    """The fewest parts that fit on a map, with edges along the streets."""
    if fits(shape):
        return [shape]
    streets = [s for s in streets if s.intersects(shape)]
    town = Blocks(shape, streets)
    if len(town.shapes) < 8:
        return halved(shape, streets)
    sides = [bearing(streets) + side for side in (0, np.pi / 2)]
    parts = lambda group: [sh.union_all(town.shapes[group == g], grid_size=0.001) for g in np.unique(group)]
    for count in (2, 3, 4):
        # The straightest cut that fits, else one nearer to parts of one size.
        for leeway in LEEWAYS:
            groups = sorted((across(town, side, count, leeway) for side in sides), key=town.edge)
            for found in map(parts, groups):
                if all(map(fits, found)):
                    return found
    # Too large for a row of parts.
    group = min((across(town, side, 2, LEEWAYS[0]) for side in sides), key=town.edge)
    halves = parts(group)
    if len(halves) < 2 or max(map(sh.area, halves)) > 0.95 * shape.area:
        return halved(shape, streets)
    return [p for half in halves for p in cut(half, streets)]


def quarter_of(name):
    """The quarter that a part was cut from, or that is its own only part."""
    head, _, number = name.rpartition(" ")
    return head if number.isdigit() else name


def plain(name):
    letters = "".join(c for c in unicodedata.normalize("NFKD", name) if not unicodedata.combining(c))
    return "-".join("".join(c if c.isalnum() else " " for c in letters.lower()).split())


def boroughs(shape):
    """The boroughs beside a place, as the city's list of street works writes them."""
    held = {f["properties"]["Q_sociologique"]: f["properties"]["Arrondissement"] for f in json.loads(published().read_text())["features"]}
    near = sorted((other.distance(shape), name) for name, other in whole().items())
    return list(dict.fromkeys(held[name].replace("–", "-") for away, name in near if away < STRIP and held[name]))


def among_homes(shape, blocks):
    """Where a visit begins: the block nearest to the middle that has as many others around it as most have."""
    middles = sh.line_interpolate_point(np.asarray(blocks, object), 0.5, normalized=True)
    middles = middles[sh.contains(shape, middles)]
    around = np.bincount(sh.STRtree(middles).query(middles, predicate="dwithin", distance=250)[0], minlength=len(middles))
    usual = middles[around >= np.median(around)]
    return usual[sh.distance(usual, shape.centroid).argmin()]


def local_streets():
    """The blocks of the streets that only lead to homes, without the lanes, ramps and private ways."""
    import geopandas as gp

    roads = gp.read_file(fetch("geobase", "geobase.zip")).to_crs(2950)
    return roads[(roads.CLASSE.astype(int) == 0) & roads.TYP_VOIE.isin(["rue", "avenue"])].geometry.values


def entry(name, blocks):
    """What areas.json says of a part: its map lies around it, on the lattice that all maps share. `blocks` are its
    local streets."""
    shape = outlines()[name]
    x0, y0, x1, y1 = shape.bounds
    east, north = (c + STEP * round((m - c) / STEP) for m, c in zip(((x0 + x1) / 2, (y0 + y1) / 2), LATTICE))
    middle = among_homes(shape, blocks)
    slug = plain(name)
    return {
        "slug": slug,
        "name": quarter_of(name),
        "quartier": name,
        "origin": [east, north],
        "size": list(SIZE),
        "base": f"/areas/{slug}",
        "start": [round(middle.x - east), round(north - middle.y)],
        "boroughs": boroughs(shape),
    }


def work_out():
    import geopandas as gp

    roads = gp.read_file(fetch("geobase", "geobase.zip")).to_crs(2950)
    streets = np.array([g for g in sh.get_parts(roads.geometry.values) if g.length > 1], object)
    tree = sh.STRtree(streets)
    kept = {}
    for name, shape in whole().items():
        parts = merged(cut(shape, list(streets[tree.query(shape, predicate="intersects")])))
        if len(parts) > 1:
            # From the north, so that numbers do not depend on the order of the blocks.
            parts.sort(key=lambda p: -p.centroid.y)
            kept[name] = [[[[round(v, 2) for v in c] for c in q.exterior.coords] for q in sh.get_parts(sh.simplify(p, 0.05))] for p in parts[:-1]]
            print(name, [round(p.area / 1e6, 2) for p in parts], flush=True)
    PARTS.write_text("{\n" + ",\n".join(f"{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, separators=(',', ':'))}" for k, v in kept.items()) + "\n}\n")


if __name__ == "__main__":
    if sys.argv[1:] == ["cut"]:
        work_out()
    elif sys.argv[1:]:
        print(json.dumps(entry(sys.argv[1], local_streets()), ensure_ascii=False))
    else:
        listed = {a["quartier"]: a["slug"] for a in AREAS.values()}
        for name, shape in outlines().items():
            x0, y0, x1, y1 = shape.bounds
            print(f"{name:32} {shape.area / 1e6:6.2f} km2 {x1 - x0:5.0f} x {y1 - y0:4.0f}  {listed.get(name, '')}")
