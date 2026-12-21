"""Fit two storeys of projecting galleries from vertical supports in two views."""

from itertools import product

import cv2 as cv
import numpy as np
from scipy.signal import find_peaks

from neighbourhood import block_architect as arch
from neighbourhood import kit


def profiles(view):
    im = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY).astype("f")
    im = cv.GaussianBlur(im, (7, 7), 1.4)
    dx, dy = [abs(cv.Sobel(im, -1, i, 1 - i)) / 8 for i in (1, 0)]
    strength = np.clip((dx - 0.4 * dy) / 5, 0, 1)
    # Uprights must persist between the two balconies and below the landing.
    post = np.sqrt(strength[535:716].mean(axis=0) * strength[820:1030].mean(axis=0))
    vertical = cv.blur(post[None, :], (7, 1))[0]
    peaks = find_peaks(vertical, distance=10, height=0.12)[0]
    peaks = peaks[np.argsort(-vertical[peaks])[:36]]
    edge = np.clip((dy - 0.5 * dx) / 6, 0, 1)
    return (
        peaks,
        vertical,
        np.pad(edge.cumsum(axis=1, dtype=np.float64), ((0, 0), (1, 0))),
    )


def matches(views, fields):
    a, b = views
    for i, j in product(fields[0][0], fields[1][0]):
        u, v = i - a["shift"][0], j - b["shift"][0]
        l = (200 + 100 * a["pose"][0] - u) / a["pose"][2]
        r = (200 + 100 * b["pose"][0] - v) / b["pose"][2]
        if abs(l - r) < 30:
            continue
        z = (v - u) / (l - r)
        if 0.72 < z < 2.65:
            yield (
                float(u + z * l),
                float(z),
                float(np.sqrt(fields[0][1][i] * fields[1][1][j])),
            )


def levels(views, fields, left, right, z):
    ys = np.arange(-64, 566)
    signals = []
    boundaries = []
    for view, (_, _, edge) in zip(views, fields, strict=True):
        u, v = arch.project(np.array([left, right]), ys, z, view["pose"], view["shift"])
        l, r = np.rint(u).astype(int)
        if l < 0 or r >= edge.shape[1]:
            return
        idx = np.rint(v + 400).astype(int)
        if idx.min() < 0 or idx.max() >= edge.shape[0]:
            return

        def response(a, b, idx=idx, edge=edge):
            if b - a < 12:
                return np.zeros(len(idx))
            line = (edge[:, b] - edge[:, a]) / (b - a)
            return cv.dilate(line, np.ones((9, 1), "f")).ravel()[idx]

        signals.append(response(l, r))
        # A balcony edge stops near the two posts. Long continuous courses
        # elsewhere on the wall are poor evidence for a projecting slab.
        boundaries.append(
            (
                response(max(0, l - 90), l - 20)
                + response(r + 20, min(edge.shape[1] - 1, r + 90))
            )
            / 2
        )
    line = np.minimum(*signals)
    peaks = find_peaks(line, distance=12, height=0.22)[0]
    strength = line - 0.5 * np.mean(boundaries, axis=0)
    score = strength.copy()
    for i in peaks:
        below = strength[i + 12 : i + 44].max(initial=0)
        above = strength[max(0, i - 44) : max(0, i - 12)].max(initial=0)
        score[i] += 0.57 * below - 0.32 * above
    pairs = [
        (score[i] + score[j], -int(ys[i]), -int(ys[j]))
        for i in peaks
        for j in peaks
        if ys[i] < 205 and 282 <= ys[j] - ys[i] <= 368 and 276 < ys[j] <= 510
    ]
    if pairs:
        merit, h, g = max(pairs)
        return merit, -h, -g


def options(width, views):
    fields = [profiles(v) for v in views]
    mid = 200 + width * 50
    poles = list(matches(views, fields))
    for (l, z, s), (r, w, t) in product(poles, repeat=2):
        if abs(w - z) > 0.18 or abs((l + r) / 2 - mid) > 112 or not 270 < r - l < 580:
            continue
        if l < 174 or r > 226 + width * 100:
            continue
        depth = (z + w) / 2
        pair = levels(views, fields, l, r, depth)
        if pair:
            strength, high, low = pair
            merit = s + t + strength - 0.9 * abs(w - z) - 0.001 * abs((l + r) / 2 - mid)
            yield (
                float(merit),
                [round(l - 12), round(r + 12), high, low, round(depth, 2)],
            )


def choose(candidates):
    if not candidates:
        return []
    score, box = max(candidates)
    if score < 2.5:
        return []
    a, b, c, d, z = box
    for merit, (l, r, _, _, depth) in candidates:
        if score - merit < 0.08 and (
            abs(z - depth) > 0.30 or max(abs(l - a), abs(r - b)) > 78
        ):
            return []
    return [[a, b, h, z, "plain"] for h in (c, d)]


def fit(width, views):
    if (
        not 5.5 <= width <= 12
        or kit.reason(views, width)
        or min(v["pose"][2] for v in views) < 6
    ):
        return []
    return choose(list(options(width, views)))
