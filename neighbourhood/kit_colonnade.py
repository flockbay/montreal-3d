"""Estimate stacked galleries from square posts and independently visible fascias."""

import itertools

import numpy as np

from neighbourhood import block_architect as arch
from neighbourhood import kit_columns, kit_landing


def pillars(views, center, heads):
    # A square post projects to different apparent widths at oblique angles.
    # Search each side independently so a missing post cannot be mirrored.
    u, d, w = np.mgrid[-245:246:2, 0.93:2.47:0.03, 12:43:3].reshape(3, -1)
    u += center
    votes = []
    angles = []
    for view in views:
        lines = [
            kit_columns.profile(view, a + 255, b + 255, 1.8)
            for a, b in itertools.pairwise(heads)
        ]
        if any(line is None for line in lines):
            continue
        votes.append([kit_columns.strength(view, line, u, d, w) for line in lines])
        x, _, z = view["pose"]
        angles.append((x - (center - 200) / 100) / z)
    if len(votes) < 3:
        return
    votes = np.stack(votes)
    # Trees can hide one side in several cameras. Require both storeys in
    # two separated views and use a third observation to rank candidates.
    scores = np.mean(np.sort(votes.mean(axis=1), axis=0)[-3:], axis=0)
    sides = []
    for sign in (-1, 1):
        ids = np.flatnonzero((u - center) * sign >= 118)
        i = ids[scores[ids].argmax()]
        valid = votes[:, :, i].min(axis=1) > 18
        if scores[i] < 36 or valid.sum() < 2 or np.ptp(np.array(angles)[valid]) < 0.33:
            return
        sides.append((int(u[i]), d[i], int(w[i])))
    (l, a, wa), (r, b, wb) = sides
    if abs(l + r - 2 * center) > 48 or abs(a - b) > 0.23 or abs(wa - wb) > 9:
        return
    width = round((wa + wb) / 2)
    # The slab lip is an estimate. Only the post centre and section are measured.
    setback = round(width / 2) + 6
    inset = round(width / 2) + 9
    return (
        l - inset,
        r + inset,
        round(float((a + b) / 2 + setback / 100), 2),
        {"width": width, "inset": inset, "setback": setback},
    )


def fascia(fields, left, right, z, levels):
    samples = np.linspace(left + 18, right - 18, 64)
    votes = []
    for v, line in fields:
        x, y = arch.project(samples, levels, z, v["pose"], v["shift"])
        cols = np.rint(x).astype(int)
        cols = cols[(cols >= 0) & (cols < line.shape[1])]
        if len(cols) < 32:
            continue
        rows = np.rint(y + 400).astype(int)
        valid = (rows >= 0) & (rows < len(line))
        score = np.zeros(len(rows))
        score[valid] = line[rows[valid, None], cols].mean(axis=1)
        votes.append(score)
    if len(votes) < 3:
        return np.zeros(len(levels))
    strengths = np.stack(votes)
    return np.where((strengths > 0.24).sum(axis=0) >= 3, strengths.mean(axis=0), 0)


def fit(views, center, heads):
    if (
        len(heads) != 3
        or len(views) < 4
        or len({v["id"] for v in views}) != len(views)
        or not all(v["registered"] and v["pose"][2] > 6 for v in views)
    ):
        return
    span = pillars(views, center, heads)
    if not span:
        return
    l, r, z, part = span
    fields = [(v, kit_landing.signal(v)[0]) for v in views]
    offsets = np.arange(205, 296)
    a, b = [fascia(fields, l, r, z, head + offsets) for head in heads[:2]]
    gap = np.abs(offsets[:, None] - offsets)
    merit = a[:, None] + b - 0.002 * gap
    merit[gap > 25] = -1
    i, j = np.unravel_index(merit.argmax(), merit.shape)
    if min(a[i], b[j]) < 0.33:
        return
    decks = [
        [l, r, int(h + offsets[k]), z, "plain"]
        for h, k in zip(heads[:2], (i, j), strict=True)
    ]
    return decks, part


def canopy(views, deck, head):
    left, right, floor, z, _ = deck
    fields = [(v, kit_landing.signal(v)[0]) for v in views]
    levels = np.arange(max(head - 100, floor - 390), head - 23)
    if not len(levels):
        return
    edges = fascia(fields, left, right, z, levels)
    peak = edges.argmax()
    if edges[peak] >= 0.34:
        return [left, right, int(levels[peak]), z, "canopy"]


def attach(plan, part):
    from itertools import pairwise

    decks = plan["decks"]
    levels = sorted(decks, key=lambda d: d[2])
    result = plan
    for top, bottom in pairwise(levels):
        result = kit_columns.attach(result | {"decks": [top, bottom]}, part)
        if not result:
            return
    return result | {"decks": decks}
