"""Add the neighbours within sight to the map before its streets are furnished.

    AREA=petite-patrie python -m neighbourhood.widen

A street along the edge gets both its kerbs, and the corners behind it their houses and trees. `share.py`
takes them away again when everything stands. Run on a map that has them already, it changes nothing.
"""

import gzip
import json

import shapely as sh

from neighbourhood.area import PUBLIC, local
from neighbourhood.district import as_heights, beside, ground_at_nodes, loops
from neighbourhood.seam import FIRST

GROUND = {"road": "roads", "walk": "sidewalks", "junction": "intersections"}


def outlines(table):
    return [loops(g) for shape, _ in beside(table) for g in sh.get_parts(shape) if g.area > 0.3]


def house(shape, number):
    """A house of the neighbours: only the room that it takes."""
    rings = loops(shape)
    x, z = local(shape.centroid.x, shape.centroid.y)
    return {
        "id": number, "center": [round(x, 1), round(z, 1)], "rings": rings, "front": [-1] * len(rings[0]),
        "h": 3.1 if shape.area < 45 else 6.8, "stories": 2, "color": "#a49a85", "year": 0, "use": "other",
        "confidence": "low", "addresses": [], "source": "estimate", "reason": "", "sites": [], "faces": [],
    }  # fmt: skip


def widen(district, forest):
    if any(b["id"] >= FIRST for b in district["buildings"]):
        raise SystemExit("The neighbours are in this map already: run share.py first")
    for key, table in GROUND.items():
        district[key] += outlines(table)
    district["buildings"] += [house(g, fid) for shape, fid in beside("roofs") for g in sh.get_parts(shape)[:1]]
    for point, _ in beside("trees"):
        x, z = local(point.x, point.y)
        district["trees"].append([round(x, 1), round(z, 1), 6, 0])
        forest["records"].append([0, 20, 0, 0, 6, 2.5, 0])
    for shape, _, name in beside("parks", "Nom"):
        if name:
            district["parks"].append([name, *(round(v, 1) for v in local(shape.centroid.x, shape.centroid.y)), round(shape.area)])
    district["heights"] = as_heights(ground_at_nodes(8))


def pack(data, level=9, ascii_=False):
    return gzip.compress(json.dumps(data, separators=(",", ":"), ensure_ascii=ascii_).encode(), level, mtime=0)


if __name__ == "__main__":
    files = PUBLIC / "district/district.bin", PUBLIC / "greenery/forest.bin"
    found = [json.loads(gzip.decompress(f.read_bytes())) for f in files]
    before = len(found[0]["buildings"]), len(found[0]["trees"])
    widen(*found)
    for file, data in zip(files, found):
        file.write_bytes(pack(data))
    print(len(found[0]["buildings"]) - before[0], "houses and", len(found[0]["trees"]) - before[1], "trees of the neighbours in view")
