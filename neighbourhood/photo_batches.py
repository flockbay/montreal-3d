"""List the homes of an area that street photos can show, choose the best photos of each, and cut the work in batches.

    AREA=petite-patrie python -m neighbourhood.photo_batches <records.json> <out folder> --pieces <lot-pieces.json>

`records.json` holds the camera record of every photo near a home. Each batch gets `input.json`, as
`house_views` reads it, and `ids.txt`, the photos to download.
"""

import argparse
import json
import math
import re
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from neighbourhood.blind_inputs import DISTRICT
from neighbourhood.camera_track import drives, lent
from neighbourhood.house_rows import lot_pieces, with_walls
from neighbourhood.house_views import astray, houses, layout, oriented_records
from neighbourhood.photo_reach import Reach

NARROWEST = 4.4
CHOSEN = 12
LEAFLESS = (11, 12, 1, 2, 3, 4)
SETTLED = 3  # good photos that make those with leaves, and flat ones, unnecessary
FEW = 5  # homes with fewer photos wait for the last batches
# Slants (metres along the street for each metre away) to look from, and the share of the photos for each.
SLANTS = ((0, 0.5), (-0.7, 0.25), (0.7, 0.25))
TWIN = 1.0  # metres between two places that show the same thing
BESIDE = 3  # frames before and after a photo that measure its drive's position error
BATCH = 400


def leafless(meta):
    taken = datetime.fromtimestamp(int(meta["captured_at"]) / 1000, ZoneInfo("America/Montreal"))
    return taken.month in LEAFLESS


def spread(views, count, taken=()):
    """Up to `count` photos of a home from the middle and both sides, those of the neighbours first."""
    left, result = list(views), []
    for slant, share in SLANTS + ((0, 1),):
        for _ in range(math.ceil(count * share)):
            fresh = [
                v for v in left
                if not any(math.dist((v["x"], v["z"]), (r["x"], r["z"])) < TWIN for r in result)
            ] or left
            if not fresh or len(result) == count:
                break
            best = min(
                fresh,
                key=lambda v: (abs(v["x"] / v["z"] - slant) + v["z"] * 0.012 - 0.15 * (v["id"] in taken), v["id"]),
            )
            left.remove(best)
            result.append(best)
    return sorted(result, key=lambda v: abs(v["x"] / v["z"]) + v["z"] * 0.012)


def chosen(views, records, taken=(), count=CHOSEN):
    """The photos worth reading: panoramas without leaves, then other panoramas, then flat photos."""
    ranks = defaultdict(list)
    for v in views:
        meta = records[v["id"]]
        flat = meta["camera_type"] != "spherical"
        ranks[astray(meta), flat, not leafless(meta)].append(v)
    result = []
    for rank in sorted(ranks):
        if len(result) >= SETTLED:
            break
        result += spread(ranks[rank], count - len(result), taken)
    return result


def beside(ids, records):
    """The frames around each photo that place its drive on the street."""
    result = set()
    for part in drives(records):
        order = [f["id"] for f in part]
        for i, key in enumerate(order):
            if key in ids:
                result.update(order[max(0, i - BESIDE) : i + BESIDE + 1])
    return result - set(ids)


def place(name):
    """The street of an address, the side of the street and the number."""
    number, _, street = name.partition(" ")
    first = int(re.match(r"\d+", number)[0])
    return street, first % 2, first


def homes(buildings, pieces):
    """Every residential address as one home of joined walls, at least `NARROWEST` wide."""
    longest = {}
    for b in buildings:
        for f in b["faces"]:
            width = math.dist(f["a"], f["b"])
            if f["use"] == "residential" and not f["projected"] and width > longest.get(f["address"], {}).get("width", 0):
                longest[f["address"]] = dict(
                    name=f["address"], roof=b["id"], a=f["a"], b=f["b"], height=b["h"], width=width
                )
    faces = [dict(id=n, **f) for n, f in longest.items()]
    roofs = {b["id"]: b["faces"] for b in buildings}
    rows = with_walls(faces, [([], None)] * len(faces), roofs, pieces)
    return {k: walls for k, walls in houses(rows).items() if layout(walls)["width"] >= NARROWEST}


def batches(names, size=BATCH):
    """Whole streets together, about `size` homes at a time. Only a street longer than that is cut."""
    part = []
    streets = defaultdict(list)
    for n in sorted(names, key=place):
        streets[place(n)[0]].append(n)
    for row in streets.values():
        if part and len(part) + len(row) > size * 1.15:
            yield part
            part = []
        # A long street is cut by number, so both sides of a block stay together.
        row = sorted(row, key=lambda n: place(n)[2])
        cuts = max(1, round(len(row) / size))
        step = math.ceil(len(row) / cuts)
        *full, last = (row[i : i + step] for i in range(0, len(row), step))
        yield from full
        part += last
    if part:
        yield part


def write(folder, names, found, picked, records):
    folder.mkdir(parents=True, exist_ok=True)
    rows = []
    for i, n in enumerate(names):
        key = f"f{i:03d}"
        for wall in found[n]:
            row = {**wall, "id": wall["id"].replace(n, key, 1)}
            if "parent" in wall:
                row["parent"] = key
            else:
                row["views"] = [{k: v[k] for k in ("id", "x", "z", "h")} for v in picked[n]]
            rows.append(row)
    ids = {v["id"] for r in rows for v in r["views"]}
    around = beside(ids, records)
    (folder / "input.json").write_text(json.dumps(rows, indent=1, ensure_ascii=False))
    (folder / "ids.txt").write_text("\n".join(sorted(ids | around)))
    return len(ids), len(around)


def run(records, out, pieces, skip=()):
    records = lent(oriented_records(records))
    found = {n: w for n, w in homes(json.loads(DISTRICT.read_bytes())["buildings"], pieces).items() if n not in skip}
    reach = Reach(records)
    # A corner of a home hidden from its longest wall is no reason to skip it, so that wall decides.
    seen = {n: views for n, walls in found.items() if (views := reach.views(walls[0]))}
    print(len(found), "homes", len(seen), "with a photo", flush=True)
    picked, taken = {}, set()
    for n in sorted(seen, key=place):
        picked[n] = chosen(seen[n], records, taken)
        taken |= {v["id"] for v in picked[n]}
    many = [n for n in seen if len(seen[n]) >= FEW]
    groups = [("many", p) for p in batches(many)] + [("few", p) for p in batches([n for n in seen if len(seen[n]) < FEW])]
    for i, (kind, names) in enumerate(groups, 1):
        ids, around = write(out / f"b{i:02d}", names, found, picked, records)
        streets = Counter(place(n)[0] for n in names)
        print(f"b{i:02d}", kind, len(names), "homes", ids, "photos and", around, "beside them:", dict(streets), flush=True)
    return seen, picked


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("records", type=Path)
    parser.add_argument("out", type=Path)
    parser.add_argument("--pieces", type=Path, required=True)
    parser.add_argument("--skip", type=Path, action="append", default=[], help="lists of homes that are done")
    args = parser.parse_args()
    done = {r["name"] for path in args.skip for r in json.loads(path.read_bytes())}
    run(json.loads(args.records.read_bytes()), args.out, lot_pieces(args.pieces), done)
