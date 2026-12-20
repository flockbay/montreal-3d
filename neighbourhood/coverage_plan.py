"""Measure the intersection of Villeray fronts and the saved VdM coverage tile."""

import hashlib
import json
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

import mapbox_vector_tile
import numpy as np
import shapely as sh
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[1]
TILE = ROOT / "runs/pano-full/coverage.pbf"
DISTRICT = ROOT / "runs/district/public/district.json"
OUTPUT = ROOT / "runs/coverage-plan"
SCALE = 2**14
X, Y = 4841, 5858
VDM = 401411729320080
RADIUS = 30
MTM = Transformer.from_crs(4326, 2950, always_xy=True)


def geographic(uv):
    u, v = uv.T
    lon = (X + u) * 360 / SCALE - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (Y + v) / SCALE))))
    return lon, lat


def project(uv):
    """Convert XYZ tile fractions to the district's east/south metre frame."""
    e, n = MTM.transform(*geographic(uv))
    return np.column_stack((e - 295300, 5045000 - n))


def tile(dx=0, dy=0):
    square = sh.segmentize(sh.box(0, 0, 1, 1), 1 / 32)
    return sh.Polygon(project(sh.get_coordinates(square) + [dx, dy]))


def missing_tiles(rows):
    x, y = np.asarray([r[2] for r in rows]).T
    result = {}
    for dx in [-1, 0, 1]:
        for dy in [-1, 0, 1]:
            if (dx, dy) == (0, 0):
                continue
            n = int(sh.contains_xy(tile(dx, dy), x, y).sum())
            if n:
                result[f"14/{X + dx}/{Y + dy}"] = n
    return result


def inventory():
    layer = mapbox_vector_tile.decode(
        TILE.read_bytes(), default_options={"y_coord_down": True}
    )["image"]
    points = {}
    for feature in layer["features"]:
        p = feature["properties"]
        if p["creator_id"] != VDM or not p["is_pano"]:
            continue
        key = str(p["id"])
        xy = feature["geometry"]["coordinates"]
        if key in points or not all(0 <= v < layer["extent"] for v in xy):
            raise ValueError("Expected one in-tile point per panorama")
        points[key] = (
            xy,
            datetime.fromtimestamp(p["captured_at"] / 1000, UTC).year,
        )
    xy, years = zip(*points.values())
    return (
        np.array(list(points)),
        project(np.asarray(xy) / layer["extent"]),
        np.asarray(years),
    )


def fronts(buildings):
    # A civic range may have several frontage fragments. Use its longest one.
    rows = {}
    for i, b in enumerate(buildings):
        for f in b["faces"]:
            key = b["id"], f["address"]
            a, bend = np.array(f["a"]), np.array(f["b"])
            width = np.linalg.norm(bend - a)
            if key not in rows or rows[key][0] < width:
                rows[key] = (
                    width,
                    (a + bend) / 2,
                    (bend - a) / width,
                    i,
                    f["projected"],
                )
    return [(roof, address, *row[1:]) for (roof, address), row in rows.items()]


def match(rows, buildings, ids, xy):
    roofs = sh.STRtree([sh.Polygon(b["rings"][0], b["rings"][1:]) for b in buildings])
    centers = np.array([row[2] for row in rows])
    axes = np.array([row[3] for row in rows])
    owners = np.array([row[4] for row in rows])
    i, j = sh.STRtree(sh.points(xy)).query(
        sh.points(centers), predicate="dwithin", distance=RADIUS
    )
    result = [
        {
            "roof": roof,
            "address": address,
            "projected": projected,
            "near_ids": [],
            "candidate_ids": [],
            "frontal_ids": [],
        }
        for roof, address, _, _, _, projected in rows
    ]
    for k, key in zip(i, ids[j]):
        result[k]["near_ids"].append(key)
    delta = xy[j] - centers[i]
    # In viewer coordinates the outward normal is (dz, -dx).
    normal = axes[i, 1] * delta[:, 0] - axes[i, 0] * delta[:, 1]
    keep = normal >= 3
    frontal = normal >= 0.5 * np.linalg.norm(delta, axis=1)
    i, j = i[keep], j[keep]
    rays = sh.linestrings(np.stack([centers[i], xy[j]], axis=1))
    ray, roof = roofs.query(rays, predicate="intersects")
    clear = np.ones(len(i), dtype=bool)
    clear[ray[roof != owners[i[ray]]]] = False
    i, j = i[clear], j[clear]
    along = np.sum((xy[j] - centers[i]) * axes[i], axis=1)
    spread = [[] for _ in rows]
    for k, key, d, head_on in zip(i, ids[j], along, frontal[keep][clear]):
        result[k]["candidate_ids"].append(key)
        if head_on:
            result[k]["frontal_ids"].append(key)
        spread[k].append(d)
    for row, values in zip(result, spread):
        row["two_stations"] = bool(values and max(values) - min(values) >= 4)
        row["near_ids"].sort()
        row["candidate_ids"].sort()
        row["frontal_ids"].sort()
    return result


def coordinates(pilot, ids, xy):
    """Check tile georeferencing against the same provider's computed positions."""
    points = dict(zip(ids, xy))
    errors = []
    for key, row in pilot.items():
        metadata = json.loads((ROOT / row["metadata"]).read_text())
        if metadata["id"] != key or int(json.loads(metadata["creator"])["id"]) != VDM:
            raise ValueError(f"Unexpected pilot image {key}")
        e, n = MTM.transform(*json.loads(metadata["computed_geometry"])["coordinates"])
        errors.append(np.linalg.norm(points[key] - [e - 295300, 5045000 - n]))
    return {
        "positions_checked": len(errors),
        "median_coordinate_difference_m": round(np.median(errors), 3),
        "max_coordinate_difference_m": round(max(errors), 3),
    }


def pilot_overlap(links, index):
    by_address = {r["address"]: r for r in links}
    sample = [
        (set(lot["screened"]), by_address[address])
        for lot in index["facades"].values()
        if (address := lot["address"] + " rue Drolet") in by_address
    ]
    result = {
        "comparable": len(sample),
        "screened_links": sum(len(ids) for ids, _ in sample),
    }
    for field in ["near", "candidate", "frontal"]:
        result[field] = sum(
            len(ids.intersection(row[field + "_ids"])) for ids, row in sample
        )
    return result


def plan():
    district = json.loads(DISTRICT.read_text())
    boundary = sh.union_all([sh.Polygon(p) for p in district["boundary"]])
    ids, xy, years = inventory()
    inside = sh.contains_xy(boundary, xy[:, 0], xy[:, 1])
    all_rows = fronts(district["buildings"])
    observed = boundary.intersection(tile())
    core = boundary.intersection(tile().buffer(-RADIUS))
    rows = [r for r in all_rows if sh.contains_xy(core, *r[2])]
    links = match(rows, district["buildings"], ids, xy)
    candidates = {key for row in links for key in row["candidate_ids"]}
    n = len(candidates)
    index = json.loads((ROOT / "runs/panorama-index/index.json").read_text())
    pilot = index["panoramas"]
    if set(pilot) - set(ids):
        raise ValueError(
            "Pilot IDs missing from the municipal spherical coverage layer"
        )
    sizes = [(ROOT / r["image"]).stat().st_size for r in pilot.values()]
    avg = np.mean(sizes) / 1e9
    report = {
        "scope": {
            "tile_sha256": hashlib.sha256(TILE.read_bytes()).hexdigest(),
            "tile_flags": len(ids),
            "missing_tiles": missing_tiles(all_rows),
            "tile_edge": sum(bool(sh.contains_xy(observed, *r[2])) for r in all_rows)
            - len(rows),
            "district_flags_in_tile": int(inside.sum()),
            "flag_years": Counter(years[inside].tolist()),
            "district_km2": round(boundary.area / 1e6, 3),
            "measured_km2": round(observed.area / 1e6, 3),
            "core_km2": round(core.area / 1e6, 3),
            "district_fronts": len(all_rows),
            "evaluated": len(rows),
            "unknown": len(all_rows) - len(rows),
            "projected": sum(r["projected"] for r in links),
        },
        "fronts": {
            "within_30m": sum(bool(r["near_ids"]) for r in links),
            "candidate": sum(bool(r["candidate_ids"]) for r in links),
            "frontal": sum(bool(r["frontal_ids"]) for r in links),
            "two_stations": sum(r["two_stations"] for r in links),
        },
        "drolet": pilot_overlap(links, index) | coordinates(pilot, ids, xy),
        "storage": {
            "candidate_images": n,
            "candidate_outside_district": len(candidates.intersection(ids[~inside])),
            "all_district_by_area_scenario_GB": round(
                inside.sum() * avg * boundary.area / observed.area, 2
            ),
            "pilot_bytes": sum(sizes),
            "pilot_images": len(sizes),
            "candidate_GB": round(n * avg, 2),
            "all_measured_flags_GB": round(inside.sum() * avg, 2),
            "frontal_images": len({key for row in links for key in row["frontal_ids"]}),
            "GB_per_1000": round(avg * 1000, 2),
            "district_scenario_GB": round(n * avg * len(all_rows) / len(rows), 2),
        },
    }
    return report, links


if __name__ == "__main__":
    report, links = plan()
    OUTPUT.mkdir(exist_ok=True, parents=True)
    (OUTPUT / "summary.json").write_text(json.dumps(report, indent=2) + "\n")
    (OUTPUT / "candidates.json").write_text(
        json.dumps(links, ensure_ascii=False) + "\n"
    )
    print(json.dumps(report, indent=2))
