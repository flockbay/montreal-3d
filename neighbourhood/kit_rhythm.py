"""Search for two balcony doors over three, between repeated sash windows.

The prototype is the working elevation at 7400 Henri-Julien. Relative spacings,
threshold offsets, sash proportions and material defaults are priors. The two
photographs supply the horizontal centre, common scale, storey pitch and heads.
Balcony levels require separate horizontal support. Their depth remains a prior.
The fit does not determine stairs, access platforms or glass materials.
"""

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import block_architect as arch
from neighbourhood import kit_drawing as drawing


def layout(width, vertical, horizontal):
    # A quarter-size rectified crop has 25 pixels per wall metre.
    middle = round(50 + width * 12.5)
    xs = np.arange(max(94, middle - 28), min(vertical.shape[1] - 94, middle + 29))
    if not len(xs):
        return None
    top, pace = np.mgrid[60:106, 64:85]
    rows = top[..., None] + pace[..., None] * np.arange(3)
    profile = horizontal[:, middle - 69 : middle + 69].mean(axis=1)
    lintels = (profile[rows] + 0.54 * maximum_filter1d(profile, 7)[rows + 43]).mean(
        axis=-1
    )
    lintels[rows[..., 2] > 242] = 0
    selected = np.argsort(-lintels.ravel())[:24]
    rows = rows.reshape(-1, 3)[selected]
    jambs = cv.blur(vertical, (1, 33))[rows + 19]
    best = None
    for scale in (0.88, 0.94, 1, 1.06, 1.12):

        def sides(delta, half, scale=scale):
            edges = np.rint((np.array(delta)[:, None] + [-half, half]) * scale).astype(
                int
            )
            return xs[:, None, None] + edges

        wx = sides([-63, 63], 12)
        dx = sides([-26.5, 26.5], 10.5)
        mx = sides([-26.5, 0, 26.5], 10.5)
        gx = sides([0], 17)
        windows = jambs[:, :, wx].mean(axis=(-1, -2))
        doors = np.stack(
            [jambs[:, i, a].mean(axis=(-1, -2)) for i, a in enumerate((dx, mx, gx))],
            axis=1,
        )
        quality = (
            windows.mean(axis=1) + doors.mean(axis=1) + lintels.ravel()[selected, None]
        )
        i, j = np.unravel_index(quality.argmax(), quality.shape)
        if best is None or quality[i, j] > best[0]:
            best = (
                quality[i, j],
                int(xs[j]),
                rows[i],
                scale,
                windows[i, :, j],
                doors[i, :, j],
            )
    return best


def platform(centre, y, scale, views, edges):
    # A support must cross the gap between the doors in both projected views.
    prior = 1.35
    extent = round(47 * scale)
    levels = np.arange(int(y - 9), int(y + 10))
    x = np.arange(centre - extent + 5, centre + extent - 4)
    signals = []
    for v, edge in zip(views, edges, strict=True):
        if v["pose"][2] < 3:
            return None
        u, w = arch.project(x * 4, levels * 4 - 400, prior, v["pose"], [0, 0])
        response = cv.remap(
            maximum_filter1d(edge, 5, axis=0),
            np.tile((u / 4).astype("f"), (len(w), 1)),
            np.repeat(((w + 400) / 4).astype("f")[:, None], len(u), axis=1),
            cv.INTER_LINEAR,
        )
        signals.append(response)
    # A row of door bottoms also gives a strong line. A slab must continue
    # beyond the outer jambs at the same depth. Allow one occluded end.
    common = np.minimum(*signals)
    ends = np.stack([common[:, :7].mean(axis=1), common[:, -7:].mean(axis=1)])
    best = np.maximum(*signals).mean(axis=1)
    score = common.mean(axis=1) + 0.3 * best - 0.014 * abs(levels - y)
    score[ends.max(axis=0) < 0.22] = 0
    i = score.argmax()
    if score[i] < 0.39:
        return None
    return [
        (centre - extent) * 4,
        (centre + extent) * 4,
        int(levels[i]) * 4 - 400,
        prior,
        "plain",
    ]


def assess(width, views, height=None):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] for v in views)
        or not 6.7 < width < 11
        or any(v["image"] is None or v["image"].shape[0] != 1360 for v in views)
        or views[0]["image"].shape != views[1]["image"].shape
    ):
        return None, {}
    (im, v1, h1), (_, v2, h2) = map(drawing.edges, views)
    vx = maximum_filter1d(drawing.consensus(v1, v2, 1), 5, axis=1)
    hy = maximum_filter1d(drawing.consensus(h1, h2, 0), 3, axis=0)
    candidate = layout(width, vx, hy)
    if not candidate:
        return None, {}
    score, centre, ys, scale, w, d = candidate
    jambs = cv.blur(vx, (1, 33))[ys + 19]
    middle = jambs[1]

    def group(count):
        x = np.arange(count) - (count - 1) / 2
        edges = centre + np.rint((x[:, None] * 26.5 + [-10.5, 10.5]) * scale).astype(
            int
        )
        return float(middle[edges].mean())

    info = {
        "score": float(score),
        "centre": centre * 4,
        "heads": (ys * 4 - 400).tolist(),
        "scale": scale,
        "windows": w.tolist(),
        "doors": d.tolist(),
        "four": group(4),
    }
    centre_jambs = centre + np.rint(np.array([-10.5, 10.5]) * scale).astype(int)
    third = float(jambs[0, centre_jambs].mean())
    info["upperMiddle"] = third
    if (
        third > 0.65 * d[0]
        or min(w) < 0.22
        or min(d) < 0.23
        or d[1] < info["four"] + 0.04
        or score < 1.25
    ):
        return None, info
    if middle[centre_jambs].min() < 0.13:
        return None, info
    l = max(6, centre - round(width * 12.5))
    r = min(im.shape[1] - 6, centre + round(width * 12.5))
    t = min(int(ys[0]) - 10, drawing.roof(im, hy, l, r, height))
    if 76 * scale > min(centre - l, r - centre):
        return None, info
    parts = []
    decks = []
    for i, y in enumerate(ys):
        top = int(y) * 4 - 400
        base = top + [196, 240, 240][i]
        if i < 2:
            deck = platform(centre, (base + 400) // 4, scale, views, (h1, h2))
            if deck:
                decks.append(deck)
                base = deck[2]

        def box(kind, x, span, bottom, top=top):
            parts.append(
                [
                    kind,
                    round(4 * centre + (x - span / 2) * scale),
                    top,
                    round(4 * centre + (x + span / 2) * scale),
                    bottom,
                ]
            )

        box("sash", -252, 100, top + 174)
        if i == 2:
            box("double", 0, 136, base)
        else:
            for x in [-106, 106] if i == 0 else [-106, 0, 106]:
                box("glazed", x, 88, base)
        box("sash", 252, 100, top + 174)
    # Occlusion may hide an opening in one angle. Each pair of jambs must
    # still have direct evidence in at least one photograph.
    available = maximum_filter1d(np.maximum(v1, v2), 7, axis=1)
    strength = cv.blur(available, (1, 32))
    for _, left, top, right, bottom in parts:
        row = round((top + 400) / 4) + 19
        if strength[row, [round(left / 4), round(right / 4)]].mean() < 0.15:
            return None, info
    if any(
        h < next_top <= bottom
        for _, _, h, _, bottom in parts
        for next_top in info["heads"]
    ):
        return None, info
    plan = {
        "wall": [4 * l, 4 * t - 400, 4 * r, 860],
        "openings": parts,
        "decks": decks,
        "brick": drawing.brick(im, parts, l, t, r),
        "stone": "#93867b",
        "trim": "#443a36",
        "iron": "#282423",
        "posts": False,
        "lintel": True,
        "survey": {
            "status": "proposal",
            "heads": info["heads"],
            "depthPrior": 1.35,
            "scores": [round(float(x), 3) for x in w],
        },
    }
    return plan, info


def fit(width, views, height=None):
    return assess(width, views, height)[0]
