"""Locate short concrete risers by their top and bottom edges in two views."""

import cv2 as cv
import numpy as np

from neighbourhood.block_architect import project


def gradients(view):
    gray = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY)
    image = cv.GaussianBlur(gray, (7, 7), 1.55).astype("f")
    gy = cv.Sobel(image, -1, 0, 1) / 8
    gx = np.abs(cv.Sobel(image, -1, 1, 0) / 8)

    def integral(d):
        weight = np.clip((d - 0.3 * gx - 0.5) / 4, 0, 1)
        return np.pad(weight.cumsum(axis=1), ((0, 0), (1, 0)))

    return integral(-gy), integral(gy)


def edge(view, field, x, w, y, z):
    u, t = project(x, y, z, view["pose"], view["shift"])
    half = w / 2 / (1 - z / view["pose"][2])
    l, r = np.rint([u + 300 - half, u + 300 + half]).astype(int)
    j = np.rint(t - 200).astype(int)
    ok = (l >= 32) & (r < field.shape[1] - 32) & (j > 0) & (j < field.shape[0])
    l, r = np.clip([l, r], 32, field.shape[1] - 33)
    row = j.clip(0, len(field) - 1)
    inside = (field[row, r] - field[row, l]) / np.maximum(1, r - l)
    beyond = (
        field[row, l] - field[row, l - 32] + field[row, r + 32] - field[row, r]
    ) / 64
    return np.where(ok, inside - 0.47 * beyond, 0)


def concrete(door, views):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] and v["pose"][2] > 6 for v in views)
    ):
        return
    _, l, _, r, sill = door
    x = (l + r) / 2
    w, z, level, rise, n = np.mgrid[
        r - l : r - l + 85 : 12, 34:163:4, sill - 2 : sill + 21 : 1, 14:22, 1:3
    ].reshape(5, -1)
    z = z / 100
    grade = level + rise * n
    votes = []
    for v in views:
        down, up = gradients(v)
        nose = edge(v, down, x, w, grade - rise, z)
        foot = edge(v, up, x, w, grade, z)
        threshold = edge(v, down, x, r - l, level, 0.08)
        support = 0.5 * (nose + foot)
        votes.append(np.where(n == 2, 0.74 * support + 0.26 * threshold, support))
    votes = np.array(votes)
    score = 0.62 * votes.mean(axis=0) + 0.38 * votes.min(axis=0)
    i = score.argmax()
    if score[i] < 0.40 or min(votes[:, i]) < 0.28:
        return
    return {
        "x": int(x),
        "width": int(w[i]),
        "level": int(level[i]),
        "grade": int(grade[i]),
        "depth": float(z[i]),
        "rises": int(n[i]),
        "score": round(float(score[i]), 3),
    }


def approach(plan, views):
    from neighbourhood import kit_porch

    doors = sorted([o for o in plan["openings"] if o[0] == "side"], key=lambda o: -o[4])
    if len(doors) != 2 or doors[0][4] - doors[1][4] < 20:
        return
    slab = concrete(doors[0], views)
    if not slab:
        return
    _, left, _, right, level = doors[1]
    x = (left + right) // 2
    l, r = max(x - 118, plan["wall"][0]), min(x + 118, plan["wall"][2])
    part, _ = kit_porch.solve([l, r, level, 1.35, "low"], slab["grade"], views)
    if (
        not part
        or abs(part["level"] - level) > 12
        or abs(slab["x"] - x) < slab["width"] / 2 + 118
    ):
        return
    return {"slab": slab, "flight": part, "limits": [l, r]}


def apply(plan, steps):
    low, high = sorted(
        [o for o in plan["openings"] if o[0] == "side"], key=lambda o: -o[4]
    )
    slab = steps["slab"]
    part = steps["flight"]
    grade = slab["grade"]
    low[4] = slab["level"]
    high[4] = part["level"]
    plan["wall"][3] = grade
    depth = slab["depth"] * 100
    # A short threshold at the wall sits above the long concrete step.
    for i in range(slab["rises"]):
        run = depth if i == 0 else 16
        rise = (grade - low[4]) * (i + 1) / slab["rises"]
        width = slab["width"] if i == 0 else low[3] - low[1]
        plan["details"].append(
            [slab["x"], grade - rise / 2, width, rise, run / 2, run, plan["stone"]]
        )
    plan["decks"] = [[*steps["limits"], high[4], part["depth"], "low"]]
    plan.update(
        entry=[part["x"], part["width"], part["rises"]],
        going=part["going"],
        postHeight=85,
        base=plan["iron"],
        handrail=plan["iron"],
        open=True,
    )
