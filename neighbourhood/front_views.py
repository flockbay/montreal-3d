"""Turn the street photos of one building into flat pictures of its front, all at the same scale and place.

    .venv/bin/python -m neighbourhood.front_views "7409 avenue De Chateaubriand"
    .venv/bin/python -m neighbourhood.front_views --left 45.53931,-73.62021 --right 45.53922,-73.62013 --height 12

An address is looked up on the map that `map.sh` downloads. Any other wall, such as one side of a landmark, takes its two ends
(latitude and longitude, left and right as seen from the street) and its height in metres, towers included.
`PHOTO-TO-MODEL.md`, beside this file, explains the pictures and how to read them.
"""

import argparse
import gzip
import json
import math
import re
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from pyproj import Transformer
from shapely import LineString, Polygon, make_valid

from neighbourhood import area
from neighbourhood import block_projection as projection
from neighbourhood import photo_download as download
from neighbourhood.blind_planes import frame, segments
from neighbourhood.camera_track import lent
from neighbourhood.house_views import astray, houses, layout, oriented_records, whole
from neighbourhood.photo_batches import CHOSEN, chosen
from neighbourhood.photo_reach import CLEAR, SHOWN, Buildings, shown
from neighbourhood.street_photos import credit

NEAR = 24  # metres to a home's front
SIDEWAYS = 1.5  # metres along the street, past the end of the wall, for each metre away
AROUND = 80  # metres from a wall within which a building can hide it
OWN = 3  # metres between a wall and the building that it belongs to
KINDS = "rue|avenue|boulevard|chemin|place|cote|ruelle|terrasse"
GLOBE = Transformer.from_crs(2950, 4326, always_xy=True)


def plain(text):
    letters = unicodedata.normalize("NFD", text.lower())
    return " ".join(re.sub(r"[^a-z0-9]+", " ", "".join(c for c in letters if not unicodedata.combining(c))).split())


def named(asked, names):
    """The mapped addresses that an address written by hand may mean."""
    number, street = re.match(r"\s*(\d+)\S*\s+(.+)", asked).groups()
    number, street = int(number), re.sub(rf"^({KINDS}) ", "", plain(street))
    found = []
    for name in sorted(names):
        parts = re.match(r"(\d+)\D*?(?:[–-](\d+)\D*?)? (.+)", name)
        if not parts:
            continue
        first, last = int(parts[1]), int(parts[2] or parts[1])
        if first <= number <= last and (number - first) % 2 == 0:
            if re.search(rf"\b{re.escape(street)}", plain(parts[3])):
                found.append(name)
    return found


def moved(building, place):
    """Bring a building from the middle of its own neighbourhood to the origin that the cameras use."""
    east, south = area.local(*place["origin"])

    def at(p):
        return [p[0] + east, p[1] + south]

    building["rings"] = [[at(p) for p in ring] for ring in building["rings"]]
    for f in building["faces"]:
        f["a"], f["b"] = at(f["a"]), at(f["b"])


def mapped():
    """Every building of the neighbourhoods on this machine."""
    result = []
    for place in area.AREAS.values():
        path = Path(f"{area.ROOT}/street/public{place['base']}/district/district.bin")
        if path.exists():
            for b in json.loads(gzip.decompress(path.read_bytes()))["buildings"]:
                moved(b, place)
                result.append(b)
    return result


def walls_of(name, buildings):
    """The walls of an address on its street, the longest first."""
    faces = [(math.dist(f["a"], f["b"]), i, f, b) for i, b in enumerate(buildings) for f in b["faces"] if f.get("address") == name]
    width, _, face, roof = max((f for f in faces if not f[2].get("projected")), default=max(faces, key=lambda f: f[:2]), key=lambda f: f[:2])
    main = dict(id=slug(name), name=name, roof=roof["id"], a=face["a"], b=face["b"], height=face.get("h") or roof["h"], width=width)
    return houses([main, *segments(main, roof["faces"])])[main["id"]]


def between(left, right, height):
    """A wall between two places given as latitude and longitude, left and right as seen from the street."""
    b, a = (list(map(float, area.local(*projection.MTM.transform(lon, lat)))) for lat, lon in (left, right))
    name = f"{left[0]:.5f}_{left[1]:.5f}"
    return dict(id=name, name=name, roof=None, a=a, b=b, height=height, width=math.dist(a, b))


def slug(name):
    return plain(name).replace(" ", "-")


def globe(wall):
    """Latitude and longitude of the middle of a wall."""
    x, y = np.mean([wall["a"], wall["b"]], axis=0)
    lon, lat = GLOBE.transform(x + area.E, area.N - y)
    return lat, lon


def reach(wall):
    """How far away a photo may stand: a tall or wide front needs a step back."""
    return max(NEAR, 1.5 * max(wall["height"], wall["width"]))


def facing(wall, records, buildings=()):
    """The cameras that see most of a front, with their place along it and their distance."""
    middle, basis = frame(wall)
    ends = LineString([wall["a"], wall["b"]])
    near = [b for b in buildings if math.dist(np.mean(b["rings"][0], axis=0), middle) < AROUND + reach(wall)]
    own = [s for b in near if (s := make_valid(Polygon(b["rings"][0]))).distance(ends.centroid) <= OWN]
    near = [b for b in near if make_valid(Polygon(b["rings"][0])).distance(ends.centroid) > OWN]
    between_them = Buildings(near) if near else None
    found = []
    for key, meta in records.items():
        if not projection.solved(meta):
            continue
        pose, _ = projection.camera(meta)
        x, z = (np.array(pose[:2]) - middle) @ basis
        if not 3 < z < reach(wall) or abs(x) > wall["width"] / 2 + SIDEWAYS * z or shown(wall, meta) < SHOWN:
            continue
        sight = LineString([pose[:2], middle])
        if any(s.intersection(sight).length > 2 * OWN for s in own):
            continue
        if between_them is None or between_them.clear(wall, pose) >= CLEAR:
            found.append({"id": key, "x": float(x), "z": float(z), "h": pose[2]})
    return sorted(found, key=lambda c: abs(c["x"] / c["z"]) + c["z"] * 0.012)


def around(wall, key):
    """The camera records of all photos from which a wall may be seen."""
    lat, lon = globe(wall)
    metres = reach(wall) * 1.5 + wall["width"] / 2
    high, wide = metres / 111_200, metres / (111_320 * math.cos(math.radians(lat)))
    box = f"{lon - wide:.6f},{lat - high:.6f},{lon + wide:.6f},{lat + high:.6f}"
    page = download.get(f"{download.API}/images?bbox={box}&fields={','.join(download.FIELDS)}&limit=2000", key)
    return {str(f["id"]): download.record(f) for f in json.loads(page)["data"] if f.get("creator") and f.get("camera_type")}


def told(house, records):
    """What each picture is, and the credit to write where it is shown."""
    lines = [f"# {house['name']}", "", f"{house['aligned']} of {house['candidates']} photos agree with each other.", ""]
    for name, view in house["views"].items():
        meta = records[view["id"]]
        day = datetime.fromtimestamp(int(meta["captured_at"]) / 1000, timezone.utc).date()
        angle = round(math.degrees(math.atan2(view["x"], view["z"])))
        side = "straight on" if abs(angle) < 5 else f"{abs(angle)}° from the {'right' if angle > 0 else 'left'}"
        by = credit({"id": view["id"], "creator": json.loads(meta["creator"])})
        lines.append(f"- {name}.jpg, {day}, from {view['z']:.0f} m, {side}. {by}")
    names = defaultdict(list)
    for key in house["used"]:
        names[json.loads(records[key]["creator"])["username"]].append(key)
    lines += ["", "merged.jpg and close.jpg are made from photos by " + ", ".join(sorted(names)) + " on Mapillary, CC BY-SA 4.0."]
    return "\n".join(lines) + "\n"


def run(walls, buildings, out, key, most=CHOSEN):
    main = walls[0]
    records = oriented_records(lent(around(main, key)))
    cameras = chosen([c for c in facing(main, records, buildings)], records, count=most)
    cameras = [c for c in cameras if not astray(records[c["id"]])] or cameras
    if not cameras:
        raise SystemExit("No photo on Mapillary shows this front. Is it hidden by another building, or are left and right swapped?")
    photos = out / "photos"
    used = {c["id"]: records[c["id"]] for c in cameras}
    download.download(used.values(), photos, key)
    whole(main["id"], walls, cameras, {k: photos / k for k in used}, used, out.parent)
    path = out / "house.json"
    house = json.loads(path.read_bytes()) | {"used": sorted(used)}
    path.write_text(json.dumps(house, indent=1, ensure_ascii=False))
    (out / "PHOTOS.md").write_text(told(house, records))
    return house


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)

    def place(text):
        lat, lon = map(float, text.split(","))
        return lat, lon

    parser.add_argument("address", nargs="?")
    parser.add_argument("--left", type=place, help="latitude,longitude of the left end of the wall, seen from the street")
    parser.add_argument("--right", type=place)
    parser.add_argument("--height", type=float, help="metres")
    parser.add_argument("--most", type=int, default=CHOSEN, help="how many photos to use")
    asked = parser.parse_args()
    known = mapped()
    if asked.address:
        found = named(asked.address, {f["address"] for b in known for f in b["faces"] if f.get("address")})
        if len(found) != 1:
            raise SystemExit("Which one? " + ", ".join(found) if found else "The map on this machine has no such address. Give the wall with --left, --right and --height.")
        walls = walls_of(found[0], known)
    elif asked.left and asked.right and asked.height:
        walls = [between(asked.left, asked.right, asked.height)]
    else:
        parser.error("give an address, or --left, --right and --height")
    folder = area.ROOT / "runs/front-views" / walls[0]["id"]
    result = run(walls, known, folder, download.token(), asked.most)
    print(f"{', '.join(result['views'])} in {folder}: {layout(walls)['width']:.1f} m wide, {result['aligned']} of {result['candidates']} photos agree. Read PHOTOS.md there first.")
