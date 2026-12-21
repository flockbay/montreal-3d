"""Attach a check camera using wall patches outside two balcony edge bands."""

import math

import cv2 as cv
import numpy as np

BANDS = ((15, 266), (548, 635), (895, 1040))


def strips(view, bands=BANDS):
    """Crop before filtering so pixels in the excluded bands cannot bleed in."""
    for lo, hi in bands:
        grey = cv.cvtColor(view["image"][lo:hi], cv.COLOR_BGR2GRAY)
        blur = cv.GaussianBlur(grey, (7, 7), 1.8).astype("f")
        half = cv.resize(blur, None, fx=0.5, fy=0.5, interpolation=cv.INTER_AREA)
        yield np.clip(half - cv.GaussianBlur(half, (0, 0), 6), -40, 40)


def votes(view, destination, width, bands=BANDS):
    dx, dy = view["shift"]
    for band, (source, target) in enumerate(
        zip(strips(view, bands), destination, strict=True)
    ):
        h, w = source.shape
        for y in range(0, h - 30, 33):
            for x in range(50, w - 62, 53):
                center = 2 * x + 53
                if not 165 <= center - dx <= 235 + width * 100:
                    continue
                tile = source[y : y + 30, x : x + 53]
                if tile.std() < 4:
                    continue
                top, left = max(0, y - 21), max(0, x - 155)
                field = target[top : y + 51, left : x + 208]
                response = cv.matchTemplate(field, tile, cv.TM_CCOEFF_NORMED)
                _, peak, _, (u, v) = cv.minMaxLoc(response)
                if peak < 0.41:
                    continue
                response[max(0, v - 4) : v + 5, max(0, u - 6) : u + 7] = 0
                if response.max() > 0.96 * peak:
                    continue
                yield band, center, dx + 2 * (u + left - x), dy + 2 * (v + top - y)


def mode(matches):
    if len(matches) < 6:
        return
    samples = np.asarray(matches)
    offsets = samples[:, 2:]
    near = np.linalg.norm(offsets[:, None] - offsets[None, :], axis=2) < 15
    support = near.sum(axis=1)
    best = support.argmax()
    selected = samples[near[best]]
    if (
        len(selected) < 6
        or np.ptp(selected[:, 1]) < 260
        or len(set(selected[:, 0])) < 2
    ):
        return
    peak = np.median(selected[:, 2:], axis=0)
    if np.any(
        (support >= 0.65 * len(selected))
        & (np.linalg.norm(offsets - peak, axis=1) > 30)
    ):
        return
    return {"shift": peak.round(2).tolist(), "votes": len(selected)}


def align(views, test, width, bands=BANDS):
    if (
        len(views) != 2
        or len({v["id"] for v in [*views, test]}) != 3
        or not all(v["registered"] for v in views)
        or len({v["image"].shape for v in [*views, test]}) != 1
        or test["image"].shape[0] != 1360
    ):
        raise ValueError("Two registered inputs and a distinct check crop required")
    destination = list(strips(test, bands))
    peaks = [mode(list(votes(v, destination, width, bands))) for v in views]
    result = {"sources": peaks, "shift": None}
    if all(peaks):
        a, b = [p["shift"] for p in peaks]
        if math.dist(a, b) <= 14:
            result["shift"] = np.mean([a, b], axis=0).round(2).tolist()
    return result


def consensus(groups):
    """Withhold the offset when any single working view determines the result."""
    from itertools import chain

    if len(groups) < 3:
        return
    peak = mode(list(chain.from_iterable(groups)))
    if not peak:
        return
    support = [sum(math.dist(p[2:], peak["shift"]) < 15 for p in g) for g in groups]
    if sum(n >= 3 for n in support) < 3:
        return
    for i in range(len(groups)):
        rest = mode(list(chain.from_iterable(groups[:i] + groups[i + 1 :])))
        if not rest or math.dist(rest["shift"], peak["shift"]) > 8:
            return
    return peak | {"support": support}


def pool(views, test, width):
    if (
        len({v["id"] for v in [*views, test]}) != len(views) + 1
        or not all(v["registered"] for v in views)
        or len({v["image"].shape for v in [*views, test]}) != 1
        or test["image"].shape[0] != 1360
    ):
        raise ValueError("Distinct registered sources and separate check crop required")
    destination = list(strips(test))
    return consensus([list(votes(v, destination, width)) for v in views])
