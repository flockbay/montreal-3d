"""Recover wall spans split by a rectangular street-facing roof projection."""

import math
from collections import defaultdict

from neighbourhood import kit_district as dk


def resolve(faces, ring):
    """Require both returns and their connecting edge on the same exterior ring."""
    if len(faces) != 2 or len(ring) < 4:
        return
    f, g = faces
    if f["address"] != g["address"] or f["projected"] or g["projected"]:
        return
    # Local map coordinates have positive y to the south.
    dx, dy = [b - a for a, b in zip(f["a"], f["b"], strict=True)]
    length = math.hypot(dx, dy)
    if length < 1:
        return
    dx /= length
    dy /= length

    def local(p):
        x, y = p[0] - f["a"][0], p[1] - f["a"][1]
        return x * dx + y * dy, x * dy - y * dx

    left, right = sorted(faces, key=lambda fr: local(fr["a"])[0])
    start, end = local(left["a"])[0], local(right["b"])[0]
    l, r = local(left["b"])[0], local(right["a"])[0]
    if (
        min(l - start, end - r) < 1
        or not 1.5 <= r - l <= 6
        or not 5 <= end - start <= 18
        or any(abs(local(p)[1]) > 0.12 for p in (g["a"], g["b"]))
    ):
        return
    for i, p in enumerate(ring):
        if math.dist(p, left["b"]) > 0.08:
            continue
        for step in (1, -1):
            u, v, last = [ring[(i + j * step) % len(ring)] for j in (1, 2, 3)]
            if math.dist(last, right["a"]) > 0.08:
                continue
            x, z = local(u)
            y, d = local(v)
            if max(abs(x - l), abs(y - r), abs(z - d)) > 0.12 or not 0.55 < z < 3.2:
                continue
            return left | {
                "b": right["b"],
                "projection": [
                    round(n, 2) for n in (l - start, r - start, (z + d) / 2)
                ],
            }


def inventory():
    result = {}
    for building in dk.read(dk.ROOT / "runs/district/public/district.json")[
        "buildings"
    ]:
        by_address = defaultdict(list)
        for f in building["faces"]:
            by_address[f["address"]].append(f)
        for address, faces in by_address.items():
            span = resolve(faces, building["rings"][0])
            if span:
                result[building["id"], address] = span
    return result


def stack(vertical, decks):
    """Require paired doors above and below a triple, independently on each floor."""
    import numpy as np

    (l, r, upper, *_), (_, _, middle, *_) = decks
    center = round((l + r) / 8)
    if center < 54 or center + 54 >= vertical.shape[1]:
        return

    def search(field, count):
        shifts = np.array([-1, 1] if count == 2 else [-1, 0, 1])
        c, gap, half = np.mgrid[center - 6 : center + 7, 13:19, 10:14]
        if count == 3:
            gap = (gap - 13) + 27
        xs = c[..., None] + gap[..., None] * shifts
        edges = np.stack(
            [field[xs - half[..., None]], field[xs + half[..., None]]], axis=-1
        )
        scores = edges.mean(axis=(-1, -2)) - 0.005 * abs(c - center)
        best = np.unravel_index(scores.argmax(), scores.shape)
        return scores[best], edges[best].mean(axis=1).min(), xs[best], half[best]

    doors = []
    for i, (base, count) in enumerate(
        [(upper, 2), (middle, 3), (2 * middle - upper, 2)]
    ):
        y = (base + 400) // 4
        if y < 48 or y > len(vertical):
            return
        field = vertical[y - 47 : y - 6].mean(axis=0)
        merit, weakest, positions, radius = search(field, count)
        if weakest < 0.25 or merit < 0.38 or merit < search(field, 5 - count)[0] + 0.03:
            return
        for x in positions:
            a, b = int(4 * (x - radius)), int(4 * (x + radius))
            if a < l or b > r:
                return
            doors.append(
                ["panel" if i == 2 else "glazed", a, base - [208, 236, 232][i], b, base]
            )
    return doors


def draw(width, views, source):
    """Anchor paired windows to both wings and infer the central door stack."""
    import numpy as np
    from scipy.ndimage import maximum_filter1d

    from neighbourhood import kit_drawing, kit_posts

    if not source or not 9.5 <= width <= 14:
        return
    decks = kit_posts.fit(width, views)
    if not decks:
        return
    (_, v1, _), (_, v2, _) = map(kit_drawing.edges, views)
    vertical = maximum_filter1d(kit_drawing.consensus(v1, v2, 1), 4, axis=1)
    doors = stack(vertical, decks)
    if not doors:
        return
    l, r, upper, _, _ = decks[0]
    lower = decks[1][2]
    threshold = doors[-1][-1]
    if threshold > 780 or upper - 246 < source["wall"][1]:
        return
    openings = doors.copy()
    for left in [True, False]:
        wing = [
            (a, b)
            for kind, a, y, b, d in source["openings"]
            if kind in ("pair", "triple")
            and (b < l if left else a > r)
            and 140 <= b - a <= 200
        ]
        if len(wing) < 2:
            return
        a, b = np.rint(np.median(wing, axis=0)).astype(int).tolist()
        for floor in (upper, lower, threshold):
            openings.append(["pair", a, floor - 236, b, floor - 64])
    return {k: v for k, v in source.items() if k != "survey"} | {
        "openings": openings,
        "decks": decks,
        "lintel": True,
    }
