"""Fit a raised parapet against two registered silhouettes above the street wall."""

import copy

import cv2 as cv
import numpy as np
from scipy.ndimage import median_filter

TOP = -710
STEP = 4


def edge(im):
    """First sustained change from sky to masonry, ignoring overhead wires."""
    b = cv.cvtColor(im, cv.COLOR_BGR2GRAY).astype("f")
    grey = cv.morphologyEx(
        b, cv.MORPH_CLOSE, cv.getStructuringElement(cv.MORPH_ELLIPSE, (14, 14))
    )
    down = cv.GaussianBlur(grey, (5, 5), 2)[3::STEP, ::STEP]
    a = np.cumsum(down > 156, axis=0)
    d = np.cumsum(down < 153, axis=0)
    score = (a[9:-13] - a[:-22]) / 9 + (d[22:] - d[9:-13]) / 13
    qualifies = score > 1.57
    y = np.where(qualifies, score, 0)
    y[np.arange(y.shape[0])[:, None] > np.argmax(qualifies, axis=0) + 9] = 0
    top = STEP * (np.argmax(y, axis=0) + 10) + 1
    return np.where(y.max(axis=0) > 0, top + TOP, np.nan)


def spans(x, view):
    dx, dy = view["shift"]
    edges = edge(view["image"])
    raw = (
        np.interp(
            x + dx, STEP * np.arange(len(edges)), edges, left=np.nan, right=np.nan
        )
        - dy
    )
    ok = np.isfinite(raw)
    if ok.mean() < 0.48:
        return []
    vals = raw[ok]
    support = (abs(vals[:, None] - vals[None]) < 9).sum(axis=1)
    use = abs(vals - vals[support.argmax()]) < 9
    if use.sum() < 0.15 * len(raw):
        return []
    base = float(np.median(vals[use]))
    height = median_filter(base - np.interp(x, x[ok], vals), size=5)
    segments = np.flatnonzero(np.diff(np.r_[False, height >= 13, False])).reshape(-1, 2)
    out = []
    for i, j in segments:
        center = (x[i] + x[j - 1]) / 2
        if (
            min(i, len(x) - j) < 4
            or j - i < 22
            or j - i > 0.65 * len(x)
            or abs(center - x.mean()) > 0.21 * np.ptp(x)
            or ok[i:j].mean() < 0.74
        ):
            continue
        out.append((base, i, j, height))
    return out


def shape(x, kind):
    t = np.abs(x)
    if kind == "step":
        return (t <= 1).astype(float)
    if kind == "tiered":
        return (t <= 0.67).astype(float)
    if kind == "arch":
        return np.maximum(1 - t * t, 0)
    if kind == "gable":
        return np.maximum(1 - t, 0)
    if kind == "ogee":
        return (1 + np.cos(np.pi * np.minimum(1, t))) / 2
    raise ValueError(kind)


def profile(x, fit):
    t = (np.asarray(x) - fit["center"]) * 2 / fit["span"]
    return (
        fit["base"]
        - np.where(np.abs(t) <= 1, fit["spring"], 0)
        - (fit["rise"] - fit["spring"]) * shape(t, fit["shape"])
    )


def solve(x, a, b):
    y, i, j, v = a
    z, k, l, w = b
    if abs(y - z) > 18 or max(abs(i - k), abs(j - l)) * STEP > 42:
        return
    start, end = round((i + k) / 2), round((j + l) / 2)
    if np.median(abs(v[start:end] - w[start:end])) > 15:
        return
    around = slice(max(0, start - 16), end + 16)
    sx = x[around]
    target = np.minimum(v[around], w[around])
    center = (x[start] + x[end - 1]) / 2
    radius = (end - start) * STEP / 2
    ds, rs = np.mgrid[-12:13:4, -16:69:4]
    c = center + ds.ravel()
    r = radius + rs.ravel()
    t = (sx[None, :] - c[:, None]) / r[:, None]
    solutions = []
    for kind in ("step", "tiered", "arch", "gable", "ogee"):
        f = shape(t, kind)
        for spring in {"step": [0], "tiered": [16, 24, 32, 40]}.get(
            kind, [0, 12, 24, 32]
        ):
            shoulder = (abs(t) <= 1) * spring
            above = np.sum((target - shoulder) * f, axis=1) / np.sum(f * f, axis=1)
            error = abs(target - shoulder - f * above[:, None])
            loss = np.mean(np.minimum(25, error), axis=1)
            loss[(above < 13) | (above + spring > 170)] = np.inf
            best = loss.argmin()
            solutions.append(
                (
                    float(loss[best]),
                    kind,
                    spring,
                    round(above[best] + spring),
                    round(c[best]),
                    round(2 * r[best]),
                )
            )
    loss, kind, spring, rise, mid, span = min(solutions)
    if loss > 9 or rise < 17 or rise > span * 0.7:
        return
    return {
        "shape": kind,
        "base": round((y + z) / 2),
        "center": mid,
        "span": span,
        "rise": rise,
        "spring": spring,
    }


def fit(width, views):
    if (
        len(views) != 2
        or len({v["id"] for v in views}) != 2
        or not all(v["registered"] for v in views)
        or not 4 <= width <= 18
    ):
        return
    x = np.arange(200, 200 + 100 * width, STEP)
    a, b = [spans(x, v) for v in views]
    candidates = [fit for left in a for right in b if (fit := solve(x, left, right))]
    if len(candidates) == 1:
        return candidates[0]


def apply(plan, part):
    if not part or not plan or any(plan.get(k) for k in ("arch", "gables", "eaves")):
        return
    l, _, r, _ = plan["wall"]
    base = part["base"]
    mid = part["center"]
    span = part["span"]
    if (
        mid - span / 2 < l
        or mid + span / 2 > r
        or any(o[2] < base + 20 for o in plan["openings"])
    ):
        return
    result = copy.deepcopy(plan)
    result["wall"][1] = base
    trim = result.get("cap", result["stone"])
    boxes = result.setdefault("details", [])
    count = max(1, round(span / 4))
    step = span / count
    for x in mid - span / 2 + (np.arange(count) + 0.5) * step:
        y = float(profile(x, part))
        boxes.append([float(x), (base + y) / 2, step, base - y, 0, 26, result["brick"]])
        boxes.append([float(x), y + 1, step + 0.25, 8, 1, 33, trim])
    return result
