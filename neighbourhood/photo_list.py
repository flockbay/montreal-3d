"""List every street photo near the homes of an area, by any contributor, with its camera record but without the photo.

    AREA=outremont .venv/bin/python -m neighbourhood.photo_list

Writes `runs/areas/<slug>/reader/records.json`, which `photo_batches` reads. It needs a Mapillary key (see
`photo_download`) and goes on where it stopped.
"""

import json
import math
from concurrent.futures import ThreadPoolExecutor

import mapbox_vector_tile
import numpy as np
from pyproj import Transformer
from scipy.spatial import cKDTree

from neighbourhood.area import AREA_RUNS, H, W, E, N, local
from neighbourhood.photo_download import get, records, token

TILES = "https://tiles.mapillary.com/maps/vtp/mly1_public/2/{}/{}/{}?access_token={}"
ZOOM = 14
NEAR = 40  # metres between a photo and a home
PART = 4000


def tile(lon, lat):
    n = 2**ZOOM
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def corner(x, y):
    """West and north of a tile, or of a place within it."""
    n = 2**ZOOM
    return x / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))


def photos(page, x, y):
    """The photos of one tile as (id, longitude, latitude)."""
    layer = mapbox_vector_tile.decode(page, default_options={"y_coord_down": True}).get("image") if page else None
    if not layer:
        return []
    size, found = layer["extent"], []
    for f in layer["features"]:
        u, v = f["geometry"]["coordinates"]
        if 0 <= u < size and 0 <= v < size:
            found.append((str(f["properties"]["id"]), *corner(x + u / size, y + v / size)))
    return found


def near(buildings, ids, places):
    """The photos within reach of a home's wall."""
    walls = [p for b in buildings for f in b["faces"] if f["use"] == "residential" for p in (f["a"], f["b"], np.mean([f["a"], f["b"]], axis=0))]
    away, _ = cKDTree(np.array(walls)).query(np.array(places))
    return sorted(k for k, d in zip(ids, away) if d < NEAR)


def tiles():
    turn = Transformer.from_crs(2950, 4326, always_xy=True)
    lon, lat = turn.transform([E - W / 2, E + W / 2] * 2, [N - H / 2, N - H / 2, N + H / 2, N + H / 2])
    (x0, y0), (x1, y1) = tile(min(lon), max(lat)), tile(max(lon), min(lat))
    return [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]


def run():
    key = token()
    buildings = json.loads((AREA_RUNS / "work/public/district.json").read_bytes())["buildings"]
    with ThreadPoolExecutor(4) as pool:
        pages = pool.map(lambda t: photos(get(TILES.format(ZOOM, *t, key)), *t), tiles())
        found = {k: (lon, lat) for page in pages for k, lon, lat in page}
    x, y = Transformer.from_crs(4326, 2950, always_xy=True).transform(*np.array(list(found.values())).T)
    ids = near(buildings, list(found), np.stack(local(x, y), 1))
    print(len(found), "photos on the map,", len(ids), "near a home", flush=True)
    out = AREA_RUNS / "reader/records.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    known = json.loads(out.read_bytes()) if out.exists() else {}
    left = [i for i in ids if i not in known]
    for at in range(0, len(left), PART):
        known |= records(left[at : at + PART], key)
        out.write_text(json.dumps(known))
        print(len(known), "camera records", flush=True)


if __name__ == "__main__":
    run()
