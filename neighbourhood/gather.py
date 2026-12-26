"""Fetch the open data about one area that does not come as a file of the whole city.

    AREA=petite-patrie python -m neighbourhood.gather

OpenStreetMap around the area, the road signs that Mapillary found in street photos, the timetable of
the STM, the terrain and the satellite mosaic of the wider city, and cuts of
the provincial orthophoto. What is on disk already stays; delete a file to fetch it again.
"""

import io
import json
import math
import os
import shutil
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np
from pyproj import Transformer

from neighbourhood import city
from neighbourhood.area import AREA_RUNS, AREAS, E, N, PHOTO, PILOT, PARKS, ROOT, SLUG, WORK
from neighbourhood.district import layer
from neighbourhood import photo_download
from neighbourhood.outskirts import EAST, NORTH, SOUTH, WEST

AGENT = {"User-Agent": city.AGENT}
# Seconds between two requests to one server.
APART = 10
TIMETABLE = "https://www.stm.info/sites/default/files/gtfs/gtfs_stm.zip"
OVERPASS = "https://overpass-api.de/api/interpreter"
TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
SPACE = "https://tiles.maps.eox.at/wms?service=WMS&version=1.1.1&request=GetMap&layers=s2cloudless_3857&styles=&srs=EPSG:3857&bbox={},{},{},{}&width={}&height={}&format=image/jpeg"
SHEET = ROOT / "runs/lidar/quebec.jp2"
AROUND = AREA_RUNS / "around"
STREET = WORK / "street"
# Files of the whole city that the streets are drawn from.
CITY = {
    "geolocalisation-des-bornes-fontaines": "JSON",
    "puisards-egouts": "JSON",
    "regards-egouts": "JSON",
    "ruelles-vertes": "GeoJSON",
    "feux-tous": "GeoJSON",
    "feux-pietons": "GeoJSON",
    "indicateurs-de-condition-des-ruelles": "GeoJSON",
}


def outline_box(margin=400):
    """South, west, north and east of the area, with some room around it."""
    x0, y0, x1, y1 = layer("boundary")[0][0].buffer(margin).bounds
    lon, lat = Transformer.from_crs(2950, 4326, always_xy=True).transform([x0, x1, x0, x1], [y0, y0, y1, y1])
    return [round(v, 4) for v in (min(lat), min(lon), max(lat), max(lon))]


def queries():
    """What to ask OpenStreetMap, by file."""
    near = "({},{},{},{})".format(*outline_box())
    wide = f"({SOUTH},{WEST},{NORTH},{EAST})"
    # The buildings and rivers that can be seen over the roofs.
    far = "({:.2f},{:.2f},{:.2f},{:.2f})".format(SOUTH - 0.1, WEST - 0.11, NORTH + 0.11, EAST + 0.105)
    decks = "({:.3f},{:.3f},{:.3f},{:.3f})".format(SOUTH, WEST, NORTH, EAST)
    return {
        STREET / "osm.json": f"""(way[highway]{near};node[highway]{near};node[emergency=fire_hydrant]{near};node[power]{near};
            node[amenity~"post_box|bicycle_parking"]{near};way[amenity=parking]{near};node[traffic_calming]{near};);out body geom;""",
        PARKS / "district-osm.json": f"""(way[highway~"^(footway|path|cycleway|service|pedestrian|steps)$"]{near};nwr[leisure]{near};nwr[playground]{near};nwr[sport]{near};
            nwr[amenity~"bench|bicycle_parking|drinking_water|waste_basket|shelter|parking|toilets"]{near};nwr[barrier]{near};way[landuse=grass]{near};
            node[man_made=mast]{near};node[highway=street_lamp]{near};);out body geom;""",
        PARKS / "landmarks-osm.json": f'(nwr[amenity~"school|college|place_of_worship|library|theatre|marketplace|fire_station|hospital"]{near};nwr[railway~"station|subway_entrance"]{near};);out body geom;',
        AROUND / "roads.json": f"""(way[highway]{wide};way[railway=rail]{wide};way[amenity=parking]{wide};way[leisure~"park|pitch|garden|playground|golf_course"]{wide};
            way[landuse~"grass|cemetery|recreation_ground|industrial"]{wide};);out geom tags qt;""",
        AROUND / "near.json": f"way[building]{wide};out geom qt;",
        AROUND / "motorway.json": f'(way[highway~"^motorway(_link)?$"]{decks};way[railway=rail][bridge]{decks};);out geom tags;',
        AROUND / "tall.json": f"""(way[building]["building:levels"~"^([1-9][0-9]|9)$"]{far};way[building]["height"~"^[3-9][0-9]|^[12][0-9][0-9]"]{far};);out geom tags;""",
        AROUND / "water.json": f"(way[natural=water]{far};relation[natural=water]{far};way[natural=coastline]{far};);out geom;",
    }


def ask(url, data=None, tries=4):
    for left in reversed(range(tries)):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, data, AGENT), timeout=300).read()
        except OSError as error:
            if not left:
                raise SystemExit(f"{url.split('?')[0]} does not answer: {error}") from None
            time.sleep(30)


def keep(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_name(path.name + ".part")
    part.write_bytes(content)
    part.replace(path)
    print(path.name, len(content) // 1000, "KB", flush=True)


def open_map():
    for path, query in queries().items():
        if path.exists():
            continue
        body = urllib.parse.urlencode({"data": f"[out:json][timeout:280];{query}"}).encode()
        found = ask(OVERPASS, body)
        if "remark" in json.loads(found):
            raise SystemExit(f"OpenStreetMap gave up on {path.name}: {json.loads(found)['remark']}")
        keep(path, found)
        time.sleep(APART)


def city_files():
    """Links from the folder of the streets to the files that cover the whole city."""
    for name, kind in CITY.items():
        path = STREET / f"{name}.json"
        shared = city.CITY / path.name
        if not shared.exists():
            city.download(next(r["url"] for r in city.resources(name) if r["format"] == kind), shared)
        link(path, shared)
    link(STREET / "arbres-publics.csv", city.fetch("arbres", "arbres-publics.csv"))
    link(STREET / "district.tif", PHOTO)
    if not (city.CITY / "gtfs.zip").exists():
        keep(city.CITY / "gtfs.zip", ask(TIMETABLE))
    link(STREET / "gtfs.zip", city.CITY / "gtfs.zip")


def road_signs(step=0.005, most=2000):
    """Each traffic sign that Mapillary recognised in photos of any contributor.

    That list is only given to who has a key. Without one in MAPILLARY_KEY the area has no such signs, and keeps
    those that the city lists. Delete features.json to ask again."""
    if (STREET / "features.json").exists():
        return
    key = os.environ.get("MAPILLARY_KEY")
    if not key:
        return keep(STREET / "features.json", b"[]")
    south, west, north, east = outline_box()
    fields = "id,object_value,object_type,geometry,aligned_direction,first_seen_at,last_seen_at,images"

    def inside(corner):
        x, y = corner
        box = f"{x:.5f},{y:.5f},{x + step:.5f},{y + step:.5f}"
        page = photo_download.get(f"{photo_download.API}/map_features?fields={fields}&object_values=*&layers=trafficsigns&limit={most}&bbox={box}", key)
        found = json.loads(page)["data"]
        if len(found) >= most:
            raise SystemExit(f"Mapillary has more signs around {box} than one page holds")
        return found

    corners = [(x, y) for x in np.arange(west, east, step) for y in np.arange(south, north, step)]
    with ThreadPoolExecutor(4) as pool:
        found = {f["id"]: f for page in pool.map(inside, corners) for f in page}
    for f in found.values():
        # How often it was seen is all that a sign needs of the photos, which are most of the file.
        f["seen"] = len(f.pop("images", {}).get("data", []))
    keep(STREET / "features.json", json.dumps(list(found.values())).encode())


def link(path, target):
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.symlink_to(target)


def tile(lon, lat, zoom):
    n = 2**zoom
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)


def terrain_tile(zoom, x, y):
    """A square of the open terrain, kept for every area whose view reaches it."""
    path = city.CITY / f"terrarium/{zoom}/{x}/{y}.png"
    if not path.exists():
        keep(path, ask(TERRAIN.format(z=zoom, x=x, y=y)))
        time.sleep(APART)
    return path


def terrain(zoom=13):
    """Heights of the wider city, to where the picture of it ends."""
    if (AROUND / "dem.npz").exists():
        return
    x0, y0 = tile(WEST - 0.112, NORTH + 0.108, zoom)
    x1, y1 = tile(EAST + 0.105, SOUTH - 0.099, zoom)
    heights = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), "f")
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            pixels = cv.imread(str(terrain_tile(zoom, x, y)))[..., ::-1].astype(float)
            heights[(y - y0) * 256 : (y - y0 + 1) * 256, (x - x0) * 256 : (x - x0 + 1) * 256] = pixels @ [256, 1, 1 / 256] - 32768
    out = io.BytesIO()
    np.savez(out, H=heights, x0=x0, y0=y0, z=zoom)
    keep(AROUND / "dem.npz", out.getvalue())


def space(parts=3, size=900):
    """The summer mosaic from space, a little larger than the picture of the wider city."""
    if (AROUND / "s2.npz").exists():
        return
    to_web = Transformer.from_crs(2950, 3857, always_xy=True)
    xs, ys = to_web.transform([E - 10400, E + 9900] * 2, [N + 9300, N + 9300, N - 11000, N - 11000])
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    x, y = np.linspace(x0, x1, parts + 1), np.linspace(y1, y0, parts + 1)
    def square(*box):
        time.sleep(APART)
        return ask(SPACE.format(*box, size, size))

    rows = [
        cv.hconcat([
            cv.imdecode(np.frombuffer(square(x[i], y[j + 1], x[i + 1], y[j]), np.uint8), 1)
            for i in range(parts)
        ])
        for j in range(parts)
    ]  # fmt: skip
    out = io.BytesIO()
    np.savez(out, a=cv.vconcat(rows)[..., ::-1], b=np.array((x0, y0, x1, y1)))
    keep(AROUND / "s2.npz", out.getvalue())


def pictures():
    """The photo of the area, and the wider view, from what other areas have of the same sheet.

    To read the sheet itself takes 5 GB of memory, so that is done by hand, once for an area and with nothing else
    running: `python -m neighbourhood.orthophoto <sheet> runs/areas/<slug>/sheet.tif`. The next build takes that."""
    from neighbourhood.orthophoto import DISTRICT, assembled

    folders = [ROOT / "runs/areas" / slug for slug in AREAS if slug != SLUG]
    views = [f / "around/ortho.npz" for f in folders if (f / "around/ortho.npz").exists()]
    if (AREA_RUNS / "sheet.tif").exists():
        PHOTO.unlink(missing_ok=True)
        shutil.copy(AREA_RUNS / "sheet.tif", PHOTO)
    elif not PHOTO.exists():
        cuts = [ROOT / "runs/lidar/district.tif", *(f / "photo.tif" for f in folders)]
        x0, z0, x1, z1 = DISTRICT
        share = assembled(PHOTO, (E + x0, N - z1, E + x1, N - z0), [c for c in cuts if c.exists()], views)
        print(f"{PHOTO.name}: {share:.0%} at 20 cm, the rest at 1.6 m. {SHEET.name} holds it all.", flush=True)
    AROUND.mkdir(parents=True, exist_ok=True)
    if not (AROUND / "ortho.npz").exists():
        # Of the wider view, the nearest there is. Beyond it the picture from space serves.
        west, south, east, north = E - 4096, N - 4352, E + 4096, N + 3840
        held = lambda b: max(0, min(b[2], east) - max(b[0], west)) * max(0, min(b[3], north) - max(b[1], south))
        best = max(views, key=lambda v: held(np.load(v)["b"]), default=None)
        if best is None:
            raise SystemExit(f"No area has a wider view of {SHEET.name} yet")
        link(AROUND / "ortho.npz", best)


if __name__ == "__main__":
    if PILOT:
        raise SystemExit("The files of Villeray were gathered one by one and stay where they are.")
    pictures()
    city_files()
    open_map()
    road_signs()
    terrain()
    space()
