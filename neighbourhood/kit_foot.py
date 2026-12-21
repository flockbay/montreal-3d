"""Find a common bottom flight in two municipal views, ignoring unrelated steps."""

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_turn


def field(image):
    gray = cv.GaussianBlur(cv.cvtColor(image, cv.COLOR_BGR2GRAY), (5, 5), 1.3).astype(
        "f"
    )
    gx, gy = [np.abs(cv.Sobel(gray, -1, i, 1 - i) / 8) for i in (1, 0)]
    edge = np.clip((gy - 0.65 * gx - 1) / 6, 0, 1)
    # Short edges terminating at both sides of a stair are stronger than a long course.
    middle = cv.blur(edge, (89, 1))
    side = cv.blur(edge, (33, 1))
    outside = (np.roll(side, 80, axis=1) + np.roll(side, -80, axis=1)) / 2
    response = middle - 0.42 * outside
    return cv.dilate(response, np.ones((9, 1), np.uint8))


def support(view, im, x, y, z):
    u, v = arch.project(x, y, z / 100, view["pose"], view["shift"])
    ix = np.rint(u + 300).astype(int)
    iy = np.rint(v - 200).astype(int)
    ok = (ix > 75) & (ix < im.shape[1] - 75) & (iy >= 0) & (iy < im.shape[0])
    values = im[np.clip(iy, 0, len(im) - 1), np.clip(ix, 0, im.shape[1] - 1)]
    values = np.where(ok, values, 0)
    return values


def candidates(deck, wall, prior, views):
    l, r, _h, d, _ = deck
    x0, y0, z0 = prior["flight"][2][-1]
    side = prior["side"]
    a, b = (
        [l - 315, l - 110]
        if side == "left"
        else (
            [r + 110, r + 315]
            if side == "right"
            else [(l + r) // 2 + 94, (l + r) // 2 + 308]
        )
    )
    start = round(d * 100) if side == "front" else round(d * 100) // 2
    x, y, z = np.mgrid[
        max(a, x0 - 126, wall[0] - 12) : min(b, x0 + 126, wall[2] + 12) : 6,
        max(736, y0 - 84) : min(871, y0 + 84) : 4,
        max(z0 - 182, start + 157) : min(z0 + 182, start + 406) : 8,
    ].reshape(3, -1)
    if not len(x):
        return []
    # The last few treads typically face the street.
    step = np.arange(-1, 7)
    fields = [field(v["image"]) for v in views]

    def samples(centres):
        marks = [
            support(
                v,
                im,
                centres[:, None],
                y[:, None] - 18 * step,
                z[:, None] - 24 * (step - 0.5),
            )
            for v, im in zip(views, fields, strict=True)
        ]
        return np.stack(marks, axis=1)

    values = samples(x)
    on = values[:, :, 2:]
    strength = on.mean(axis=2) - 0.3 * values[:, :, :2].mean(axis=2)
    score = strength.mean(axis=1) + 0.45 * strength.min(axis=1)
    score -= 0.00032 * np.abs(z - z0) + 0.0004 * np.abs(x - x0)
    # Twin flights straddling a party line can line up at a false depth.
    # Prefer the inner flight if the outer treads also line up in both cameras.
    paired = np.zeros(len(score), dtype=bool)
    if side != "front":
        offset = 115 if side == "right" else -115
        other = samples(x + offset)[:, :, 2:]
        adjacent = other.mean(axis=2).min(axis=1)
        paired = (
            (adjacent > 0.48)
            & (on.mean(axis=2).min(axis=1) > 0.4)
            & ((other > 0.2).sum(axis=2).min(axis=1) >= 4)
        )
        score += 0.65 * adjacent * paired
    best = []
    for i in np.argsort(-score)[:1600]:
        if any(
            abs(x[i] - j[0]) < 38 and abs(z[i] - j[2]) < 64 and abs(y[i] - j[1]) < 52
            for j in best
        ):
            continue
        best.append(
            [
                int(x[i]),
                int(y[i]),
                int(z[i]),
                float(score[i]),
                strength[i].astype(float).round(3).tolist(),
                (on[i] > 0.2).sum(axis=1).tolist(),
                bool(paired[i]),
            ]
        )
        if len(best) == 6:
            break
    return best


def estimate(deck, wall, prior, views):
    if not prior:
        return None, "no route"
    if (
        len(views) != 2
        or len({v["id"] for v in views}) != 2
        or not all(v["registered"] and v["pose"][2] > 7 for v in views)
    ):
        return None, "camera pair"
    peaks = candidates(deck, wall, prior, views)
    if not peaks:
        return None, "outside wall"
    x, y, z, score, ratings, count, paired = peaks[0]
    if score < 0.30 or min(ratings) < 0.1 or min(count) < 4:
        return None, "weak edges"
    if len(peaks) > 1 and score < peaks[1][3] + 0.035:
        return None, "competing locations"
    start, level, depth = prior["flight"][2][0]
    flight = kit_turn.flight(
        deck, prior["side"], abs(x - start), z - depth, y, round((y - level) / 18)
    )
    if not kit_turn.advances(np.array(arch.flight(flight))):
        return None, "folded flight"
    return {
        "side": prior["side"],
        "flight": flight,
        "strength": ratings,
        "lines": count,
        "paired": paired,
    }, "paired" if paired else "single"


def solve(deck, wall, prior, views):
    return estimate(deck, wall, prior, views)[0]
