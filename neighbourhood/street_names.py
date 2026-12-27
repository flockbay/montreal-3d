"""Collect the named streets for the map labels.

    uv run --with geopandas python -m neighbourhood.street_names
    uv run --with geopandas python -m unittest neighbourhood.test_street_names

Géobase centrelines come from Ville de Montréal, CC BY 4.0. Coordinates are
local metres. `rank` orders streets by traffic class: 2 for arterials,
1 for collectors and 0 for local streets.
"""

import gzip
import json
from collections import defaultdict

import geopandas as gp
import shapely as sh

from neighbourhood import area
from neighbourhood.cycling import dataset, local
from neighbourhood import seam

PUBLIC = area.PUBLIC / "district/streets.bin"
OUT = area.WORK / "street_names.json"
KINDS = {"rue": "Rue", "avenue": "Av.", "boulevard": "Boul.", "chemin": "Ch."}
# Kinds of streets with homes on them that signs write in full.
KINDS |= {k: k.capitalize() for k in ("place", "croissant", "allée", "terrasse", "montée", "ruelle", "cours", "cercle", "promenade", "impasse", "carré", "circuit", "côte", "passage")}


def label(kind, name):
    """Shorten the street type the way city signs do. A number comes before it, as in 10e Avenue."""
    words = name.split(" ")
    at = 1 if words[0][0].isdigit() else 0
    if words[at].lower() != kind:
        raise ValueError("Unexpected street name " + name)
    words[at] = KINDS[kind]
    return " ".join(words)


def rank(classes):
    """Rank a street by the traffic class covering most of its length."""
    metres = defaultdict(float)
    for code, length in classes:
        metres[2 if code in (6, 7) else 1 if code == 5 else 0] += length
    return max(metres, key=metres.get)


def lines(parts):
    merged = sh.line_merge(sh.union_all(parts))
    return [local(line.simplify(0.6)) for line in sh.get_parts(merged) if line.length > 30]


def build():
    roads = gp.read_file(dataset("geobase", "geobase.zip")).to_crs(2950)
    parts = gp.clip(roads[roads.TYP_VOIE.isin(KINDS)], seam.own().buffer(25))
    # The names along a street between two areas come once.
    parts = parts[seam.nearest(seam.middle(parts.geometry.values)) == seam.SLUGS.index(seam.SLUG)]
    groups = defaultdict(list)
    for road in parts.itertuples():
        groups[label(road.TYP_VOIE, road.ODONYME)].append(road)
    streets = []
    for name, members in sorted(groups.items()):
        paths = lines([sh.force_2d(m.geometry) for m in members])
        if paths:
            streets.append(
                {
                    "name": name,
                    "rank": rank([(int(m.CLASSE), m.geometry.length) for m in members]),
                    "lines": paths,
                }
            )
    return streets


if __name__ == "__main__":
    streets = build()
    OUT.write_text(json.dumps(streets, ensure_ascii=False))
    data = json.loads(gzip.decompress(PUBLIC.read_bytes()))
    data["names"] = streets
    PUBLIC.write_bytes(
        gzip.compress(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode(), 6, mtime=0
        )
    )
    print(len(streets), "streets", {r: sum(s["rank"] == r for s in streets) for r in (0, 1, 2)})
