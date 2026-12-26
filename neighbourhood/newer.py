"""Add the houses that stand today where the city's roofs of 2016 have none.

    AREA=<slug> uv run --with geopandas python -m neighbourhood.newer

Their outlines are OpenStreetMap's. They go to the end of the layer `roofs`, with their height where the map says
it. `district.py` takes the storeys of the assessment roll for a house that is newer than the survey of heights.
"""

import json
import re

import numpy as np
import shapely as sh

from neighbourhood.area import AREA_RUNS, MAP

METRIC = 2950
# The survey of heights is from 2015. Metres from floor to floor, and of what stands on the last one.
SURVEY, STOREY, TOP = 2015, 3.1, 0.8
# How many times higher than what was surveyed a house has to be to count as another one.
TALLER = 1.35
# A house is missing when less of it lies under known roofs, and has at least so many square metres.
KNOWN, LEAST = 0.3, 20
UNREAL = {"no", "roof", "canopy", "tent", "ruins", "construction"}


def number(text):
    found = re.match(r"\s*(\d+(?:[.,]\d+)?)\s*m?\s*$", str(text or ""))
    return float(found[1].replace(",", ".")) if found else 0


def told(tags):
    """The height that the map gives a house, or nan."""
    levels = number(tags.get("building:levels"))
    return number(tags.get("height")) or (TOP + STOREY * levels if levels else np.nan)


def storeys(seen, year, floors):
    """The height of a house, given what the survey saw at its place and what the roll says of it."""
    said = TOP + STOREY * floors if floors else 0
    return said if year > SURVEY and said > TALLER * seen else seen


def missing(shapes, roofs, streets):
    """Which outlines are houses that the known roofs do not have."""
    shapes = np.asarray(shapes, object)
    a, b = sh.STRtree(roofs).query(shapes, predicate="intersects")
    under = np.bincount(a, sh.area(sh.intersection(shapes[a], np.asarray(roofs, object)[b])), len(shapes))
    fine = (under < KNOWN * sh.area(shapes)) & (sh.area(shapes) - under >= LEAST)
    if len(streets):
        # A street that was laid later runs through it, or it stands over one.
        i, j = sh.STRtree(streets).query(shapes, predicate="intersects")
        cut = sh.buffer(sh.intersection(shapes[i], np.asarray(streets, object)[j]), -2, quad_segs=1)
        fine[i[~sh.is_empty(cut)]] = False
    return fine


def mapped():
    """The houses that OpenStreetMap has around the area, with their tags."""
    from pyproj import Transformer

    turn = Transformer.from_crs(4326, METRIC, always_xy=True).transform
    rows = [w for w in json.loads((AREA_RUNS / "around/near.json").read_text())["elements"] if len(w.get("geometry", [])) > 3]
    rows = [w for w in rows if w["tags"].get("building") not in UNREAL and w["tags"].get("location") != "underground" and not w["tags"].get("layer", "0").startswith("-")]
    shapes = []
    for w in rows:
        x, y = turn([p["lon"] for p in w["geometry"]], [p["lat"] for p in w["geometry"]])
        shapes.append(sh.make_valid(sh.Polygon(np.column_stack([x, y]))))
    good = [i for i, s in enumerate(shapes) if s.geom_type == "Polygon"]
    return [rows[i]["tags"] for i in good], np.array([shapes[i] for i in good], object)


def build():
    import geopandas as gp
    import pandas as pd

    layers = {name: gp.read_file(MAP, layer=name) for name in ("roofs", "roads", "intersections", "boundary")}
    roofs, area = layers["roofs"], layers["boundary"].geometry[0]
    tags, shapes = mapped()
    near = sh.intersects(area, shapes)
    tags, shapes = [t for t, ok in zip(tags, near) if ok], shapes[near]
    streets = np.concatenate([layers[n].geometry.values for n in ("roads", "intersections")])
    old = roofs.geometry.values
    fine = missing(shapes, old, streets)
    tree, added, heights = sh.STRtree(old), [], []
    for shape, notes in ((s, t) for s, t, ok in zip(shapes, tags, fine) if ok):
        # No house stands in another one.
        rest = shape.difference(sh.union_all([sh.buffer(old[i], 0.05) for i in tree.query(shape, predicate="intersects")]))
        rest = max(sh.get_parts(rest), key=sh.area)
        if rest.geom_type == "Polygon" and rest.area >= LEAST:
            added.append(sh.simplify(rest, 0.1))
            heights.append(told(notes))
    if added:
        more = gp.GeoDataFrame({"source": "OpenStreetMap", "samples": 0, "height_m": np.array(heights, "f")}, geometry=added, crs=roofs.crs)
        pd.concat([roofs, more], ignore_index=True).to_file(MAP, layer="roofs", driver="GPKG")
    return {"roofs": len(roofs), "added": len(added), "with a height": int(np.isfinite(heights).sum())}


if __name__ == "__main__":
    print(build())
