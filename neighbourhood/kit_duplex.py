"""Fit two vertically aligned entrance bays between repeated window columns."""

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import kit, kit_drawing


def fields(views):
    (_, a, b), (_, c, d) = map(kit_drawing.edges, views)

    def merge(v, w, axis):
        # A parked truck can cover a whole wing in one camera.
        u = kit_drawing.consensus(v, w, axis)
        return maximum_filter1d(0.42 * u + 0.58 * np.maximum(v, w), 3, axis=axis)

    return merge(a, c, 1), merge(b, d, 0)


def responses(v, h, tops, widths):
    sides = cv.blur(v, (1, 29))[tops + 17]
    top = maximum_filter1d(h, 5, axis=0)[tops]
    bottom = maximum_filter1d(h, 17, axis=0)[tops + 40]
    scores = []
    for w in widths:
        left = np.roll(sides, w, axis=1)
        right = np.roll(sides, -w, axis=1)
        score = 0.45 * np.minimum(left, right) + 0.22 * (left + right)
        score += 0.55 * cv.blur(top, (2 * w - 3, 1)) + 0.38 * cv.blur(
            bottom, (2 * w - 3, 1)
        )
        score[:, : w + 1] = score[:, -w - 1 :] = 0
        scores.append(score)
    return np.stack(scores)


def search(width, v, h, crest=None):
    heads = np.arange(120, 178, 2)
    pace = np.arange(63, 92, 2)
    upper, lower = np.meshgrid(heads, pace, indexing="ij")
    lower = upper + lower
    ok = (lower >= 205) & (lower <= 244)
    upper, lower = upper[ok], lower[ok]
    axis = round(50 + width * 12.5)
    c, d = np.mgrid[axis - 49 : axis + 50, 39:69]
    keep = (c - d > 14) & (c + d < v.shape[1] - 14)
    c, d = c[keep], d[keep]
    if not len(c):
        return
    tops = np.arange(120, 245)
    widths = range(9, 20)
    evidence = responses(v, h, tops, widths)
    doors = responses(v, h, tops, range(9, 16)).max(axis=0)
    u, l = upper - 120, lower - 120
    # Fit the same width to all four outer windows in a single row pair.
    wing = (evidence[:, u] + evidence[:, l]) * 0.5
    best = np.zeros((len(u), len(c)), np.float32)
    sizes = np.zeros_like(best, dtype=np.int16)
    for w, m in zip(widths, wing, strict=True):
        a, b = m[:, c - d], m[:, c + d]
        score = 0.4 * (a + b) + 0.2 * np.minimum(a, b)
        sizes[score > best] = w
        best = np.maximum(score, best)
    score = best + 0.19 * (doors[u] + doors[l])[:, c]
    score -= 0.0022 * abs(c - axis) + 0.001 * abs(d - 51)
    if crest:
        score -= 0.024 * abs(c - crest["center"] / 4)
    i, j = np.unravel_index(score.argmax(), score.shape)
    center, span, w = int(c[j]), int(d[j]), int(sizes[i, j])
    if not w:
        return
    windows = np.array([center - span, center + span])
    levels = np.array([upper[i], lower[i]])

    def jambs(centres, half):
        return cv.blur(v, (1, 29))[
            levels[:, None, None] + 17, centres[:, None] + [-half, half]
        ]

    lines = cv.blur(h, (2 * w - 3, 1))
    # Recenter the lintel inside its edge band before measuring window height.
    for j, y in enumerate(levels):
        profile = lines[y - 5 : y + 6, windows].mean(axis=1)
        levels[j] += (
            round(float(np.mean(np.flatnonzero(profile >= 0.95 * profile.max())))) - 5
        )
    main = jambs(windows, w)
    lintel = lines[levels[:, None], windows]
    sills = lines[levels[:, None, None] + np.arange(30, 53), windows[:, None]]
    profile = sills.mean(axis=(0, 1))
    height = round(float(np.mean(np.flatnonzero(profile >= 0.95 * profile.max())))) + 30
    middle = np.stack([jambs(np.array([center]), a) for a in range(9, 16)])[:, :, 0, :]
    mid = middle.mean(axis=2).max(axis=0)
    paired = np.stack([jambs(np.array([center]), a) for a in range(22, 30)])[:, :, 0, :]
    joint = cv.blur(v, (1, 29))[levels + 17, center - 4 : center + 5].max(axis=1)
    mid = np.maximum(mid, np.minimum(paired.min(axis=2).max(axis=0), joint))
    return {
        "center": 4 * center,
        "span": 4 * span,
        "sash": 8 * w,
        "heads": (4 * levels - 400).tolist(),
        "height": 4 * height,
        "jambs": main.mean(axis=2).astype(float).round(3).tolist(),
        "doors": mid.astype(float).round(3).tolist(),
        "tops": round(float(lintel.mean()), 3),
        "sills": round(float(sills[:, :, height - 30].mean()), 3),
    }


def measure(width, views, crest=None):
    if (
        not 4 <= width <= 9
        or kit.reason(views, width)
        or any(v["image"].shape[0] != 1360 or v["pose"][2] < 6 for v in views)
    ):
        return
    if views[0]["image"].shape != views[1]["image"].shape:
        return
    grid = search(width, *fields(views), crest)
    if (
        not grid
        or min(grid["doors"]) < 0.38
        or grid["tops"] < 0.2
        or grid["sills"] < 0.21
        or np.mean(grid["jambs"]) < 0.29
    ):
        return
    return grid


def portals(grid, v):
    center = grid["center"] // 4
    openings = []
    for i, head in enumerate(grid["heads"]):
        y = (head + 400) // 4
        edge = v[y + 4 : y + 43].mean(axis=0)
        # Each storey can have a different entrance position or number of doors.
        x, w = np.mgrid[center - 10 : center + 11, 10:16]
        support = (edge[x - w] + edge[x + w]) * 0.5 - 0.018 * abs(x - center)
        ii, jj = np.unravel_index(support.argmax(), support.shape)
        a, b = int(x[ii, jj]), int(w[ii, jj])
        offset, half = np.mgrid[center - 4 : center + 5, 23:29]
        flanks = np.stack([edge[offset - half], edge[offset + half]])
        joint = maximum_filter1d(edge, 7)[offset]
        score = (
            0.55 * flanks.min(axis=0)
            + 0.25 * flanks.mean(axis=0)
            + 0.2 * joint
            - 0.02 * abs(offset - center)
        )
        k, m = np.unravel_index(score.argmax(), score.shape)
        kind = "glazed" if i == 0 else "panel"
        if (
            joint[k, m] > 0.42
            and score[k, m] > 0.56
            and score[k, m] > support[ii, jj] - 0.05
        ):
            a = int(offset[k, m])
            pitch = 2 * int(half[k, m])
            for c in (4 * a - pitch, 4 * a + pitch):
                openings.append([kind, c - pitch + 5, head, c + pitch - 5, head + 218])
        else:
            openings.append([kind, 4 * (a - b), head, 4 * (a + b), head + 218])
    return openings


def draw(width, views, floors, height, crest=None):
    if floors != 2:
        return
    grid = measure(width, views, crest)
    if not grid:
        return
    c = grid["center"]
    span = grid["span"]
    half = grid["sash"] // 2
    v, h = fields(views)
    openings = portals(grid, v)
    for x in (c - span, c + span):
        for head in grid["heads"]:
            openings.append(
                [
                    "pair" if half >= 62 else "sash",
                    x - half,
                    head,
                    x + half,
                    head + grid["height"],
                ]
            )
    radius = max(round(width * 50), round(1.53 * span), span + half + 42)
    l, r = c - radius, c + radius
    a, b = max(0, l // 4), min(h.shape[1], r // 4)
    # Estimate masonry from the view with the clearest window edges.
    pairs = [kit_drawing.edges(w) for w in views]
    im = max(pairs, key=lambda p: p[1][150:282, a:b].mean())[0]
    roof = kit_drawing.roof(im, h, a, b, height)
    roof = min(roof, (grid["heads"][0] + 400) // 4 - 20)
    plan = {
        "wall": [l, roof * 4 - 400, r, 860],
        "openings": openings,
        "decks": [],
        "brick": kit_drawing.brick(im, openings, a, roof, b),
        "trim": "#d0c6b7",
        "iron": "#403838",
        "stone": "#b6aaa0",
        "posts": True,
    }
    deck = landing(grid, views)
    if (
        deck
        and l <= deck[0] < deck[1] <= r
        and all(deck[0] <= o[1] < o[3] <= deck[1] for o in openings if o[0] == "glazed")
    ):
        plan["decks"].append(deck)
        for o in openings:
            if o[0] == "glazed":
                o[4] = deck[2]
        # A horizontal fascia can outscore the lintel underneath it.
        if grid["heads"][1] < deck[2] + 45:
            lo = (deck[2] + 445) // 4
            hi = (deck[2] + 510) // 4
            wings = np.array([c - span, c + span]) // 4
            profile = cv.blur(h, (2 * (half // 4) - 3, 1))[lo:hi, wings].mean(axis=1)
            offset = 4 * (lo + int(profile.argmax())) - 400 - grid["heads"][1]
            if profile.max() > 0.25:
                for o in openings:
                    if o[2] == grid["heads"][1]:
                        o[2] += offset
                        o[4] += offset
    if crest:
        from neighbourhood import kit_parapet

        plan = kit_parapet.apply(plan, crest) or plan
    return plan


def rail_field(view):
    gray = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY)
    gray = cv.GaussianBlur(gray, (7, 7), 1.8).astype("f")
    x, y = [np.abs(cv.Sobel(gray, -1, i, 1 - i) / 8) for i in (1, 0)]
    post = cv.blur(np.clip((x - 0.35 * y - 0.6) / 6, 0, 1), (1, 74))
    post = cv.dilate(post, np.ones((1, 15), np.uint8))
    line = np.clip((y - 0.45 * x - 0.5) / 6, 0, 1)
    line = cv.dilate(line, np.ones((9, 1), np.uint8))
    return post, np.pad(line.cumsum(axis=1, dtype=float), ((0, 0), (1, 0)))


def edge_support(view, field, x, c, y, z):
    from neighbourhood import block_architect as arch

    edge, integral = field
    u, v = arch.project(x, y, z, view["pose"], view["shift"])
    mid, _ = arch.project(c, y, z, view["pose"], view["shift"])
    u, mid, j = [np.rint(a).astype(int) for a in (u, mid, v + 400)]
    outside = u + np.sign(x - c) * 55
    ok = (outside > 0) & (outside < edge.shape[1]) & (mid > 0) & (mid < edge.shape[1])

    def band(a, b):
        return (integral[j, b] - integral[j, a]) / np.maximum(1, b - a)

    u, mid, outside = [a.clip(0, edge.shape[1] - 1) for a in (u, mid, outside)]
    inside = band(np.minimum(u, mid), np.maximum(u, mid))
    beyond = band(np.minimum(u, outside), np.maximum(u, outside))
    post = edge[j - 47, u]
    return np.where(ok, 0.68 * inside + 0.32 * post - 0.31 * beyond, 0)


def landing(grid, views):
    c = grid["center"]
    top = grid["heads"][0]
    fields = [rail_field(v) for v in views]
    y, z = np.mgrid[top + 178 : top + 258 : 3, 76:237:4]
    y, z = y.ravel()[:, None], z.ravel()[:, None] / 100
    xs = []
    ratings = []
    for sign in (-1, 1):
        x = c + sign * np.arange(84, grid["span"] + 141, 6)
        votes = np.stack(
            [edge_support(v, f, x, c, y, z) for v, f in zip(views, fields, strict=True)]
        )
        score = 0.6 * votes.mean(axis=0) + 0.4 * votes.min(axis=0)
        best = score.argmax(axis=1)
        xs.append(x[best])
        ratings.append(votes[:, np.arange(len(y)), best])
    support = np.stack(ratings)
    scores = support.mean(axis=(0, 1)) + 0.25 * support.min(axis=(0, 1))
    best = scores.argmax()
    if scores[best] < 0.4 or support[:, :, best].min() < 0.4:
        return
    l, r = [int(side[best]) for side in xs]
    return [l, r, int(y[best, 0]), float(z[best, 0]), "plain"]
