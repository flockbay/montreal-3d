"""Three-storey walls with a pair of street doors under a triple landing."""

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import kit
from neighbourhood import kit_drawing as drawing
from neighbourhood.kit_rhythm import platform


def search(width, vertical, horizontal):
    # Work in 4 cm bins. Course spacing and flanking sash positions are independent.
    mid = round(50 + width * 12.5)
    xs = np.arange(max(94, mid - 30), min(vertical.shape[1] - 94, mid + 31))
    if not len(xs):
        return
    top, pace = np.mgrid[42:105, 65:89]
    ys = top[..., None] + pace[..., None] * np.arange(3)
    line = horizontal[:, mid - 72 : mid + 72].mean(axis=1)
    lintels = (line[ys] + 0.45 * maximum_filter1d(line, 7)[ys + 43]).mean(axis=-1)
    lintels[ys[..., 2] > 248] = 0
    selected = np.argsort(-lintels.ravel())[:42]
    ys = ys.reshape(-1, 3)[selected]
    jambs = cv.blur(vertical, (1, 36))[ys + 21]

    def response(points):
        indices = xs[:, None, None] + points
        return jambs[:, :, indices].mean(axis=-1)

    spans = np.arange(53, 81)
    outer = response(spans[:, None] * [-1, -1, 1, 1] + [-12, 12, -12, 12]).mean(axis=1)
    gaps = np.arange(14, 21)
    ground = response(gaps[:, None] * [-1, -1, 1, 1] + [-12, 12, -12, 12])[:, 2]
    middle = response(np.array([[-11, 11]]))[:, :2, :, 0]
    pitches = np.arange(24, 33)
    above = response(pitches[:, None] * [-1, -1, 1, 1] + [-11, 11, -11, 11])[:, :2]
    stack = above.mean(axis=1)
    merit = (
        outer.max(axis=-1)
        + 0.62 * ground.max(axis=-1)
        + stack.max(axis=-1)
        + 0.38 * middle[:, 1]
        - 0.26 * middle[:, 0]
        + lintels.ravel()[selected, None]
    )
    i, j = np.unravel_index(merit.argmax(), merit.shape)
    center = int(xs[j])
    pitch = int(pitches[stack[i, j].argmax()])
    flank = int(spans[outer[i, j].argmax()])
    gap = int(gaps[ground[i, j].argmax()])
    levels = ys[i]

    def support(level, centers, radius):
        delta = np.rint(np.asarray(centers)[:, None] + [-radius, radius]).astype(int)
        return jambs[i, level, center + delta].mean(axis=1)

    doors = [
        support(0, [-pitch, pitch], 11),
        support(1, [-pitch, 0, pitch], 11),
        support(2, [-gap, gap], 12),
    ]
    return {
        "center": center,
        "pitch": pitch,
        "gap": gap,
        "flank": flank,
        "levels": levels,
        "score": merit[i, j],
        "upper": middle[i, 0, j],
        "four": support(1, np.arange(-1.5, 2) * pitch, 11).mean(),
        "single": max(support(2, [0], radius)[0] for radius in range(14, 21)),
        "windows": [support(l, [-flank, flank], 12) for l in range(3)],
        "doors": doors,
    }


def fit(width, views, height):
    if (
        not 6.7 < width < 11
        or kit.reason(views, width)
        or any(v["image"] is None or v["image"].shape[0] != 1360 for v in views)
        or views[0]["image"].shape != views[1]["image"].shape
    ):
        return None
    (im, v1, h1), (_, v2, h2) = map(drawing.edges, views)
    vx = maximum_filter1d(drawing.consensus(v1, v2, 1), 5, axis=1)
    hy = maximum_filter1d(drawing.consensus(h1, h2, 0), 3, axis=0)
    p = search(width, vx, hy)
    if not p:
        return None
    top, triple, pair = p["doors"]
    if (
        triple[1] <= p["upper"] + 0.06
        or p["score"] < 1.55
        or p["upper"] > 0.7 * top.mean()
        or triple.mean() < p["four"] + 0.03
        or pair.mean() < p["single"] + 0.05
        or min(pair) < 0.13
        or min(triple) < 0.15
        or min(top) < 0.2
        or np.mean(p["windows"]) < 0.35
        or np.min(p["windows"]) < 0.14
    ):
        return None
    center = p["center"]
    pitch = p["pitch"]
    gap = p["gap"]
    flank = p["flank"]
    l = max(6, center - round(width * 12.5))
    r = min(im.shape[1] - 6, center + round(width * 12.5))
    if flank - pitch <= 23 or flank + 12 > min(center - l, r - center):
        return None
    t = min(int(p["levels"][0]) - 10, drawing.roof(im, hy, l, r, height))
    openings = []
    decks = []
    for i, level in enumerate(p["levels"]):
        y = 4 * int(level) - 400
        base = y + [204, 232, 228][i]
        if i < 2:
            deck = platform(center, (base + 400) // 4, pitch / 26.5, views, (h1, h2))
            if deck and y + 176 <= deck[2] <= 4 * int(p["levels"][i + 1]) - 416:
                decks.append(deck)
                base = deck[2]
        positions = [[-pitch, pitch], [-pitch, 0, pitch], [-gap, gap]][i]
        for x in [-flank, *positions, flank]:
            sash = abs(x) == flank
            kind = "sash" if sash else "glazed" if i < 2 else "panel"
            half = 48 if sash or i == 2 else 44
            u = 4 * (center + x)
            openings.append([kind, u - half, y, u + half, y + 176 if sash else base])
    return {
        "wall": [4 * l, 4 * t - 400, 4 * r, 860],
        "openings": openings,
        "decks": decks,
        "brick": drawing.brick(im, openings, l, t, r),
        "stone": "#93867b",
        "trim": "#443a36",
        "iron": "#282423",
        "posts": False,
        "lintel": True,
    }
