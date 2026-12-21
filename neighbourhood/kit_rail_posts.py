"""Triangulate the outer pair of railing posts above a short landing."""

import cv2 as cv
import numpy as np

from neighbourhood.block_architect import project


def support(view, x, y, z):
    im = cv.cvtColor(view["image"], cv.COLOR_BGR2GRAY)
    blur = cv.GaussianBlur(im, (7, 7), 1.45).astype("f")
    dx, dy = [np.abs(cv.Sobel(blur, -1, i, 1 - i) / 8) for i in (1, 0)]
    post = np.clip((dx - 0.42 * dy - 0.65) / 6, 0, 1)
    post = cv.blur(post, (7, 65))
    edge = np.clip((dy - 0.38 * dx - 0.6) / 5, 0, 1)
    edge = cv.dilate(edge, np.ones((13, 1), np.uint8))
    band = cv.blur(edge, (45, 1))
    u, v = project(x, y, z, view["pose"], view["shift"])
    i, j = np.rint(u + 300).astype(int), np.rint(v - 200).astype(int)
    ok = (i >= 55) & (i < post.shape[1] - 55) & (j > 100) & (j < len(post))
    i, j = i.clip(55, post.shape[1] - 56), j.clip(100, len(post) - 1)
    # Seen obliquely, the near end has a visible side returning to the wall.
    # The outermost post in that image is the rear one.
    center = 200 + 100 * view["pose"][0]
    near = np.where(x < center, 1, -1) * np.array([1, -1])[None, :, None]
    distance = np.abs(u - view["shift"][0] - x)
    side = (near < 0) & (distance > 38)
    back = []
    for offset in [0.06, 0.14, 0.22, 0.30]:
        p, q = project(x, y, offset, view["pose"], view["shift"])
        k = np.rint(p + 300).astype(int).clip(0, post.shape[1] - 1)
        back.append(
            post[round(q - 245), k]
            if 0 <= round(q - 245) < len(post)
            else np.zeros_like(k)
        )
    back = np.max(back, axis=0)
    outside = np.stack(
        [band[j[:, 0], i[:, 0] - 25], band[j[:, 0], i[:, 1] + 25]], axis=1
    )
    extension = np.where(side, 0.38 * back + 0.12 * outside, -0.18 * outside)
    return np.where(ok, post[j - 45, i], 0), band[j, i - 25], band[j, i + 25], extension


def fit(deck, views):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] and v["pose"][2] > 6 for v in views)
    ):
        return
    a, b, y, depth, _ = deck
    if not 145 <= b - a <= 300:
        return
    if any(v["image"].shape[0] != 945 for v in views):
        return
    angles = [
        np.arctan2(v["pose"][0] - ((a + b) / 2 - 200) / 100, v["pose"][2])
        for v in views
    ]
    if abs(angles[0] - angles[1]) < np.deg2rad(15):
        return
    x = np.stack([center + np.arange(-52, 53, 2) for center in (a, b)])[None, :, :]
    z = (
        np.arange(
            max(64, round(depth * 100) - 56), min(255, round(depth * 100) + 57), 2
        )[:, None, None]
        / 100
    )
    if not len(z):
        return
    strength = []
    for view in views:
        post, l, r, extension = support(view, x, y, z)
        inside = np.stack([r[:, 0], l[:, 1]], axis=1)
        strength.append(
            np.where(post > 0.11, 0.65 * post + 0.35 * inside + extension, 0)
        )
    agreement = np.min(strength, axis=0)
    merit = 0.58 * agreement + 0.42 * np.mean(strength, axis=0)
    merit[agreement <= 0] = 0
    best = merit.argmax(axis=2)
    values = merit.max(axis=2)
    score = values.mean(axis=1) + 0.45 * values.min(axis=1)
    i = score.argmax()
    if values[i].min() < 0.33:
        return
    l, r = x[0, [0, 1], best[i]]
    if r - l < 128:
        return
    return {
        "left": int(l),
        "right": int(r),
        "depth": round(float(z[i, 0, 0]), 2),
        "votes": values[i].astype(float).round(3).tolist(),
    }


def measure(plan, views):
    from neighbourhood import kit_turn

    if not plan.get("entry") or not plan.get("decks") or plan["decks"][-1][4] != "low":
        return
    deck = plan["decks"][-1]
    if deck[1] - deck[0] - plan["entry"][1] > 115:
        return
    posts = fit(deck, views)
    n = plan["entry"][2]
    if not posts or n < 3:
        return
    y = deck[2]
    z = posts["depth"]
    foot = plan["wall"][3] - (plan["wall"][3] - y) / n
    sides = np.array([posts["left"], posts["right"]])
    lift, run = np.mgrid[72:104:2, 24:37:2].reshape(2, -1)
    x = sides[:, None] + np.array([1, -1])[:, None] * np.arange(4, 52, 2)
    scores = []
    for v in views:

        def point(level, depth, view=v):
            a, b = project(
                x.ravel()[None, :],
                level - lift[:, None],
                depth,
                view["pose"],
                view["shift"],
            )
            return np.stack(np.broadcast_arrays(a + 300, b - 200), axis=-1)

        uv = np.stack(
            [point(y, z), point(foot, z + run[:, None] * (n - 1) / 100)], axis=2
        )
        samples = kit_turn.support(kit_turn.field(v), uv)
        scores.append(samples.reshape(len(lift), 2, -1))
    evidence = np.minimum(*scores) * 0.55 + np.mean(scores, axis=0) * 0.45
    best = evidence.max(axis=2)
    i = (best.mean(axis=1) + 0.5 * best.min(axis=1)).argmax()
    if best[i].min() < 0.14:
        return
    a, b = x[[0, 1], evidence[i].argmax(axis=1)]
    if b - a < 85:
        return
    return posts | {
        "rails": [int(a), int(b)],
        "height": int(lift[i]),
        "going": int(run[i]),
        "strength": best[i].astype(float).round(3).tolist(),
    }


def apply(plan, part):
    import copy

    out = copy.deepcopy(plan)
    if not part:
        return out
    a, b = part["rails"]
    out["decks"][-1][:2] = [part["left"] - 4, part["right"] + 4]
    out["decks"][-1][3] = part["depth"]
    out["entry"][:2] = [(a + b) // 2, b - a]
    out.update(going=part["going"], postHeight=part["height"])
    return out
