"""Search independently for the two ends of a projecting slab in several photos."""

import cv2 as cv
import numpy as np
from scipy.ndimage import uniform_filter1d

from neighbourhood import block_architect as arch


def signal(view):
    image = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY).astype("f")
    blur = cv.GaussianBlur(image, (9, 9), 1.65)
    dx, dy = [abs(cv.Sobel(blur, -1, i, 1 - i)) / 8 for i in (1, 0)]
    y = np.clip((dy - 0.55 * dx - 1) / 6, 0, 1)
    y = cv.dilate(y, np.ones((9, 1), "f"))
    above = cv.dilate(y, np.ones((24, 1), "f"))
    y = y - 0.42 * np.roll(above, 26, axis=0)
    x = np.clip((dx - 0.5 * dy - 1) / 6, 0, 1)
    x = cv.dilate(cv.blur(x, (1, 74)), np.ones((1, 13), "f"))
    return y, x


def landing(fields, wall, head):
    a, _, b, _ = wall
    xs = np.arange(a - 80, b + 81, 4)
    ys = head + np.arange(197, 290, 2)
    depths = np.arange(0.72, 2.31, 0.04)
    votes = []
    posts = []
    for view, (h, v) in fields:
        u, y = arch.project(
            xs[None, None, :],
            ys[None, :, None],
            depths[:, None, None],
            view["pose"],
            view["shift"],
        )
        x = np.rint(u).astype(int)
        if np.min(y) + 300 < 0 or np.max(y) + 400 >= len(h):
            return
        valid = (x >= 0) & (x < h.shape[1])
        x = x.clip(0, h.shape[1] - 1)
        row = np.rint(y + 400).astype(int)
        votes.append(h[row, x] * valid)
        posts.append(v[row - 48, x] * valid)
    response = np.mean(votes, axis=0)
    post = np.mean(posts, axis=0)
    # Along the front edge a run of filtering windows contrasts the
    # projecting slab with masonry courses continuing beyond its ends.
    blurred = uniform_filter1d(response, 17, axis=-1)
    gradient = np.roll(blurred, -9, axis=2) - np.roll(blurred, 9, axis=2)
    center = (a + b) // 2
    sides = []
    xscores = []
    for sign in [1, -1]:
        mask = (sign * (center - xs) >= 65) & (xs >= a) & (xs <= b)
        scores = (
            sign * gradient + 0.49 * post + 0.28 * np.roll(blurred, -sign * 10, axis=2)
        )[:, :, mask]
        # When two edges have near equal support, prefer the one that
        # explains the longer section of uninterrupted horizontal fascia.
        best = (scores + 0.00175 * np.abs(center - xs[mask])).argmax(axis=2)
        sides.append(np.where(mask)[0][best])
        xscores.append(np.take_along_axis(scores, best[:, :, None], axis=2)[:, :, 0])
    l, r = sides
    end = np.cumsum(response, axis=-1)
    length = r - l
    z, i = np.indices(l.shape)
    interior = (end[z, i, r] - end[z, i, l]) / length
    score = sum(xscores) + 1.15 * interior
    score[(interior < 0.27) | (length < 54) | (length > 163)] = -1
    j, k = np.unravel_index(score.argmax(), score.shape)
    if score[j, k] < 1.25 or min(s[j, k] for s in xscores) < 0.26:
        return
    left, right = l[j, k], r[j, k]
    # A full-width masonry course can look like a front edge at the crop
    # boundary. Both ends must terminate inside at least two actual photos.
    for index, sign in [(left, 1), (right, -1)]:
        support = 0
        for (view, (h, _)), vote, vertical in zip(fields, votes, posts, strict=True):
            col, _ = arch.project(
                xs[index], ys[k], depths[j], view["pose"], view["shift"]
            )
            if 85 < col < h.shape[1] - 85:
                strip = vote[j, k, index - 16 : index + 17]
                change = sign * (strip[17:].mean() - strip[:16].mean())
                support += int(change + 0.5 * vertical[j, k, index] > 0.12)
        if support < 2:
            return
    votes = np.array([s[j, k, left:right].mean() for s in votes])
    if (votes > 0.19).sum() < 3:
        return
    return [
        int(xs[left]),
        int(xs[right]),
        int(ys[k]),
        round(float(depths[j]), 2),
        "plain",
    ]


def fit(views, wall, heads):
    if len(views) < 4 or len({v["id"] for v in views}) != len(views):
        return []
    if not all(v["registered"] and v["pose"][2] > 6 for v in views):
        return []
    angles = [(v["pose"][0] - (wall[2] - wall[0]) / 200) / v["pose"][2] for v in views]
    if np.ptp(angles) < 0.65 or wall[2] - wall[0] < 400:
        return []
    fields = [(v, signal(v)) for v in views]
    decks = [landing(fields, wall, h) for h in heads]
    if not all(decks):
        return []
    return decks
