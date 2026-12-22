"""Find the short wall pieces that complete each home's front, using its tax lot.

    uv run --with geopandas python -m neighbourhood.lot_fronts <out.json>

`lots` links a wall to an address only when it is at least 2.25 m long. Rows with set-back
entrances have many shorter pieces, so a mapped front can stop halfway across the home.
"""

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely as sh

EAST, NORTH = 295300, 5045000
SHORTEST = 0.35
DEEPEST = 4.5
BEHIND = 2.5
FACING = math.cos(math.radians(30))


def missing(named, pieces):
    """Pieces of one lot that complete the named walls of one home.

    Both are lists of (a, b), with the street on the left going from `a` to `b`.
    """
    main = max(named, key=lambda w: math.dist(*w))
    a, b = map(np.asarray, main)
    along = (b - a) / np.linalg.norm(b - a)
    street = np.array([-along[1], along[0]])

    def span(wall):
        return sorted(float((np.asarray(p) - a) @ along) for p in wall)

    taken = [span(w) for w in named]
    found = []
    for wall in sorted(pieces, key=lambda w: -math.dist(*w)):
        p, q = map(np.asarray, wall)
        length = np.linalg.norm(q - p)
        if length < SHORTEST or (q - p) @ along < FACING * length:
            continue
        if abs(((p + q) / 2 - a) @ street) > DEEPEST:
            continue
        left, right = span(wall)
        if any(min(right, r) - max(left, l) > 0.1 for l, r in taken):
            continue
        taken.append([left, right])
        found.append(wall)
    return found


def clipped(edges, lots):
    """Cut wall edges at lot lines. Returns the parts, their edge and their lot.

    A bay or balcony cover can stand outside its lot, over the sidewalk. The lot behind it owns it.
    """
    i, j = lots.sindex.query(edges, predicate="intersects")
    parts, index = sh.get_parts(sh.intersection(edges[i], lots.geometry.values[j]), return_index=True)
    i, j = i[index], j[index]
    inside = defaultdict(float)
    for k, length in zip(i, sh.length(parts)):
        inside[k] += length
    outer = np.array([k for k, e in enumerate(edges) if e.length >= SHORTEST and inside[k] < 0.1], dtype=int)
    ends = sh.get_coordinates(edges[outer]).reshape(-1, 2, 2)
    way = ends[:, 1] - ends[:, 0]
    back = np.stack([way[:, 1], -way[:, 0]], axis=1) / np.linalg.norm(way, axis=1)[:, None] * BEHIND
    behind = sh.linestrings(ends + back[:, None])
    m, n = lots.sindex.query(behind, predicate="intersects")
    more, index = sh.get_parts(sh.intersection(behind[m], lots.geometry.values[n]), return_index=True)
    m, n = m[index], n[index]
    more = np.array([sh.transform(g, lambda xy, b=back[k]: xy - b) for g, k in zip(more, m)], dtype=object)
    return np.concatenate([parts, more]), np.concatenate([i, outer[m]]), np.concatenate([j, n])


def local(point):
    return [round(point[0] - EAST, 3), round(NORTH - point[1], 3)]


def build(work=Path("runs/district/lots")):
    import geopandas as gp

    from neighbourhood.lots import MAP, sidewalk_distance

    buildings = gp.read_file(MAP, layer="roofs", fid_as_index=True)
    sidewalks = gp.read_file(MAP, layer="sidewalks", where="CATEGORIET='Trottoir'")
    lots = gp.read_file(work / "assessments.gpkg", columns=[]).drop_duplicates("geometry")
    fronts = json.loads((work / "fronts.json").read_bytes())
    named, sites = defaultdict(list), {}
    for roof, rows in fronts.items():
        for r in rows:
            named[int(roof), r["address"]].append((r["a"], r["b"]))
            sites[int(roof), r["address"]] = (r["x"], r["y"])
    edges, owners = [], []
    for roof in {k[0] for k in named}:
        ring = sh.orient_polygons(buildings.geometry[roof].simplify(0.14), exterior_cw=True).exterior
        points = np.asarray(ring.coords)
        edges += [sh.LineString(p) for p in zip(points[:-1], points[1:])]
        owners += [roof] * (len(points) - 1)
    edges = np.array(edges)
    parts, i, j = clipped(edges, lots)
    keep = sh.length(parts) >= SHORTEST
    parts, i, j = parts[keep], i[keep], j[keep]
    a, b = sh.get_coordinates(sh.get_point(parts, 0)), sh.get_coordinates(sh.get_point(parts, -1))
    open_side = np.isfinite(sidewalk_distance(a, b, sidewalks, buildings))
    pieces = defaultdict(list)
    for k in np.flatnonzero(open_side):
        pieces[owners[i[k]], j[k]].append((a[k].tolist(), b[k].tolist()))
    keys = list(sites)
    point, lot = lots.sindex.query(sh.points([sites[k] for k in keys]), predicate="within")
    shared = defaultdict(set)
    for p, l in zip(point, lot):
        shared[keys[p][0], l].add(keys[p])
    result = []
    for (roof, l), homes in shared.items():
        if len(homes) > 1:
            # Two address ranges on one lot leave no way to tell whose piece it is.
            continue
        key = next(iter(homes))
        found = missing(named[key], pieces[roof, l])
        if found:
            result.append(dict(roof=roof, address=key[1], pieces=[[local(p), local(q)] for p, q in found]))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    rows = build()
    args.out.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
    print(len(rows), "homes gain", sum(len(r["pieces"]) for r in rows), "pieces")
