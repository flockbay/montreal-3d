"""Cut every shop front out of the newest street photos that show it, with a ruler in metres around it.

`index` lists the panoramas around the shops, `choose` picks up to two for each front, from two
different drives, and `cut` straightens them. The photos themselves stay out of the public folder.
"""

import argparse
import datetime
import json
import math
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np
from pyproj import Transformer

from neighbourhood import block_projection as projection
from neighbourhood import house_views, photo_download
from neighbourhood.blind_inputs import DISTRICT, candidates
from neighbourhood.photo_reach import Buildings

BESIDE = 2.5
BELOW = 0.5
ABOVE = 5.5
SHARP = 130
WIDEST = 1900
RULER = 34
CELL = 60
FIELDS = "id,captured_at,camera_type,creator,computed_geometry,width"
LEAVES = (6, 7, 8, 9)
OPEN = 0.8  # share of the front that no other building hides
TO_MAP = Transformer.from_crs(4326, 2950, always_xy=True)
TO_WORLD = Transformer.from_crs(2950, 4326, always_xy=True)


def middle(unit):
    return [(p + q) / 2 for p, q in zip(unit["a"], unit["b"])]


def index(units, key):
    """Records of every panorama within reach of a shop, without the photos."""
    cells = {
        (int((middle(u)[0] + dx) // CELL), int((middle(u)[1] + dz) // CELL))
        for u in units for dx in (-22, 22) for dz in (-22, 22)
    }

    def cell(at):
        x, y = (v * CELL for v in at)
        ends = [TO_WORLD.transform(295300 + p, 5045000 - q) for p in (x, x + CELL) for q in (y, y + CELL)]
        box = [f(p[i] for p in ends) for f in (min, max) for i in (0, 1)]
        area = ",".join(f"{v:.7f}" for v in box)
        page = photo_download.get(f"{photo_download.API}/images?bbox={area}&fields={FIELDS}&limit=2000", key)
        return json.loads(page)["data"]

    with ThreadPoolExecutor(6) as pool:
        found = {str(r["id"]): r for rows in pool.map(cell, sorted(cells)) for r in rows}
    return {k: r for k, r in found.items() if r["camera_type"] == "spherical" and r.get("computed_geometry")}


def taken(record):
    return datetime.datetime.fromtimestamp(int(record["captured_at"]) / 1000, datetime.UTC)


def drive(record):
    return record["creator"]["username"], taken(record).year


def cost(view, record, shared, now):
    """Low for a new, square, near and leafless photo, and for one that another front needs too."""
    day = taken(record)
    return (
        0.35 * (now - day).days / 365
        + 1.1 * abs(view["x"] / view["z"])
        + 0.02 * abs(view["z"] - 9)
        + 0.35 * (day.month in LEAVES)
        - 0.4 * shared
        - 0.2 * (record["width"] > 7000)
    )


def choose(units, records, buildings):
    """For each front, the photo to read and a second one from another drive."""
    poses, cells = {}, defaultdict(dict)
    for k, r in records.items():
        east, north = TO_MAP.transform(*r["computed_geometry"]["coordinates"])
        poses[k] = (east - 295300, 5045000 - north, 2.4)
        cells[int(poses[k][0] // 32), int(poses[k][1] // 32)][k] = poses[k]
    now = max(map(taken, records.values()))
    known, picks, have = {}, defaultdict(list), set()
    for u in units:
        face = {**u, "width": math.dist(u["a"], u["b"]), "height": 4}
        x, y = (int(v // 32) for v in middle(u))
        near = {k: p for i in (-1, 0, 1) for j in (-1, 0, 1) for k, p in cells[x + i, y + j].items()}
        known[u["slug"]] = [c for c in candidates(face, near, 1.0) if buildings.clear(face, near[c["id"]]) >= OPEN]
    for _ in range(2):
        for u in units:
            row = picks[u["slug"]]
            pool = [c for c in known[u["slug"]] if not row or drive(records[c["id"]]) != drive(records[row[0]])]
            if pool:
                best = min(pool, key=lambda c: cost(c, records[c["id"]], c["id"] in have, now))["id"]
                row.append(best)
                have.add(best)
    return dict(picks)


def straight(unit, meta, image):
    """The front on the plane of its wall, and its scale in pixels a metre."""
    a, b = np.array(unit["a"]), np.array(unit["b"])
    width = math.dist(a, b)
    s = min(SHARP, WIDEST / (width + 2 * BESIDE))
    w, h = round((width + 2 * BESIDE) * s), round((ABOVE + BELOW) * s)
    x = (np.arange(w) + 0.5) / s - BESIDE
    z = ABOVE - (np.arange(h) + 0.5)[:, None] / s
    pose, heading = projection.camera(meta)
    u, v = projection.project(b + (a - b) * x[:, None] / width, z, pose, heading)
    return projection.look(image, u, v, meta), s


def ruled(image, width, s, label):
    """The photo with metres along its top and left edge. The mapped ends of the front show in yellow."""
    h, w = image.shape[:2]
    page = np.full((h + RULER, w + RULER, 3), 245, "uint8")
    page[RULER:, RULER:] = image
    ink, end = (40, 40, 40), (0, 170, 235)

    def write(text, x, y, color=ink):
        cv.putText(page, text, (x, y), cv.FONT_HERSHEY_SIMPLEX, 0.5, color, 1, cv.LINE_AA)

    for m in np.arange(-BESIDE, width + BESIDE + 0.01, 0.5):
        x = round((m + BESIDE) * s) + RULER
        cv.line(page, (x, RULER - (10 if m % 1 == 0 else 5)), (x, RULER), ink, 1)
        if m % 1 == 0 and x < w:
            write(f"{m:.0f}", x + 3, RULER - 12)
    for m in np.arange(0, ABOVE, 0.5):
        y = round((ABOVE - m) * s) + RULER
        cv.line(page, (RULER - (10 if m % 1 == 0 else 5), y), (RULER, y), ink, 1)
        if m % 1 == 0:
            write(f"{m:.0f}", 4, y - 3)
    for m in (0, width):
        x = round((m + BESIDE) * s) + RULER
        cv.line(page, (x, RULER), (x, RULER + 16), end, 4)
        cv.line(page, (x, h + RULER - 16), (x, h + RULER), end, 4)
    write(label, w - 190, h + RULER - 10, (0, 220, 255))
    return page


def cut(unit, shots, out):
    cv.setNumThreads(1)
    width = math.dist(unit["a"], unit["b"])
    dates = []
    for letter, path in zip("ab", shots):
        meta = json.loads(path.with_suffix(".json").read_bytes())
        flat, s = straight(unit, meta, cv.imread(str(path)))
        date = taken(meta).strftime("%Y-%m-%d")
        page = ruled(house_views.brighten(flat), width, s, f"photo {letter.upper()} {date[:7]}")
        cv.imwrite(str(out / f"{unit['slug']}-{letter}.jpg"), page, [cv.IMWRITE_JPEG_QUALITY, 86])
        dates.append({"id": path.stem, "date": date, "by": json.loads(meta["creator"])["username"]})
    return dates


def found(photo, folders):
    return next(p for f in folders if (p := f / f"{photo}.jpg").exists() and p.with_suffix(".json").exists())


def run(units, out, folders, workers=4):
    """Fetch what is missing and write the crops of every front with their dates."""
    key = photo_download.token()
    listed, chosen = out / "index.json", out / "picks.json"
    if not listed.exists():
        listed.write_text(json.dumps(index(units, key)))
    if not chosen.exists():
        buildings = Buildings(json.loads(DISTRICT.read_bytes())["buildings"])
        chosen.write_text(json.dumps(choose(units, json.loads(listed.read_bytes()), buildings)))
    picks = json.loads(chosen.read_bytes())
    needed = {i for u in units for i in picks.get(u["slug"], [])}
    folders = [out / "pano", *folders]
    missing = [i for i in needed if not any((f / f"{i}.json").exists() for f in folders)]
    photo_download.download(photo_download.records(missing, key).values(), out / "pano", key)
    crops = out / "crops"
    crops.mkdir(exist_ok=True)
    with ProcessPoolExecutor(workers) as pool:
        jobs = {
            u["slug"]: pool.submit(cut, u, [found(i, folders) for i in picks[u["slug"]]], crops)
            for u in units if picks.get(u["slug"])
        }
        shots = {k: j.result() for k, j in jobs.items()}
    (out / "shots.json").write_text(json.dumps(shots, indent=0))
    return shots


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("units", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--images", type=Path, action="append", default=[])
    args = parser.parse_args()
    rows = json.loads(args.units.read_bytes())
    print(len(run(rows, args.out, args.images)), "of", len(rows), "fronts photographed")
