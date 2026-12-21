"""Propose an elevation using only two registered photographs and a municipal envelope.

Input crops use the architect convention, with 100 pixels per metre and grade
at row 1260. A hypothesis needs jambs, lintel and sill in both images.
"""

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d
from scipy.signal import find_peaks

# Sample one point every four centimetres.
S = 4
BASE = 1260 // S


def edges(v):
    dx, dy = v["shift"]
    im = v["image"]
    warped = cv.warpAffine(
        im, np.array([[1.0, 0.0, -dx], [0.0, 1.0, -dy]]), (im.shape[1], im.shape[0])
    )
    small = cv.resize(warped, None, fx=1 / S, fy=1 / S, interpolation=cv.INTER_AREA)
    gray = cv.cvtColor(small, cv.COLOR_BGR2GRAY).astype(np.float32)
    gray = cv.GaussianBlur(gray, (5, 5), 0.78)
    gx, gy = [abs(cv.Sobel(gray, -1, i, 1 - i) / 4) for i in (1, 0)]

    def oriented(a, b):
        # Local normalization retains edges in deep shade.
        blur = cv.blur(a, (15, 15))
        return np.clip((a - 0.37 * b - 2) / (12 + 1.65 * blur), 0, 1)

    return small, oriented(gx, gy), oriented(gy, gx)


def consensus(a, b, axis):
    # Allow a small residual camera error orthogonal to the line.
    blurred = [maximum_filter1d(x, 5, axis=axis) for x in (a, b)]
    return np.sqrt((a * 0.64 + blurred[0] * 0.36) * (b * 0.64 + blurred[1] * 0.36))


def roof(im, horiz, l, r, height):
    score = horiz[: BASE - 104, l:r].mean(axis=1)
    prior = BASE - round((height or 8) * 100 / S)
    peaks = np.flatnonzero((score > 0.32) & (np.arange(len(score)) >= 6))
    if len(peaks):
        # Roof edges tend to separate bright sky from a textured wall.
        above = im[np.maximum(0, peaks[:, None] - np.arange(4, 23)[None, :]), l:r].mean(
            axis=1
        )
        below = im[peaks[:, None] + np.arange(6, 23)[None, :], l:r].mean(axis=1)
        step = np.median(above - below, axis=(1, 2))
        best = score[peaks] + 0.007 * np.clip(step, -50, 90) - 0.0008 * peaks
        # Prefer the uppermost continuous course over a balcony halfway down.
        likely = peaks[(best >= best.max() - 0.20) & (step > 6)]
        return int(min(likely) if len(likely) else peaks[best.argmax()])
    return int(np.clip(prior, 2, BASE - 100))


def peaks(m, extent, lo, n):
    valid = (m == maximum_filter1d(m, extent, axis=-1)) & (m >= lo)
    limited = np.where(valid, m, -1)
    return np.argsort(-limited, axis=-1)[..., :n]


def proposals(gx, gy, l, t, r):
    # A voting band of 80 cm moves down the wall. Collect co-occurring
    # vertical peaks before looking for the horizontal returns of each pair.
    vertical = cv.blur(gx, (1, 20))[t + 12 : BASE - 10 : 10, l:r]
    x = peaks(vertical, 9, 0.21, 15)
    scores = np.take_along_axis(vertical, x, axis=1)
    x = np.where(scores >= 0.21, x + l, -500)
    i, j = np.triu_indices(x.shape[1], 1)
    pairs = np.sort(np.stack([x[:, i], x[:, j]], axis=-1), axis=-1).reshape(-1, 2)
    a, c = np.unique(pairs, axis=0).T
    valid = (a >= l) & (c - a >= 16) & (c - a <= 72)
    a, c = a[valid], c[valid]
    if not len(a):
        return []
    hx = cv.integral(gy)
    vy = cv.integral(gx.T)
    spans = (hx[1:, c - 1] - hx[1:, a + 1]) - (hx[:-1, c - 1] - hx[:-1, a + 1])
    y = peaks(spans[t + 4 : BASE].T / (c - a - 2)[:, None], 9, 0.18, 18) + t + 4
    i, j = np.triu_indices(y.shape[1], 1)
    b, d = np.sort(np.stack([y[:, i], y[:, j]], axis=-1), axis=-1).reshape(-1, 2).T
    a, c = np.repeat(a, len(i)), np.repeat(c, len(i))
    w, h = c - a, d - b
    normal = (h >= 24) & (h <= 66) & (w < 2.2 * h) & (h <= 3 * w)
    a, b, c, d = np.stack([a, b, c, d])[:, normal]
    if not len(a):
        return []

    def line(integral, x, y, z):
        return (
            (integral[x + 1, z] - integral[x, z])
            - (integral[x + 1, y] - integral[x, y])
        ) / (z - y)

    def support(integral, x, y, z):
        main = line(integral, x, y + 1, z - 1)
        outer = (
            line(integral, x, np.maximum(0, y - 9), y - 1)
            + line(integral, x, z + 2, z + 10)
        ) / 2
        return main, outer

    main, extend = np.array(
        [
            support(vy, a, b, d),
            support(vy, c, b, d),
            support(hx, b, a, c),
            support(hx, d, a, c),
        ]
    ).transpose(1, 0, 2)
    value = main.mean(axis=0) + 0.38 * main.min(axis=0) - 0.43 * extend.mean(axis=0)
    value += np.minimum(c - a, 42) * 0.0018
    value += np.minimum(d - b, 51) * 0.0018
    value -= np.maximum(0, d - b - 54) * 0.007 * (d - b < 90)

    viable = (value > 0.66) & (main.min(axis=0) > 0.19)
    return sorted(
        [
            (float(value[i]), [int(x[i]) for x in (a, b, c, d)])
            for i in np.flatnonzero(viable)
        ],
        reverse=True,
    )


def towers(images, gx, l, t, r):
    # A bright central mullion and a run of close horizontal members
    # distinguish a continuous stairwell from ordinary stacked windows.
    gray = np.array([im.mean(axis=2) for im in images])
    contrast = gray - 0.5 * (np.roll(gray, 6, axis=2) + np.roll(gray, -6, axis=2))
    strip = contrast[:, t + 15 : BASE - 78, :].mean(axis=1)
    common = np.minimum(*maximum_filter1d(strip, 5, axis=1))
    xs = find_peaks(common + strip.mean(axis=0), distance=14, height=20)[0]
    found = []
    for x in xs:
        if x < l + 15 or x > r - 15:
            continue
        profiles = gray[:, :, x - 13 : x + 14].mean(axis=2)
        peaks = [find_peaks(v, distance=12, prominence=8)[0] for v in profiles]
        pairs = [
            int(a)
            for a in peaks[0]
            if t + 5 < a < BASE - 53 and np.any(abs(a - peaks[1]) < 5)
        ]
        # A landing can hide one crossbar. Other spacings must agree.
        if len(pairs) < 5:
            continue
        runs = np.split(
            pairs, np.flatnonzero((np.diff(pairs) > 57) | (np.diff(pairs) < 14)) + 1
        )
        rows = max(runs, key=len)
        delta = np.diff(rows)
        if len(rows) < 5 or rows[-1] - rows[0] < 86:
            continue
        if np.sum(delta > 29) > 1 or np.std(delta[delta <= 29]) > 3.6:
            continue
        b, d = int(rows[0]), int(rows[-1])
        if (delta[-1] > 28 or d > BASE - 69) and len(rows) >= 6:
            d = int(rows[-2])
        if d - b > 172 or d > BASE - 69:
            continue
        if np.min(contrast[:, b:d, x - 2 : x + 3].mean(axis=1).max(axis=1)) < 11:
            continue
        support = gx[b:d].mean(axis=0)

        def jamb(sign, x=x, support=support):
            choices = x + np.arange(13, 26) * sign
            return int(
                choices[
                    np.argmax(support[choices] - 0.014 * abs(abs(choices - x) - 18))
                ]
            )

        a, c = jamb(-1), jamb(1)
        if min(support[a], support[c]) < 0.22 or abs(c + a - 2 * x) > 6:
            continue
        found.append((float(1 + common[x] / 40), [a, b, c, d]))
    return sorted(found, reverse=True)


def select(candidates):
    chosen = []
    for score, box in candidates:
        l, t, r, b = box
        if not any(
            l < c + 3 and r > a - 3 and t < d + 3 and b > y - 3
            for _, (a, y, c, d) in chosen
        ):
            chosen.append((score, box))
    return chosen


def kind(box):
    l, t, r, b = box
    w, h = (r - l) * S, (b - t) * S
    if h > 340:
        return "stair"
    if h >= 190 and w <= 180:
        return "panel" if w < 130 else "side"
    return "sash" if w < 123 else ("pair" if w < 193 else "triple")


def levels(selected):
    groups = []
    for score, box in sorted(selected, key=lambda pair: pair[1][1]):
        if kind(box) == "stair":
            continue
        if not groups or box[1] - groups[-1][0][1][1] > 9:
            groups.append([])
        groups[-1].append((score, box))
    return groups


def deck_seeds(views, horizontals, openings, l, r):
    # Backproject the slab and rail together at an explicit depth prior.
    # Door hypotheses still need two visible jambs at the wall plane.
    prior = 1.2
    layers = []
    y, x = np.indices(horizontals[0].shape, dtype=np.float32)
    for v, horizontal in zip(views, horizontals, strict=True):
        a, b, d = map(float, v["pose"])
        if d < prior + 1:
            return []
        factor = prior / (d - prior)
        layers.append(
            cv.remap(
                horizontal,
                x + (x - 50 - a * 25) * factor,
                y + (y - BASE + b * 25) * factor,
                cv.INTER_LINEAR,
            )
        )
    pair = np.minimum(*maximum_filter1d(layers, 5, axis=1))
    edge = cv.blur(pair, (11, 1))
    deck = []
    for _, a, b, c, d in sorted(openings, key=lambda p: abs((p[3] - p[1]) - 96)):
        if d - b < 150 or c - a > 148 or b > 235 or d - b > 255:
            continue
        centre = round((a + c) / (2 * S))
        best = None
        for bottom in range((b + 400 + 198) // S, (b + 400 + 244) // S):
            if bottom * S - 400 > 465 or abs(bottom * S - 400 - d) > 68:
                continue
            score = edge[bottom] - 0.02
            rail = edge[bottom - 28 : bottom - 19].max(axis=0)
            active = (score > 0.31) & (rail > 0.18)
            runs = np.diff(np.r_[0, active, 0])
            for left, right in zip(
                np.flatnonzero(runs == 1), np.flatnonzero(runs == -1), strict=True
            ):
                left, right = max(l, left), min(r, right)
                if right - left < 36 or not left < centre < right:
                    continue
                confidence = (
                    score[left:right] + 0.48 * rail[left:right]
                ).mean() - 0.002 * abs(bottom * S - 400 - b - 215)
                if confidence > 0.71 and (best is None or confidence > best[0]):
                    best = confidence, int(left), int(right), bottom
        if not best:
            continue
        _, left, right, bottom = best
        level = bottom * S - 400
        if any(
            abs(y - level) < 90 and left * S < v and right * S > u
            for u, v, y, _, _ in deck
        ):
            continue
        if any(u < c and v > a and d <= t < level + 10 for _, u, t, v, _ in openings):
            continue
        for item in openings:
            if item[1:] == [a, b, c, d]:
                item[0] = "panel" if c - a < 128 else "side"
                item[4] = level
        deck.append([left * S, right * S, level, prior, "plain"])
    return sorted(deck, key=lambda x: x[2])


def classify(openings, decks):
    for row in openings:
        kind, a, b, c, d = row
        if kind not in ("side", "panel"):
            continue
        attached = any(
            l < (a + c) / 2 < r and abs(floor - d) < 35 for l, r, floor, *_ in decks
        )
        lobby = any(
            k == "stair" and abs(x + z - a - c) < 60 and 0 <= b - y < 185
            for k, x, _, z, y in openings
        )
        if attached or lobby:
            continue
        # A tall opening on the upper wall needs access evidence. Stacked
        # windows can be as tall as the door at the adjacent landing.
        repeated = any(
            abs(x + z - a - c) < 48 and abs(y - b) > 200 and abs(c - a - z + x) < 45
            for _, x, y, z, _ in openings
        )
        if d < 485 or (d < 675 and repeated) or (d - b < 206 and c - a > 100):
            row[0] = "sash" if c - a < 145 else "pair"


def brick(im, openings, l, t, r):
    # The illuminated masonry sits outside the observed openings.
    mask = np.zeros(im.shape[:2], bool)
    mask[t + 8 : BASE - 45, l + 6 : r - 6] = True
    for _, a, b, c, d in openings:
        mask[(b + 400) // S - 3 : (d + 400) // S + 3, a // S - 3 : c // S + 3] = False
    samples = im[mask]
    if not len(samples):
        samples = im[t:BASE, l:r].reshape(-1, 3)
    tone = samples.mean(axis=1)
    colors = samples[tone >= np.quantile(tone, 0.55)]
    return "#{:02x}{:02x}{:02x}".format(
        *tuple(np.median(colors, axis=0)[::-1].astype(int))
    )


def draw(width, views, height=None):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] for v in views)
    ):
        return None
    if any(not np.isfinite([*v["shift"], *v["pose"]]).all() for v in views):
        return None
    if (
        views[0]["image"].shape != views[1]["image"].shape
        or views[0]["image"].shape[1] < 380
    ):
        raise ValueError("Expected paired crops of the same dimensions")
    if any(v["image"].shape[0] != 1360 for v in views):
        raise ValueError("Expected architect crop at 100 pixels per metre")
    if (
        not np.isfinite(width)
        or width < 2
        or (height is not None and not np.isfinite(height))
    ):
        return None
    (im, v1, h1), (second, v2, h2) = map(edges, views)
    l = 200 // S
    r = min(round((200 + width * 100) / S), im.shape[1] - 11)
    gx, gy = consensus(v1, v2, 1), consensus(h1, h2, 0)
    t = roof(im, gy, l, r, height)
    choices = proposals(gx, gy, l - 16, t, min(r + 16, im.shape[1] - 11))
    candidates = []
    for evidence, (a, b, c, d) in towers((im, second), gx, l, t, r):
        # Lobby thresholds can be wider than doors to adjoining balconies.
        lobbies = [
            (s, o)
            for s, o in choices
            if abs(o[0] + o[2] - a - c) < 14
            and 2 < o[1] - d < 45
            and o[3] - o[1] >= 46
            and o[2] - o[0] <= 45
        ]
        if lobbies:
            candidates.append((evidence, [a, b, c, d]))
            best = lobbies[0]
            candidates.append((best[0] + 0.2, best[1]))
    selected = select(
        candidates
        + [
            (s, p)
            for s, p in choices
            if (p[0] + p[2]) / 2 > l + 3 and (p[0] + p[2]) / 2 < r - 3
        ]
    )
    if len(selected) < 2:
        return None
    groups = levels(selected)
    heads = [int(np.median([box[1] for _, box in group]) * S - 400) for group in groups]
    selected = sorted([p for p in selected if kind(p[1]) == "stair"]) + [
        p for group in groups for p in sorted(group, key=lambda p: p[1][0])
    ]
    openings = [
        [kind(box), a * S, y * S - 400, c * S, d * S - 400]
        for _, box in selected
        for a, y, c, d in [box]
    ]
    l = min(l, min(o[1] // S for o in openings) - 4)
    r = max(r, max(o[3] // S for o in openings) + 4)
    decks = deck_seeds(views, (h1, h2), openings, l, r)
    classify(openings, decks)
    return {
        "wall": [l * S, t * S - 400, r * S, 860],
        "openings": openings,
        "decks": decks,
        "brick": brick(im, openings, l, t, r),
        "stone": "#bbb5aa",
        "trim": "#dedbd2",
        "iron": "#353636",
        "posts": False,
        "lintel": False,
        "survey": {
            "heads": heads,
            "depthPrior": 1.2,
            "scores": [round(s, 3) for s, _ in selected],
            "status": "proposal",
        },
    }
