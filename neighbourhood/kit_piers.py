"""Identify solid piers between panes using repeated bright strips in registered views."""

import copy

import cv2 as cv
import numpy as np


def bays(plan):
    return [
        o
        for o in plan["openings"]
        if o[0] == "wide" and o[2] > 300 and o[4] - o[2] > 210
    ]


def contrast(view, box):
    _, a, t, b, d = box
    dx, dy = np.rint(view["shift"]).astype(int)
    x, y = a + dx, b + dx
    top, bottom = t + 500 + dy, d + 315 + dy
    if (
        top < 0
        or bottom > len(view["image"])
        or x < 0
        or y > view["image"].shape[1]
        or y - x < 246
    ):
        return
    im = cv.cvtColor(view["image"][top:bottom, x:y], cv.COLOR_BGR2GRAY)
    line = np.median(im, axis=0)
    sums = np.r_[0, line.cumsum()]
    width, shift = np.mgrid[6:45:2, -18:19]
    votes = []
    for mid in np.rint(np.linspace(0, b - a, 4)[1:3]).astype(int):
        l = mid + shift - width // 2
        r = l + width
        inside = (sums[r] - sums[l]) / width
        outside = np.maximum(sums[l] - sums[l - 12], sums[r + 12] - sums[r]) / 12
        score = (inside - outside) - 0.18 * abs(shift)
        i, j = np.unravel_index(score.argmax(), score.shape)
        votes.append((int(width[i, j]), int(mid + shift[i, j] + a), float(score[i, j])))
    return votes


def measure(plan, views):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] for v in views)
    ):
        return
    windows = bays(plan)
    if not windows:
        return
    pairs = [[contrast(v, w) for w in windows] for v in views]
    if not all(r for options in pairs for r in options):
        return
    size, center, signal = np.moveaxis(np.array(pairs), -1, 0)
    valid = (size >= 16) & (signal >= 18)
    if (
        not valid.any(axis=(1, 2)).all()
        or valid.mean() < 0.625
        or not valid.any(axis=(0, 2)).all()
    ):
        return
    width = int(np.median(size[valid]))
    centers = []
    for i, (_, a, _, b, _) in enumerate(windows):
        for j, target in enumerate(np.linspace(a, b, 4)[1:3]):
            obs = center[:, i, j][valid[:, i, j]]
            centers.append(round(float(np.median(obs) if len(obs) else target)))
    return {"width": width, "centers": centers, "support": int(valid.sum())}


def apply(plan, part):
    result = copy.deepcopy(plan)
    if not part:
        return result
    holes = []
    half = part["width"] // 2
    dividers = iter(part["centers"])
    for o in plan["openings"]:
        if o not in bays(plan):
            holes.append(o.copy())
            continue
        _, a, t, b, d = o
        for _ in range(2):
            x = next(dividers)
            holes.append(["picture", a, t, x - half, d])
            result["details"].append(
                [x, (t + d) / 2, 2 * half, d - t, 5, 10, plan["stone"]]
            )
            a = x + half
        holes.append(["picture", a, t, b, d])
    result["openings"] = holes
    result["sashColors"].extend([plan["sashColors"][-1]] * len(part["centers"]))
    return result


def palette(plan, views):
    """Sample the brighter exposed wall face, excluding openings and clipped highlights."""
    left, roof, right, grade = plan["wall"]
    top = min(o[2] for o in bays(plan))
    colors = {}
    for name, y, z in [("brick", roof + 26, top - 94), ("stone", top + 18, grade - 65)]:
        candidates = []
        for v in views:
            dx, dy = np.rint(v["shift"]).astype(int)
            yy, xx = np.mgrid[y:z:5, left + 10 : right - 10 : 5]
            keep = (
                (xx + dx >= 0)
                & (xx + dx < v["image"].shape[1])
                & (yy + 400 + dy >= 0)
                & (yy + 400 + dy < len(v["image"]))
            )
            for _, a, b, c, d in plan["openings"]:
                keep &= (xx < a - 9) | (xx > c + 9) | (yy < b - 10) | (yy > d + 10)
            pts = v["image"][yy[keep] + 400 + dy, xx[keep] + dx]
            pts = pts[pts.max(axis=1) < 250]
            if len(pts) < 50:
                continue
            tone = np.median(pts, axis=0).astype(int)
            candidates.append(
                (float(tone.mean()), "#{:02x}{:02x}{:02x}".format(*tone[::-1]))
            )
        colors[name] = max(candidates, default=(0, plan[name]))[1]
    return colors
