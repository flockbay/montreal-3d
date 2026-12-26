"""Give an area that is already published the streets of a new build where it meets its neighbours.

    AREA=villeray BUILD_FOLDER=<copy of what is published> python -m neighbourhood.graft <public folder of the new build>

An area that is built with other sources or other luck than the first time puts a few hundred cars, bins
and poles elsewhere. So within BAND of a shared edge everything comes from the new build, and beyond it
everything stays as it is published, less what belongs to a neighbour. `make-room.mjs` runs after it.
"""

import gzip
import json
import sys
from functools import cache
from pathlib import Path

import numpy as np
import shapely as sh

from neighbourhood import seam
from neighbourhood.area import E, N, PUBLIC
from neighbourhood.share import FILES, PLACES, pick, split
from neighbourhood.widen import pack

# Reaches over the street along the edge and the corners of the side streets, whose signs and crossings
# depend on both kerbs. Beyond it the two builds differ by luck alone.
BAND = 30


@cache
def edge():
    """The outline that this area shares with its neighbours."""
    return seam.own().boundary.intersection(seam.strip().buffer(1))


def near(places):
    x, z = np.asarray(places, float).reshape(len(places), -1)[:, :2].T
    return sh.distance(edge(), sh.points(E + x, N - z)) <= BAND


def joined(old, new, place):
    """The rows of the new build near the edge, and those of today elsewhere."""
    if not old and not new:
        return []
    keep = split(old, place) & ~near([place(r) for r in old]) if old else []
    take = near([place(r) for r in new]) if new else []
    return pick(old, keep) + pick(new, take)


def named(life):
    """The lists that point into others by number, with the thing itself instead."""
    ends = lambda w: [life["poles"][w[0]], life["poles"][w[1]]] if len(w) == 2 else [life["poles"][w[0]], *w[1:]]
    plates = [[*p[:2], life["names"][p[2]], p[3], life["names"][p[4]], p[5]] for p in life["plates"]]
    return life | {"wires": [ends(w) for w in life["wires"]], "plates": plates}


def numbered(life):
    """The other way round. A wire whose pole is gone goes with it."""
    pole = {json.dumps(p): i for i, p in enumerate(life["poles"])}
    wires = []
    for first, second, *high in life["wires"]:
        ends = [pole.get(json.dumps(first)), *([second, *high] if high else [pole.get(json.dumps(second))])]
        if None not in ends:
            wires.append(ends)
    names = sorted({p[k] for p in life["plates"] for k in (2, 4)})
    plates = [[*p[:2], names.index(p[2]), p[3], names.index(p[4]), p[5]] for p in life["plates"]]
    return life | {"wires": wires, "names": names, "plates": plates}


def graft_life(old, new):
    old, new = named(old), named(new)
    out = {name: joined(old[name], new[name], place) for name, place in PLACES.items()}
    # A wire goes with its first pole, as in `share.py`.
    out["wires"] = joined(old["wires"], new["wires"], lambda w: w[0][:2])
    return numbered(old | out)


def graft_ground(old, new):
    """The new build has the same outlines, less those of the neighbours, and the ground they agree on."""
    out = dict(old)
    for key in ("road", "walk", "junction", "heights"):
        out[key] = new[key]
    out["stats"] = old["stats"] | {k: new["stats"][k] for k in ("roads", "sidewalks", "crossings")}
    beside = near([t[:2] for t in old["trees"]])
    if len(old["trees"]) != len(new["trees"]):
        raise SystemExit("The two builds do not have the same trees")
    out["trees"] = [b if n else a for a, b, n in zip(old["trees"], new["trees"], beside)]
    return out


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    old, new = ({name: json.loads(gzip.decompress((base / path).read_bytes())) for name, path in FILES.items()} for base in (PUBLIC, folder))
    done = {
        "life": graft_life(old["life"], new["life"]) | {"unwalked": new["life"]["unwalked"]},
        "district": graft_ground(old["district"], new["district"]),
        "streets": new["streets"],
        "wayside": {name: joined(rows, new["wayside"][name], lambda r: r[:2]) for name, rows in old["wayside"].items()},
    }
    for name, value in done.items():
        (PUBLIC / FILES[name]).write_bytes(pack(value))
    for name, rows in done["life"].items():
        print(name, len(old["life"][name]), len(rows))
