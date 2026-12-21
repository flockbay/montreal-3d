"""Identify a steep front skirt under a shallow roof using survey returns and two views."""

import math

import numpy as np


def profile(points, width):
    """Recover two plane slopes from x, z and height above local grade in metres."""
    x, z, y = points.T
    use = (x > width * 0.09) & (x < width * 0.91) & (z >= -5) & (z <= 1.6) & (y > 3.8)
    x, z, y = x[use], z[use], y[use]
    if len(y) < 40:
        return None
    # Each 10 cm strip gets a single vote even under overlapping flight lines.
    cuts = np.round(z, 1)
    bins = np.array(
        [
            (np.median(z[cuts == v]), np.median(y[cuts == v]))
            for v in np.unique(cuts)
            if (cuts == v).sum() >= 2
        ]
    )
    if len(bins) < 22:
        return None
    d, h = bins.T
    best = None
    for j in np.flatnonzero((d >= -1.2) & (d <= 0.7)):
        upper = (d < d[j]) & (d >= d[j] - 3.8)
        if upper.sum() < 15:
            continue
        slope, base = np.polyfit(d[upper], h[upper], 1)
        residual = np.abs(h[upper] - base - d[upper] * slope)
        if abs(slope) > 0.36 or np.median(residual) > 0.11:
            continue
        for end in range(j + 4, min(j + 14, len(h))):
            if h[j] - h[end] < 1.2:
                continue
            fall, intercept = np.polyfit(d[j : end + 1], h[j : end + 1], 1)
            if not -5.7 < fall < -1.4:
                continue
            apex = (intercept - base) / (slope - fall)
            if abs(apex - d[j]) > 0.14:
                continue
            keep = (
                (z >= apex)
                & (z < d[end] + 0.045)
                & (np.abs(y - intercept - z * fall) < 0.19)
            )
            if keep.sum() < 10 or np.ptp(x[keep]) < 0.58 * width:
                continue
            near = (z >= apex) & (z < d[end] + 0.045)
            if keep.sum() < near.sum() * 0.65:
                continue
            drop = (d[end] - apex) * -fall
            if not 1.32 < drop < 3.8:
                continue
            err = np.median(np.abs(h[j : end + 1] - intercept - d[j : end + 1] * fall))
            if err > 0.13:
                continue
            score = keep.sum() - err * 45
            if best is None or score > best[0]:
                best = (
                    score,
                    {
                        "break": round(float(apex), 3),
                        "height": round(float(base + slope * apex), 3),
                        "upper": round(float(slope), 3),
                        "fall": round(float(-fall), 3),
                        "drop": round(float(drop), 3),
                        "returns": int(keep.sum()),
                    },
                )
    return best and best[1]


def local_returns(faces):
    """Read one local LiDAR window across all candidate faces."""
    import laspy
    from scipy.spatial import cKDTree

    from neighbourhood.block_grade import EAST, LAS, NORTH, local

    if not faces or not LAS.exists():
        return
    bounds = np.array([f[key] for f in faces for key in ("a", "b")])
    low, high = bounds.min(axis=0) - 8, bounds.max(axis=0) + 8
    rows = []
    with laspy.open(LAS) as reader:
        if reader.header.parse_crs().to_epsg() != 2950:
            raise ValueError("Unexpected survey CRS")
        for pts in reader.chunk_iterator(500000):
            x = np.asarray(pts.x) - EAST
            y = NORTH - np.asarray(pts.y)
            c = np.asarray(pts.classification)
            hit = (
                (x >= low[0])
                & (x <= high[0])
                & (y >= low[1])
                & (y <= high[1])
                & np.isin(c, [2, 6])
            )
            if hit.any():
                rows.append(
                    np.column_stack([x[hit], y[hit], np.asarray(pts.z)[hit], c[hit]])
                )
    if not rows:
        return
    cloud = np.concatenate(rows)
    index = cKDTree(cloud[:, :2])
    for f in faces:
        width = math.dist(f["a"], f["b"])
        if width <= 0:
            continue
        near = index.query_ball_point(np.mean([f["a"], f["b"]], axis=0), width / 2 + 7)
        yield f, width, local(cloud[near], f)


def surveys(faces):
    result = {}
    for f, width, points in local_returns(faces):
        x, z, y, c = points.T
        grade = y[(x > 0) & (x < width) & (z > 1) & (z < 7) & (c == 2)]
        if len(grade) < 4:
            continue
        p = profile(np.column_stack([x, z, y - np.median(grade)])[c == 6], width)
        if p:
            result[f["address"]] = p
    return result


def edge(plan, view, profile, lower):
    """Locate horizontal roof boundaries, excluding the foreground porch canopy."""
    import cv2 as cv

    from neighbourhood.block_architect import project

    z = profile["break"]
    y = 860 - 100 * profile["height"]
    if lower:
        z += profile["drop"] / profile["fall"]
        y += 100 * profile["drop"]
    l, _, r, _ = plan["wall"]
    pose, shift = view["pose"], view["shift"]
    a, b = project(l, y, z, pose, shift)
    c, _ = project(r, y, z, pose, shift)
    source = view["image"]
    cols = np.arange(max(0, round(a + 25)), min(source.shape[1], round(c - 25)))
    for left, right, level, depth, kind in plan.get("decks", []):
        if kind not in ("canopy", "awning", "roof"):
            continue
        first, top = project(left, level, depth, pose, shift)
        last, _ = project(right, level, depth, pose, shift)
        if abs(top - b) < 90:
            cols = cols[(cols < first - 25) | (cols > last + 25)]
    row = round(b + 400)
    if len(cols) < 0.23 * (r - l) or row < 48 or row + 48 >= len(source):
        return None
    strip = cv.cvtColor(source[row - 48 : row + 48], cv.COLOR_BGR2GRAY)[:, cols].astype(
        float
    )
    contrast = (strip[8:] - strip[:-8]) * (1 if lower else -1)
    support = np.clip(contrast / 52, 0, 1).mean(axis=1)
    j = int(np.argmax(support))
    if support[j] < 0.53:
        return None
    idx = np.flatnonzero(
        (support >= support[j] * 0.92) & (np.abs(np.arange(len(support)) - j) < 7)
    )
    observed = row - 44 + float(np.mean(idx))
    correction = (observed - b - 400) * (1 - z / pose[2]) / 100
    return profile["height"] - (profile["drop"] if lower else 0) - correction, float(
        support[j]
    )


def describe(plan, width, p, confidence):
    l, _, r, _ = plan["wall"]
    peak = p["height"]
    y = peak - p["drop"]
    back = p["break"]
    front = back + p["drop"] / p["fall"]
    right = (r - 200) / 100 - width / 2
    prior = next(
        (row for row in plan.get("eaves", []) if row[1] - row[0] > 0.65 * (r - l)), None
    )
    if prior:
        _, end, top, run, drop, _ = prior
        old_x = (end - 200) / 100 - width / 2
        before = [
            [old_x, (860 - top) / 100, 0],
            [old_x, (860 - top - drop) / 100, run / 100],
        ]
    else:
        before = [[right, (860 - plan["wall"][1]) / 100, 0]] * 2
    return {
        "name": "Mansard roof",
        "description": "A steep shingled front meets a shallow upper plane. The side and rear roof shapes remain unconfirmed.",
        "confidence": confidence,
        "parameters": {
            "Front pitch": f"{math.degrees(math.atan(p['fall'])):.0f}°",
            "Upper pitch": f"{abs(math.degrees(math.atan(p['upper']))):.0f}°",
            "Front drop": f"{p['drop']:.2f} m",
            "Horizontal run": f"{front - back:.2f} m",
            "Roof span": f"{(r - l) / 100:.2f} m",
        },
        "bounds": [
            (l - 200) / 100 - width / 2,
            y - 0.22,
            back - 0.75,
            right,
            peak + 0.14,
            front + 0.10,
        ],
        "before": before,
        "after": [[right, peak, back], [right, y, front]],
        **p,
    }


def fit(plan, width, views):
    if (
        not plan.get("openings")
        or len(views) < 2
        or any(not v.get("registered") for v in views)
    ):
        return None
    p = views[0].get("roofProfile")
    if not p or abs(views[0]["pose"][0] - views[1]["pose"][0]) < 1.5:
        return None
    if abs((860 - plan["wall"][1]) / 100 - p["height"]) > 0.85 or plan.get("gables"):
        return None
    upper = [edge(plan, v, p, False) for v in views]
    lower = [edge(plan, v, p, True) for v in views]
    if None in upper or None in lower:
        return None
    if any(np.ptp([a for a, _ in row]) > 0.13 for row in (upper, lower)):
        return None
    peak = float(np.mean([a for a, _ in upper]))
    trough = float(np.mean([a for a, _ in lower]))
    drop = peak - trough
    if drop < 1.32 or abs(drop - p["drop"]) > 0.16:
        return None
    if p["break"] + drop / p["fall"] < 0.08:
        return None
    if (860 - min(o[2] for o in plan["openings"])) / 100 > trough - 0.09:
        return None
    corrected = p | {"height": round(peak, 3), "drop": round(drop, 3)}
    return describe(
        plan, width, corrected, round(0.82 * min(b for _, b in upper + lower), 2)
    )


def landmarks(plan, width, fit):
    return list(zip(fit["before"], fit["after"], strict=True))


def apply(plan, width, fit):
    l, _, r, g = plan["wall"]
    plan["eaves"] = [e for e in plan.get("eaves", []) if e[1] - e[0] <= 0.65 * (r - l)]
    plan["wall"] = [l, round(860 - 100 * (fit["height"] - fit["drop"])), r, g]


def decorate(model, plan, width, fit):
    """Construct the visible roof and close the edge returns at the viewer's rear cut."""
    l, _, r, _ = plan["wall"]
    span = (r - l) / 100
    u = width / 2 - ((l + r) / 2 - 200) / 100
    crest = fit["height"]
    bottom = crest - fit["drop"]
    back = fit["break"]
    if fit["fall"] <= 0 or not all(
        math.isfinite(fit[k]) for k in ("drop", "fall", "height", "upper", "break")
    ):
        raise ValueError("Invalid roof")
    front = back + fit["drop"] / fit["fall"]
    upper = fit["upper"]
    if not (span > 0 and back > -3.8 and front > max(back, 0) and crest > bottom):
        raise ValueError("Invalid roof")

    def box(x, y, z, w, h, d, colour, slope=0):
        model["boxes"].append([u - x, y, z, w, h, d, colour, slope])

    # The upper surface continues to the rear cut of the study model.
    tail = back + 3.8
    upper_run = tail * math.hypot(1, upper)
    box(
        0,
        crest - upper * tail / 2,
        back - tail / 2,
        span,
        0.085,
        upper_run,
        "#655f58",
        math.atan(upper),
    )
    fall = math.atan(fit["fall"])
    length = math.hypot(front - back, fit["drop"])
    y = (crest + bottom) / 2
    z = (front + back) / 2
    box(0, y, z, span, 0.085, length, "#2b2729", -fall)
    courses = round(length / 0.151)
    for j in range(courses):
        t = (j + 0.5) / courses
        box(
            0,
            crest - fit["drop"] * t + 0.01,
            back + (front - back) * t + 0.052,
            span,
            0.025,
            length / courses - 0.006,
            ("#353037", "#39333a", "#343035")[j % 3],
            -fall,
        )
    box(0, crest + 0.03, back, span + 0.05, 0.075, 0.145, "#797470")
    box(0, bottom - 0.04, front, span + 0.04, 0.09, 0.10, plan["trim"])
    box(0, bottom - 0.045, front / 2, span, 0.075, front, plan["trim"])
    for sign in (-1, 1):
        x = sign * span / 2
        box(x, y, z + 0.055, 0.107, 0.11, length + 0.095, "#8c8177", -fall)
        box(
            x,
            crest - upper * tail / 2,
            back - tail / 2,
            0.095,
            0.125,
            upper_run,
            "#8c8177",
            math.atan(upper),
        )
        if upper < 0:
            rise = -upper * tail
            layers = math.ceil(rise / 0.045)
            for j in range(layers):
                height = rise * (j + 0.5) / layers
                end = back + height / upper
                box(
                    x,
                    crest + height,
                    (end - 3.8) / 2,
                    0.06,
                    rise / layers,
                    end + 3.8,
                    plan["brick"],
                )
        n = math.ceil(fit["drop"] / 0.045)
        for j in range(n):
            h = fit["drop"] * (j + 0.5) / n
            a = max(-3.8, back - h / upper) if upper > 0 else -3.8
            b = back + h / fit["fall"]
            box(x, crest - h, (a + b) / 2, 0.06, fit["drop"] / n, b - a, plan["brick"])


def prototype():
    plan = {
        "wall": [200, 60, 900, 860],
        "openings": [["pair", 330, 321, 444, 458], ["pair", 656, 321, 770, 458]],
        "brick": "#884739",
        "iron": "#312f32",
        "trim": "#dad8ca",
        "stone": "#928376",
    }
    roof = describe(
        plan,
        7,
        {"height": 8.0, "drop": 1.85, "break": -0.24, "fall": 2.6, "upper": 0.15},
        0.0,
    )
    return plan, 7, roof
