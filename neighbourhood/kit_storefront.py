"""Measure repeated upper windows and transomed display bays on two-storey façades."""

from itertools import pairwise, product

import numpy as np
from scipy.ndimage import maximum_filter1d
from scipy.signal import find_peaks

from neighbourhood import kit
from neighbourhood import kit_drawing as drawing


def ribbons(vertical, horizontal, top, bottom, pitches, l, r):
    """A bay contains two mullions and two jambs between a lintel and sill."""
    lines = vertical[top + 3 : bottom - 3].mean(axis=0)
    strength = 0.64 * lines + 0.36 * maximum_filter1d(lines, 5)
    bars = horizontal[[top, bottom]]
    integral = np.c_[np.zeros(2), bars.cumsum(axis=1)]
    xs, p = np.mgrid[l:r, min(pitches) : max(pitches) + 1]
    valid = xs + 3 * p < r
    x, p = xs[valid], p[valid]
    end = x + 3 * p
    columns = strength[x[:, None] + p[:, None] * np.arange(4)]
    edges = (integral[:, end] - integral[:, x]) / (3 * p)
    votes = (
        0.58 * columns.mean(axis=1)
        + 0.18 * columns.min(axis=1)
        + 0.24 * edges.mean(axis=0)
    )
    ranked = np.argsort(-votes)
    result = []
    for i in ranked:
        if votes[i] < 0.27:
            break
        if columns[i].min() < 0.095 or min(edges[:, i]) < 0.1:
            continue
        if any(abs(x[i] - a) < 9 and abs(end[i] - b) < 9 for _, a, b in result):
            continue
        result.append((float(votes[i]), int(x[i]), int(end[i])))
        if len(result) >= 14:
            break
    return result


def levels(h, low, high):
    return [
        int(i) for i in find_peaks(h, distance=6, height=0.12)[0] if low <= i <= high
    ]


def upper(v, h, roof, l, r):
    width = r - l
    profile = h[:, l:r].mean(axis=1)
    heads = levels(profile, roof + 18, min(roof + 88, 162))
    feet = levels(profile, roof + 54, 194)
    choices = []
    for t, b in product(heads, feet):
        if not 34 <= b - t <= 62:
            continue
        groups = ribbons(
            v, h, t, b, range(12, 31), max(5, l - 14), min(v.shape[1] - 5, r + 22)
        )
        for (s, a, c), (u, d, e) in product(groups, repeat=2):
            if c + 18 > d or abs(c - a - e + d) > 6 or min(s, u) < 0.34:
                continue
            if (
                abs((a + e - l - r) / 2) > 0.18 * width
                or not 0.52 * width < e - a < 1.03 * width
            ):
                continue
            score = s + u - 0.001 * abs(a + e - l - r)
            choices.append((score, [(a, c), (d, e)], t, b))
    return max(choices, default=None)


def entrances(v, display, l, r):
    _, a, b = display
    # A glazed leaf with a sidelight has a closer spacing than a display bay.
    field = 0.65 * v + 0.35 * maximum_filter1d(v, 5)
    out = []
    for side, edge in [(-1, a), (1, b)]:
        best = None
        for gap in [0, *range(14, 59)]:
            start = edge + side * gap
            for w in range(30, 47):
                end = start + side * w
                if not l <= end <= r:
                    continue
                center = start + side * w // 2
                mid = field[center - 4 : center + 5].max()
                vote = (
                    0.36 * field[start]
                    + 0.36 * field[end]
                    + 0.28 * mid
                    + (0.05 if gap == 0 else 0)
                )
                if min(mid, field[end], field[start]) < 0.17:
                    continue
                if not best or vote > best[0]:
                    best = (float(vote), min(start, end), max(start, end), gap)
        if not best:
            return
        out.append(best)
    if sum(p[-1] == 0 for p in out) != 1:
        return
    return out


def transom(cover, windows):
    inside = np.concatenate([cover[l:r] for _, l, r in windows])
    piers = [cover[a[2] : b[1]] for a, b in pairwise(windows) if b[1] > a[2]]
    return float(inside.mean() - np.concatenate(piers).mean())


def lower(v, h, foot, l, r):
    profile = h[:, l:r].mean(axis=1)
    heads = levels(profile, max(189, foot + 15), 236)
    bases = levels(profile, 276, 308)
    options = []
    for top, base in product(heads, bases):
        if not 58 <= base - top <= 106:
            continue
        cross = levels(profile, top + 10, top + 24)
        if not cross:
            continue
        bar = max(cross, key=lambda j: profile[j])
        cover = h[bar - 2 : bar + 3].max(axis=0)
        groups = ribbons(
            v, h, top, base, range(24, 41), max(l - 12, 4), min(v.shape[1] - 5, r + 23)
        )
        lines = v[top + 4 : base - 5].mean(axis=0)
        for display in groups:
            s, a, b = display
            if s < 0.32:
                continue
            for u, d, e in groups:
                if u < 0.32 or not 10 <= d - b <= 49 or abs(b - a - e + d) > 6:
                    continue
                if abs((a + e - l - r) / 2) > 0.13 * (r - l) or e - a < 0.63 * (r - l):
                    continue
                score = (s + u) / 2 + 0.18 * profile[bar] + 0.11 * profile[top]
                windows = [("wide", a, b), ("wide", d, e)]
                options.append(
                    (
                        float(score) + 0.34 * transom(cover, windows),
                        windows,
                        top,
                        bar,
                        base,
                    )
                )
            gates = entrances(
                lines, display, max(l - 14, 5), min(v.shape[1] - 5, r + 23)
            )
            if gates:
                (p, x, y, _), (q, j, k, _) = gates
                if abs((x + k - l - r) / 2) > 0.13 * (r - l) or k - x < 0.65 * (r - l):
                    continue
                score = (
                    0.55 * s
                    + 0.225 * (p + q)
                    + 0.18 * profile[bar]
                    + 0.11 * profile[top]
                )
                windows = [("side", x, y), ("wide", a, b), ("side", j, k)]
                options.append(
                    (
                        float(score) + 0.34 * transom(cover, windows),
                        windows,
                        top,
                        bar,
                        base,
                    )
                )
    return max(options, default=None)


def measure(width, views, floors, height):
    if floors != 2 or not 8 <= width <= 16 or kit.reason(views, width):
        return
    if (
        any(v["image"].shape[0] != 1360 for v in views)
        or views[0]["image"].shape != views[1]["image"].shape
    ):
        return
    (im, v1, h1), (other, v2, h2) = map(drawing.edges, views)
    v = drawing.consensus(v1, v2, 1)
    h = drawing.consensus(h1, h2, 0)
    l, r = 50, min(round(50 + width * 25), v.shape[1] - 15)
    roof = drawing.roof(im, h, l, r, height)
    high = upper(v, h, roof, l, r)
    if not high:
        return
    low = lower(v, h, high[3], l, r)
    if not low:
        return
    return high, low, roof, im, other, v, h


def narrow(v, h, right, t, b):
    vertical = v[t + 3 : b - 3].mean(axis=0)
    caps = h[[t, b]]
    choices = []
    for x in range(max(5, right - 56), right - 25):
        for y in range(x + 15, min(right - 12, x + 28)):
            lintel, sill = np.mean(caps[:, x:y], axis=1)
            if min(vertical[x], vertical[y]) < 0.19 or min(lintel, sill) < 0.14:
                continue
            score = vertical[x] + vertical[y] + lintel + sill
            choices.append((float(score), x, y))
    return max(choices, default=None)


def limits(v, h, roof, head, foot, top, span, left, right):
    edges = np.sqrt(
        v[roof + 4 : head - 4].mean(axis=0) * v[foot + 3 : top - 2].mean(axis=0)
    )
    points = find_peaks(edges, distance=6, height=0.04)[0]
    roofline = h[roof - 4 : roof + 5].max(axis=0)

    def boundary(x, a, b):
        options = []
        for p in points:
            if a <= p <= b:
                support = roofline[p : p + 10] if x == 50 else roofline[p - 10 : p]
                score = edges[p] + 0.15 * support.mean() - 0.0025 * abs(p - x)
                options.append((float(score), int(p)))
        return max(options, default=(0, int(np.clip(x, a, b))))[1]

    return boundary(50, 5, left - 7), boundary(
        span + 50, right + 7, min(span + 93, len(edges) - 2)
    )


def bottom(v, h, kind, x, y, base):
    profile = h[:, x:y].mean(axis=1)
    if kind == "side":
        if v[base + 2 : base + 10, x:y].mean() > 0.07:
            marks = levels(profile, base + 5, min(base + 20, 311))
            if marks and profile[marks[0]] > 0.28:
                return marks[0]
    else:
        grid = np.rint(np.linspace(x, y, 4)).astype(int)
        if v[base + 2 : base + 14, grid].mean() > 0.28:
            marks = levels(profile, base + 11, min(base + 26, 310))
            if marks and profile[marks[0]] > 0.27:
                return marks[0]
    return base


def paint(images, left, right, top, base, holes):
    valid = np.zeros(images[0].shape[:2], bool)
    valid[top + 3 : base - 3, left + 3 : right - 3] = True
    for _, a, t, b, u in holes:
        valid[t - 2 : u + 2, a - 2 : b + 2] = False
    if not valid.any():
        return "#9a8675"
    tones = np.vstack([im[valid] for im in images])
    return "#{:02x}{:02x}{:02x}".format(*np.median(tones, axis=0)[::-1].astype(int))


def draw(width, views, floors, height):
    fit = measure(width, views, floors, height)
    if not fit:
        return
    (_, windows, t, b), (_, fronts, head, bar, base), roof, im, other, v, h = fit
    upper = [("wide", a, t, c, b) for a, c in windows]
    extra = narrow(v, h, windows[0][0], t, b)
    if extra:
        upper.insert(0, ("sash", extra[1], t, extra[2], b))
    lower = [(k, x, head, y, bottom(v, h, k, x, y, base)) for k, x, y in fronts]
    holes = upper + lower
    left, right = limits(
        v,
        h,
        roof,
        t,
        b,
        head,
        round(25 * width),
        min(o[1] for o in holes),
        max(o[3] for o in holes),
    )
    course = h[:, left:right].mean(axis=1)
    strips = levels(course, max(b + 10, head - 26), head - 8)
    belt = max(strips, key=lambda j: course[j]) if strips else head
    if course[belt] < 0.43:
        belt = head
    brick = paint([im, other], left, right, roof, belt, holes)
    stone = paint([im, other], left, right, belt, 310, holes)
    trim = "#c9c5b6"
    dark = "#403d3b"
    details = []

    def cladding(a, y, c, z, color, depth=8):
        if c > a and z > y:
            details.append(
                [
                    2 * (a + c),
                    2 * (y + z) - 400,
                    4 * (c - a),
                    4 * (z - y),
                    depth / 2,
                    depth,
                    color,
                ]
            )

    cladding(left, belt, right, head, stone)
    cladding(left, belt - 2, right, belt, dark, 12)
    cladding(left, roof, right, roof + 2, dark, 12)
    last = left
    for kind, a, _, c, z in lower:
        cladding(last, head, a, 315, stone)
        cladding(a, z, c, 315, stone)
        if kind == "wide" and z > base:
            for j in range(3):
                step = (c - a) / 3
                cladding(
                    a + j * step + 1, base + 1, a + (j + 1) * step - 1, z - 1, dark, 6
                )
        cladding(a, bar - 1, c, bar + 1, trim, 6)
        last = c
    cladding(last, head, right, 315, stone)
    return {
        "wall": [4 * left, 4 * roof - 400, 4 * right, 860],
        "openings": [
            [kind, 4 * x, 4 * y - 400, 4 * r, 4 * z - 400] for kind, x, y, r, z in holes
        ],
        "brick": brick,
        "stone": stone,
        "iron": dark,
        "trim": trim,
        "lintel": False,
        "panes": {"wide": [1, 1, 1]},
        "details": details,
        "decks": [],
        "sashColors": ["#474950"] * len(upper) + ["#687075"] * len(lower),
        "glass": "#454645",
    }
