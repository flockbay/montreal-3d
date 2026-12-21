"""Fit an exterior stair to two registered photos and an elevated landing."""

import math
from itertools import product

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch


def flight(deck, side, run, reach, grade, count):
    l, r, h, depth, _ = deck
    z = round(100 * depth)
    if side == "front":
        x = (l + r) // 2 - 25
        path = [
            [
                x + round(run * (1 - math.cos(t * math.pi)) / 2),
                round(h + (grade - h) * t),
                z + round(reach * t),
            ]
            for t in np.linspace(0, 1, 13)
        ]
    else:
        direction = -1 if side == "left" else 1
        x = l if side == "left" else r
        half = z // 2
        end = x + direction * run
        radius = 100
        length = run + reach - 2 * radius + math.pi / 2 * radius
        path = [[x, h, half]]
        for t in np.linspace(0, math.pi / 2, 7):
            dx = round(radius * (1 - math.sin(t)))
            dz = round(radius * (1 - math.cos(t)))
            y = round(h + (grade - h) * (run - radius + t * radius) / length)
            path.append([end - direction * dx, y, half + dz])
        path.append([end, grade, half + reach])
    return [count, 96, path]


def advances(points):
    vec = np.diff(points[:, :, [0, 2]], axis=0)
    tangent = vec.mean(axis=1)
    along = (vec * tangent[:, None, :]).sum(axis=2) / np.linalg.norm(tangent, axis=1)[
        :, None
    ]
    return along.min() > 0.04


def templates(deck, wall=None, curb=None):
    for side, run, reach in product(
        ["left", "right", "front"],
        [128, 158, 188, 218, 248, 278, 308],
        [195, 240, 285, 330, 375],
    ):
        for grade in [758, 778, 798, 818, 838, 858]:
            n = round((grade - deck[2]) / 18)
            model = flight(deck, side, run, reach, grade, n)
            if curb and (
                abs(grade - curb["level"]) > 17 or model[2][-1][2] > curb["toe"]
            ):
                continue
            if wall and not wall[0] - 12 <= model[2][-1][0] <= wall[2] + 12:
                continue
            length = sum(
                math.hypot(b[0] - a[0], b[2] - a[2])
                for a, b in zip(model[2][:-1], model[2][1:], strict=True)
            )
            if (
                16 <= n <= 27
                and 16 <= length / n <= 31
                and advances(np.array(arch.flight(model)))
            ):
                yield side, model


def field(view):
    gray = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY)
    gray = cv.GaussianBlur(gray, (7, 7), 1.55)
    gx, gy = [cv.Sobel(gray, cv.CV_32F, i, 1 - i) / 8 for i in [1, 0]]
    mag = np.hypot(gx, gy)
    scale = 1 / (mag + 3)
    gx *= scale
    gy *= scale
    # Squared response in the segment normal is invariant to contrast polarity.
    return cv.GaussianBlur(cv.merge([gx * gx, gy * gy, gx * gy]), (13, 13), 3)


def support(features, uv):
    # Measure the directional response at six positions along each projected line.
    a, b = uv[:, :, 0], uv[:, :, 1]
    du, dv = np.moveaxis(b - a, -1, 0)
    dx, dy = np.moveaxis(
        a[:, :, :, None] + (b - a)[:, :, :, None] * np.linspace(0.1, 0.9, 6), 2, 0
    )
    val = cv.remap(
        features,
        dx.astype("f").reshape(len(a), -1),
        dy.astype("f").reshape(len(a), -1),
        cv.INTER_LINEAR,
    )
    xx, yy, xy = np.moveaxis(val.reshape(*du.shape, 6, 3).mean(axis=2), -1, 0)
    return (xx * dv * dv + yy * du * du - 2 * xy * du * dv) / np.maximum(
        du * du + dv * dv, 1
    )


def rate(points, view, features):
    def lines(p):
        x, y, z = np.moveaxis(p, -1, 0)
        u, v = arch.project(
            x * 100 + 200, 860 - 100 * y, z, view["pose"], view["shift"]
        )
        uv = np.stack([u, v + 400], axis=-1)
        return support(features, uv)

    treads = lines(points)
    rails = np.stack([points[:, :-1], points[:, 1:]], axis=3)

    def along(lift):
        measured = lines((rails + [0, lift, 0]).reshape(len(points), -1, 2, 3))
        return measured.reshape(len(points), -1, 2).max(axis=2)

    rail = along(0.98)
    stringer = along(-0.05)
    upper = slice(0, len(points[0]) // 2)
    lower = slice(len(points[0]) // 2, None)
    return np.stack(
        [
            treads[:, lower].mean(axis=1),
            treads[:, upper].mean(axis=1),
            rail[:, upper].mean(axis=1),
            stringer[:, upper].mean(axis=1),
            rail[:, lower].mean(axis=1),
            stringer[:, lower].mean(axis=1),
        ],
        axis=1,
    )


def rank(deck, views, wall=None, curb=None):
    groups = {}
    for item in templates(deck, wall, curb):
        groups.setdefault(item[1][0], []).append(item)
    fields = [field(v) for v in views]
    best = {}
    for group in groups.values():
        points = np.array([arch.flight(spec) for side, spec in group])
        evidence = np.stack(
            [rate(points, v, edges) for v, edges in zip(views, fields, strict=True)],
            axis=1,
        )
        scores = evidence @ np.array([0.33, 0.13, 0.18, 0.16, 0.1, 0.1])
        for i, (side, model) in enumerate(group):
            score = scores[i].mean()
            if side not in best or score > best[side]["score"]:
                best[side] = {
                    "side": side,
                    "flight": model,
                    "score": round(float(score), 5),
                    "votes": scores[i].round(4).tolist(),
                    "evidence": evidence[i].round(4).tolist(),
                }
    return sorted(best.values(), key=lambda r: -r["score"])


def fit(deck, views, wall=None):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] and v["pose"][2] > 6 for v in views)
    ):
        return
    result = rank(deck, views, wall)
    if len(result) < 2:
        return
    top, other = result[:2]
    if top["score"] > 0.12 and top["score"] > other["score"] * 1.12:
        return top


def eligible(plan):
    from neighbourhood.kit_balcony import DOORS

    if not plan or len(plan.get("decks", [])) != 2 or "flight" in plan:
        return False
    l, r, h, d, _ = plan["decks"][1]
    return (
        1 <= d <= 2.65
        and r - l >= 290
        and sum(
            k in DOORS and end == h and l <= (a + b) / 2 <= r
            for k, a, _, b, end in plan["openings"]
        )
        >= 2
    )


def attach(plan, fit):
    if not fit:
        return plan
    if not eligible(plan):
        raise ValueError("Unconfirmed landing")
    return connect(plan, fit, 1)


def connect(plan, fit, landing):
    import copy

    from neighbourhood.kit_balcony import DOORS

    result = copy.deepcopy(plan)
    spec = fit["flight"]
    side = fit["side"]
    _, span, route = spec
    deck = result["decks"][landing]
    l, r, h, z, _ = deck
    grade = route[-1][1]
    if route[0][1] != h or grade <= max(o[4] for o in plan["openings"]):
        raise ValueError("Flight misses landing or grade")
    result["wall"][3] = grade
    deck[4] = "access"
    if side == "front":
        x = route[0][0]
        result["access"] = [x - span // 2, x + span // 2]
    else:
        result["access"] = side
    result["flight"] = spec
    # Only ground doors can supply an entry threshold. Long gaps need a separate fit.
    thresholds = {
        end
        for k, a, _, b, end in plan["openings"]
        if k in DOORS and end > h and l <= (a + b) / 2 <= r
    }
    if len(thresholds) == 1:
        level = thresholds.pop()
        rises = round((grade - level) / 17)
        if 1 <= rises <= 5 and 13 <= ((grade - level) / rises) <= 21:
            mid = (l + r) // 2
            entry = l + 76 if side == "front" else mid
            result["decks"].append([l, r, level, z, "low"])
            result.update(
                entry=[entry, 136, rises],
                open=True,
                postHeight=81,
                handrail=plan["iron"],
            )
    return result
