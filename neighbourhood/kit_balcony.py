"""Projecting decks measured against two façade-rectified working photographs."""

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import block_architect as arch

DOORS = {
    "side",
    "twin",
    "slider",
    "glazed",
    "light",
    "dark",
    "double",
    "sidelights",
    "panel",
    "wood",
    "solid",
    "small",
    "split",
    "red",
}


def _features(view):
    gray = cv.GaussianBlur(cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY), (5, 5), 1.25)
    dx = cv.Sobel(gray, cv.CV_32F, 1, 0) / 8
    dy = cv.Sobel(gray, cv.CV_32F, 0, 1) / 8

    def strength(a, b):
        return np.clip((np.abs(a) - 0.4 * np.abs(b)) / 12, 0, 1)

    return cv.merge([strength(dy, dx), strength(dx, dy)])


def _sample(view, features, x, y, z):
    u, v = arch.project(
        x[None, None, :],
        y[None, :, None],
        z[:, None, None],
        view["pose"],
        view["shift"],
    )
    maps = [
        a.reshape(-1, len(x)).astype(np.float32)
        for a in np.broadcast_arrays(u, v + 400)
    ]
    return cv.remap(features, *maps, cv.INTER_LINEAR).reshape(len(z), len(y), len(x), 2)


def _match(deck, views, features):
    l, r, h, prior, _ = deck
    x = np.arange(l - 48, r + 50, 2)
    y = np.arange(-140, 52, 2)
    z = np.arange(0, 2.45, 0.04)
    pair = np.array(
        [_sample(v, f, x, y + h, z) for v, f in zip(views, features, strict=True)]
    )
    stripe = (x > l + 20) & (x < r - 20)
    # A continuous front edge must agree in both cameras. Compare a slab
    # and a second line at guard height against the flush-wall hypothesis.
    horizontal = pair[..., 0][:, :, :, stripe].mean(axis=-1)
    rows = maximum_filter1d(horizontal, 3, axis=2)
    common = np.sqrt(np.prod(rows, axis=0))
    under = maximum_filter1d(common, 5, axis=1, mode="constant", origin=-2)
    slab = common.copy()
    slab[:, :-6] += 0.7 * under[:, 6:]
    slab[:, abs(y) > 12] = 0
    slab *= np.exp(-((y / 25.0) ** 2))
    cap = common * ((y >= -122) & (y <= -73))
    iy = slab.argmax(axis=1)
    edge = slab.max(axis=1)
    rail = cap.max(axis=1)
    # Similar picket positions at both angles resolve nearby parallel edges.
    profile = pair[..., 1][:, :, (y >= -78) & (y <= -20)].mean(axis=2)[:, :, stripe]
    norm = profile - profile.mean(axis=2, keepdims=True)
    corr = (norm[0] * norm[1]).mean(axis=1) / (
        0.002 + np.prod(norm.std(axis=2), axis=0)
    )
    post = maximum_filter1d(
        pair[..., 1][:, :, (y >= -80) & (y <= -12)].mean(axis=2), 3, axis=2
    )
    # Leading post endpoints should hide the horizontal fascia beyond their span.
    fac = pair[..., 0][:, np.arange(len(z)), iy, :]
    fac = maximum_filter1d(fac, 5, axis=2)

    def endpoint(origin, step):
        choices = np.flatnonzero(abs(x - origin) <= 26)
        inner = fac[:, :, choices + 8 * step]
        outer = fac[:, :, choices - 8 * step]
        signal = post[:, :, choices] + 0.38 * (inner - outer)
        support = np.mean(signal, axis=0) + 0.45 * np.min(signal, axis=0)
        support -= abs(x[choices] - origin) * 0.006
        best = support.argmax(axis=1)
        return support.max(axis=1), x[choices[best]]

    ls, left = endpoint(l, 1)
    rs, right = endpoint(r, -1)
    score = edge + 0.68 * rail + 0.25 * corr + 0.48 * (ls + rs)
    support = score - 0.09 * abs(z - prior)
    baseline = float(max(score[z < 0.4]))
    return support, [
        {
            "x": [int(left[i]), int(right[i])],
            "posts": round(float(ls[i] + rs[i]), 2),
            "z": round(float(z[i]), 2),
            "dy": int(y[iy[i]]),
            "height": int(np.clip(y[iy[i]] - y[cap[i].argmax()], 84, 108)),
            "score": round(float(score[i]), 3),
            "base": round(baseline, 3),
            "edge": round(float(edge[i]), 3),
            "rail": round(float(rail[i]), 3),
            "corr": round(float(corr[i]), 3),
        }
        for i in range(len(z))
    ]


def _stacks(candidates, views, features):
    """Pool depth evidence only for geometrically repeated decks.

    A sharp response on one floor can disambiguate a railing hidden on
    another. Each floor must still pass the local support checks.
    """
    groups = {}
    for idx, deck in candidates:
        left, right, _, depth, _ = deck
        groups.setdefault((left, right, depth), []).append((idx, deck))
    for group in groups.values():
        sweeps = [_match(deck, views, features) for _, deck in group]
        best = int(np.argmax(np.mean([score for score, _ in sweeps], axis=0)))
        for (idx, deck), (_, items) in zip(group, sweeps, strict=True):
            yield idx, deck, items[best]


def fit(plan, width, views):
    if (
        len(views) != 2
        or not all(v["registered"] for v in views)
        or abs(views[0]["pose"][0] - views[1]["pose"][0]) < 2
    ):
        return None
    candidates = []
    for j, deck in enumerate(plan.get("decks", [])):
        l, r, y, z, style = deck
        if style != "plain" or not 150 <= r - l <= 950 or y > plan["wall"][3] - 190:
            continue
        if any(
            kind in DOORS and l <= (a + c) / 2 <= r and abs(y - d) < 22
            for kind, a, b, c, d in plan["openings"]
        ):
            candidates.append((j, deck))
    if not candidates:
        return None
    features = [_features(v) for v in views]
    accepted = []
    for idx, deck, result in _stacks(candidates, views, features):
        margin = result["score"] - result["base"]
        if not (
            0.68 <= result["z"] <= 2.32
            and abs(result["z"] - deck[3]) <= 0.54
            and margin >= 0.14
            and result["edge"] >= 0.63
            and result["rail"] >= 0.28
            and result["posts"] >= 1.2
            and result["score"] >= 1.72
        ):
            continue
        left, right = result["x"]
        floor = deck[2] + result["dy"]
        # Do not strand an existing support when the fitted deck shrinks.
        if any(
            deck[0] <= x <= deck[1]
            and dh > 170
            and cy - dh / 2 <= deck[2] + 18 <= cy + dh / 2
            and (x < left or x > right or projection > 100 * result["z"] + 5)
            for x, cy, _, dh, projection, _, _ in plan.get("details", [])
        ):
            continue
        sill = min(
            (
                d
                for kind, a, b, c, d in plan["openings"]
                if kind in DOORS
                and left <= (a + c) / 2 <= right
                and abs(d - deck[2]) < 22
            ),
            default=None,
        )
        if sill is None or not -8 <= floor - sill <= 21:
            continue
        result.update(
            index=idx,
            before=list(deck),
            after=[left, right, floor, result["z"], deck[4]],
        )
        result["confidence"] = round(
            min(0.97, 0.32 + margin * 0.37 + result["score"] * 0.11), 3
        )
        accepted.append(result)
    if not accepted:
        return None
    best = max(accepted, key=lambda x: x["confidence"])
    l, r, y, z, _ = best["after"]
    cx = 2 + width / 2
    floor = (860 - y) / 100
    return {
        "name": "Projecting balcony",
        "description": "The two photographs support an upper deck in front of the wall. The exposed slab edge and railing constrain its projection.",
        "parameters": {
            "Span": f"{(r - l) / 100:.2f} m",
            "Projection": f"{z:.2f} m",
            "Floor height": f"{floor:.2f} m",
            "Guard": f"{best['height'] / 100:.2f} m",
            "Fitted decks": str(len(accepted)),
        },
        "bounds": [
            l / 100 - cx - 0.20,
            floor - 0.47,
            -0.21,
            r / 100 - cx + 0.20,
            floor + 1.53,
            z + 0.25,
        ],
        "confidence": best["confidence"],
        "decks": accepted,
    }


def apply(plan, width, fit):
    """Move the front fascia and screens with their supporting deck."""
    for match in fit["decks"]:
        a, b, old, prior, _ = match["before"]
        l, r, y, z, _ = match["after"]
        plan["decks"][match["index"]] = list(match["after"])
        for detail in plan.get("details", []):
            x, h, w, height, projection, thickness, _ = detail
            if (
                a <= x <= b
                and height > 170
                and projection > 50
                and abs(h - height / 2 - old) < 2
            ):
                foot = h + height / 2
                detail[1] = (foot + y) / 2
                detail[3] = foot - y
                detail[0] = min(r - w / 2, max(l + w / 2, x))
                detail[4] = min(projection, 100 * z - thickness / 2)
                continue
            if (
                a <= x <= b
                and old - 120 < h <= old + 40
                and abs(projection - 100 * prior) <= 15
                and projection > 50
            ):
                detail[0] = l + (x - a) * (r - l) / (b - a)
                detail[1] += y - old
                detail[2] = w * (r - l) / (b - a)
                detail[4] += 100 * (z - prior)


def decorate(model, plan, width, fit):
    """Set individual guard heights and add picket caps only on fitted decks."""
    original = plan.get("railHeight", 87) / 100
    for match in fit["decks"]:
        l, r, y, z, _ = match["after"]
        top = (860 - y) / 100 + original
        for rod in model["rods"]:
            for p in rod[:2]:
                if (
                    abs(p[1] - top) < 0.001
                    and l - 200 <= 100 * p[0] <= r - 200
                    and 0 < p[2] <= z
                ):
                    p[1] += match["height"] / 100 - original
        for x in (l + 4, r - 4):
            model["boxes"].append(
                [
                    width / 2 - (x - 200) / 100,
                    top + match["height"] / 100 - original,
                    z - 0.03,
                    0.065,
                    0.075,
                    0.065,
                    plan.get("guard", plan["iron"]),
                ]
            )


def landmarks(plan, width, fit):
    """Physical corners on the upper outboard line of the slab."""

    def corner(deck, i):
        return [(deck[i] - 200) / 100 - width / 2, (860 - deck[2]) / 100, deck[3]]

    return [
        (corner(m["before"], i), corner(m["after"], i))
        for m in fit["decks"]
        for i in (0, 1)
    ]
