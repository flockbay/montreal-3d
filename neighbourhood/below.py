"""The streets that pass below a bridge, for the ground of every detailed area.

    AREA=petite-patrie python -m neighbourhood.below    brings the area's public map up to date

A survey from the air has the deck of a bridge or the bank of a railway where a street passes below it, and the
city's map has no roadway there. An area knows the ground of its own quarter alone, and many quarters end at a railway.
So `island/land.py` finds these places with the ground of the whole city, and writes them into `below.json.gz`: the
height of the ground at each node, and the pieces of roadway that are missing.
"""

import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh

from neighbourhood.area import AREAS, HERE, PUBLIC, ROOT, H, W

FILE = ROOT / "neighbourhood/below.json.gz"
NODE = 8
# Heights count from here, in centimetres.
ZERO = 50


def write(nodes, pieces, path=FILE):
    """`nodes` are (column, row, metres above the zero), counted from the middle of the first area; `pieces` are outlines in the city's metres."""
    record = {
        "nodes": [[int(u), int(v), round(float(h) * 100)] for u, v, h in nodes],
        "roads": [np.round(sh.get_coordinates(sh.get_exterior_ring(p))[:-1], 1).tolist() for p in pieces],
    }
    Path(path).write_bytes(gzip.compress(json.dumps(record, separators=(",", ":")).encode(), 9, mtime=0))


def read(path=FILE):
    return json.loads(gzip.decompress(Path(path).read_bytes()))


def lowered(heights, found, middle=None, size=(W, H)):
    """The heights of an area, row by row in centimetres, with those of the streets below bridges."""
    (e, n), (e0, n0) = middle or HERE["origin"], next(iter(AREAS.values()))["origin"]
    columns, rows = size[0] // NODE + 1, size[1] // NODE + 1
    first = round((e - size[0] / 2 - e0) / NODE), round((n0 - n - size[1] / 2) / NODE)
    out = np.array(heights)
    u, v, height = np.array(found["nodes"]).T
    i, j = u - first[0], v - first[1]
    here = (0 <= i) & (i < columns) & (0 <= j) & (j < rows)
    out[(j * columns + i)[here]] = height[here]
    return out.tolist()


def roads(found, boundary, middle=None):
    """The missing pieces of roadway on the ground of a quarter, as rings in the metres of its map."""
    e, n = middle or HERE["origin"]
    quarter = sh.union_all([sh.make_valid(sh.Polygon(ring)) for ring in boundary])
    pieces = np.array([sh.Polygon([(x - e, n - y) for x, y in ring]) for ring in found["roads"]], object)
    own = sh.get_parts(sh.intersection(pieces[sh.intersects(pieces, quarter)], quarter))
    return [[np.round(sh.get_coordinates(p.normalize().exterior)[:-1], 2).tolist()] for p in own if p.geom_type == "Polygon" and p.area > 1]


def with_passages(record, found, middle=None, size=(W, H)):
    """The map of an area with its streets below bridges. One that has them already stays as it is."""
    known = {json.dumps(shape) for shape in record["road"]}
    more = [shape for shape in roads(found, record["boundary"], middle) if json.dumps(shape) not in known]
    return {**record, "heights": lowered(record["heights"], found, middle, size), "road": [*record["road"], *more]}


if __name__ == "__main__":
    path = PUBLIC / "district/district.bin"
    before = json.loads(gzip.decompress(path.read_bytes()))
    after = with_passages(before, read())
    if after != before:
        path.write_bytes(gzip.compress(json.dumps(after, ensure_ascii=False, separators=(",", ":")).encode(), 6, mtime=0))
    print({"nodes": sum(a != b for a, b in zip(before["heights"], after["heights"])), "roads": len(after["road"]) - len(before["road"])})
