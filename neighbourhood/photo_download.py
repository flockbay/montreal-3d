"""Fetch street photos and their camera records from Mapillary, by any contributor.

Photos are CC BY-SA, so credit each `creator`. They stay out of the public folder.
The key of a free Mapillary developer account is read from MAPILLARY_KEY, or from a line MAPILLARY_KEY=... in `.env`
at the root of the repository, which git ignores.
"""

import argparse
import json
import os
import shutil
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from neighbourhood.area import ROOT

API = "https://graph.mapillary.com"
VARIABLE = "MAPILLARY_KEY"
ENV = ROOT / ".env"
FIELDS = (
    "id captured_at sequence camera_type creator compass_angle computed_compass_angle computed_rotation "
    "geometry computed_geometry camera_parameters width height make model"
).split()
BATCH = 50
FREE = 10  # gigabytes left untouched on the disk


def written(env=ENV):
    """The key as somebody wrote it down on this machine, or nothing."""
    if os.environ.get(VARIABLE):
        return os.environ[VARIABLE]
    lines = env.read_text().splitlines() if env.exists() else []
    return next((v.strip().strip("'\"") for k, _, v in (line.partition("=") for line in lines) if k.strip() == VARIABLE), "")


def token(env=ENV):
    found = written(env)
    if not found:
        raise SystemExit(f"No Mapillary key. Write {VARIABLE}=<your key> in {env}, as CONTRIBUTING.md says.")
    return found


def get(url, key=None):
    """The body of a page, waiting and asking again where the service is busy."""
    request = urllib.request.Request(url, headers={"Authorization": f"OAuth {key}"} if key else {})
    for wait in (2, 8, 30, None):
        try:
            with urllib.request.urlopen(request, timeout=90) as answer:
                return answer.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError) as err:
            refused = isinstance(err, urllib.error.HTTPError) and err.code not in (429, 500, 502, 503)
            if refused or wait is None:
                raise
            time.sleep(wait)


def record(found):
    """One camera record as the rest of the project reads it: every value as text, plus its position."""
    place = found.get("computed_geometry") or found["geometry"]
    lon, lat = place["coordinates"]
    kept = {k: found[k] for k in FIELDS if k in found}
    kept = {k: v if isinstance(v, str) else json.dumps(v) for k, v in kept.items()}
    return {**kept, "lat": lat, "lon": lon}


def records(ids, key):
    """Camera records of many photos, without the photos."""
    ids = [str(i) for i in ids]
    fields = ",".join(FIELDS)

    def batch(part):
        page = get(f"{API}/images?image_ids={','.join(part)}&fields={fields}", key)
        return {str(f["id"]): record(f) for f in json.loads(page)["data"]}

    parts = [ids[i : i + BATCH] for i in range(0, len(ids), BATCH)]
    with ThreadPoolExecutor(4) as pool:
        return {k: v for found in pool.map(batch, parts) for k, v in found.items()}


def fetch(meta, out, key, free=FREE):
    """Save one photo at full size beside its record. The record comes last, so half a photo never counts."""
    photo, note = out / f"{meta['id']}.jpg", out / f"{meta['id']}.json"
    if note.exists() and photo.exists():
        return False
    if shutil.disk_usage(out).free < free * 1e9:
        raise OSError("The disk is nearly full")
    found = json.loads(get(f"{API}/{meta['id']}?fields=thumb_original_url", key))
    photo.write_bytes(get(found["thumb_original_url"]))
    note.write_text(json.dumps(meta, separators=(",", ":")))
    return True


def download(metas, out, key, workers=6, free=FREE):
    out.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(workers) as pool:
        return sum(pool.map(lambda m: fetch(m, out, key, free), metas))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ids", type=Path, help="one photo id a line")
    parser.add_argument("out", type=Path)
    parser.add_argument("--free", type=float, default=FREE, help="gigabytes to leave untouched on the disk")
    args = parser.parse_args()
    secret = token()
    wanted = records(args.ids.read_text().split(), secret)
    print(download(wanted.values(), args.out, secret, free=args.free), "new of", len(wanted))
