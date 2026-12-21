"""Find three-storey window stacks independent of roof shape and municipal height."""

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d


def outer(width, v, h):
    # At quarter scale each pixel is four centimetres. Repeated jambs select
    # the two outer columns, then the shared head and sill lines set heights.
    if not 6.6 <= width <= 11.5:
        return
    nominal = round(50 + 12.5 * width)
    t, step = np.mgrid[21:93, 69:92]
    rows = (t[..., None] + step[..., None] * np.arange(3)).reshape(-1, 3)
    rows = rows[rows[:, 2] <= 245]
    horizontal = cv.blur(h, (19, 1))
    # Retain several alternative levels because lintels can dominate the sill.
    profile = horizontal[:, 25:-25].mean(axis=1)
    score = (profile[rows] + maximum_filter1d(profile, 17)[rows + 46]).mean(axis=1)
    if score.max() < 0.1:
        return
    rows = rows[np.argsort(-score)[:96]]
    jambs = cv.blur(v, (1, 36))[rows + 21].mean(axis=1)
    lintel = horizontal[rows].mean(axis=1)
    sill = maximum_filter1d(horizontal, 17, axis=0)[rows + 46].mean(axis=1)
    fmin = max(48, round(12.5 * width) - 53)
    fmax = round(12.5 * width) - 13
    left, right, radius = np.mgrid[
        nominal - 38 - fmax : nominal + 39 - fmin,
        nominal - 38 + fmin : nominal + 39 + fmax,
        10:24,
    ]
    valid = (
        (left - radius >= 3)
        & (right + radius < v.shape[1] - 3)
        & (right - left >= 2 * fmin)
        & (right - left <= 2 * fmax)
        & (abs(left + right - 2 * nominal) <= 76)
        & (right - left + 2 * radius <= 2 * round(width * 12.5))
    )
    left, right, radius = left[valid], right[valid], radius[valid]
    if not len(left):
        return

    def wing(x):
        return (
            (jambs[:, x - radius] + jambs[:, x + radius]) / 2
            + 0.40 * lintel[:, x]
            + 0.28 * sill[:, x]
        )

    a, b = wing(left), wing(right)
    merit = (
        0.35 * (a + b)
        + 0.30 * np.minimum(a, b)
        - 0.0008 * abs(left + right - 2 * nominal)
    )
    i, j = np.unravel_index(merit.argmax(), merit.shape)
    l, r, w = map(int, (left[j], right[j], radius[j]))
    levels = rows[i]
    xs = np.array([l, r])
    edges = cv.blur(v, (1, 36))[levels[:, None, None] + 21, xs[:, None] + [-w, w]]
    lines = cv.blur(h, (2 * w - 3, 1))
    heads = lines[levels[:, None], xs]
    bases = lines[levels[:, None, None] + np.arange(37, 56), xs[:, None]]
    height = int(bases.mean(axis=(0, 1)).argmax())
    if (
        edges.mean(axis=(0, 2)).min() < 0.23
        or edges.mean() < 0.32
        or heads.mean() < 0.30
        or bases[:, :, height].mean() < 0.24
        or (edges.mean(axis=2) > 0.18).sum() < 5
    ):
        return
    return {
        "center": 2 * (l + r),
        "flank": 2 * (r - l),
        "sash": 8 * w,
        "height": 4 * (height + 37),
        "heads": (levels * 4 - 400).tolist(),
    }


def joint(views, decks):
    """Trace both outer edges over two storeys and require support at both levels."""
    from neighbourhood import block_architect as arch
    from neighbourhood import kit_landing

    if len(decks) != 2 or len(views) < 2 or len({v["id"] for v in views}) != len(views):
        return []
    a, b = decks
    if max(abs(a[j] - b[j]) for j in [0, 1]) > 65 or not 265 <= b[2] - a[2] <= 382:
        return []
    if any(not v["registered"] or v["pose"][2] < 6 for v in views):
        return []
    depths = np.arange(0.84, 2.53, 0.04)[:, None, None]
    fields = [(v, kit_landing.signal(v)) for v in views]
    end_scores = []
    for j, sign in [(0, 1), (1, -1)]:
        edge = round((a[j] + b[j]) / 2)
        xs = np.arange(edge - 100, edge + 101, 2)[None, :, None]
        samples = xs + sign * np.arange(-45, 46, 6)
        levels = []
        for deck in decks:
            votes = []
            inside = []
            for view, (line, post) in fields:
                x, y = arch.project(
                    samples, deck[2], depths, view["pose"], view["shift"]
                )
                u = np.rint(x).astype(int)
                valid = (u.min(axis=-1) >= 0) & (u.max(axis=-1) < line.shape[1])
                u = u.clip(0, line.shape[1] - 1)
                row = np.rint(y + 400).astype(int)
                response = np.maximum.reduce([line[row + i, u] for i in (-8, 0, 8)])
                weight = response[:, :, 9:].mean(axis=-1)
                outside = response[:, :, :7].mean(axis=-1)
                posts = post[row - 48, u[:, :, 8:12]].max(axis=-1)
                votes.append((weight - 0.82 * outside + 0.23 * posts) * valid)
                inside.append(weight * valid)
            levels.append((np.mean(votes, axis=0), np.mean(inside, axis=0)))
        score = sum(p[0] for p in levels) / 2 - 0.0008 * abs(xs[0, :, 0] - edge)
        score[np.minimum(*[p[1] for p in levels]) < 0.24] = -1
        idx = score.argmax(axis=1)
        end_scores.append((score.max(axis=1), xs[0, idx, 0]))
    (left, l), (right, r) = end_scores
    merit = left + right - 0.12 * abs(depths[:, 0, 0] - a[3])
    i = merit.argmax()
    if min(left[i], right[i]) < 0.21 or not 285 <= r[i] - l[i] <= 650:
        return []
    # A bright vertical post cap can imitate a short piece of fascia.
    for deck in decks:
        support = []
        for view, (line, _) in fields:
            cols, at = arch.project(
                np.linspace(l[i] + 50, r[i] - 50, 51),
                deck[2],
                depths[i, 0, 0],
                view["pose"],
                view["shift"],
            )
            u = np.rint(cols).astype(int)
            u = u[(u >= 0) & (u < line.shape[1])]
            if len(u) < 22:
                continue
            row = round(at + 400)
            support.append(line[row - 11 : row + 12, u].mean(axis=1).max())
        if sum(x > 0.20 for x in support) < 2:
            return []
    return [
        [int(l[i]), int(r[i]), d[2], round(float(depths[i, 0, 0]), 2), "plain"]
        for d in decks
    ]


def axis(windows, doors, crest):
    if abs(windows - crest) <= 28 and abs(doors - crest) <= 40:
        return (crest // 4) * 4


def retrace(views, slabs):
    """Use each slab to seed both levels, then check convergence from both ends."""
    if len(slabs) != 2 or any(abs(slabs[0][i] - slabs[1][i]) > 100 for i in (0, 1)):
        return []
    traces = [
        joint(views, [[l, r, level, z, "plain"] for _, _, level, _, _ in slabs])
        for l, r, _, z, _ in slabs
    ]
    if not all(traces):
        return []
    a, b = [d[0] for d in traces]
    if abs(a[3] - b[3]) > 0.25 or max(abs(a[i] - b[i]) for i in (0, 1)) > 25:
        return []
    left, right = [round((a[i] + b[i]) / 2) for i in (0, 1)]
    depth = round((a[3] + b[3]) / 2, 2)
    return [[left, right, h, depth, "plain"] for _, _, h, _, _ in slabs]


def portals(grid, v):
    """Locate an upper pair over a triple using the absence of a central top door."""
    c = grid["center"] // 4
    heads = np.array(grid["heads"]) // 4 + 100
    field = cv.blur(v, (1, 36))[heads[:2] + 21]
    pitches = np.arange(23, min(36, (grid["flank"] - grid["sash"] // 2 - 39) // 4 + 1))
    if not len(pitches):
        return

    def score(mid):
        jambs = field[
            :, np.asarray(mid)[..., None, None] + np.arange(9, 14)[:, None] * [-1, 1]
        ]
        return jambs.mean(axis=-1).max(axis=-1)

    centers = c + np.arange(-10, 11)
    doors = score(centers[:, None, None] + pitches[:, None] * [-1, 1])
    middle = score(centers)
    strengths = doors.mean(axis=(0, 3)) + 0.4 * doors.min(axis=(0, 3))
    merit = (
        strengths
        + (0.36 * middle[1] - 0.7 * middle[0] - 0.012 * abs(centers - c))[:, None]
    )
    i, j = np.unravel_index(merit.argmax(), merit.shape)
    top, landing = middle[:, i]
    outer = doors[:, i, j]
    if (
        merit[i, j] < 0.5
        or outer.min() < 0.16
        or outer.mean() < 0.31
        or top > 0.85 * outer[0].mean()
        or landing < max(0.18, top + 0.025)
    ):
        return
    return int(centers[i] * 4), int(4 * pitches[j])


def entrance(center, head, v, h):
    c = center // 4
    y = (head + 400) // 4
    jambs = cv.blur(v, (1, 32))[y + 25]
    radii = np.arange(12, 24)
    scores = np.minimum(jambs[c - radii], jambs[c + radii])
    i = (scores + 0.005 * radii).argmax()
    width = int(radii[i]) * 4
    floor = h[y + 56 : y + 71, c - 15 : c + 15].mean(axis=1)
    if scores[i] < 0.30 or floor.max() < 0.32:
        return
    base = head + 4 * int(56 + floor.argmax())
    return [
        "double" if width >= 64 else "glazed",
        center - width,
        head,
        center + width,
        base,
    ]


def frontal(views, center):
    """At high obliquity the near stair often leaves the rectified crop."""
    return [
        v
        for v in views
        if abs(v["pose"][0] - (center - 200) / 100) <= 0.84 * v["pose"][2]
    ]


def sidepanes(views, center, base):
    from itertools import pairwise

    from neighbourhood import kit_sidelights

    hits = []
    for a, b in pairwise(views):
        part = kit_sidelights.fit([a, b], center, base)
        if part:
            hits.append(part)
    if len(hits) < 2:
        return
    if any(
        np.ptp([v[k] for v in hits]) > limit
        for k, limit in [("center", 23), ("pitch", 12), ("glass", 19)]
    ):
        return
    return {k: round(float(np.median([v[k] for v in hits]))) for k in hits[0]}


def draw(width, views, roof, *, colonnade=False, crest=None):
    from neighbourhood import kit_drawing, kit_landing, kit_sidelights, kit_turn

    if (
        len(views) < 4
        or len({v["id"] for v in views}) != len(views)
        or not all(v["registered"] for v in views)
    ):
        return None, "camera support"
    images, dx, dy = map(np.stack, zip(*(kit_drawing.edges(v) for v in views)))
    v, h = [
        np.percentile(maximum_filter1d(x, 3, axis=axis), 60, axis=0).astype("f")
        for x, axis in [(dx, 2), (dy, 1)]
    ]
    grid = outer(width, v, h)
    if not grid:
        return None, "no repeated window rows"
    pair = portals(grid, v)
    if not pair:
        normal = frontal(views, grid["center"])
        if len(normal) >= 3:
            visible = np.stack([kit_drawing.edges(view)[1] for view in normal])
            pair = portals(
                grid,
                np.percentile(maximum_filter1d(visible, 3, axis=2), 70, axis=0).astype(
                    "f"
                ),
            )
    if not pair:
        return None, "inconsistent door rhythm"
    c, p = pair
    if crest:
        c = axis(grid["center"], c, crest["center"])
        if c is None:
            return None, "uncertain centre line"
        roof = crest["base"]
    heads = grid["heads"]
    radius = round(width * 50)
    if roof is None or not 50 <= heads[0] - roof <= 260:
        return None, "uncertain roof"
    wall = [c - radius, roof, c + radius, 860]
    if colonnade:
        from neighbourhood import kit_colonnade

        hit = kit_colonnade.fit(views, c, heads)
        if not hit:
            return None, "unconfirmed square columns or slabs"
        decks, columns = hit
    else:
        slabs = kit_landing.fit(views, wall, heads[:2])
        decks = retrace(views, slabs) if crest else joint(views, slabs)
    if (
        not decks
        or decks[0][0] > c - p - 32
        or decks[0][1] < c + p + 32
        or min(decks[0][0] - wall[0], wall[2] - decks[0][1]) < 0
    ):
        return None, "uncertain balcony edges"
    # A mullion can be stronger than an outer jamb. Refit both sides together.
    field = cv.blur(v, (1, 34))[np.array(heads) // 4 + 122].mean(axis=0)
    f, w = np.mgrid[grid["flank"] // 4 - 6 : grid["flank"] // 4 + 7, 10:24]
    a = c // 4 - f
    b = c // 4 + f
    good = (
        (f - w > p // 4 + 11)
        & (a - w > 0)
        & (b + w < len(field))
        & (4 * (f + w) <= radius)
    )
    if not good.any():
        return None, "window clearance"
    f, w, a, b = (x[good] for x in (f, w, a, b))
    merit = (
        (field[a - w] + field[a + w] + field[b - w] + field[b + w]) / 4
        + 0.007 * w
        - 0.01 * abs(f - grid["flank"] / 4)
    )
    best = merit.argmax()
    flank = int(4 * f[best])
    half = int(4 * w[best])
    openings = []
    for x in (c - flank, c + flank):
        for y in heads:
            openings.append(
                [
                    "pair" if half >= 62 else "sash",
                    x - half,
                    y,
                    x + half,
                    y + grid["height"],
                ]
            )
    for i, positions in enumerate([[c - p, c + p], [c - p, c, c + p]]):
        for x in positions:
            openings.append(["glazed", x - 43, heads[i], x + 43, decks[i][2]])
    entry = entrance(c, heads[2], v, h)
    if entry:
        openings.append(entry)
    im = np.percentile(images, 65, axis=0).astype("uint8")
    l, t, r, _ = wall
    plan = {
        "wall": wall,
        "decks": decks,
        "openings": openings,
        "brick": kit_drawing.brick(
            im, openings, max(0, l // 4), max(0, (t + 400) // 4), r // 4
        ),
        "trim": "#a29d93",
        "stone": "#b1a28c",
        "iron": "#383431",
        "posts": True,
        "lintel": True,
        "plainLintel": True,
        "transoms": True,
    }
    if entry and entry[0] == "double":
        part = sidepanes(views, c, entry[4]) or kit_sidelights.detect(
            plan, views[:2], decks
        )
        if part:
            plan = kit_sidelights.apply(plan, part)
    if crest:
        return plan, None
    if colonnade:
        return plan | {"columns": columns}, None
    normal = frontal(views, c)
    ranking = kit_turn.rank(decks[1], normal) if len(normal) >= 2 else []
    if (
        len(ranking) > 1
        and ranking[0]["score"] > max(0.12, ranking[1]["score"] * 1.10)
        and ranking[0]["flight"][2][-1][1] > max(o[-1] for o in openings)
        and wall[0] - 12 <= ranking[0]["flight"][2][-1][0] <= wall[2] + 12
    ):
        plan = kit_turn.attach(plan, ranking[0])
    return plan, None
