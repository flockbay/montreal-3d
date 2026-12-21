"""Window ribbons with continuous lintels above a separate basement row."""

from itertools import combinations, pairwise

import cv2 as cv
import numpy as np
from scipy.ndimage import binary_closing
from scipy.signal import find_peaks

from neighbourhood import kit_drawing


def courses(profile):
    """Require a parapet and three distinct pairs of long horizontal lines."""
    peaks = find_peaks(profile, distance=7, height=0.42)[0].tolist()
    if len(peaks) < 7:
        return
    peak = np.array(sorted(sorted(peaks, key=lambda i: -profile[i])[:12]))
    candidates = []
    for t, a, b, c, d, e, f in combinations(peak.tolist(), 7):
        if (
            t >= 5
            and 12 < a - t < 66
            and 35 <= b - a <= 65
            and 15 <= c - b <= 64
            and 37 <= d - c <= 67
            and 6 <= e - d <= 23
            and 17 <= f - e <= 39
            and 275 <= f <= 308
        ):
            levels = (t, a, b, c, d, e, f)
            candidates.append((profile[list(levels)].sum(), levels))
    if candidates:
        return max(candidates)[1]


def bays(light, y, depth, left, right):
    band = light[y + 1 : y + 4] if depth < 40 else light[y + 2 : y + 8]
    tone = band.mean(axis=0)
    low, high = np.percentile(tone[left:right], [25, 90])
    if high - low < 18:
        return []
    mask = binary_closing(tone < low + 0.4 * (high - low), np.ones(4))
    ends = np.diff(np.r_[0, mask, 0])
    return [
        (int(a), int(b))
        for a, b in zip(np.where(ends > 0)[0], np.where(ends < 0)[0], strict=True)
        if 15 <= b - a <= 90 and left < a < b < right + 20
    ]


def diamond(light):
    if not light.size or np.ptp(light) < 28:
        return
    options = []
    for radius in range(6, 15):
        size = radius + 4
        if min(light.shape) <= 2 * size:
            continue
        y, x = np.mgrid[-size : size + 1, -size : size + 1]
        surround = (abs(x) + abs(y) > radius).astype("float32")
        signal = cv.matchTemplate(
            light.astype("float32"), surround, cv.TM_CCOEFF_NORMED
        )
        _, score, _, (u, v) = cv.minMaxLoc(signal)
        if score >= 0.80:
            options.append((score, (u + size, v + size, radius)))
    return max(options)[1] if options else None


def draw(width, image, h):
    left, right = 50, 50 + round(width * 25)
    levels = courses(h[:, left:right].mean(axis=1))
    if not levels:
        return
    roof, a, b, c, d, e, f = levels
    light = image.mean(axis=2)
    top, main, base = [
        bays(light, y, end - y, left, right) for y, end in [(a, b), (c, d), (e, f)]
    ]
    if len(top) < 4 or len(main) < 2 or len(base) < 2:
        return
    distances = np.diff([(l + r) / 2 for l, r in top])
    if np.std(distances) > 0.17 * np.mean(distances) or min(r - l for l, r in top) < 30:
        return
    # Stop at the bottom of the glass when a stronger curb edge runs below it.
    foot = h[:, left:right].mean(axis=1)
    earlier = find_peaks(foot, height=0.34, distance=5)[0]
    earlier = earlier[(earlier > e + 18) & (earlier <= f - 6)]
    if len(earlier) and earlier[-1] > f - 15:
        f = int(earlier[-1])
    openings = []
    bars = []
    details = []
    glass = []
    trim = "#282624"
    stone = "#ada396"

    def window(l, r, y, s):
        count = round((r - l) / 25)
        kind = {1: "sash", 2: "pair", 3: "wide", 4: "quad"}[count]
        openings.append([kind, 4 * l, 4 * y - 400, 4 * r, 4 * s - 400])
        if count == 2:
            mid = (s + y) // 2
            bar = mid - 4 + int(h[mid - 4 : mid + 5, l:r].mean(axis=1).argmax())
            bars.append([2 * (l + r), 4 * bar - 400, 4 * (r - l), 6, 0, 5, trim])
        value = np.percentile(image[y + 5 : s - 3, l + 3 : r - 3], 72, axis=(0, 1))
        glass.append(
            "#{:02x}{:02x}{:02x}".format(
                *tuple(np.clip(value[::-1], 40, 160).astype(int))
            )
        )

    for l, r in top:
        window(l, r, a, b)
    # The dark head of a doorway may continue all the way to the pavement.
    # Only merge across the masonry belt when the reveal stays dark.
    threshold = np.percentile(light[c:e, left:right], 65) * 0.62
    for l, r in main:
        if (
            16 <= r - l <= 42
            and np.mean(light[d - 3 : e + 6, l + 2 : r - 2]) < threshold
        ):
            openings.append(["solid", 4 * l, 4 * c - 400, 4 * r, 4 * f - 400])
        else:
            window(l, r, c, d)
    for l, r in base:
        if any(max(l, x) < min(r, z) for x, z in main):
            if not any(
                o[0] == "solid" and o[1] < 4 * r and o[3] > 4 * l for o in openings
            ):
                window(l, r, e, f)
        elif 17 <= r - l <= 34:
            # Trace the isolated low entrance back up to its own lintel.
            y = f - 65 + int(h[f - 65 : f - 44, l:r].mean(axis=1).argmax())
            if (
                h[y, l:r].mean() > 0.45
                and light[y + 3 : e, l:r].mean() < threshold
                and light[y - 5 : y, l:r].mean() > threshold
            ):
                openings.append(["glazed", 4 * l, 4 * y - 400, 4 * r, 4 * f - 400])
                margin = min([min(abs(l - z), abs(r - x)) for x, z in main] + [22])
                span = min(16, margin - 3)
                if span > 2 and y > c + 4:
                    ornament = diamond(light[c + 2 : y - 1, l - span : r + span])
                    if ornament:
                        i, j, radius = ornament
                        for off in range(-radius, radius + 1):
                            details.append(
                                [
                                    4 * (l - span + i),
                                    4 * (c + 2 + j + off) - 400,
                                    4 + 8 * (radius - abs(off)),
                                    4,
                                    4,
                                    2,
                                    trim,
                                ]
                            )
                    for x in (l - span / 2, r + span / 2):
                        details.append(
                            [
                                4 * x,
                                2 * (c + f) - 400,
                                4 * span,
                                4 * (f - c),
                                1,
                                5,
                                stone,
                            ]
                        )
                    details.append(
                        [
                            2 * (l + r),
                            2 * (c + y) - 400,
                            4 * (r - l),
                            4 * (y - c),
                            1,
                            5,
                            stone,
                        ]
                    )
    x0, x1 = top[0][0], top[-1][1]
    for y in (a - 2, b + 1, c - 2):
        details.append(
            [2 * (x0 + x1), 4 * y - 400, 4 * (x1 - x0) + 30, 12, 4, 13, stone]
        )
    for (_, l), (r, _) in pairwise(top):
        if r - l >= 16:
            details.append(
                [2 * (l + r), 2 * (a + b) - 400, 4 * (r - l), 4 * (b - a), 1, 5, stone]
            )
    return {
        "wall": [
            left * 4,
            4 * roof - 400,
            max(right * 4, max(o[3] for o in openings) + 40),
            860,
        ],
        "openings": openings,
        "brick": kit_drawing.brick(image, openings, left, roof, right),
        "stone": stone,
        "trim": trim,
        "iron": trim,
        "sashColors": glass,
        "details": bars + details,
        "decks": [],
        "posts": False,
        "lintel": False,
    }
