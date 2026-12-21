"""Check whether the projected balcony runs off the edge of a working photo."""

import numpy as np

from neighbourhood import kit, kit_posts
from neighbourhood import kit_district as dk
from neighbourhood.block_architect import project


def at_risk(decks, views):
    # The post detector uses 90 px beyond each corner to distinguish courses.
    sides = set()
    for v in views:
        for a, b, y, z, _ in decks:
            left, right = project(np.array([a, b]), y, z, v["pose"], v["shift"])[0]
            if left < 90:
                sides.add(0)
            if right > v["image"].shape[1] - 90:
                sides.add(1)
    return sides


def expand(row):
    """Resample original working cameras, keeping world coordinates fixed."""
    job = (
        None,
        {"house": {"width": row["width"]}},
        row["face"],
        None,
        None,
        dk.files(),
    )
    x, y, w, h = dk.crop(row)
    pad = 256
    out = []
    for view in row["views"]:
        im = dk.report.photo(job, view, [x - pad, y, w + pad * 2, h])
        dx, dy = view["shift"]
        out.append(view | {"shift": [dx + pad, dy], "image": im})
    return out


def trace(view, decks):
    """Follow the upper edge and underside of each fascia along its projected plane."""
    _, _, field = kit_posts.profiles(view)
    a, b = decks[0][:2]
    xs = np.arange(a - 150, b + 150)
    signals = []
    for _, _, y, z, _ in decks:
        u, t = project(xs, y, z, view["pose"], view["shift"])
        start, end = round(u[170]), round(u[-170])
        y0 = round(t + 400)
        if u[0] < 0 or u[-1] >= field.shape[1] - 1 or y0 < 12 or y0 + 68 >= len(field):
            return

        def strongest(lo, hi, start=start, end=end):
            total = field[lo:hi, end] - field[lo:hi, start]
            return lo + int(np.argmax(total))

        def profile(at):
            return np.diff(field[at - 3 : at + 4], axis=1).max(axis=0)

        top = strongest(y0 - 9, y0 + 10)
        bottom = strongest(top + 16, top + 57)
        strength = 0.6 * profile(top) + 0.4 * profile(bottom)
        signals.append(np.interp(u, np.arange(len(strength)), strength))
    return signals


def boundary(lines):
    """Look for the same drop at two heights in each of the two photos."""
    choices = []
    for i in range(50, 251):
        inside = lines[:, i + 4 : i + 44].mean(axis=1)
        drop = inside - lines[:, i - 44 : i - 4].mean(axis=1)
        score = drop.mean() + 0.3 * inside.mean() - 0.0004 * abs(i - 150)
        choices.append((score, 150 - i, drop.min(), inside.min()))
    score, distance, weakest, inner = max(choices)
    if score < 0.55 or weakest < 0.12 or inner < 0.6 or abs(distance) == 100:
        return
    # A suspected truncation can explain a short deck, never a long one.
    return distance if distance > 15 else 0


def extend(decks, views, sides):
    if (
        len(decks) != 2
        or len(views) != 2
        or len({v["id"] for v in views}) != 2
        or not all(v["registered"] for v in views)
    ):
        return []
    if not sides:
        return decks
    traces = [trace(v, decks) for v in views]
    if any(t is None for t in traces):
        return []
    lines = np.vstack(traces)
    updated = [d.copy() for d in decks]
    for side in sides:
        delta = boundary(lines if side == 0 else lines[:, ::-1])
        if delta is None:
            return []
        for deck in updated:
            deck[side] += delta if side else -delta
    return updated


def fit(row, views):
    w = row["width"]
    if kit.reason(views, w) or [v["id"] for v in views] != [
        v["id"] for v in row["views"]
    ]:
        raise ValueError("Mismatched working photos")
    decks = kit_posts.fit(w, views)
    sides = at_risk(decks, views)
    revised = extend(decks, expand(row), sides) if sides else decks
    if revised and (revised[0][0] < 150 or revised[0][1] > 250 + 100 * w):
        revised = []
    return {"original": decks, "risk": sorted(sides), "revised": revised}


def cohort():
    from neighbourhood import kit_access

    rows, _, _ = kit_access.inputs()
    batch = rows | dk.examples()
    dk.validate(batch)
    return batch


def replay():
    from pathlib import Path

    from neighbourhood import kit_trial

    rows = cohort()
    frozen = dk.read(Path(__file__).with_name("kit_crop_fits.json"))
    return rows, kit_trial.verify(rows, frozen)


if __name__ == "__main__":
    import os

    import cv2 as cv

    from neighbourhood.kit_probe import WORK
    from neighbourhood.kit_screen import snapshot

    os.umask(0o077)
    cv.setNumThreads(2)
    batch = cohort()
    estimates = {k: fit(row, dk.working(k, row)) for k, row in batch.items()}
    snapshot(
        WORK / "kit_crop_fits.json",
        {
            "source": kit.signature(batch),
            "results": estimates,
            "signature": kit.signature(estimates),
        },
    )
