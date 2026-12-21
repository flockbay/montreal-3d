"""Infer a short landing return from the visible upper treads of an outside stair."""

from copy import deepcopy

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch


def candidates(plan, toe):
    left, _, right, grade = plan["wall"]
    _, _, top, depth, _ = plan["decks"][1]
    x = plan["flank"]
    width = plan["flight"][1]
    # End the stair on the lot. Its bottom can disappear behind a car.
    level, start, end, count, drift = np.mgrid[
        top - 8 : top + 9 : 4,
        80 : round(depth * 100) + 1 : 8,
        toe - 172 : toe : 8,
        15:27,
        -32:33:8,
    ].reshape(5, -1)
    step = (grade - level) / count
    advance = (end - start) / count
    valid = (step >= 15) & (step <= 20.5) & (advance >= 16) & (advance <= 27)
    valid &= 2 * abs(level - top) < step
    valid &= (x + drift - width / 2 >= left) & (x + drift + width / 2 <= right)
    return [values[valid] for values in (level, start, end, count, drift)]


def strength(view, x, y, z, width):
    image = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY).astype("f")
    g = cv.GaussianBlur(image, (5, 5), 1.4)
    dy = abs(cv.Sobel(g, -1, 0, 1)) / 8
    dx = abs(cv.Sobel(g, -1, 1, 0)) / 8
    edge = np.clip((dy - 0.45 * dx - 0.8) / 9, 0, 1)
    field = cv.dilate(cv.blur(edge, (width - 15, 1)), np.ones((5, 1), "f"))

    def sample(col, row):
        u, w = arch.project(col, row, z / 100, view["pose"], view["shift"])
        valid = (
            (u > width / 2)
            & (u < field.shape[1] - width / 2)
            & (w > -400)
            & (w < len(field) - 400)
        )
        i = np.rint(w + 400).astype(int).clip(0, len(field) - 1)
        j = np.rint(u).astype(int).clip(0, field.shape[1] - 1)
        return field[i, j] * valid

    # A short repeating line should stop at the stringers and fade halfway
    # down the riser. Favour that pattern over horizontal fences and cars.
    sides = sample(x - width * 0.9, y) + sample(x + width * 0.9, y)
    return (sample(x, y) - 0.22 * sides - 0.33 * sample(x, y + 8)).mean(axis=1)


def fit(plan, views, toe):
    if (
        len(views) < 4
        or len({v["id"] for v in views}) != len(views)
        or not all(v["registered"] and v["pose"][2] > 7 for v in views)
    ):
        return
    level, start, end, count, drift = candidates(plan, toe)
    if not len(count):
        return
    t = np.arange(14) / count[:, None]
    x = plan["flank"] + drift[:, None] * t
    y = level[:, None] * (1 - t) + plan["wall"][3] * t
    z = start[:, None] * (1 - t) + end[:, None] * t
    votes = np.stack([strength(v, x, y, z, plan["flight"][1]) for v in views])
    # One full riser of phase error can look like a perfect match to a
    # periodic stair. Penalize a break from the observed landing level.
    score = (
        votes.mean(axis=0)
        - 0.0011 * abs(level - plan["decks"][1][2])
        - 0.0002 * abs(drift)
    )
    i = int(score.argmax())
    if (votes[:, i] > 0.10).sum() < 3 or score[i] < 0.14:
        return
    # A distant competing solution means the apparent tread spacing is ambiguous.
    rivals = score >= score[i] - 0.008
    if (
        np.ptp(start[rivals]) > 40
        or np.ptp(end[rivals]) > 76
        or np.ptp(count[rivals]) > 1
    ):
        return
    return {
        "start": int(start[i]),
        "end": int(end[i]),
        "level": int(level[i]),
        "count": int(count[i]),
        "drift": int(drift[i]),
        "support": votes[:, i].astype(float).round(3).tolist(),
    }


def apply(source, fit):
    plan = deepcopy(source)
    left, right, previous, depth, _ = plan["decks"][1]
    x = plan["flank"]
    grade = plan["wall"][3]
    start, level = fit["start"], fit["level"]
    plan["flight"] = [
        fit["count"],
        plan["flight"][1],
        [[x, level, start], [x + fit["drift"], grade, fit["end"]]],
    ]
    for opening in plan["openings"]:
        if opening[4] == previous:
            opening[4] = level
    plan["decks"][1][2] = level
    if abs(start - round(depth * 100)) < 12:
        plan["decks"][1][3] = start / 100
        return plan
    # Connect the outside door to a shallower return. Keep the large balcony
    # at its own plane and rail only the exposed edges of the two platforms.
    side = "left" if x < (left + right) / 2 else "right"
    outside = left if side == "left" else right
    seam = 2 * x - outside
    plan["returnEdge"] = outside
    plan["decks"][1][0 if side == "left" else 1] = seam
    plan["access"] = side
    details = plan.setdefault("details", [])
    details.append(
        [x, level + 9, abs(seam - outside), 18, start / 2, start, plan["trim"]]
    )
    for col, begin, finish in [(outside, 4, start - 3), (seam, start, depth * 100 - 3)]:
        if finish <= begin:
            continue
        details.append(
            [col, level - 90, 4, 4, (begin + finish) / 2, finish - begin, plan["iron"]]
        )
        for z in range(round(begin), round(finish), 12):
            details.append([col, level - 45, 2, 90, z, 2, plan["iron"]])
    return plan
