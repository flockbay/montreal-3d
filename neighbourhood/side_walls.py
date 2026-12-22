"""Give the street walls without an address of their own to the nearest home of the building.

Most are the long side of a corner home. The assessment roll only lists the front.
"""

import argparse
import gzip
import json
import math

import shapely as sh

from neighbourhood.home_heights import PUBLIC, save

# Shorter gaps are corners and returns.
SHORTEST = 2.5
# Two walls this close, in metres, are the same wall.
BESIDE = 0.5


def alike(a, b, wall):
    """Whether a wall runs along the one from `a` to `b`."""
    (x, z), (u, v) = [(q[0] - p[0], q[1] - p[1]) for p, q in ((a, b), wall)]
    return abs(x * v - z * u) < 0.2 * math.hypot(x, z) * math.hypot(u, v)


def gaps(a, b, walls):
    """The stretches of the wall from `a` to `b` that none of `walls` covers."""
    line = sh.LineString([a, b])
    for wall in walls:
        if alike(a, b, wall):
            line = line.difference(sh.LineString(wall).buffer(BESIDE, cap_style="flat"))
    parts = [p for p in sh.get_parts(line) if p.length >= SHORTEST]
    return [sorted(p.coords, key=lambda c: math.dist(a, c)) for p in parts]


def add(district, drawn):
    """`drawn` holds the ends of the walls that drawings bring along, by building."""
    count = 0
    for building in district["buildings"]:
        homes = building["faces"] = [f for f in building["faces"] if not f.get("side")]
        if not homes:
            continue
        walls = [(f["a"], f["b"]) for f in homes] + drawn.get(building["id"], [])
        ring, found = building["rings"][0], []
        for i, setback in enumerate(building["front"]):
            if setback < 0:
                continue
            for a, b in gaps(ring[i], ring[(i + 1) % len(ring)], walls):
                middle = sh.LineString([a, b]).centroid
                home = min(homes, key=lambda f: middle.distance(sh.LineString([f["a"], f["b"]])))
                if home["use"] == "residential":
                    ends = {k: [round(v, 3) for v in p] for k, p in (("a", a), ("b", b))}
                    found.append(home | ends | {"side": True, "projected": False, "setback": setback})
        building["faces"] = homes + found
        count += len(found)
    return count


if __name__ == "__main__":
    argparse.ArgumentParser(description=__doc__).parse_args()
    district = json.loads(gzip.decompress(PUBLIC.read_bytes()))
    drawn = {}
    for d in json.loads(gzip.decompress(PUBLIC.with_name("facades.bin").read_bytes())):
        drawn.setdefault(d["roof"], []).append((d["a"], d["b"]))
    print(add(district, drawn), "side walls go to the home beside them")
    save(district)
