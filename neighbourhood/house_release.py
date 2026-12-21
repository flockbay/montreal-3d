"""Add streets read by the house reader to the district viewer, after the existing tour."""

import argparse
import gzip
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import shapely as sh

from neighbourhood.avenue_release import driveways, rings, upper_floor
from neighbourhood.avenue_seams import end_returns, footprint
from neighbourhood.blind_review import compile_mesh
from neighbourhood.house_review import elevations
from neighbourhood.house_roofs import cover
from neighbourhood.house_trim import merged

PUBLIC = Path(__file__).resolve().parents[1] / "street/public"
# Homes reach the back of their lot, so each one keeps its own height to the lane.
LOT = 26
WING = 90
CREDIT = "House reader · reconstructed façades"


def sink(d, plan):
    """Carry garage doors down to their floor and give the viewer the driveway to cut."""
    l, _, r, _ = plan["wall"]
    scale = math.dist(d["a"], d["b"]) / (r - l)
    drives = []
    for a, b, floor in plan.get("garageFloors", []):
        u, width, drop = (a + b - l - r) * scale / 2, (b - a) * scale, floor / 100
        drives.append([u, width, -drop])
        d["boxes"].append([u, -drop / 2, -0.12, width, drop, 0.12, plan["garage"]])
        for y in (0.012, drop * 0.5):
            d["boxes"].append([u, -y, -0.05, width, 0.03, 0.04, "#352f29"])
    if drives:
        d["drives"] = drives
        # Facing and steps in front of a lowered door would hang over the driveway.
        clear = []
        for box in d["boxes"]:
            x, y, z, w, h, depth, *_ = box
            across = [v for v in drives if abs(v[0] - x) < v[1] / 2 - 0.05]
            clear.append(not (across and z + depth / 2 > 0.03 and y + h / 2 < 0.4 and w <= across[0][1] + 0.1))
        kept = [i for i, keep in enumerate(clear) if keep]
        place = {old: new for new, old in enumerate(kept)}
        d["boxes"] = [d["boxes"][i] for i in kept]
        paths = [place[i] for i in [d.pop("path", -1), *d.pop("paths", [])] if i in place]
        if paths:
            d["path"] = paths[0]
        if paths[1:]:
            d["paths"] = paths[1:]


def sections(rows, roof):
    """Give every front its own height where several share one mapped roof."""
    plain = [{k: v for k, v in d.items() if k != "survey"} for d in rows]
    outline = remaining = footprint([], roof)
    owned = {}
    for i, wall in enumerate(plain):
        found = upper_floor(end_returns(wall, roof, plain), roof, outline, LOT)
        if not found:
            continue
        section = sh.Polygon(found[0], found[1:]).intersection(remaining)
        parts = [p for p in sh.get_parts(section) if p.geom_type == "Polygon" and p.area > 1]
        if not parts:
            continue
        owned[i] = max(parts, key=lambda p: p.area)
        remaining = remaining.difference(owned[i])
    if not owned:
        return
    left = []
    for piece in sh.get_parts(remaining):
        if piece.geom_type != "Polygon" or piece.area < 1e-6:
            continue
        # Rear wings and slivers belong to the home they lean on. Larger parts face another street.
        i = max(owned, key=lambda k: piece.buffer(0.02).intersection(owned[k].boundary).length)
        joined = sh.union_all([piece.buffer(0.005, join_style="mitre"), owned[i]])
        if piece.area < WING and joined.geom_type == "Polygon":
            owned[i] = joined
        else:
            left.append(rings(piece))
    for i, portion in owned.items():
        rows[i]["upper"] = rings(portion)
        cover(rows[i], portion)
    rows[min(owned)]["remaining"] = left


def drawings(root, readings):
    """Compile one street in walking order, keyed to the mapped walls of the district."""
    rows = {r["id"]: r for r in json.loads((root / "input.json").read_bytes())}
    plans, _, shapes = elevations(root, readings)
    result = []
    for key, plan in plans.items():
        row, shape = rows[key], shapes[key]
        d = compile_mesh(shape, plan) | {"name": row["name"]}
        if shape["a"] != row["a"] or shape["b"] != row["b"]:
            d["survey"] = [row["a"], row["b"]]
        level = [
            v
            for v, garage in zip(
                driveways(plan, shape["width"]),
                [o for o in plan["openings"] if o[0] == "garage"],
                strict=True,
            )
            if not any(garage[1] == s[0] for s in plan["garageFloors"])
        ]
        if level:
            d["paving"] = level
        sink(d, plan)
        result.append(d)
    return sorted(result, key=lambda d: walk(d["name"]))


def walk(name):
    """Up the odd side of the street, then back down the even side."""
    number = int(re.match(r"\d+", name)[0])
    return (0, number) if number % 2 else (1, -number)


def sources(root, keys):
    found = set()
    for key in keys:
        views = json.loads((root / key / "house.json").read_bytes())["views"]
        found.update(v["id"] for v in views.values())
    return found


def attribution(text, streets, ids):
    if not ids or not all(i.isdigit() for i in ids):
        raise ValueError("Expected municipal panorama identifiers")
    return (
        text.split(CREDIT)[0].rstrip() + "\n\n" + CREDIT + "\n" + ", ".join(streets) + ". "
        "Ville de Montréal (VdM) on Mapillary, CC BY-SA 4.0. We used panoramas "
        "to estimate walls, openings, balconies and stairs. These façade adaptations "
        "are available under the same licence.\n"
        "https://creativecommons.org/licenses/by-sa/4.0/\n"
        + "".join(f"https://www.mapillary.com/app/?pKey={i}&focus=photo\n" for i in sorted(ids))
    )


def release(streets):
    district = json.loads(gzip.decompress((PUBLIC / "district/district.bin").read_bytes()))
    roofs = {r["id"]: r for r in district["buildings"]}
    target, credits = PUBLIC / "district/facades.bin", PUBLIC / "district-sources.txt"
    added, ids, names = [], set(), []
    for root, run in streets:
        readings = merged(run)
        added += drawings(root, readings)
        ids |= sources(root, readings)
    groups = defaultdict(list)
    for d in added:
        groups[d["roof"]].append(d)
        road = d["name"].partition(" ")[2]
        if road not in names:
            names.append(road)
    for roof, rows in groups.items():
        if not roofs[roof].get("pitch"):
            sections(rows, roofs[roof])
    for d in added:
        # A roof the city already measured as pitched keeps its own slopes.
        d.pop("pitched", None)
    # A hand-checked drawing keeps its place, and earlier releases of these streets are replaced.
    replaced = {d["name"] for d in added}
    current = [
        d for d in json.loads(gzip.decompress(target.read_bytes())) if d["name"] not in replaced
    ]
    if {d["roof"] for d in current} & groups.keys():
        raise ValueError("Street already has drawings from another source")
    combined = json.dumps(current + added, allow_nan=False, separators=(",", ":")).encode()
    target.write_bytes(gzip.compress(combined, mtime=0))
    credits.write_text(attribution(credits.read_text(), names, ids))
    print(len(current), "kept,", len(added), "walls added at", len(replaced), "addresses")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("street", nargs="+", type=Path, help="prepared street folder; its run is beside it as <name>-run")
    args = parser.parse_args()
    release([(p, p.with_name(p.name + "-run")) for p in args.street])
