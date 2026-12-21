"""Recover outer window rows from a roof centre and two municipal views."""

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import kit, kit_drawing


def evidence(views):
    (_, a, b), (_, c, d) = map(kit_drawing.edges, views)

    def combine(p, q, axis):
        # Occlusion can erase a jamb in one view. Give most weight to edges in both.
        common = kit_drawing.consensus(p, q, axis)
        return maximum_filter1d(0.7 * common + 0.3 * np.maximum(p, q), 3, axis=axis)

    return combine(a, c, 1), combine(b, d, 0)


def locate(width, part, v, h):
    center = round(part["center"] / 4)
    radius = round(width * 12.5)
    left = max(center - radius, 3)
    right = min(center + radius, h.shape[1] - 3)
    roof = round((part["base"] + 400) / 4)
    tops, paces = np.mgrid[max(roof + 22, 22) : min(roof + 77, 98), 67:91]
    rows = (tops[..., None] + paces[..., None] * np.arange(3)).reshape(-1, 3)
    rows = rows[rows[:, 2] <= 251]
    if not len(rows):
        return
    # Prefer levels which have both a lintel and a sill on both wings.
    profile = (
        h[:, left : center - 38].mean(axis=1) + h[:, center + 38 : right].mean(axis=1)
    ) / 2
    score = profile[rows] + 0.6 * maximum_filter1d(profile, 11)[rows + 44]
    rows = rows[np.argsort(-score.mean(axis=1))[:52]]
    x, f, w = np.mgrid[center - 7 : center + 8, 51 : min(97, radius - 13), 11:17]
    valid = (x - f - w >= 3) & (x + f + w < h.shape[1] - 3) & (f + w <= radius - 2)
    if not valid.any():
        return
    x, f, w = x[valid], f[valid], w[valid]
    a = x - f
    b = x + f
    jambs = cv.blur(v, (1, 35))[rows + 20].mean(axis=1)
    j = (jambs[:, a - w] + jambs[:, a + w] + jambs[:, b - w] + jambs[:, b + w]) / 4
    lines = cv.blur(h, (21, 1))
    heads = lines[rows].mean(axis=1)
    sills = maximum_filter1d(lines, 11, axis=0)[rows + 44].mean(axis=1)
    score = (
        j
        + 0.37 * (heads[:, a] + heads[:, b])
        + 0.22 * (sills[:, a] + sills[:, b])
        - 0.005 * abs(x - center)
    )
    i, k = np.unravel_index(score.argmax(), score.shape)
    pair = np.array([a[k], b[k]])
    levels = rows[i]
    half = w[k]
    sides = np.stack([jambs[i, pair - half], jambs[i, pair + half]])
    edges = cv.blur(h, (int(half * 2 - 2), 1))
    lintel = edges[levels[:, None], pair]
    sill = edges[levels[:, None, None] + np.arange(38, 53), pair[:, None]]
    height = sill.mean(axis=(0, 1)).argmax() + 38
    supports = cv.blur(v, (1, 35))[
        levels[:, None, None] + 20, pair[:, None] + [-half, half]
    ]
    return {
        "center": 4 * int(x[k]),
        "flank": 4 * int(f[k]),
        "sash": 8 * int(half),
        "height": 4 * int(height),
        "heads": (levels * 4 - 400).tolist(),
        "sides": sides,
        "lintel": lintel,
        "sill": sill[:, :, height - 38],
        "supports": supports,
    }


def measure(width, views, part):
    if (
        not part
        or not 6.6 <= width <= 11.5
        or kit.reason(views, width)
        or any(v["image"] is None or v["image"].shape[0] != 1360 for v in views)
        or views[0]["image"].shape != views[1]["image"].shape
        or abs(part["center"] - 200 - width * 50) > 140
    ):
        return
    chosen = locate(width, part, *evidence(views))
    if not chosen:
        return
    sides, heads, sills, supports = [
        chosen.pop(k) for k in ("sides", "lintel", "sill", "supports")
    ]
    if (
        sides.min() < 0.22
        or sides.mean() < 0.35
        or heads.mean() < 0.32
        or sills.mean() < 0.28
        or (supports.mean(axis=2) > 0.23).sum() < 5
    ):
        return
    return chosen


def balconies(grid, options):
    """Prefer posts flanking the central doors at two matching thresholds."""
    c = grid["center"]
    top, mid, _ = grid["heads"]
    candidates = []
    for merit, box in options:
        l, r, y, t, _ = box
        if not (175 <= y - top <= 303 and 175 <= t - mid <= 303):
            continue
        if not 147 <= min(c - l, r - c) <= max(c - l, r - c) <= grid["flank"] - 15:
            continue
        candidates.append((merit - 0.006 * abs((l + r) / 2 - c), box))
    if not candidates:
        return []
    best, (a, b, upper, lower, depth) = max(candidates)
    rivals = np.array([box for score, box in candidates if best - score <= 0.09])
    if best < 1.7 or np.any(np.ptp(rivals, axis=0) > [65, 65, 35, 35, 0.35]):
        return []
    return [[a, b, y, depth, "plain"] for y in (upper, lower)]


def portals(grid, views, decks):
    """Read central jambs separately from the outer sash grid."""
    c = grid["center"]
    v, _ = evidence(views)
    heads = grid["heads"]
    j = cv.blur(v, (1, 36))[np.array(heads) // 4 + 122]

    def edge(delta, half=10):
        return j[:, c // 4 + np.asarray(delta)[..., None] + [-half, half]].mean(axis=-1)

    openings = []
    if decks:
        room = min(c - decks[0][0], decks[0][1] - c, grid["flank"] - grid["sash"] // 2)
        pitches = np.arange(23, min(33, (room - 42) // 4 + 1))
        if len(pitches):
            sides = edge(pitches[:, None] * [-1, 1])
            idx = sides[:2].mean(axis=(0, 2)).argmax()
            pitch = int(pitches[idx]) * 4
            outer = sides[:2, idx]
            middle = edge(0)
            if (
                outer.min() >= 0.14
                and outer.mean() >= 0.29
                and middle[0] < 0.64 * outer[0].mean()
            ):
                for i, deck in enumerate(decks):
                    for x in (c - pitch, c + pitch):
                        openings.append(["glazed", x - 42, heads[i], x + 42, deck[2]])
                if middle[1] >= 0.20 and middle[1] > middle[0] + 0.04:
                    openings.append(["glazed", c - 42, heads[1], c + 42, decks[1][2]])
    pair = edge(np.arange(13, 19)[:, None] * [-1, 1], 11)[2]
    best = pair.mean(axis=1).argmax()
    single = edge(0)[2]
    wide = edge(0, 16)[2]
    y = heads[2]
    if min(pair[best]) > 0.22 and pair[best].mean() > max(single, wide) + 0.09:
        pitch = 4 * (13 + int(best))
        for x in [c - pitch, c + pitch]:
            openings.append(["panel", x - 44, y, x + 44, y + 236])
    elif max(single, wide) > 0.35 and max(single, wide) > pair[best].mean() + 0.08:
        half = 48 if single > wide else 68
        openings.append(
            ["glazed" if half == 48 else "double", c - half, y, c + half, y + 236]
        )
    return openings


def draw(width, views, part, floors, row=None):
    from neighbourhood import kit_crop, kit_posts

    if floors != 3:
        return
    grid = measure(width, views, part)
    if not grid:
        return
    c = grid["center"]
    size = round(width * 50)
    left, right = c - size, c + size
    top = part["base"]
    decks = balconies(grid, kit_posts.options(width, views))
    if kit_crop.at_risk(decks, views):
        if row is None:
            decks = []
        else:
            if width != row["width"] or [v["id"] for v in views] != [
                v["id"] for v in row["views"]
            ]:
                raise ValueError("Working cameras changed")
            expanded = kit_crop.expand(row)
            decks = balconies(grid, kit_posts.options(width, expanded))
            if kit_crop.at_risk(decks, expanded):
                decks = []
    openings = portals(grid, views, decks)
    if not any(o[2] == grid["heads"][0] for o in openings):
        decks = []
    half = grid["sash"] // 2
    for x in [c - grid["flank"], c + grid["flank"]]:
        for y in grid["heads"]:
            openings.append(["sash", x - half, y, x + half, y + grid["height"]])
    im = kit_drawing.edges(views[0])[0]
    plan = {
        "wall": [left, top, right, 860],
        "openings": openings,
        "decks": decks,
        "brick": kit_drawing.brick(
            im, openings, left // 4, max(0, (top + 400) // 4), right // 4
        ),
        "trim": "#665a50",
        "iron": "#302c28",
        "stone": "#ae9f89",
        "lintel": True,
        "plainLintel": True,
        "posts": True,
    }
    return plan
