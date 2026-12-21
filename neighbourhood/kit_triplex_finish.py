"""Test façade colours, rail finish and basement lights against working photos."""

from copy import deepcopy

import cv2 as cv
import numpy as np
from scipy.ndimage import maximum_filter1d

from neighbourhood import block_architect as arch
from neighbourhood import kit_drawing


def basement(above, grade, v, h):
    """Require a lintel and both jambs in the gap between the sill and grade."""
    _, l, _, r, b = above
    x1, x2 = l // 4, r // 4
    start = (b + 400) // 4 + 7
    stop = (grade + 400) // 4 - 17
    if stop <= start or r - l < 110:
        return
    heads = h[start:stop, x1 + 3 : x2 - 2].mean(axis=1)
    peak = int(heads.argmax())
    y = start + peak
    jamb = v[y + 1 : y + 16].mean(axis=0)
    support = [jamb[x - 3 : x + 4].max() for x in [x1, x2]]
    if heads[peak] < 0.40 or min(support) < 0.28 or np.mean(support) < 0.38:
        return
    return ["pair", l, 4 * y - 400, r, min(grade - 4, 4 * y - 300)]


def swatch(views, box, quantile=0.5):
    l, t, r, b = box
    samples = []
    for v in views:
        if not v["registered"]:
            continue
        x, y = np.rint(v["shift"]).astype(int)
        im = v["image"]
        if l + x < 0 or t + y + 400 < 0 or r + x > im.shape[1] or b + y + 400 > len(im):
            continue
        pts = im[t + y + 400 : b + y + 400 : 3, l + x : r + x : 3].reshape(-1, 3)
        pts = pts[(pts.max(axis=1) < 252) & (pts.min(axis=1) > 5)]
        if len(pts) < 12:
            continue
        samples.append(np.quantile(pts, quantile, axis=0))
    if samples:
        b, g, r = np.percentile(samples, 72, axis=0).round().astype(int)
        return f"#{r:02x}{g:02x}{b:02x}"


def iron(views, decks):
    """Follow contrast on the front handrail in several cameras."""
    votes = []
    pickets = []
    for v in views:
        gray = cv.cvtColor(v["image"], cv.COLOR_BGR2GRAY).astype("f")
        for l, r, level, depth, _ in decks[:2]:
            x, y = arch.project(
                np.array([l + 24, r - 24]), level - 98, depth, v["pose"], v["shift"]
            )
            a, b = np.rint(x).astype(int)
            u = round(y) + 400
            a = max(0, a)
            b = min(gray.shape[1], b)
            if b - a < 185 or not 48 < u < len(gray) - 48:
                continue
            mid = (
                round(arch.project(l, level - 48, depth, v["pose"], v["shift"])[1])
                + 400
            )
            columns = np.median(gray[mid - 27 : mid + 28, a:b], axis=0)
            raised = columns[5:-5] - (columns[:-10] + columns[10:]) / 2
            high = np.percentile(raised, 92)
            pickets.append(
                np.median(columns[5:-5][raised >= high]) if high >= 10 else 0
            )
            strip = gray[u - 44 : u + 45, a:b]
            tone = np.median(strip, axis=1)
            contrast = tone[14:-14] - (tone[:-28] + tone[28:]) / 2
            i = abs(contrast).argmax()
            if abs(contrast[i]) > 17:
                votes.append((contrast[i], tone[i + 14]))
    light = sum(c > 0 and t > 123 for c, t in votes)
    if (light >= 3 and light > 0.5 * len(votes)) or (
        len(pickets) >= 5 and np.percentile(pickets, 60) > 148
    ):
        return "#dedcd3"
    if sum(c < 0 and t < 100 for c, t in votes) >= 3:
        return "#302e2c"


def finish(plan, views):
    result = deepcopy(plan)
    top = result["openings"][0]
    _, l, y, r, _ = top
    for name, box, q in [
        ("stone", [l, y - 29, r, y], 0.76),
        ("trim", [l - 6, y, r + 6, y + 86], 0.9),
        ("brick", [l, y - 104, r, y - 50], 0.55),
    ]:
        colour = swatch(views, box, q)
        if colour:
            result[name] = colour
    result["iron"] = iron(views, plan["decks"]) or result["iron"]
    dx, dy = zip(*(kit_drawing.edges(v)[1:] for v in views))
    v, h = [
        np.median(maximum_filter1d(np.stack(x), 3, axis=axis), axis=0)
        for x, axis in ((dx, 2), (dy, 1))
    ]
    for above in [plan["openings"][2], plan["openings"][5]]:
        hit = basement(above, plan["wall"][3], v, h)
        if hit:
            result["openings"].append(hit)
    shades = []
    for kind, l, t, r, b in result["openings"]:
        if kind not in ("sash", "pair"):
            continue
        shades.append(swatch(views, [l + 12, t + 23, r - 12, b - 14]) or "#55575c")
    result["sashColors"] = shades
    return result


def split(source, portal):
    """The jamb detector must place a pair at the same elevation as a wide door."""
    if not portal:
        return source
    shared = [o for o in source["openings"] if o[0] == "double" and o[4] > 550]
    candidates = [o for o in portal["openings"] if o[0] == "panel"]
    if len(shared) != 1 or len(candidates) != 2:
        return source
    entry = shared[0]
    _, l, t, r, b = entry
    a, c = sorted(candidates, key=lambda o: o[1])
    if (
        r - l < 140
        or max(abs(a[1] - l), abs(c[3] - r)) > 30
        or a[3] >= c[1]
        or max(abs(t - o[2]) for o in candidates) > 40
        or abs((a[3] - a[1]) - (c[3] - c[1])) > 10
    ):
        return source
    if not any(left <= a[1] and right >= c[3] for left, right, *_ in source["decks"]):
        return source
    if any(
        o != entry and max(o[2], t) < min(o[4], b) and max(o[1], a[1]) < min(o[3], c[3])
        for o in source["openings"]
    ):
        return source
    out = deepcopy(source)
    out["openings"].remove(entry)
    out["openings"].extend([["panel", o[1], t, o[3], b] for o in [a, c]])
    return out
