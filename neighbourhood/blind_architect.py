"""Infer an elevation from registered municipal training photographs."""

import cv2 as cv
import numpy as np
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
from scipy.signal import find_peaks

# The analysis image spans just the wall at 30 pixels per metre.
P = 30


def photographs(row):
    w, h = round(row["width"] * P), round((row["height"] + 3.6) * P)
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

    # Find the least obscured frontal view by the agreement of its vertical
    # edges with other cameras. A truck can fill the nearest projection.
    edges = [
        cv.Sobel(cv.cvtColor(photo, cv.COLOR_BGR2GRAY), cv.CV_32F, 1, 0)
        for photo in photos
    ]
    matches = np.zeros((len(photos), len(photos)))
    shifts = {}
    for i, target in enumerate(edges):
        for j in range(i):
            match = cv.matchTemplate(
                edges[j], target[36:-20, 16:-16], cv.TM_CCOEFF_NORMED
            )
            _, corr, _, (x, y) = cv.minMaxLoc(match)
            matches[i, j] = matches[j, i] = corr
            shifts[i, j] = (16 - x, 36 - y)
            shifts[j, i] = (x - 16, y - 36)
    details = np.array([np.mean(np.clip(np.abs(e[-200:-40]), 0, 90)) for e in edges])
    reference = np.argmax(
        np.power(weights, 1.35) * (0.21 + matches.sum(axis=0)) * (15 + details)
    )
    for i, photo in enumerate(photos):
        if i == reference:
            continue
        corr = matches[reference, i]
        weights[i] *= min(1, max(0.08, corr * 3))
        if corr > 0.07:
            dx, dy = shifts[reference, i]
            photos[i] = cv.warpAffine(
                photo,
                np.float32([[1, 0, dx], [0, 1, dy]]),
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


def heads(gx, gy, photo):
    h = len(gx)
    # Score horizontal lintels supported by persistent jambs immediately below.
    dx = maximum_filter1d(gx, 3, axis=1)
    persistence = cv.blur(dx, (1, 31), anchor=(0, 0))
    jambs = np.mean(persistence**2, axis=1)
    bands = gaussian_filter1d(np.mean(gy, axis=1), 1)
    score = bands * 0.74 + 1.8 * jambs - 1.3 * np.roll(jambs, 32)
    blue, _, red = cv.split(photo)
    sky = (blue > 142) & (blue > red - 7)
    count = max(1, round((h / P - 1.8) / 3))
    pitch = 90
    result = []
    for i in range(count):
        expected = round(h - 3.23 * P - i * 94)
        if result:
            expected = round(0.7 * expected + 0.3 * (result[-1] - pitch))
        limit = result[-1] - 75 if result else h - 68
        rows = np.arange(max(3, expected - 23), min(limit, expected + 24))
        if not len(rows):
            continue
        pick = rows[np.argmax(score[rows] - 0.095 * ((rows - expected) / 21) ** 2)]
        if i >= (h / P - 3.6) / 3 - 0.75 and i:
            pairs = openings(gx, gy, pick, 0.42)
            if (
                len(pairs) < 2
                or jambs[pick] < 0.011
                or np.mean(sky[expected - 10 : expected + 16]) > 0.42
            ):
                continue
        result.append(int(pick))
    return result[::-1]


def openings(gx, gy, head, threshold):
    """Select a non-overlapping set of pairs of jambs along one storey."""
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
                edge
                + 0.58 * (lintel + sill)
                - 0.085 * abs(span - 36) / 32
                - threshold
                - 0.028 * max(0, 26 - span)
            )
            k = np.searchsorted(peaks, left - 10, side="right")
            total, seq = optimum[k]
            if total + points > best[0]:
                best = total + points, seq + [(int(left), int(right), float(points))]
        optimum.append(best)
    return optimum[-1][1]


def color(pixels):
    b, g, r = np.clip(np.median(pixels.reshape(-1, 3), axis=0), 24, 232).astype(int)
    return f"#{r:02x}{g:02x}{b:02x}"


def deck(gy, head):
    """Find a continuous horizontal platform with a parallel handrail."""
    y0 = head + 57
    beams = maximum_filter1d(gy, 3, axis=0)
    profiles = cv.blur(beams, (57, 1), borderType=cv.BORDER_CONSTANT)
    rail = maximum_filter1d(profiles, 13, axis=0)
    scores = (
        profiles[y0 : head + 83]
        + 0.46 * rail[y0 - 32 : head + 51]
        - 0.009 * np.abs(np.arange(57, 83)[:, None] - 69)
    )
    i, j = np.unravel_index(np.argmax(scores), scores.shape)
    if scores[i, j] < 0.31 or profiles[y0 + i, j] < 0.18 or rail[y0 + i - 32, j] < 0.12:
        return None
    y = int(y0 + i)
    line = cv.blur(beams[y : y + 1], (17, 1))[0]
    a, b = int(j), int(j)
    gate = min(0.26, 0.44 * profiles[y, j])
    while a > 0 and line[a] > gate:
        a -= 1
    while b < len(line) - 1 and line[b] > gate:
        b += 1
    if b - a < 50:
        return None
    return a, b, min(head + 72, max(head + 61, y + 2))


def draw(photo, gx, gy, rows, threshold):
    h, w = gx.shape
    roof = min(round(3.6 * P), rows[0] - 27) if rows else round(3.6 * P)
    plan = {
        "wall": [200, 860 - round((h - roof) * 100 / P), 200 + round(w * 100 / P), 860],
        "trim": "#dedad0",
        "stone": "#bcafa1",
        "iron": "#34312d",
        "brick": color(photo[max(0, roof) :]),
        "plainLintel": True,
        "posts": False,
        "openings": [],
        "decks": [],
        "sashColors": [],
    }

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
        landing = None if ground else deck(gy, head)
        door_scores = []
        for a, b, _ in pairs:
            base = gx[head + 46 : head + 64]
            jamb = (
                sum(base[:, max(0, u - 2) : u + 3].max(axis=1).mean() for u in [a, b])
                / 2
            )
            sill = gy[head + 39 : head + 54, a:b].mean(axis=1).max()
            door_scores.append(jamb - 0.32 * sill - 0.10 * abs(b - a - 30) / 15)
        if landing:
            l, r, level = landing
            candidates = [
                i
                for i, (a, b, _) in enumerate(pairs)
                if l - 4 <= (a + b) / 2 <= r + 4
                and 20 <= b - a <= 46
                and door_scores[i] > -0.065
            ]
            if candidates:
                chosen = max(
                    candidates,
                    key=lambda i: (
                        door_scores[i]
                        - 0.006 * abs(sum(pairs[i][:2]) / 2 - (l + r) / 2)
                    ),
                )
                a, b, _ = pairs[chosen]
                l, r = max(0, min(l, a - 7)), min(w, max(r, b + 7))
                plan["decks"].append([x(l), x(r), y(level), 1.36, "plain"])
            else:
                landing = None
        for i, (a, b, points) in enumerate(pairs):
            door = ground and (
                (i == np.argmax(door_scores) and door_scores[i] > 0.075)
                or door_scores[i] > 0.44
            )
            if landing and i == chosen:
                door = True
            bottom = min(head + (67 if door else 46), h - 4)
            if door:
                kind = "glazed" if b - a < 44 else "side"
                if landing:
                    bottom = level
                elif "entry" not in plan:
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


def stairs(plan, photos, views):
    """Test possible stair runs by projecting treads into independent cameras."""
    if len(views) < 2:
        return
    h, w = photos[0].shape[:2]
    for landing in plan["decks"]:
        left, right, level, depth, kind = landing
        if kind != "plain" or not 275 <= 860 - level <= 480:
            continue
        count = round((860 - level) / 18)
        # A flight must leave a clear passage to any ground-floor door.
        low = next((d for d in plan["decks"] if d[-1] == "low"), None)
        paths = []
        for x in range(left + 50, right - 48, 14):
            for shift in range(-360, 361, 45):
                run = count * 21
                if abs(shift) > run or not 243 <= x + shift <= 157 + w * 100 / P:
                    continue
                if low and low[0] - 25 < x + shift * 0.2 < low[1] + 25:
                    continue
                paths.append(
                    (x, x + shift, round(100 * depth + (run**2 - shift**2) ** 0.5))
                )
        if not paths:
            continue
        start, end, foot = np.array(paths).T[:, :, None]
        t = np.linspace(0.06, 0.91, 95)
        u = (start + (end - start) * t - 200) * P / 100
        v = (860 - level) * (1 - t) * P / 100
        z = depth + (foot / 100 - depth) * t
        results = []
        for photo, view in zip(photos, views, strict=True):
            if view["z"] <= 6:
                continue
            camera = w / 2 + view["x"] * P
            scale = view["z"] / (view["z"] - z)
            xx = np.rint(camera + (u - camera) * scale).astype(int)
            yy = np.rint(h - view["h"] * P - (v - view["h"] * P) * scale).astype(int)
            _, dy = gradients([photo], [1])
            stripe = cv.blur(dy, (22, 1), borderType=cv.BORDER_CONSTANT)
            line = stripe[yy.clip(0, h - 1), xx.clip(0, w - 1)]
            line[(xx < 8) | (xx > w - 8) | (yy >= h)] = 0
            # Require edges throughout the approach, not a single bright slab.
            results.append(
                np.minimum(0.58, line.reshape(-1, 19, 5).max(axis=2)).mean(axis=1)
            )
        if len(results) < 2:
            continue
        best = np.sort(results, axis=0)[-2:]
        evidence = 0.7 * best[0] + 0.3 * best[1]
        choice = np.argmax(evidence)
        score = float(evidence[choice])
        if score < 0.33:
            return
        x, bottom, reach = paths[choice]
        landing[-1] = "access"
        plan["access"] = [x - 47, x + 47]
        plan["flight"] = [
            count,
            94,
            [[x, level, round(depth * 100)], [bottom, 860, reach]],
        ]
        return


def infer(row):
    photos, weights = photographs(row)
    gx, gy = gradients(photos, weights)
    photo = np.average(photos, weights=weights, axis=0)
    rows = heads(gx, gy, photo)
    plan, scores = draw(photo, gx, gy, rows, 0.475)
    stairs(plan, photos, row["views"])
    alternatives = [draw(photo, gx, gy, rows, t)[0] for t in (0.62, 0.36)]
    notes = []
    if not scores:
        notes.append("No persistent openings.")
    elif "entry" not in plan:
        notes.append("Ground entrance unresolved.")
    else:
        notes.append("Door type and step count estimated.")
    if any(d[-1] != "low" for d in plan["decks"]):
        notes.append(
            "Balcony depth estimated. Stair route uncertain."
            if "flight" in plan
            else "Balcony depth estimated. Exterior stair unconfirmed."
        )
    if (860 - plan["wall"][1]) / 100 > row["height"] + 1:
        notes.append("Upper openings suggest an additional storey.")
    if any(len(alt["openings"]) != len(scores) for alt in alternatives):
        notes.append("Opening count varies with the detection threshold.")
    return {
        "plan": plan,
        "alternatives": alternatives,
        "evidence": [v["id"] for v in row["views"]],
        "confidence": round(float(min(0.85, np.mean(scores))), 2) if scores else 0,
        "notes": notes,
    }
