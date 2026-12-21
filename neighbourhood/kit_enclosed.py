"""Fit a glazed, two-column stair tower over a lobby from registered elevations."""

import itertools

import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d

NAME = "Enclosed stairwell"
DOORS = {"side", "twin", "double", "panel", "glazed", "wood", "light", "dark", "solid"}


def candidates(plan):
    for _, left, top, right, bottom in plan["openings"]:
        w, h = right - left, bottom - top
        if not (90 <= w <= 280 and 340 <= h <= 850 and h > 2.2 * w):
            continue
        for kind, a, b, c, _ in plan["openings"]:
            if (
                kind in DOORS
                and 0 <= b - bottom <= 190
                and abs(a + c - left - right) < 0.52 * w
            ):
                yield left, top, right, bottom
                break


def bars(patch):
    """Robust brightness contrast across thin painted frame members."""
    image = gaussian_filter1d(patch, 2, axis=0)
    response = np.zeros(len(image))
    response[10:-10] = np.median(
        image[10:-10] - 0.5 * (image[20:] + image[:-20]), axis=1
    )
    return np.maximum(response, 0)


def profiles(rect, view):
    left, top, right, bottom = rect
    dx, dy = np.rint(view["shift"]).astype(int)
    a, b, c, d = left + dx, top + 400 + dy, right + dx, bottom + 400 + dy
    img = view["image"]
    if a < 0 or b < 28 or d + 28 > img.shape[0] or c > img.shape[1]:
        return None
    patch = img[b - 28 : d + 28, a:c].astype(float)
    grey = patch.mean(axis=2)
    return bars(grey[:, 15:-15]), bars(grey[36:-36].T), patch


def grid(signal, h):
    """Compare equally spaced rows and layouts with a solid landing strip."""
    broad = maximum_filter1d(signal, 11)
    best = None
    start, end, gap = np.meshgrid(
        28 + np.arange(-15, 16, 3), 28 + h + np.arange(-15, 16, 3), np.arange(24, 46, 3)
    )
    start, end, gap = [a.ravel() for a in (start, end, gap)]
    for n in range(4, 10):
        if not 60 <= h / n <= 116:
            continue
        for landing in range(n):
            size = gap if landing else np.zeros_like(gap)
            step = (end - start - size) / n
            points = start[:, None] + step[:, None] * np.arange(n + 1)
            if landing:
                points[:, landing + 1 :] += size[:, None]
                points = np.insert(
                    points, landing + 1, points[:, landing] + size, axis=1
                )
            idx = points.round().astype(int)
            score = (0.55 * broad[idx] + 0.45 * signal[idx]).mean(axis=1)
            score -= 0.001 * (abs(28 - start) + abs(28 + h - end))
            if landing:
                score -= 0.025
            winner = score.argmax()
            if best is None or best[0] < score[winner]:
                best = (score[winner], idx[winner])
    if best is None:
        return None
    return [int(p + np.argmax(signal[p - 7 : p + 8]) - 7) for p in best[1]]


def accent(rect, views):
    """Check whether masonry above the glass is darker than both flanks."""
    left, top, right, _ = rect
    contrast = []
    for v in views:
        dx, dy = np.rint(v["shift"]).astype(int)
        a, b, c = left + dx, top + dy + 400, right + dx
        im = v["image"]
        if a < 40 or b < 65 or c + 40 > im.shape[1]:
            return False
        row = im[b - 64 : b - 22].astype(float).mean(axis=2)
        contrast.append(
            min(np.median(row[:, a - 36 : a - 5]), np.median(row[:, c + 5 : c + 36]))
            - np.median(row[:, a + 15 : c - 15])
        )
    return bool(min(contrast) > -5 and np.mean(contrast) > 13)


def prior_bars(plan, rect):
    left, top, right, bottom = rect
    return [
        d[:2] + [d[4]]
        for d in plan.get("details", [])
        if left <= d[0] <= right
        and top < d[1] < bottom
        and right - left - 12 <= d[2] <= right - left + 5
        and d[3] < 15
        and d[4] <= 10
    ]


def fit(plan, width, views):
    if (
        len(views) != 2
        or any(not v["registered"] for v in views)
        or views[0]["id"] == views[1]["id"]
        or abs(views[0]["pose"][0] - views[1]["pose"][0]) < 1
    ):
        return None
    matches = []
    for rect in candidates(plan):
        pair = [profiles(rect, v) for v in views]
        if any(p is None for p in pair):
            continue
        left, top, right, bottom = rect
        mid = (right - left) // 2
        halves = np.array([p[1][mid - 18 : mid + 19] for p in pair])
        if min(halves.max(axis=1)) < 15 or abs(np.diff(halves.argmax(axis=1))[0]) > 13:
            continue
        centre = int(left + mid - 18 + np.sqrt(halves).sum(axis=0).argmax())
        levels = np.array([p[0] for p in pair])
        signal = np.log1p(levels / 15).mean(axis=0) / 2
        indices = grid(signal, bottom - top)
        if not indices:
            continue
        # A broad landing strip can contain a highlight. Use the lower
        # glass boundary rather than the brightest part of the metal panel.
        for i, span in enumerate(np.diff(indices)):
            if span >= 54:
                continue
            grey = np.mean(
                [np.median(p[2][:, 15:-15].mean(axis=2), axis=1) for p in pair], axis=0
            )
            start = indices[i] + 24
            end = indices[i] + 48
            if end + 6 >= len(grey):
                continue
            edge = grey[start - 5 : end - 5] - grey[start + 5 : end + 5]
            if edge.max() > 18:
                indices[i + 1] = int(start + edge.argmax() - 4)
        support = maximum_filter1d(levels, 9, axis=1)[:, indices]
        counts = (support >= 13).sum(axis=1)
        if min(counts) < max(3, len(indices) // 2):
            continue
        rows = [y + top - 28 for y in indices]
        confidence = round(float(np.mean(counts) / len(rows)), 2)
        colors = []
        for lo, hi in itertools.pairwise(indices):
            row = []
            for l, r in [(0, centre - left), (centre - left, right - left)]:
                rgb = np.median(
                    pair[0][2][lo + 6 : hi - 6, l + 6 : r - 6], axis=(0, 1)
                )[::-1]
                tone = 0.43 * np.clip(rgb, 30, 158) + 0.57 * np.array([75, 80, 88])
                row.append(
                    "#{:02x}{:02x}{:02x}".format(*tuple(tone.round().astype(int)))
                )
            colors.append(row)
        landing = [b - a for a, b in itertools.pairwise(rows) if b - a < 54]
        params = {
            "Bay width": f"{(right - left) / 100:.2f} m",
            "Glazing height": f"{(rows[-1] - rows[0]) / 100:.2f} m",
            "Pane grid": f"2 × {len(rows) - 1 - len(landing)}",
        }
        if landing:
            params["Landing band"] = f"{landing[0]} cm"
        matches.append(
            {
                "accent": accent(rect, views),
                "prior": prior_bars(plan, rect),
                "name": NAME,
                "description": "Glazing above the lobby. Two photographs constrain the centre bar and crossbars. The stair behind the glass is hidden.",
                "parameters": params,
                "bounds": [
                    (left - 200) / 100 - width / 2,
                    (860 - bottom) / 100,
                    -0.12,
                    (right - 200) / 100 - width / 2,
                    (860 - top) / 100,
                    0.14,
                ],
                "confidence": confidence,
                "rect": list(rect),
                "rows": rows,
                "centre": centre,
                "colors": colors,
            }
        )
    return max(matches, key=lambda f: f["confidence"], default=None)


def apply(plan, width, fit):
    left, top, right, bottom = fit["rect"]
    for o in plan["openings"]:
        if o[1:] == fit["rect"]:
            o[0] = "stair"
    plan["details"] = [
        d
        for d in plan.get("details", [])
        if not (
            left <= d[0] <= right
            and top - 5 <= d[1] <= bottom + 5
            and d[2] <= right - left + 5
            and d[4] <= 10
        )
    ]


def decorate(model, plan, width, fit):
    left, top, right, bottom = fit["rect"]

    def inside(b):
        x, y, z = b[:3]
        return (
            left <= 200 + 100 * (width / 2 - x) <= right
            and top <= 860 - 100 * y <= bottom
            and -0.14 <= z <= 0.04
        )

    boxes = model["boxes"]
    boxes[:] = [b for b in boxes if not inside(b)]

    def box(a, b, c, d, z, depth, tint):
        boxes.append(
            [
                width / 2 - ((a + c) / 2 - 200) / 100,
                (860 - (b + d) / 2) / 100,
                z / 100,
                (c - a) / 100,
                (d - b) / 100,
                depth / 100,
                tint,
            ]
        )

    rows = fit["rows"]
    mid = fit["centre"]
    frame = "#d9d8ca"
    box(left, top, right, bottom, -10, 5, "#333537")
    for i, (a, b) in enumerate(itertools.pairwise(rows)):
        if b - a < 54:
            box(left, a, right, b, -2, 6, "#aba997")
        else:
            box(left, a, mid, b, -4, 4, fit["colors"][i][0])
            box(mid, a, right, b, -4, 4, fit["colors"][i][1])
            box(mid - 2, a, mid + 2, b, -1, 8, frame)
    for x in [left + 3, right - 3]:
        box(x - 3, rows[0], x + 3, rows[-1], 0, 12, frame)
    for y in rows:
        box(left, y - 3.5, right, y + 3.5, 1, 10, frame)
    if fit["accent"]:
        # Staggered brick courses continue above the frame.
        start = plan["wall"][1] + 10
        for j, y in enumerate(range(start, rows[0] - 7, 8)):
            for a in range(left - (j % 2) * 12, right, 24):
                box(
                    max(a, left),
                    y,
                    min(a + 23, right),
                    y + 7,
                    1,
                    3,
                    "#653c30" if j % 3 == 0 else "#58372f",
                )
    box(left - 5, rows[-1] + 3, right + 5, rows[-1] + 9, 4, 24, "#958879")


def landmarks(plan, width, fit):
    _left, top, _right, bottom = fit["rect"]
    # Existing custom crossbars sit in front of the generic six-row insert.
    # Pair each visible member once, excluding the outer frame and band edge.
    bars = [p for p in fit["prior"] if top + 20 < p[1] < bottom - 20]

    def xyz(x, y, z):
        return (x - 200) / 100 - width / 2, (860 - y) / 100, z / 100

    out = []
    for h in dict.fromkeys(fit["rows"][i] for i in (1, 2, 3, -2)):
        if not bars:
            break
        old = min(bars, key=lambda p: abs(h - p[1]))
        if abs(old[1] - h) > 35:
            continue
        bars.remove(old)
        out.append((xyz(*old), xyz(fit["centre"], h, 1)))
    return out
