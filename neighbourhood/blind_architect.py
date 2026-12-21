"""Infer an elevation from registered municipal training photographs."""

import cv2 as cv
import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.signal import find_peaks

# The analysis image spans just the wall at 30 pixels per metre.
P = 30


def photographs(row):
    w, h = round(row["width"] * P), round(row["height"] * P)
    views = row["views"]
    photos, weights = [], []
    for view in views:
        image = cv.imread(view["tall"] if "tall" in view else view["path"])
        if image is None:
            raise ValueError(f"Missing photograph for {view['id']}")
        scale = image.shape[1] / (row["width"] + 8) / P
        transform = np.float32(
            [
                [scale, 0, (image.shape[1] - scale * w) / 2],
                [0, scale, image.shape[0] - 44 - scale * h],
            ]
        )
        photos.append(
            cv.warpAffine(
                image,
                transform,
                (w, h),
                flags=cv.INTER_LINEAR | cv.WARP_INVERSE_MAP,
                borderMode=cv.BORDER_REPLICATE,
            )
        )
        weights.append(1 / (1 + (view["x"] / view["z"]) ** 2))
    reference = np.argmax(weights)

    def edges(image):
        return cv.Sobel(cv.cvtColor(image, cv.COLOR_BGR2GRAY), cv.CV_32F, 1, 0)

    target = edges(photos[reference])
    for i, photo in enumerate(photos):
        if i == reference:
            continue
        match = cv.matchTemplate(
            edges(photo), target[12:-12, 16:-16], cv.TM_CCOEFF_NORMED
        )
        _, corr, _, (x, y) = cv.minMaxLoc(match)
        weights[i] *= min(1, max(0.15, corr * 3))
        if corr > 0.07:
            photos[i] = cv.warpAffine(
                photo,
                np.float32([[1, 0, 16 - x], [0, 1, 12 - y]]),
                (w, h),
                borderMode=cv.BORDER_REPLICATE,
            )
    return photos, np.array(weights) / sum(weights)


def gradients(photos, weights):
    gx, gy = [], []
    for photo in photos:
        gray = cv.cvtColor(photo, cv.COLOR_BGR2GRAY).astype(np.float32)
        dx = cv.Sobel(gray, cv.CV_32F, 1, 0) / 4
        dy = cv.Sobel(gray, cv.CV_32F, 0, 1) / 4
        for axis, other, dest in [(dx, dy, gx), (dy, dx, gy)]:
            strength = np.clip((np.abs(axis) - np.abs(other) * 0.55 - 4) / 48, 0, 1)
            dest.append(strength)
    return tuple(np.average(v, axis=0, weights=weights) for v in [gx, gy])


def heads(gx, gy):
    h, w = gx.shape
    # Score horizontal lintels supported by persistent jambs immediately below.
    dx = maximum_filter1d(gx, 3, axis=1)
    persistence = cv.blur(dx, (1, 31), anchor=(0, 0))
    jambs = np.mean(persistence**2, axis=1)
    bands = gaussian_filter1d(np.mean(gy, axis=1), 1)
    score = bands + 1.6 * jambs - 0.55 * np.roll(jambs, 36)
    count = max(1, round((h / P - 0.75) / 3))
    pitch = np.clip((h - 30) / count, 83, 100)
    result = []
    for i in range(count):
        expected = round(h - 3 * P - i * pitch)
        if result:
            expected = round(0.4 * expected + 0.6 * (result[-1] - pitch))
        rows = np.arange(max(3, expected - 21), min(h - 55, expected + 22))
        if not len(rows):
            continue
        pick = rows[np.argmax(score[rows] - 0.075 * ((rows - expected) / 21) ** 2)]
        result.append(int(pick))
    return result[::-1]


def openings(gx, gy, head, threshold):
    """Select a non-overlapping set of pairs of jambs along one storey."""
    h, w = gx.shape
    region = gx[head + 4 : head + 42]
    vertical = np.mean(maximum_filter1d(region, 3, axis=1), axis=0)
    strength = gaussian_filter1d(vertical, 1.1) + 0.35 * np.abs(np.mean(region, axis=0))
    peaks = find_peaks(strength, distance=6, height=0.08)[0]
    horizontal = maximum_filter1d(gy, 3, axis=0)
    optimum = [(0, [])]
    for j, right in enumerate(peaks):
        best = optimum[-1]
        for i in range(j):
            left = peaks[i]
            span = right - left
            if not 20 <= span <= 84:
                continue
            band = horizontal[head - 3 : head + 7, left:right]
            lintel = band.mean(axis=1).max()
            sill = horizontal[head + 36 : head + 57, left:right].mean(axis=1).max()
            edge = np.sqrt(strength[left] * strength[right])
            points = (
                edge + 0.45 * (lintel + sill) - 0.095 * abs(span - 37) / 32 - threshold
            )
            k = np.searchsorted(peaks, left - 8, side="right")
            total, seq = optimum[k]
            if total + points > best[0]:
                best = total + points, seq + [(int(left), int(right), float(points))]
        optimum.append(best)
    return optimum[-1][1]


def color(pixels):
    b, g, r = np.clip(np.median(pixels.reshape(-1, 3), axis=0), 24, 232).astype(int)
    return f"#{r:02x}{g:02x}{b:02x}"


def draw(photo, gx, gy, rows, threshold):
    h, w = gx.shape
    plan = dict(
        wall=[200, 860 - round(h * 100 / P), 200 + round(w * 100 / P), 860],
        trim="#dedad0",
        stone="#bcafa1",
        iron="#34312d",
        brick=color(photo),
        plainLintel=True,
        posts=False,
        openings=[],
        decks=[],
        sashColors=[],
    )

    def x(u):
        return 200 + round(u * 100 / P)

    def y(v):
        return 860 - round((h - v) * 100 / P)

    scores = []
    for floor, head in enumerate(rows):
        ground = floor == len(rows) - 1
        pairs = openings(gx, gy, head, threshold)
        if not pairs:
            continue
        door_scores = []
        for a, b, _ in pairs:
            base = gx[head + 46 : head + 64]
            jamb = (
                sum(base[:, max(0, u - 2) : u + 3].max(axis=1).mean() for u in [a, b])
                / 2
            )
            sill = gy[head + 39 : head + 54, a:b].mean(axis=1).max()
            door_scores.append(jamb - 0.38 * sill - 0.15 * abs(b - a - 30) / 15)
        for i, (a, b, points) in enumerate(pairs):
            door = ground and (i == np.argmax(door_scores) or door_scores[i] > 0.36)
            bottom = min(head + (67 if door else 46), h - 4)
            if door:
                kind = "glazed" if b - a < 44 else "side"
                if "entry" not in plan:
                    center = (x(a) + x(b)) // 2
                    left, right = max(200, x(a) - 49), min(x(w), x(b) + 49)
                    span = min(110, 2 * min(center - left, right - center))
                    plan["decks"].append([left, right, y(bottom), 1.15, "low"])
                    plan["entry"] = [
                        center,
                        span,
                        max(1, round((860 - y(bottom)) / 17)),
                    ]
            else:
                kind = "sash" if b - a < 34 else "pair" if b - a < 55 else "wide"
                plan["sashColors"].append(
                    color(photo[head + 5 : bottom - 5, a + 4 : b - 4])
                )
            plan["openings"].append([kind, x(a), y(head), x(b), y(bottom)])
            scores.append(points)
    return plan, scores


def infer(row):
    photos, weights = photographs(row)
    gx, gy = gradients(photos, weights)
    rows = heads(gx, gy)
    photo = np.average(photos, weights=weights, axis=0)
    plan, scores = draw(photo, gx, gy, rows, 0.38)
    alternatives = [draw(photo, gx, gy, rows, t)[0] for t in (0.5, 0.28)]
    return dict(
        plan=plan,
        alternatives=alternatives,
        evidence=[v["id"] for v in row["views"]],
        confidence=round(float(min(0.85, np.mean(scores))), 2) if scores else 0,
        notes=["Door type and step count estimated."]
        if scores
        else ["No persistent openings."],
    )
