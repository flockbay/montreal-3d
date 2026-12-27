"""Fetch the street photos around one house, to see what it really looks like.

    python3 -m neighbourhood.street_photos 45.5453,-73.6235          the ten nearest photos that may show this place
    python3 -m neighbourhood.street_photos 45.5453,-73.6235 --most 20

Latitude and longitude come from any map: right-click the house. The photos go to `runs/street-photos/<place>/`, which git
ignores, with PHOTOS.md: when each was taken, where in it the house stands, and the credit to write where it is shown.
It needs a Mapillary key (see `photo_download`) and nothing but Python.
"""

import argparse
import json
import math
from datetime import datetime, timezone

from neighbourhood.area import ROOT
from neighbourhood.photo_download import API, get, token

NEAR = 35  # metres between a photo and the house
SIGHT = 45  # degrees to each side that a flat photo is taken to show
FIELDS = "id,captured_at,camera_type,creator,compass_angle,computed_compass_angle,geometry,computed_geometry,thumb_2048_url"
LICENCE = "https://creativecommons.org/licenses/by-sa/4.0/"


def way(camera, house):
    """Metres and compass bearing from one (latitude, longitude) to another."""
    north = (house[0] - camera[0]) * 111_200
    east = (house[1] - camera[1]) * 111_320 * math.cos(math.radians(house[0]))
    return math.hypot(north, east), math.degrees(math.atan2(east, north)) % 360


def across(bearing, heading):
    """Where a bearing lies in a panorama whose middle looks along `heading`: 0 at its left edge, 1 at its right."""
    return ((bearing - heading + 180) % 360) / 360


def chosen(found, house, most):
    """The nearest photos that may show the house, with their distance and its place across a panorama."""
    kept = []
    for photo in found:
        lon, lat = (photo.get("computed_geometry") or photo["geometry"])["coordinates"]
        metres, bearing = way((lat, lon), house)
        place = across(bearing, photo.get("computed_compass_angle") or photo.get("compass_angle") or 0)
        panorama = photo.get("camera_type") in ("spherical", "equirectangular")
        if metres <= NEAR and (panorama or abs(place - 0.5) * 360 <= SIGHT):
            kept.append({**photo, "metres": metres, "across": place if panorama else None})
    return sorted(kept, key=lambda p: p["metres"])[:most]


def around(house, key):
    lat, lon = house
    high, wide = NEAR / 111_200, NEAR / (111_320 * math.cos(math.radians(lat)))
    box = f"{lon - wide:.6f},{lat - high:.6f},{lon + wide:.6f},{lat + high:.6f}"
    return json.loads(get(f"{API}/images?bbox={box}&fields={FIELDS}&limit=500", key))["data"]


def credit(photo):
    name = photo["creator"]["username"]
    return (
        f"Photo by [{name}](https://www.mapillary.com/app/user/{name}) on "
        f"[Mapillary](https://www.mapillary.com/app/?pKey={photo['id']}&focus=photo), [CC BY-SA 4.0]({LICENCE})"
    )


def save(found, out):
    out.mkdir(parents=True, exist_ok=True)
    lines = []
    for photo in found:
        (out / f"{photo['id']}.jpg").write_bytes(get(photo["thumb_2048_url"]))
        day = datetime.fromtimestamp(int(photo["captured_at"]) / 1000, timezone.utc).date()
        shown = "a flat photo" if photo["across"] is None else f"a panorama: the house is {photo['across']:.0%} across from the left"
        lines.append(f"- {photo['id']}.jpg, {day}, {photo['metres']:.0f} m away, {shown}. {credit(photo)}")
    (out / "PHOTOS.md").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("place", help="latitude,longitude of the house")
    parser.add_argument("--most", type=int, default=10)
    asked = parser.parse_args()
    place = tuple(float(n) for n in asked.place.split(","))
    photos = chosen(around(place, token()), place, asked.most)
    if not photos:
        raise SystemExit("No photo on Mapillary shows this place. Try the middle of its front wall.")
    folder = ROOT / "runs/street-photos" / asked.place.replace(",", "_")
    save(photos, folder)
    print(f"{len(photos)} photos in {folder}. Read PHOTOS.md there first.")
