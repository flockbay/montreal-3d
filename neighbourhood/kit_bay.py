"""Detect two tall glazing patterns from registered municipal working views.

The rectified crops cover 100 pixels per nominal metre. Glass blocks need
periodic horizontal joints in both cameras. Dark framed glazing needs a
continuous blue reflection, repeated crossbars and a partial centre divider.
"""

import itertools

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d
from scipy.signal import find_peaks

from neighbourhood import kit


def evidence(v):
    x, y = np.rint(v["shift"]).astype(int)
    im = cv.warpAffine(
        v["image"],
        np.float32([[1, 0, -x], [0, 1, -y]]),
        v["image"].shape[1::-1],
        flags=cv.INTER_NEAREST,
    )
    b, g, r = cv.split(im)
    gray = cv.cvtColor(im, cv.COLOR_BGR2GRAY)
    blue = (
        (cv.subtract(b, r) > cv.addWeighted(b, 0.1, r, 0.1, 0))
        & (cv.subtract(b, g) > 4)
        & (cv.subtract(g, r) > 4)
        & (b < 195)
        & (b > 48)
    )
    neutral = (cv.absdiff(b, r) < 30) & (cv.absdiff(g, r) < 24) & (r > 68) & (r < 200)
    dark = np.zeros_like(gray)
    dark[4:-4] = (cv.subtract(gray[:-8], gray[8:]) > 19) & neutral[4:-4]
    return gray, blue.astype("uint8"), dark


def candidates(mask, width, gap):
    m = cv.morphologyEx(mask, cv.MORPH_CLOSE, np.ones((gap, 10), "uint8"))
    if gap > 40:
        m = cv.morphologyEx(m, cv.MORPH_OPEN, np.ones((45, 26), "uint8"))
    for x, y, w, h, area in cv.connectedComponentsWithStats(m)[2][1:]:
        if (
            x >= 120
            and x + w < 280 + width * 100
            and 35 <= w <= 280
            and h >= 320
            and h > 2.6 * w
            and area > 0.35 * w * h
        ):
            yield tuple(map(int, (x, y, w, h)))


def part(rect, columns, levels, kind):
    left, top, right, bottom = rect
    return {
        "opening": [left, top - 400, right, bottom - 400],
        "columns": columns,
        "levels": levels,
        "material": kind,
        "span": round((right - left) / 100, 2),
        "height": round((bottom - top) / 100, 2),
    }


def blocks(frames, width):
    # Joint spacing is approximate because the mapped wall plane may be offset.
    repeated = []
    for _, _, dark in frames:
        stripe = cv.dilate(dark, np.ones((6, 1), "uint8"))
        hits = stripe.copy()
        for shift in (22, 44):
            hits[:-shift] &= stripe[shift:]
            hits[shift:] &= stripe[:-shift]
        hits[:44] = hits[-44:] = 0
        repeated.append(hits)
    # Repeated joints may move a few pixels after façade registration.
    left, right = [cv.dilate(a, np.ones((1, 5), "uint8")) for a in repeated]
    for x, y, w, h in candidates(left & right, width, 31):
        lo, hi = max(0, y - 72), y + h + 72
        profiles = [np.median(g[lo:hi, x + 4 : x + w - 4], axis=1) for g, *_ in frames]
        responses = np.array([maximum_filter1d(p[:-8] - p[8:], 5) for p in profiles])
        peaks = find_peaks(responses.mean(axis=0), distance=16, height=16)[0]
        peaks = peaks[np.min(responses[:, peaks], axis=0) > 9] + 4 + lo
        segments = np.split(
            peaks, np.where((np.diff(peaks) > 26) | (np.diff(peaks) < 18))[0] + 1
        )
        seq = max(segments, key=len)
        if len(seq) < 15 or np.std(np.diff(seq)) > 2:
            continue
        spacing = float(np.mean(np.diff(seq)))
        columns = round(w / spacing)
        if columns < 2 or abs(w / spacing - columns) > 0.32:
            continue
        n = len(seq)
        return part(
            [x, int(seq[0]), x + w, round(seq[-1] + spacing)],
            [columns] * n,
            np.linspace(0, 1, n + 1).tolist(),
            "glass-block",
        )


def framed(frames, width):
    mask = frames[0][1] & frames[1][1]
    for x, y, w, h in candidates(mask, width, 68):
        if w < 86:
            continue
        x1 = x + int(0.11 * w)
        x2 = x + w - int(0.11 * w)
        strips = [g[:, x1:x2] for g, *_ in frames]
        horizontal = []
        for strip in strips:
            signal = np.median(strip, axis=1)
            troughs = np.minimum(signal[:-32], signal[32:]) - signal[16:-16]
            # Relative contrast keeps dark bars comparable under different exposures.
            spread = np.ptp(np.percentile(signal[y : y + h], [5, 95]))
            horizontal.append(maximum_filter1d(troughs, 11) * 80 / max(spread, 60))
        bars = np.array(horizontal)
        levels = find_peaks(bars.mean(axis=0), distance=70, height=12)[0]
        levels = levels[(bars[:, levels].min(axis=0) > 5)] + 16
        levels = levels[(levels > y - 47) & (levels < y + h + 47)]
        if len(levels) < 5 or abs(levels[0] - y) > 46 or abs(levels[-1] - y - h) > 47:
            continue
        if np.min(np.diff(levels)) < 85 or np.max(np.diff(levels)) > 235:
            continue
        columns = []
        for a, b in itertools.pairwise(levels):
            dividers = []
            for strip in strips:
                v = np.median(strip[a + 14 : b - 14], axis=0)
                signal = v[10:-10] - 0.5 * (v[:-20] + v[20:])
                centre = len(signal) // 2
                region = signal[centre - 16 : centre + 16]
                dividers.append((int(region.argmax()), region.max()))
            if (
                min(d[1] for d in dividers) > 15
                and abs(dividers[0][0] - dividers[1][0]) < 11
            ):
                columns.append(2)
            else:
                columns.append(1)
        if 2 not in columns or 1 not in columns:
            continue
        return part(
            [x, int(levels[0]), x + w, int(levels[-1])],
            columns,
            ((levels - levels[0]) / (levels[-1] - levels[0])).tolist(),
            "framed",
        )


def fit(width, views, height=None):
    if kit.reason(views, width):
        return None
    if views[0]["image"].shape != views[1]["image"].shape:
        return None
    frames = [evidence(v) for v in views]
    return blocks(frames, width) or framed(frames, width)
