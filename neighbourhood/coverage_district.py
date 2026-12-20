"""Compare local VdM coverage metadata to every mapped Villeray frontage."""

import argparse
import hashlib
import json
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import shapely as sh

from neighbourhood import coverage_plan as base

OUTPUT = base.OUTPUT / "district"
GEOMETRY = base.DISTRICT.relative_to(base.ROOT)
PILOT = Path("runs/panorama-index/index.json")


def tile_name(x, y):
    return f"14/{x}/{y}"


def tile_path(x, y):
    if (x, y) == (base.X, base.Y):
        return base.TILE
    return base.OUTPUT / "tiles" / f"{x}-{y}.pbf"


def required(boundary=None):
    """Include tiles intersecting either the pilot or a perimeter search circle."""
    if boundary is None:
        district = json.loads(base.DISTRICT.read_text())
        boundary = sh.union_all([sh.Polygon(p) for p in district["boundary"]])
    result = {}
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            area = base.tile(dx, dy)
            if area.distance(boundary) <= base.RADIUS:
                result[base.X + dx, base.Y + dy] = area
    if not sh.union_all(list(result.values())).covers(boundary.buffer(base.RADIUS)):
        raise ValueError("Pilot tile grid does not cover the full search area")
    return result


def images(path, x, y):
    layer = mapbox_vector_tile.decode(
        path.read_bytes(), default_options={"y_coord_down": True}
    )["image"]
    rows = []
    pixels = []
    for feature in layer["features"]:
        p = feature["properties"]
        if p.get("creator_id") != base.VDM or p.get("is_pano") is not True:
            continue
        if feature["geometry"]["type"] != "Point":
            raise ValueError(f"Unexpected geometry in {path.name}")
        pixels.append(feature["geometry"]["coordinates"])
        rows.append(
            {
                "id": str(p["id"]),
                "captured_ms": int(p["captured_at"]),
                "sequence": p["sequence_id"],
                "tile": tile_name(x, y),
            }
        )
    if not rows:
        raise ValueError(f"No municipal records in {path.name}")
    uv = np.asarray(pixels) / layer["extent"]
    lon, lat = base.geographic(uv + [x - base.X, y - base.Y])
    for row, a, b, point in zip(rows, lon, lat, uv):
        row.update(
            lat=round(float(b), 8),
            lon=round(float(a), 8),
            buffer=not bool(((0 <= point) & (point < 1)).all()),
        )
    return rows


def merge(photos, records):
    """Prefer a tile's interior over overlapping copies in an adjacent buffer."""
    for row in records:
        key = row["id"]
        existing = photos.get(key)
        if existing:
            if (row["sequence"], row["captured_ms"]) != (
                existing["sequence"],
                existing["captured_ms"],
            ):
                raise ValueError(f"Conflicting sequence or capture time: {key}")
            if (row["buffer"], row["tile"]) >= (existing["buffer"], existing["tile"]):
                continue
        photos[key] = row


def audit(available=None, *, root=base.ROOT):
    district = json.loads((root / GEOMETRY).read_text())
    boundary = sh.union_all([sh.Polygon(p) for p in district["boundary"]])
    rows = base.fronts(district["buildings"])
    centers = sh.points(np.array([row[2] for row in rows]))
    missing = [[] for _ in rows]
    hashes = {}
    photos = {}
    raw = 0
    measures = []
    absent = []
    for xy, area in required(boundary).items():
        path = root / tile_path(*xy).relative_to(base.ROOT)
        name = tile_name(*xy)
        if (available is not None and xy not in available) or not path.is_file():
            absent.append(name)
            for i in np.flatnonzero(sh.dwithin(centers, area, base.RADIUS)):
                missing[i].append(name)
            continue
        records = images(path, *xy)
        merge(photos, records)
        raw += len(records)
        hashes[name] = hashlib.sha256(path.read_bytes()).hexdigest()
        measures.append(area)

    ids = np.array(sorted(photos))
    if len(ids):
        lon, lat = np.array([(photos[key]["lon"], photos[key]["lat"]) for key in ids]).T
        e, n = base.MTM.transform(lon, lat)
        positions = np.column_stack((e - 295300, 5045000 - n))
    else:
        positions = np.empty((0, 2))
    inside = sh.contains_xy(boundary, *positions.T)
    for key, value in zip(ids, inside):
        photos[key]["inside"] = bool(value)
    links = base.match(rows, district["buildings"], ids, positions)
    for row, absent_tiles in zip(links, missing):
        row["missing_tiles"] = absent_tiles
        row["status"] = (
            "unknown"
            if absent_tiles
            else ("candidate" if row["candidate_ids"] else "uncovered")
        )
    measured = [r for r in links if r["status"] != "unknown"]
    nearby = {key for row in links for key in row["near_ids"]}
    candidates = {key for row in measured for key in row["candidate_ids"]}
    index = json.loads((root / PILOT).read_text())
    pilot = index["panoramas"]
    avg = sum(v["bytes"] for v in pilot.values()) / len(pilot) / 1e9
    report = {
        "scope": {
            "tiles": hashes,
            "missing_tiles": absent,
            "district_km2": round(boundary.area / 1e6, 3),
            "measured_km2": round(
                boundary.intersection(sh.union_all(measures)).area / 1e6, 3
            ),
            "district_fronts": len(rows),
            "evaluated": len(measured),
            "unknown": len(rows) - len(measured),
            "district_flags": int(inside.sum()),
            "tile_flags": len(photos),
            "duplicate_ids": raw - len(photos),
            "flag_years": Counter(
                datetime.fromtimestamp(v["captured_ms"] / 1000, UTC).year
                for v in photos.values()
                if v["inside"]
            ),
        },
        "fronts": {
            "within_30m": sum(bool(r["near_ids"]) for r in measured),
            "candidate": sum(bool(r["candidate_ids"]) for r in measured),
            "uncovered": sum(not r["candidate_ids"] for r in measured),
            "frontal": sum(bool(r["frontal_ids"]) for r in measured),
            "two_stations": sum(r["two_stations"] for r in measured),
        },
        "storage": {
            "pilot_images": len(pilot),
            "GB_per_1000": round(avg * 1000, 2),
            "candidate_images": len(candidates),
            "candidate_GB": round(len(candidates) * avg, 2),
            "candidate_outside_district": sum(
                not photos[k]["inside"] for k in candidates
            ),
            "district_GB": round(inside.sum() * avg, 2),
        },
    }
    catalogue = {
        k: {a: v for a, v in p.items() if a not in ("buffer", "id")}
        for k, p in photos.items()
        if p["inside"] or k in nearby
    }
    return report, links, catalogue


def save(output, result, links, photos):
    output.mkdir(exist_ok=True, parents=True)
    sources = [GEOMETRY, PILOT]
    for key in result["scope"]["tiles"]:
        _, x, y = map(int, key.split("/"))
        sources.append(tile_path(x, y).relative_to(base.ROOT))
    (output / "sources.txt").write_text(
        "".join(f"{path}\n" for path in sorted(sources))
    )
    for name, data in (
        ("panoramas", photos),
        ("candidates", links),
        ("summary", result),
    ):
        dest = output / (name + ".json")
        temp = dest.with_suffix(".tmp")
        temp.write_text(
            json.dumps(
                data, ensure_ascii=False, indent=2 if name == "summary" else None
            )
            + "\n"
        )
        temp.replace(dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=base.ROOT)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    result, links, photos = audit(root=args.root)
    save(args.out or args.root / OUTPUT.relative_to(base.ROOT), result, links, photos)
    print(json.dumps(result, indent=2))
