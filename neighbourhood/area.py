"""The neighbourhood that a build is about: where it lies, and where its files are read and written.

AREA=petite-patrie python -m neighbourhood.district builds La Petite-Patrie. Without it, Villeray.
The viewer reads the same list, `street/app/villeray/areas.json`.
"""

import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AREAS = {a["slug"]: a for a in json.loads((ROOT / "street/app/villeray/areas.json").read_text())}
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
DATA = ROOT / "data" if PILOT else ROOT / "runs/areas" / SLUG / "data"
MAP = DATA / ("Villeray.gpkg" if PILOT else "area.gpkg")
WORK = ROOT / "runs/district" if PILOT else ROOT / "runs/areas" / SLUG / "work"
# What visitors download. Each area has the same files under its own `base`.
PUBLIC = ROOT / ("street/public" + HERE["base"])
