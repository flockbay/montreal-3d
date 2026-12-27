"""Says what stands across the edges of an area, from the files that its neighbours publish.

    AREA=rosemont-1 python -m neighbourhood.across

`share.py` writes the same `work/beside.json` when an area is built here. An area that was built on another
machine comes without its work folder, and `make-room.mjs` needs to know what its neighbours have.
"""

import gzip
import json

import numpy as np
import shapely as sh

from neighbourhood import seam
from neighbourhood.area import AREAS, E, N, ROOT, SLUG, WORK
from neighbourhood.share import PLACES, SYMBOLS


def moved(name, row, by):
    """A row of the list of that name, in metres from the middle of another map."""

    def shift(points):
        if isinstance(points[0], list):
            return [shift(p) for p in points]
        return [round(points[0] + by[0], 2), round(points[1] + by[1], 2)]

    if name in ("crosswalks", "lots", "islands", "gaps"):
        return shift(row)
    if name == "axes":
        return [shift(row[0]), *row[1:]]
    if name == "alleys":
        return [*row[:3], shift(row[3]), *row[4:]]
    if name == "paint" and row[5] not in SYMBOLS:
        return [*shift(row[:2]), *shift(row[2:4]), *row[4:]]
    return [*shift(row[:2]), *row[2:]]


def within(rows, places):
    """Which rows stand in the part of the neighbours' quarters that this area is built with."""
    x, z = np.array([places(r)[:2] for r in rows], float).T
    # What stands on the far side of a street belongs with it, a little outside every quarter.
    return sh.dwithin(seam.strip(), sh.points(E + x, N - z), 1)


def across():
    found = {name: [] for name in PLACES}
    for slug, other in AREAS.items():
        file = ROOT / f"street/public{other['base']}/district/streetlife.bin"
        if slug == SLUG or not file.exists() or not sh.intersects(seam.strip(), seam.quarters()[seam.SLUGS.index(slug)]):
            continue
        life = json.loads(gzip.decompress(file.read_bytes()))
        by = other["origin"][0] - E, N - other["origin"][1]
        for name, places in PLACES.items():
            rows = [moved(name, r, by) for r in life[name]]
            if rows:
                found[name] += [r for r, k in zip(rows, within(rows, places)) if k]
    return found


if __name__ == "__main__":
    WORK.mkdir(parents=True, exist_ok=True)
    found = across()
    (WORK / "beside.json").write_text(json.dumps(found, separators=(",", ":")))
    print({name: len(rows) for name, rows in found.items()})
