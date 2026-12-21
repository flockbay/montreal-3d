"""Recognize broad ochre balcony posts by colour persistence in both working views."""

import copy
from statistics import median

import numpy as np

from neighbourhood.block_architect import project


def band(strip):
    if strip.size == 0:
        return
    blue, green, red = strip.astype(float).transpose(2, 0, 1)
    paint = ((red - blue > 38) & (red - green > 12) & (green > blue + 6)).mean(
        axis=0
    ) > 0.54
    spans = np.flatnonzero(np.diff(np.r_[False, paint, False])).reshape(-1, 2)
    widths = [
        int(b - a)
        for a, b in spans
        if 0 < a < b < len(paint)
        and 10 <= b - a <= 40
        and abs(a + b - len(paint)) <= 46
    ]
    if len(widths) == 1:
        return widths[0]


def fit(decks, views):
    if len(views) != 2 or len(decks) != 2:
        return
    (a, b, y, z, _), (_, _, h, _, _) = decks
    widths = []
    for v in views:
        for x in (a + 9, b - 9):
            u, t = project(x, y + 43, z, v["pose"], v["shift"])
            _, d = project(x, h - 72, z, v["pose"], v["shift"])
            start = round(u) - 48
            if start < 0 or start + 97 > v["image"].shape[1]:
                return
            width = band(
                v["image"][round(t) + 400 : round(d) + 400, start : start + 97]
            )
            if width:
                widths.append(width * (1 - z / v["pose"][2]))
    if len(widths) >= 3 and max(widths) - min(widths) < 12:
        return round(median(widths))


def finish(plan, size):
    out = copy.deepcopy(plan)
    (a, b, upper, z, _), (_, _, landing, _, _), (_, _, ground, _, _) = out["decks"]
    color = out["trim"]
    out.update(trim=plan.get("sashTrim", "#dedbd2"), posts=False)
    parts = out.setdefault("details", [])
    top = upper - out.get("railHeight", 87)
    for x in (a + size / 2, b - size / 2):
        depth = round(100 * z) - size / 2
        parts.append([x, (top + ground) / 2, size, ground - top, depth, size, color])
        for y in (top, upper, landing - 87, landing, ground - 87, ground - 4):
            parts.append([x, y, size + 6, 6, depth, size + 6, color])
    return out
