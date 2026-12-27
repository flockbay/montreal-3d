"""Keep what is this area's own once its streets are furnished, and leave the rest to its neighbours.

    AREA=petite-patrie python -m neighbourhood.share

`seam.py` has the rule. Lists that point into others by number keep doing so. What the area drew for its
neighbours goes to `work/beside.json`: both build the same there, so it says what stands across the edge.
"""

import gzip
import json

import numpy as np
import shapely as sh

from neighbourhood import seam
from neighbourhood.area import AREAS, E, N, PUBLIC, ROOT, SLUG, WORK
from neighbourhood.seam import FIRST
from neighbourhood.widen import pack

# Painted symbols are one place each, the other rows of paint are lines.
SYMBOLS = (2, 6, 7, 8, 9)
POINTS = ("cars", "lamps", "stops", "signals", "plates", "hydrants", "buses", "racks", "post", "bins", "drains", "holes", "bollards", "bikeSigns")
RINGS = ("lots", "islands", "gaps")


def half_way(line):
    p = sh.LineString(line).interpolate(0.5, normalized=True)
    return p.x, p.y


def centre(ring):
    p = sh.Polygon(ring).centroid if len(ring) > 2 else sh.MultiPoint(ring).centroid
    return p.x, p.y


def outline(rings):
    """An outline of the map in EPSG:2950."""
    shape = sh.transform(sh.Polygon(rings[0], rings[1:]), lambda c: np.stack([E + c[:, 0], N - c[:, 1]], 1))
    return shape if shape.is_valid else sh.make_valid(shape)


# Where each thing on the streets is.
PLACES = {name: lambda r: r[:2] for name in POINTS} | {
    "poles": lambda p: p[:2],
    "paint": lambda r: r[:2] if r[5] in SYMBOLS else ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2),
    "axes": lambda a: half_way(a[0]),
    "alleys": lambda a: centre(a[3]),
    "crosswalks": half_way,
} | {name: lambda r: centre(r[0] if isinstance(r[0][0], list) else r) for name in RINGS}


def split(rows, places):
    """Which rows are this area's, by the place of each."""
    return seam.mine_local([places(r) for r in rows]) if len(rows) else np.zeros(0, bool)


def pick(rows, keep):
    return [r for r, k in zip(rows, keep) if k]


def share_ground(district, forest, yard, unwalked):
    """The outlines, houses and trees. Returns the new numbers of the sidewalks where nobody walks."""
    for key in ("road", "walk", "junction"):
        keep = seam.mine([outline(r) for r in district[key]])
        if key == "walk":
            number = np.cumsum(keep) - 1
            unwalked = [int(number[i]) for i in unwalked if keep[i]]
        district[key] = pick(district[key], keep)
    houses = [b for b in district["buildings"] if b["id"] < FIRST]
    district["buildings"] = pick(houses, seam.mine([outline(b["rings"]) for b in houses]))
    keep = split(district["trees"], lambda t: t[:2])
    district["trees"], records = pick(district["trees"], keep), pick(forest["records"], keep)
    used = sorted({r[0] for r in records})
    number = {old: new for new, old in enumerate(used)}
    forest["species"] = [forest["species"][i] for i in used]
    forest["records"] = [[number[r[0]], *r[1:]] for r in records]
    forest["beds"] = pick(forest["beds"], split(forest["beds"], lambda b: b[:2]))
    forest.pop("besideWalls", None)
    yard[:] = pick(yard, split(yard, lambda t: (t[0] / 10, t[1] / 10)))
    district["benches"] = pick(district["benches"], split(district["benches"], lambda b: b[:2]))
    district["parks"] = pick(district["parks"], split(district["parks"], lambda p: p[1:3]))
    district["stats"] |= {
        "roofs": len(district["buildings"]), "trees": len(district["trees"]), "benches": len(district["benches"]),
        "roads": len(district["road"]), "sidewalks": len(district["walk"]), "crossings": len(district["junction"]),
    }  # fmt: skip
    return unwalked


def share_life(life):
    """Everything on the streets: this area's own, and what stands across the edge."""
    kept = {name: split(life[name], place) for name, place in PLACES.items()}
    other = {name: pick(life[name], ~keep) for name, keep in kept.items()}
    own = life | {name: pick(life[name], keep) for name, keep in kept.items()}

    # A wire goes with its first pole. One that ends at a pole across the edge goes to a place.
    keep = kept["poles"]
    number = np.cumsum(keep) - 1
    own["wires"] = [
        [int(number[w[0]]), int(number[w[1]])] if len(w) == 2 else [int(number[w[0]]), *w[1:]]
        for w in life["wires"]
        if keep[w[0]] and (len(w) > 2 or keep[w[1]])
    ]
    names = sorted({life["names"][p[k]] for p in own["plates"] for k in (2, 4)})
    number = {i: names.index(n) for i, n in enumerate(life["names"]) if n in names}
    own["names"] = names
    own["plates"] = [[*p[:2], number[p[2]], p[3], number[p[4]], p[5]] for p in own["plates"]]
    return own, other


def middle_of(crossing):
    """The middle of the lines of a painted crossing."""
    return tuple(np.mean([[(a + u) / 2, (b + v) / 2] for a, b, u, v, _ in crossing["lines"]], 0))


def drawn_beside():
    """The painted crossings in the files of the other areas, in metres from the middle of this area's map."""
    found = []
    for slug, other in AREAS.items():
        file = ROOT / f"street/public{other['base']}/district/streets.bin"
        if slug != SLUG and file.exists():
            east, north = other["origin"]
            rows = json.loads(gzip.decompress(file.read_bytes()))["crossings"]
            found += [(x + east - E, z + N - north) for x, z in map(middle_of, rows)]
    return found


def share_signs(streets, beside=()):
    """Each area finds the painted crossings in its own photo, some centimetres from where its neighbour does.
    So one on the edge may fall to both, and who comes second leaves it out."""
    streets["poles"] = pick(streets["poles"], split(streets["poles"], lambda p: (p["x"], p["z"])))
    streets["routes"] = pick(streets["routes"], split(streets["routes"], lambda r: half_way(r["points"])))
    own = pick(streets["crossings"], split(streets["crossings"], middle_of))
    streets["crossings"] = [c for c in own if all(np.hypot(*np.subtract(middle_of(c), p)) > 1.2 for p in beside)]


def share_wayside(found):
    """Road signs, boards of the parks and the lines at the bus stops."""
    return {name: pick(rows, split(rows, lambda r: r[:2])) for name, rows in found.items()}


FILES = {
    "district": "district/district.bin", "life": "district/streetlife.bin", "streets": "district/streets.bin",
    "forest": "greenery/forest.bin", "yard": "greenery/yard-trees.bin", "wayside": "signs/wayside.bin",
}  # fmt: skip

if __name__ == "__main__":
    data = {name: json.loads(gzip.decompress((PUBLIC / path).read_bytes())) for name, path in FILES.items()}
    before = {k: len(v) for k, v in data["life"].items()}
    data["life"], other = share_life(data["life"])
    data["life"]["unwalked"] = share_ground(data["district"], data["forest"], data["yard"], data["life"]["unwalked"])
    share_signs(data["streets"], drawn_beside())
    data["wayside"] = share_wayside(data["wayside"])
    for name, path in FILES.items():
        (PUBLIC / path).write_bytes(pack(data[name]))
    (WORK / "beside.json").write_text(json.dumps(other, separators=(",", ":")))
    print("left to the neighbours:", {k: before[k] - len(v) for k, v in data["life"].items() if before[k] != len(v)})
