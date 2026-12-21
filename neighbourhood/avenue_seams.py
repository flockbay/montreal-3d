"""Resolve the depth of attached walls from matched landmarks in oblique views."""

import csv
import math
import statistics
from itertools import combinations

import shapely as sh


def setback(views):
    """Estimate the change in landmark separation per unit camera slope."""
    slopes = [
        (v - u) / (b - a)
        for (a, u), (b, v) in combinations(views, 2)
        if abs(b - a) > 0.4
    ]
    if len(views) < 3 or len(slopes) < 2:
        raise ValueError("Insufficient camera baseline")
    depth = statistics.median(slopes)
    offsets = [y - depth * x for x, y in views]
    if max(offsets) - min(offsets) > 0.24 or not 0.25 < depth < 2.5:
        raise ValueError("Uncertain wall return")
    return round(depth, 2)


def fit_returns(rows, records):
    fits = []
    for left in rows:
        data = records[left["name"][:4]].get("return")
        if not data:
            continue
        (right,) = [r for r in rows if r["name"].startswith(data["neighbour"])]
        origin = left["a"]
        length = math.dist(origin, left["b"])
        axis = [(u - v) / length for u, v in zip(origin, left["b"])]
        normal = [-axis[1], axis[0]]

        def project(p, d):
            return sum((a - b) * c for a, b, c in zip(p, origin, d))

        mapped = project(right["b"], normal)
        width = project(right["a"], axis)
        depth = setback(data["views"])
        scale = width / math.dist(right["a"], right["b"])
        if not (
            abs(project(right["b"], axis)) < 0.65
            and 0.92 < scale < 1.1
            and abs(project(right["a"], normal) - mapped) < 0.25
            and right["roof"] == left["roof"]
            and 0 < mapped + depth < 3
        ):
            raise ValueError("Incompatible adjoining walls")
        right["survey"] = [right["a"], right["b"]]
        right["b"] = [x - depth * n for x, n in zip(origin, normal)]
        right["a"] = [x + width * t for x, t in zip(right["b"], axis)]
        for segment in right["wall"]:
            segment[0] *= scale
            segment[1] *= scale
        for box in right["boxes"]:
            box[0] *= scale
            box[3] *= scale
        for strip in right.get("paving", []):
            strip[0] *= scale
            strip[1] *= scale
        for a, b, *_ in right["rods"] + right["flight"]:
            a[0] *= scale
            b[0] *= scale
        fits.append(
            dict(
                left=left["name"],
                right=right["name"],
                mapped=round(mapped, 3),
                fitted=-depth,
                views=len(data["views"]),
            )
        )
    return fits


def recess(rows, adjustments):
    for civic, data in adjustments.items():
        (row,) = [r for r in rows if r["name"].startswith(civic)]
        if "survey" in row:
            raise ValueError("Wall already fitted")
        row["survey"] = [row["a"], row["b"]]
        length = math.dist(*row["survey"])
        dx, dz = [(a - b) * data["recess"] / length for a, b in zip(*row["survey"])]
        for key in ("a", "b"):
            x, z = row[key]
            row[key] = [x + dz, z - dx]


def footprint(rows, roof):
    outline = sh.Polygon(roof["rings"][0], roof["rings"][1:])
    for row in rows:
        if "survey" not in row:
            continue
        ends = end_returns(row, roof, rows)
        a, b = ends["a"], ends["b"]
        length = math.dist(a, b)
        dx, dz = [(u - v) / length for u, v in zip(a, b)]

        def corner(u, z):
            return b[0] + u * dx - z * dz, b[1] + u * dz + z * dx

        # Clip to the measured façade. The adjoining brick wall supplies the return.
        strip = sh.Polygon(
            [
                corner(-0.005, 0),
                corner(length + 0.08, 0),
                corner(length + 0.08, 3.1),
                corner(-0.005, 3.1),
            ]
        )
        outline = outline.difference(strip)
        if outline.geom_type != "Polygon":
            raise ValueError("Fitted return disconnects the roof")
    return outline


def end_returns(row, roof, rows):
    """Extend masonry to a nearby collinear roof corner beyond the parcel cut."""
    if "survey" in row:
        a, b = row["survey"]
        shift = [x - y for x, y in zip(row["a"], a)]
        if math.dist(shift, [x - y for x, y in zip(row["b"], b)]) < 0.001:
            surveyed = dict(row, a=a, b=b)
            del surveyed["survey"]
            tips = end_returns(surveyed, roof, [r for r in rows if r is not row])
            return {k: [x + y for x, y in zip(tip, shift)] for k, tip in tips.items()}
    wall = sh.LineString([row["a"], row["b"]])
    edge = sh.LineString(roof["rings"][0] + roof["rings"][0][:1])
    ends = {}
    for key, other in [("b", "a"), ("a", "b")]:
        origin = row[key]
        dx, dz = [(a - b) / wall.length for a, b in zip(origin, row[other])]
        ends[key] = origin
        for tip in roof["rings"][0]:
            length = math.dist(tip, origin)
            if not 0.03 < length < 0.72:
                continue
            p = [origin[0] + length * dx, origin[1] + length * dz]
            if math.dist(p, tip) > 0.012 or not edge.buffer(0.015).covers(
                sh.LineString([origin, p])
            ):
                continue
            if any(
                r is not row and math.dist(r[other], origin) < length + 0.02
                for r in rows
            ):
                continue
            ends[key] = p
            break
    return ends


def review(rows, records, laser_file):
    from neighbourhood.kit_batch import doors

    with laser_file.open() as f:
        laser = {
            (int(r["roof"]), r["address"]): float(r["offset"])
            for r in csv.DictReader(f)
            if r["offset"]
        }
    pairs = []
    shared = []
    for left in rows:
        plan = records[left["name"][:4]]["plan"]
        for a, b, y, _, kind in plan.get("decks", []):
            if (
                kind == "low"
                and sum(
                    a <= l < r <= b and abs(t - y) < 20 for _, l, _, r, t in doors(plan)
                )
                > 1
            ):
                shared.append(left["name"])
        origin = left["a"]
        length = math.dist(origin, left["b"])
        dx, dz = [(x - y) / length for x, y in zip(origin, left["b"])]
        for right in rows:
            if left["roof"] != right["roof"] or left["name"] == right["name"]:
                continue
            u, v = [x - y for x, y in zip(right["b"], origin)]
            gap, step = u * dx + v * dz, v * dx - u * dz
            if not -0.15 <= gap <= 1.5 or abs(step) > 4:
                continue
            issues = []
            if gap > 0.03:
                issues.append("unassigned span")
            if abs(step) > 0.45:
                issues.append("wall return")
            laser_step = None
            a, b = [laser.get((r["roof"], r["name"])) for r in [left, right]]
            if a is not None and b is not None:
                laser_step = round(step + a - b, 3)
                if step * laser_step < 0 and min(abs(step), abs(laser_step)) > 0.25:
                    issues.append("reversed")
                elif abs(a - b) > 0.5:
                    issues.append("laser disagreement")
            if issues:
                pairs.append(
                    dict(
                        left=left["name"],
                        right=right["name"],
                        mapped=round(step, 3),
                        gap=round(gap, 3),
                        laser=laser_step,
                        issues=issues,
                    )
                )
    return dict(pairs=pairs, shared=shared)
