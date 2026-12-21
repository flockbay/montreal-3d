"""Measure the back of a shadowed entrance where its floor meets the jambs."""

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit


def profile(o, v, grades, depths):
    _, a, _, b, _ = o
    x, y, d = v["pose"]
    origin = 200 + 100 * x
    horizon = 860 - 100 * y
    edge = a if origin > b else b
    if a < origin < b or d < 5 or abs(edge - origin) / d < 25:
        return
    dx, dy = v["shift"]
    columns = np.arange(a + 10, b - 9, 2)
    side = (columns - origin) / (edge - origin)
    # Exclude sightlines where the jamb hides most of a metre-deep recess.
    if np.mean(side < d / (d + 1)) < 0.25:
        return
    back = d / (d + depths)
    visible = (back > side).mean(axis=-1)
    level = horizon + (grades - horizon) * np.maximum(side, back)
    image = cv.cvtColor(v["image"], cv.COLOR_BGR2GRAY)
    cols = np.rint(columns + dx).astype(int)
    rows = np.rint(400 + level + dy).astype(int)
    if (
        cols.min() < 0
        or cols.max() >= image.shape[1]
        or rows.min() < 10
        or rows.max() + 10 >= len(image)
    ):
        return
    # A real floor has pavement below a dark recess. Suppress mirrored
    # reflectance changes and sample both the diagonal and the level part.
    field = cv.blur(image.astype("f"), (5, 5))
    below = field[rows + 4, cols]
    above = field[rows - 4, cols]
    delta = np.clip((below - above) / 50, 0, 1) * np.clip((68 - above) / 28, 0, 1)
    sharp = np.clip((field[rows, cols] - field[rows - 1, cols]) * 5 / 82, 0, 1)
    strength = (delta * (0.4 + 0.6 * sharp)).mean(axis=-1)
    return np.where(visible > 0.21, strength, 0)


def fit(o, views):
    kind, l, t, r, b = o
    if kind != "solid" or b - t < 300 or r - l < 104 or len(views) < 2:
        return
    if len({v["id"] for v in views}) != len(views) or not all(
        v["registered"] for v in views
    ):
        return
    heights = np.arange(b - 15, min(b + 61, 861))
    zs = np.arange(0, 3.01, 0.025)
    signals = []
    for v in views:
        field = profile(o, v, heights[:, None, None], zs[None, :, None])
        if field is not None and field.max() > 0.34:
            signals.append(field)
    if len(signals) < 2:
        return
    score = np.mean(signals, axis=0)
    i, j = np.unravel_index(score.argmax(), score.shape)
    span = zs[(score.max(axis=0) > score[i, j] - 0.035)]
    if (
        zs[j] < 0.55
        or np.ptp(span) > 0.68
        or score[i, j] < 0.37
        or score[i, j] < score[:, 0].max() + 0.12
        or sum(s[i, j] > 0.3 for s in signals) < 2
    ):
        return
    return {
        "opening": o,
        "grade": int(heights[i]),
        "depth": round(float(zs[j]), 3),
        "views": len(signals),
    }


def build(plan, width, part):
    o = part["opening"]
    grade = part["grade"]
    _, l, t, r, _ = o
    x = (l + r) / 2
    others = [a for a in plan["openings"] if a != o]
    if o not in plan["openings"] or any(a[4] >= grade for a in others):
        raise ValueError("Passage grade conflicts with other openings")
    wall = [*plan["wall"][:3], grade]
    draft = plan | {
        "wall": wall,
        "openings": others,
        "details": list(plan.get("details", [])),
    }
    # The exterior slab and the back wall follow the fit. The shadowed
    # door leaf behind it is an approximation.
    z = 100 * part["depth"]
    leaf = min(r - l - 16, 96)
    draft["details"].extend(
        [
            [x, (grade + t) / 2, r - l, grade - t, -z - 4, 8, "#272323"],
            [x, grade - 106, leaf, 212, -z + 2, 4, "#151515"],
            [x, grade - 119, leaf - 19, 140, -z + 6, 3, "#383634"],
            [x, grade + 2, r - l, 4, -z / 2, z, "#79736b"],
            [x, t + 2, r - l, 4, -z / 2, z, "#262423"],
        ]
    )
    for edge in (l, r):
        draft["details"].append(
            [edge, (grade + t) / 2, 3, grade - t, -z / 2, z, "#312d2b"]
        )
    model = kit.construct(draft, width, {})
    model["wallCells"] = list(
        arch.cells(draft | {"openings": [*others, ["solid", l, t, r, grade]]})
    )
    return model
