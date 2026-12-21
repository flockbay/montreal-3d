"""Anchor ground level to a mapped curb visible in two working photographs."""

import cv2 as cv
import numpy as np
import shapely as sh

from neighbourhood import block_architect as arch
from neighbourhood import block_grade, kit_turn

LEFT, TOP = -800, 660


def bounds(face, tree):
    start = np.array(face["b"])
    axis = np.subtract(face["a"], start)
    forward = np.array([-axis[1], axis[0]]) / np.linalg.norm(axis)
    strips = []
    for t in (0, 0.5, 1):
        origin = start + t * axis
        ray = sh.LineString([origin, origin + forward * 12])
        walk = sh.union_all(tree.geometries.take(tree.query(ray)))
        intervals = []
        for part in sh.get_parts(walk.intersection(ray)):
            ds = (sh.get_coordinates(part) - origin) @ forward
            if len(ds) > 1 and 1 < np.ptp(ds) < 6:
                intervals.append((ds.min(), ds.max()))
        if not intervals:
            return
        strips.append(min(intervals))
    if np.max(np.ptp(strips, axis=0)) > 0.65:
        return
    return np.array(strips)


def contrast(view, width, strip, levels):
    gray = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY).astype("f")
    offsets = np.linspace(-3, width + 3, 200)
    depth = np.interp(offsets, [0, width / 2, width], strip[:, 1])
    u, v = arch.project(
        offsets * 100 + 200, levels[:, None], depth, view["pose"], view["shift"]
    )
    band = cv.remap(
        gray,
        np.float32(np.broadcast_to(u, v.shape) - LEFT),
        np.float32(v - TOP),
        cv.INTER_LINEAR,
        borderMode=cv.BORDER_REPLICATE,
    )
    smooth = cv.GaussianBlur(band, (3, 3), 0.9)
    # Light sidewalk surface above a darker, near-vertical curb face.
    return np.clip((smooth[:-3] - smooth[3:]) / 25, 0, 1).mean(axis=1)


def locate(views, width, strip):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(
            v["registered"] and v["pose"][2] > strip[:, 1].max() + 2 for v in views
        )
    ):
        return
    levels = np.arange(786, 901, 2)
    scores = np.stack([contrast(v, width, strip, levels) for v in views])
    centers = levels[:-3] + 3
    joint = 0.6 * scores.min(axis=0) + 0.4 * scores.mean(axis=0)
    i = joint.argmax()
    gap = joint[i] - joint[np.abs(centers - centers[i]) >= 15].max()
    if scores[:, i].min() < 0.25 or gap < 0.08:
        return
    return {
        "level": int(centers[i]),
        "support": scores[:, i].astype(float).round(3).tolist(),
        "gap": round(float(gap), 3),
    }


def rise(points, center, toe, inner, outer):
    path, count = block_grade.sample(points, center, toe)
    offset = toe
    if path is None and abs(toe - inner) < 0.45:
        offset = inner + 0.50
        path, count = block_grade.sample(points, center, offset)
    road, n = block_grade.sample(points, center, outer)
    if path is None or road is None or abs(path - road) > 0.38:
        return
    return {
        "cm": round((path - road) * 100),
        "distance": round(float(offset), 2),
        "returns": [count, n],
    }


def adjustment(route, grade):
    _, width, path = route["flight"]
    top = path[0][1]
    end = path[-1][1]
    # Leave a riser of uncertainty for curb lip, grade interpolation and pose.
    bottom = int(np.clip(end, grade - 17, grade + 17))
    if bottom == end:
        return None, "within tolerance"
    if bottom <= top:
        return None, "threshold"
    adjusted = [
        [x, round(top + (y - top) * (bottom - top) / (end - top)), z]
        for x, y, z in path
    ]
    flight = [round((bottom - top) / 18), width, adjusted]
    if kit_turn.advances(np.array(arch.flight(flight))):
        return {"side": route["side"], "flight": flight}, "adjusted"
    return None, "folded flight"


def measure(plan, route, views, width, strip, points):
    report = {"fit": None}
    if not route:
        return report | {"decision": "no route"}
    if strip is None:
        return report | {"decision": "missing strip"}
    x, _, z = route["flight"][2][-1]
    center = (x - 200) / 100
    inner, outer = [np.interp(center, [0, width / 2, width], v) for v in strip.T]
    report.update(walk=[round(float(d), 2) for d in (inner, outer)])
    if z / 100 > inner + 0.8:
        return report | {"decision": "inside sidewalk"}
    edge = locate(views, width, strip)
    if not edge:
        return report | {"decision": "unclear curb"}
    report.update(edge=edge)
    ground = rise(points, center, z / 100, inner, outer)
    if not ground:
        return report | {"decision": "missing ground"}
    grade = edge["level"] - ground["cm"]
    report.update(ground=ground, grade=grade)
    fit, reason = adjustment(route, grade)
    if not fit:
        return report | {"decision": reason}
    if fit["flight"][2][-1][1] <= max(o[4] for o in plan["openings"]):
        return report | {"decision": "threshold"}
    if "entry" in kit_turn.attach(plan, route) and "entry" not in kit_turn.attach(
        plan, fit
    ):
        return report | {"decision": "porch conflict"}
    return report | {"decision": "adjusted", "fit": fit}
