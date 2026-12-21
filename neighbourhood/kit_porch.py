"""Fit a short run of straight stairs across the front edge of a low platform."""

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch


def field(im, width):
    gray = cv.GaussianBlur(cv.cvtColor(im, cv.COLOR_BGR2GRAY), (7, 7), 1.7).astype("f")
    down = -cv.Sobel(gray, -1, 0, 1) / 8
    across = np.abs(cv.Sobel(gray, -1, 1, 0) / 8)
    stripe = np.clip((down - 0.48 * across - 0.6) / 6, 0, 1)
    tread = cv.blur(stripe, (width - 9, 1))
    ends = cv.blur(stripe, (39, 1))
    offset = width // 2 + 33
    outside = (np.roll(ends, offset, axis=1) + np.roll(ends, -offset, axis=1)) / 2
    return cv.dilate(tread - 0.45 * outside, np.ones((7, 1), np.uint8))


def samples(view, edges, x, level, depth):
    u, v = arch.project(x, level, depth, view["pose"], view["shift"])
    i, j = np.rint(u + 300).astype(int), np.rint(v - 200).astype(int)
    ok = (i > 165) & (i < edges.shape[1] - 165) & (j >= 0) & (j < len(edges))
    return np.where(
        ok, edges[j.clip(0, len(edges) - 1), i.clip(0, edges.shape[1] - 1)], 0
    )


def profile(deck, grade, views, width):
    left, right, _, slab, _ = deck
    fields = [field(v["image"], width) for v in views]
    peaks = []
    for count in range(3, 7):
        x, z, rise, going = np.mgrid[
            left + width // 2 : right - width // 2 + 1 : 8, 84:251:8, 14:21:1, 26:36:4
        ].reshape(4, -1)
        if not len(x):
            continue
        top = grade - count * rise
        step = np.arange(-1, count + 1)
        values = np.stack(
            [
                samples(
                    v,
                    f,
                    x[:, None],
                    top[:, None] + rise[:, None] * step,
                    (z[:, None] + going[:, None] * step) / 100,
                )
                for f, v in zip(fields, views, strict=True)
            ],
            axis=1,
        )
        lines = values[:, :, 1:-1]
        evidence = lines.mean(axis=2) - 0.18 * (values[:, :, 0] + values[:, :, -1])
        score = (0.55 * evidence.mean(axis=1) + 0.45 * evidence.min(axis=1)) * (
            count / 4
        ) ** 0.30
        score -= (
            0.00175 * abs(z - 100 * slab)
            + 0.007 * abs(rise - 17)
            + 0.0005 * (width - 132)
        )
        for i in np.argsort(-score)[:120]:
            peaks.append(
                {
                    "width": width,
                    "x": int(x[i]),
                    "depth": int(z[i]) / 100,
                    "level": int(top[i]),
                    "rises": count,
                    "going": int(going[i]),
                    "score": round(float(score[i]), 4),
                    "lines": (lines[i] > 0.21).sum(axis=1).tolist(),
                    "strength": evidence[i].astype(float).round(3).tolist(),
                }
            )
    return peaks


def rank(deck, grade, views):
    peaks = [p for width in (132, 222) for p in profile(deck, grade, views, width)]
    return sorted(peaks, key=lambda s: -s["score"])


def solve(deck, grade, views):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] and v["pose"][2] > 7 for v in views)
    ):
        return None, "camera pair"
    peaks = rank(deck, grade, views)
    if not peaks:
        return None, "narrow deck"
    pick = peaks[0]
    if pick["score"] < 0.35 or min(pick["strength"]) < 0.18 or min(pick["lines"]) < 3:
        return None, "weak treads"
    for other in peaks[1:]:
        if other["score"] < pick["score"] - 0.027:
            break
        if (
            abs(other["x"] - pick["x"]) > 48
            or abs(other["depth"] - pick["depth"]) > 0.55
            or abs(other["level"] - pick["level"]) > 33
        ):
            return None, "competing locations"
    return pick, "fitted"


def doors(plan):
    from neighbourhood.kit_balcony import DOORS

    l, r, h, _, _ = plan["decks"][1]
    return [
        j
        for j, (k, a, _, b, bottom) in enumerate(plan["openings"])
        if k in DOORS and l <= (a + b) / 2 <= r and bottom > h + 100
    ]


def attach(plan, route, part):
    from neighbourhood import kit_turn

    result = kit_turn.attach(plan, route)
    if not part:
        return result
    l, r, h, _, _ = result["decks"][1]
    x, width, level, n = (part[key] for key in ("x", "width", "level", "rises"))
    if (
        not doors(result)
        or not l <= x - width / 2 < x + width / 2 <= r
        or not 14 * n <= result["wall"][3] - level <= 20 * n
    ):
        raise ValueError("Porch does not meet the landing")
    for j in doors(result):
        opening = result["openings"][j]
        opening[2] = max(h + 8, level - (opening[4] - opening[2]))
        opening[4] = level
    result["decks"][2:] = [[l, r, level, part["depth"], "low"]]
    result.update(
        entry=[x, width, n],
        open=True,
        postHeight=81,
        handrail=plan["iron"],
        going=part["going"],
    )
    return result
