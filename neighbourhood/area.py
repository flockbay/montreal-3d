"""The neighbourhood that a build is about: where it lies, and where its files are read and written.

AREA=petite-patrie python -m neighbourhood.district builds La Petite-Patrie. Without it, Villeray.
The viewer reads the same list, `street/app/villeray/areas.json`.
"""

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AREAS = {a["slug"]: a for a in json.loads((ROOT / "street/app/villeray/areas.json").read_text())}
# LISTED="villeray petite-patrie" builds as if no others were listed, for an edge whose neighbour is not public yet.
if only := os.environ.get("LISTED", "").split():
    AREAS = {slug: AREAS[slug] for slug in AREAS if slug in only}
SLUG = os.environ.get("AREA", "villeray")
if SLUG not in AREAS:
    raise SystemExit(f"AREA={SLUG} is not in areas.json: {', '.join(AREAS)}")
HERE = AREAS[SLUG]
NAME, QUARTIER = HERE["name"], HERE["quartier"]
# The middle of the map in EPSG:2950, and its width and height in metres.
E, N = HERE["origin"]
W, H = HERE["size"]
PILOT = SLUG == "villeray"
# Outlines and elevation grids from the city, and what is worked out on the way to the viewer.
AREA_RUNS = ROOT / "runs/areas" / SLUG
DATA = ROOT / "data" if PILOT else AREA_RUNS / "data"
MAP = DATA / ("Villeray.gpkg" if PILOT else "area.gpkg")
# BUILD_FOLDER=<folder> reads and writes everything that a build makes in a folder of its own.
BUILD = os.environ.get("BUILD_FOLDER")
WORK = Path(BUILD) / "work" if BUILD else ROOT / "runs/district" if PILOT else AREA_RUNS / "work"
# The outlines and the ground of the neighbours within sight, from `beside.py`.
BESIDE = (Path(BUILD) if BUILD else AREA_RUNS) / "beside"
# What visitors download. Each area has the same files under its own `base`.
PUBLIC = Path(BUILD) / "public" if BUILD else ROOT / ("street/public" + HERE["base"])
# Facts about the place that the viewer reads on arrival: its outline, stations and street works.
PLACE = PUBLIC / "place"
# Files that cover the whole city, shared by every area.
CITY = ROOT / "runs/areas/city"
# The orthophoto of the area at 40 cm, and what is read from it and from OpenStreetMap in the parks.
PHOTO = ROOT / "runs/lidar/district.tif" if PILOT else AREA_RUNS / "photo.tif"
PARKS = ROOT / "runs/parks" if PILOT and not BUILD else WORK / "parks"


def local(x, y):
    """East and south of the middle of the map, in metres."""
    return x - E, N - y


def hand(name, empty, slug=SLUG):
    """What somebody noted by hand about this place, or `empty` where nobody has."""
    folder = ROOT / "neighbourhood" if slug == "villeray" else ROOT / "neighbourhood/areas" / slug
    path = folder / name
    return json.loads(path.read_text()) if path.exists() else empty
