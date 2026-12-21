"""Measure two narrow sidelights around one glazed door in registered wall crops."""

import copy

import cv2 as cv
import numpy as np


def responses(view, x, y):
    a, b = view["shift"]
    mid = round(x + a)
    base = round(y + b + 400)
    image = view["image"]
    if mid < 120 or mid + 120 > image.shape[1] or base < 216 or base > image.shape[0]:
        return
    im = cv.cvtColor(
        image[base - 183 : base - 48, mid - 120 : mid + 120], cv.COLOR_BGR2GRAY
    ).astype(float)
    # Aggregate over several heights to tolerate a handrail or a small sign.
    rows = im.reshape(5, 27, -1).mean(axis=1)
    signal = np.median(rows, axis=0)
    scale = max(30, np.percentile(signal, 90) - np.percentile(signal, 10))
    c = np.pad(signal.cumsum(), (1, 0))

    def contrast(u, r):
        l, t = u + 120 - r, u + 120 + r
        step = np.minimum(r, 9)
        fall = (2 * c[l] - c[l - step] - c[l + step]) / step
        rise = (c[t + step] + c[t - step] - 2 * c[t]) / step
        return np.minimum(fall, rise) / scale

    mid, half = np.mgrid[-20:21, 20:33]
    offset, pane = np.mgrid[55:77, 5:12]
    return contrast(mid, half), np.stack(
        [
            contrast(np.arange(-20, 21)[:, None, None] + s * offset, pane)
            for s in (-1, 1)
        ]
    )


def fit(views, center, threshold):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] for v in views)
    ):
        return
    fields = [responses(v, center, threshold) for v in views]
    if any(f is None for f in fields):
        return

    def best(field):
        m, b = field
        scores = m.max(axis=1) + b.sum(axis=0).max(axis=(1, 2))
        i = int(scores.argmax())
        j, r = map(int, np.unravel_index(b[:, i].sum(axis=0).argmax(), b.shape[2:]))
        g = int(m[i].argmax())
        return scores[i], i, j, r, g

    (score, i, j, r, g), idx = max(
        (best(field), idx) for idx, field in enumerate(fields)
    )
    m, b = fields[idx]
    if score < 0.85 or r == 0 or m[i, g] < 0.24 or b[:, i, j, r].min() < 0.16:
        return
    # A projecting post may cover one of the three panes. Require a common
    # horizontal displacement for two surviving panes in the second view.
    other, sides = fields[1 - idx]
    signals = np.column_stack([other[:, g], sides[:, :, j, r].T])[
        max(0, i - 12) : i + 13
    ]
    runner, best = np.sort(signals, axis=1)[:, 1:].T
    if not ((best > 0.20) & (runner > 0.06)).any():
        return
    return {
        "center": round(center) + i - 20,
        "pitch": 55 + j,
        "glass": 2 * (20 + g),
        "pane": 2 * (5 + r),
    }


def apply(plan, part):
    draft = copy.deepcopy(plan)
    (entry,) = [o for o in draft["openings"] if o[0] == "double" and o[-1] > 550]
    x = part["center"]
    half = part["pitch"] + part["pane"] // 2 + 9
    entry[:] = ["sidelights", x - half, entry[2], x + half, entry[4]]
    draft["sidelights"] = part.copy()
    return draft


def detect(plan, views, decks):
    """An isolated wide doorway can use the fitted landing as its starting point."""
    entries = [o for o in plan["openings"] if o[0] == "double" and o[-1] > 550]
    if len(entries) != 1:
        return
    _, l, _, r, h = entries[0]
    if r - l < 135:
        return
    center = (l + r) / 2
    if decks:
        a, b, y, _, _ = decks[1]
        start = (a + b) / 2
        base = 2 * y - decks[0][2]
        if abs(start - center) < 32 and abs(base - h) < 32:
            part = fit(views, start, base)
            if part:
                return part
    return fit(views, center, h)
