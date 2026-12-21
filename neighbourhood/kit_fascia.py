"""Triangulate two exposed balcony faces across a repeated entrance stack."""

from itertools import product

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import block_architect as arch
from neighbourhood.kit_probe import stereo
from neighbourhood.kit_stack import wall_point


def bands(view, center, level):
    u, v = arch.project(center, level, 1.35, view["pose"], view["shift"])
    x, y = round(u), round(v) + 400
    if (
        not 170 < x < view["image"].shape[1] - 170
        or not 132 < y < view["image"].shape[0] - 132
    ):
        return []
    start = y - 124
    gray = cv.cvtColor(view["image"][start : y + 125], cv.COLOR_BGR2GRAY).astype("f")
    gray = cv.blur(gray, (9, 5))
    out = []
    trace = np.median(gray[:, x - 106 : x + 106], axis=1)
    for thickness in (20, 32, 42):
        ys = np.arange(28, 175)
        inner = gray[ys + thickness // 2]
        top = inner - gray[ys - 6]
        bottom = inner - gray[ys + thickness + 6]
        central = np.median(inner[:, x - 106 : x + 106], axis=1)[:, None]
        # Contrast on each edge of a flat, painted band of similar brightness.
        contrast = np.minimum(abs(top), abs(bottom))
        sim = np.clip(1 - abs(inner - central) / (18 + 0.16 * central), 0, 1)
        support = np.clip(contrast / 30, 0, 1) * sim
        score = support[:, x - 120 : x + 120].mean(axis=1)
        for i in np.where((score == maximum_filter1d(score, 23)) & (score > 0.32))[0]:
            profile = cv.blur(support[i : i + 1], (31, 1))[0]
            lo, hi = np.where(profile < 0.24)[0], len(profile)
            left = max([0, *lo[lo < x - 95]])
            right = min([hi - 1, *lo[lo > x + 95]])
            if right - left < 280 or left < 8 or right >= hi - 9:
                continue
            mid = ys[i] + thickness // 2
            # Subtract the thickness search ambiguity by finding the actual
            # upper transition of the band relative to the interior sample.
            threshold = 0.5 * abs(trace[mid] - trace[ys[i] - 6])
            hits = np.flatnonzero(
                abs(trace[max(0, mid - 44) : mid] - trace[mid]) > threshold
            )
            if not len(hits) or threshold < 7:
                continue
            edge = max(0, mid - 44) + hits[-1] + 1
            if mid - edge < 5:
                continue
            # Bridge short interruptions from trees and thin rails using
            # the median colour just inside the same edge.
            stripe = gray[edge + 4 : edge + 16].mean(axis=0)
            linked = cv.blur(
                (abs(stripe - central[i, 0]) < (18 + 0.21 * central[i, 0])).astype("f")[
                    None, :
                ],
                (51, 1),
            )[0]
            limits = np.flatnonzero(linked < 0.42)
            l = max([0, *limits[limits < x - 95]])
            r = min([len(profile) - 1, *limits[limits > x + 95]])
            if (
                8 < l
                and r < hi - 9
                and 280 < r - l < 708
                and max(abs(left - l), abs(right - r)) < 105
            ):
                out.append((int(l), int(r), int(start + edge), float(score[i])))
            out.append((int(left), int(right), int(start + edge), float(score[i])))
    return sorted(out, key=lambda a: -a[3])[:24]


def candidates(views, center, level, max_offset=52, min_support=0):
    for a, b in product(*(bands(v, center, level) for v in views)):
        if abs(a[2] - b[2]) > 45 or min(a[3], b[3]) < min_support:
            continue
        pair = [stereo(views, [[p[i], p[2]] for p in (a, b)]) for i in (0, 1)]
        if not all(pair):
            continue
        z1, z2 = [c["projection"] for c in pair]
        if abs(z1 - z2) > 0.28 or not 0.7 < min(z1, z2) <= max(z1, z2) < 2.5:
            continue
        z = (z1 + z2) / 2
        points = np.array(
            [
                [wall_point(v, p[j], p[2], z) for j in (0, 1)]
                for v, p in zip(views, (a, b), strict=True)
            ]
        )
        l, r = points[:, :, 0].mean(axis=0)
        y = points[:, :, 1].mean()
        if (
            abs(y - level) > 78
            or abs((l + r) / 2 - center) > max_offset
            or not 275 < r - l < 635
        ):
            continue
        score = a[3] + b[3] - abs(z1 - z2) - 0.002 * abs(y - level)
        yield score, [round(l), round(r), round(y), round(z, 2), "plain"]


def find(views, center, levels):
    if (
        len(views) != 2
        or len(levels) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] and v["pose"][2] > 3 for v in views)
    ):
        return []
    choices = []
    for (s, a), (t, b) in product(*(candidates(views, center, y) for y in levels)):
        if abs(a[3] - b[3]) > 0.22 or not 250 < b[2] - a[2] < 380:
            continue
        drift = max(abs(a[i] - b[i]) for i in (0, 1))
        if drift > 36:
            continue
        choices.append((s + t - drift / 100 - abs(a[3] - b[3]), [a, b]))
    return max(choices, default=(0, []))[1]


def ledge(views, wall, doorway, side):
    """A single projecting gallery can extend past the doors away from a lateral stair."""
    if (
        side not in ("left", "right")
        or len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] and v["pose"][2] > 6 for v in views)
    ):
        return
    l, _, r, _ = wall
    a, b, y = doorway
    options = []
    for merit, deck in candidates(
        views, (a + b) / 2, y, max_offset=170, min_support=0.62
    ):
        left, right, h, _, _ = deck
        if not (l <= left <= a < b <= right <= r) or abs(h - y) > 36:
            continue
        clearance = left - l if side == "left" else r - right
        if clearance < 80:
            continue
        options.append((merit, deck))
    return max(options, default=(0, None))[1]
