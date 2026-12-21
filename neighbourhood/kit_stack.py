"""Find repeated cantilevered decks from parallax of long horizontal segments."""

import itertools

import cv2 as cv
import numpy as np

from neighbourhood import kit, kit_depth
from neighbourhood.kit_probe import stereo


def segments(view):
    gray = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY)
    lines = cv.createLineSegmentDetector().detect(gray)[0]
    if lines is None:
        return []
    return sorted(
        [
            (min(x, z), max(x, z), (y + w) / 2)
            for x, y, z, w in lines.reshape(-1, 4).tolist()
            if abs(x - z) > 170 and abs(w - y) < 6 and 344 < y < 932
        ]
    )


def wall_point(view, x, y, projection):
    a, b, d = view["pose"]
    xy = np.array([x, y - 400]) - view["shift"]
    return xy + (np.array([200 + 100 * a, 860 - 100 * b]) - xy) * projection / d


def fit(width, views):
    if kit.reason(views, width) or min(v["pose"][2] for v in views) < 4:
        return []
    candidates = []
    for a, b in itertools.product(*map(segments, views)):
        if abs(a[2] - b[2] - views[0]["shift"][1] + views[1]["shift"][1]) > 36:
            continue
        if abs((a[1] - a[0]) - (b[1] - b[0])) > 46:
            continue
        for i in (0, 1):
            depth = stereo(views, [[a[i], a[2]], [b[i], b[2]]])
            if (
                not depth
                or not 0.78 <= depth["projection"] <= 2.75
                or depth["mismatch"] > 7
            ):
                continue
            z = depth["projection"]
            xy = np.array(
                [
                    [wall_point(v, p[j], p[2], z) for j in range(2)]
                    for v, p in zip(views, [a, b], strict=True)
                ]
            )
            l, r = xy[:, 0, 0].max(), xy[:, 1, 0].min()
            if l > 140 and r < width * 100 + 260 and 160 < r - l < 600:
                candidates.append((l, r, xy[:, :, 1].mean(), z))
    # Each floor must give independent evidence for the same slab extent and depth.
    matches = []
    for a, b in itertools.combinations(sorted(candidates, key=lambda p: p[2]), 2):
        if not 255 < b[2] - a[2] < 390 or abs(a[3] - b[3]) > 0.105:
            continue
        if max(abs(a[0] - b[0]), abs(a[1] - b[1])) > 35:
            continue
        loss = abs(a[3] - b[3]) * 100 + abs(a[0] - b[0]) + abs(a[1] - b[1])
        matches.append((loss, a, b))
    if not matches:
        return []
    # Segments can stop early behind a post. Score each candidate against
    # oblique returns on both floors before accepting its end points.
    fields = [kit_depth.field(v) for v in views]

    def support(deck):
        z = deck[3]
        idx = np.argmin(abs(kit_depth.DEPTHS - z))
        return max(
            kit_depth.return_edge(v, f, deck)[idx]
            for v, f in zip(views, fields, strict=True)
        )

    shortlist = []
    for loss, a, b in sorted(matches)[:6]:
        if max(a[3], b[3]) > kit_depth.DEPTHS[-1]:
            continue
        sides = support(a), support(b)
        if min(sides) < 0.32:
            continue
        shortlist.append((loss / 100 - np.mean(sides), a, b))
    if not shortlist:
        return []
    _, a, b = min(shortlist)
    return [
        [
            round((a[0] + b[0]) / 2),
            round((a[1] + b[1]) / 2),
            round(p[2]),
            round((a[3] + b[3]) / 2, 2),
            "plain",
        ]
        for p in [a, b]
    ]


def insert_bay(plan, rect):
    a, b, c, d = rect
    kept = []
    for o in plan["openings"]:
        _, l, t, r, g = o
        overlap = max(0, min(c, r) - max(a, l)) * max(0, min(d, g) - max(b, t))
        if overlap == 0:
            kept.append(o)
        elif overlap < 0.55 * (r - l) * (g - t):
            return False
    l, t, r, g = plan["wall"]
    if a < l - 32 or b < t - 55 or c > r + 32 or d > g:
        return False
    plan["wall"] = [min(l, a - 6), min(t, b - 8), max(r, c + 6), g]
    plan["openings"] = [*kept, ["stair", *rect]]
    return True


def attach(plan, decks):
    """Classify a door only for an isolated, narrow opening above a landing."""
    if not decks or plan["decks"]:
        return
    for l, r, y, _, _ in decks:
        candidates = [
            o
            for o in plan["openings"]
            if l <= (o[1] + o[3]) / 2 <= r and o[2] < y < o[4] + 90
        ]
        if len(candidates) != 1:
            continue
        o = candidates[0]
        if not (
            70 <= o[3] - o[1] <= 122
            and abs(o[1] + o[3] - l - r) < 95
            and 175 <= y - o[2] <= 287
            and o[4] - o[2] >= 110
            and o[4] < y + 6
        ):
            continue
        if any(
            other is not o
            and other[3] > o[1]
            and other[1] < o[3]
            and o[2] < other[2] < y
            for other in plan["openings"]
        ):
            continue
        o[0] = "glazed"
        o[4] = y
    plan["decks"] = decks
    plan["posts"] = False
