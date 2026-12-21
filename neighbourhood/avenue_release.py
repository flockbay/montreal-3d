"""Combine municipal drawings with the district, retaining the tour order."""

import argparse
from collections import defaultdict
import gzip
import json
import math
import re
from pathlib import Path

import shapely as sh

from neighbourhood.avenue_audit import study
from neighbourhood.avenue_masonry import join
from neighbourhood.avenue_access import clear_entrances, gardens, yard_specs
from neighbourhood.avenue_signoff import FOLDER, require_review
from neighbourhood.avenue_seams import (
    end_returns,
    fit_returns,
    footprint,
    recess,
    review,
)

PUBLIC = Path(__file__).resolve().parents[1] / "street/public"
WORK = PUBLIC.parents[1] / "runs/chateau"
AVENUE = "avenue De Chateaubriand"
CREDIT = AVENUE + " · reconstructed façades"


def upper_floor(face, roof, outline=None, depth=10):
    """Approximate the front portion of a shared roof from the wall span."""
    a, b = face["a"], face["b"]
    dx, dz = b[0] - a[0], b[1] - a[1]
    # Rounded survey vertices can leave a millimetre-wide gap along the entire eave.
    length = math.hypot(dx, dz)
    tolerance = 0.02 / length
    scale = depth / length
    strip = sh.Polygon(
        [
            [a[0] + dz * tolerance, a[1] - dx * tolerance],
            [b[0] + dz * tolerance, b[1] - dx * tolerance],
            [b[0] - dz * scale, b[1] + dx * scale],
            [a[0] - dz * scale, a[1] + dx * scale],
        ]
    )
    surface = outline if outline is not None else footprint([], roof)
    wall = sh.LineString([a, b])
    parts = [
        p
        for p in sh.get_parts(strip.intersection(surface))
        if p.area > 1 and p.distance(wall) < 0.02
    ]
    if not parts:
        return []
    floor = max(parts, key=lambda p: p.area)
    return rings(floor)


def rings(poly):
    return [list(r.coords)[:-1] for r in [poly.exterior, *poly.interiors]]


def partition(rows, roof):
    """Divide a shared shell into front sections and the remaining municipal roof."""
    remaining = outline = footprint(rows, roof)
    for d in rows:
        ends = end_returns(d, roof, rows)
        upper = upper_floor(ends, roof, outline)
        if "wall" in d:
            half = math.dist(d["a"], d["b"]) / 2
            for key, sign in [("a", 1), ("b", -1)]:
                extension = math.dist(d[key], ends[key])
                if extension:
                    start, stop = sorted([sign * half, sign * (half + extension)])
                    d["wall"].append([start, stop, 0, d["height"]])
        if not upper:
            raise ValueError(f"Wall misses building {d['a']}")
        section = sh.Polygon(upper[0], upper[1:])
        parts = sh.get_parts(section.intersection(remaining))
        portion = max(parts, key=lambda part: part.area)
        if portion.area < 1:
            raise ValueError("No space on roof for frontage")
        d["upper"] = rings(portion)
        remaining = remaining.difference(portion)
    rows[0]["remaining"] = [rings(p) for p in sh.get_parts(remaining) if p.area > 1e-6]


def merge(previous, additions):
    """Replace the avenue's drawings where they stand, so other streets keep their tour stops."""
    others = [d for d in previous if not d["name"].endswith(AVENUE)]
    start = next((i for i, d in enumerate(previous) if d["name"].endswith(AVENUE)), len(others))
    return others[:start] + additions + others[start:]


def attribution(text, ids):
    if not ids or not all(re.fullmatch("[0-9]+", i) for i in ids):
        raise ValueError("Expected municipal panorama identifiers")
    return (
        text.split(CREDIT)[0].rstrip() + "\n\n" + CREDIT + "\n"
        "Ville de Montréal (VdM) on Mapillary, CC BY-SA 4.0. We used panoramas "
        "to estimate walls, openings and entrances. These façade adaptations "
        "are available under the same licence.\n"
        "https://creativecommons.org/licenses/by-sa/4.0/\n"
        + "".join(
            f"https://www.mapillary.com/app/?pKey={i}&focus=photo\n"
            for i in sorted(set(ids))
        )
    )


def driveways(plan, width):
    # The yard axis points from a to b, opposite the drawing's horizontal axis.
    l, _, r, _ = plan["wall"]
    scale = width / (r - l)
    return [
        [(l + r - x1 - x2) * 0.5 * scale, (x2 - x1) * scale]
        for kind, x1, _, x2, _ in plan["openings"]
        if kind == "garage"
    ]


def paving(record, has_path):
    plan, width = record["plan"], record["width"]
    aprons = driveways(plan, width)
    if not has_path and len(record["spans"]) == 1:
        l, _, r, _ = plan["wall"]
        for door in record.get("thresholds", []):
            u = ((l + r) / 2 - door["x"]) * width / (r - l)
            aprons.append([u, 1.05])
    return aprons


def release(preview=False):
    district = PUBLIC / "district"
    data = json.loads(gzip.decompress((district / "district.bin").read_bytes()))
    roofs = {r["id"]: r for r in data["buildings"]}
    target = district / "facades.bin"
    credits = PUBLIC / "district-sources.txt"
    report = json.loads((WORK / "provenance.json").read_text())
    scan = json.loads((WORK / "landmarks/results.json").read_text())
    adjustments = scan["adjustments"]
    sources = set(report["sources"])
    for item in adjustments.values():
        sources.update(item["sources"])
    drawings = json.loads((WORK / "avenue.json").read_text())
    if scan["spans"] != [[d["name"], d["a"], d["b"]] for d in drawings]:
        raise ValueError("Landmark scan does not match the mapped walls")
    expected = {
        (r["id"], f["address"], tuple(f["a"]), tuple(f["b"]))
        for r in roofs.values()
        for f in r["faces"]
        if f["address"].endswith(AVENUE) and f["address"][:2] in {"73", "74"}
    }
    spans = {(d["roof"], d["name"], tuple(d["a"]), tuple(d["b"])) for d in drawings}
    if not expected or spans != expected or len(drawings) != len(expected):
        raise ValueError(f"Unmatched or duplicate frontages: {spans ^ expected}")
    issues = review(
        drawings, report["records"], WORK.parent / "district/walls/tile.csv"
    )
    (WORK / "review-queue.json").write_text(json.dumps(issues, indent=2))
    signs = json.loads(Path(__file__).with_name("avenue_signs.json").read_text())
    groups = defaultdict(list)
    for d in drawings:
        groups[d["roof"]].append(d)
        record = report["records"][d["name"][:4]]
        if sign := signs.get(d["name"]):
            if sign["source"] not in record["sources"]:
                raise ValueError("Sign lacks a municipal reference")
            left, _, right, floor = record["plan"]["wall"]
            x, y, end, bottom = sign["bounds"]
            scale = record["width"] / (right - left)
            d["plaque"] = [
                (x + end - left - right) * scale / 2,
                (floor - (y + bottom) / 2) / 100,
                (end - x) * scale,
                (bottom - y) / 100,
            ]
        aprons = paving(record, "path" in d)
        if study[d["name"][:4]].get("paved"):
            aprons = [[0, record["width"]]]
        if aprons:
            d["paving"] = aprons
    fits = fit_returns(drawings, report["records"])
    recess(drawings, adjustments)
    (WORK / "returns.json").write_text(json.dumps(fits, indent=2))
    for roof_id, rows in groups.items():
        if not roofs[roof_id].get("pitch"):
            join(rows, roofs[roof_id])
            partition(rows, roofs[roof_id])
    overlaps = clear_entrances(drawings, data)
    folder = WORK / "gardens"
    sites = json.loads((folder / "sites.json").read_text())
    detections = json.loads((folder / "detections.json").read_text())
    from neighbourhood.avenue_yards import connect

    connections = connect(
        drawings,
        sites,
        data,
        {k: v["evidence"] for k, v in study.items() if v.get("direct")},
    )
    (WORK / "yards/connections.json").write_text(json.dumps(connections, indent=2))
    for connection in connections.values():
        sources.update(connection["support"])
    specs = yard_specs(drawings, report["records"], sites, detections)
    placed = gardens(drawings, specs, data)
    for k, spec in specs.items():
        features = placed.setdefault(k, dict(plants=0, rods=0, gate=None))
        changed = bool(
            features["gate"]
            or (
                "garden" not in report["records"][k]
                and (features["plants"] or features["rods"])
            )
        )
        features.update(
            applied=changed,
            sources=(spec["gardenSources"] or study[k]["evidence"]) if changed else [],
        )
        sources.update(features["sources"])
    text = attribution(credits.read_text(), sources)
    (folder / "placed.json").write_text(json.dumps(placed, indent=2))
    (WORK / "overlaps.json").write_text(json.dumps(overlaps, indent=2))
    combined = merge(json.loads(gzip.decompress(target.read_bytes())), drawings)
    payload = json.dumps(combined, allow_nan=False, separators=(",", ":")).encode()
    compressed = gzip.compress(payload, mtime=0)
    from neighbourhood.avenue_evaluation import inspect

    evaluation = inspect(drawings, report["records"])
    FOLDER.mkdir(exist_ok=True, parents=True)
    (FOLDER / "evaluation.json").write_text(json.dumps(evaluation, indent=2))
    conflicts = {k: v["errors"] for k, v in evaluation.items() if v["errors"]}
    if conflicts and not preview:
        raise ValueError(f"Geometry contradicts the reviewed plans {conflicts}")
    require_review(target.read_bytes(), compressed, preview)
    if preview:
        output = FOLDER / "preview"
        target = output / "district/facades.bin"
        target.parent.mkdir(exist_ok=True, parents=True)
        credits = output / "district-sources.txt"
    target.write_bytes(compressed)
    credits.write_text(text)
    print(
        len(drawings),
        "spans,",
        len({d["name"] for d in drawings}),
        "stops,",
        len(combined),
        "drawings in district",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true")
    release(parser.parse_args().preview)
