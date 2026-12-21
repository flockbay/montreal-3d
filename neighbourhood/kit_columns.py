"""Recover paired light square columns beneath a duplex balcony."""

import copy
import os
from pathlib import Path

import cv2 as cv
import numpy as np

from neighbourhood import block_architect as arch


def profile(view, top, floor, z):
    _, y = arch.project(
        0, np.array([top + 51, floor - 53]), z, view["pose"], view["shift"]
    )
    a, b = np.rint(y + 400).astype(int)
    if a < 0 or b > view["image"].shape[0] or b - a < 85:
        return
    image = cv.cvtColor(view["image"][a:b], cv.COLOR_BGR2GRAY)
    return np.r_[0.0, np.median(image, axis=0).cumsum()]


def strength(view, signal, x, z, size):
    # Oblique views see two faces. The silhouette spans the outermost corners.
    edges = np.stack(
        [
            arch.project(x + dx, 0, z + dz, view["pose"], view["shift"])[0]
            for dx in (-size / 2, size / 2)
            for dz in (-size / 200, size / 200)
        ]
    )
    l, r = np.rint([edges.min(axis=0), edges.max(axis=0)]).astype(int)
    ok = (l >= 16) & (r < len(signal) - 16)
    l, r = l.clip(16, len(signal) - 17), r.clip(16, len(signal) - 17)
    inner = (signal[r] - signal[l]) / np.maximum(1, r - l)
    side = np.maximum(signal[l] - signal[l - 16], signal[r + 16] - signal[r]) / 16
    return np.where(ok, inner - side, 0)


def fit(views, decks):
    if (
        len(views) != 2
        or views[0]["id"] == views[1]["id"]
        or not all(v["registered"] and v["pose"][2] > 6 for v in views)
        or [d[4] for d in decks] != ["access", "low"]
    ):
        return
    l, r, top, z, _ = decks[0]
    if decks[1][:2] != [l, r] or decks[1][3] != z or r - l < 220:
        return
    size, inset, setback = np.mgrid[16:39:2, 14:51:2, 14:51:2]
    valid = (
        (inset >= size / 2 + 3)
        & (setback >= size / 2 + 3)
        & (setback + size / 2 < 100 * z)
    )
    size, inset, setback = size[valid], inset[valid], setback[valid]
    if not len(size):
        return
    votes = []
    for view in views:
        signal = profile(view, top, decks[1][2], z)
        if signal is None:
            return
        for x in (l + inset, r - inset):
            votes.append(strength(view, signal, x, z - setback / 100, size))
    votes = np.asarray(votes)
    rating = 0.65 * votes.mean(axis=0) + 0.35 * votes.min(axis=0)
    i = rating.argmax()
    if votes[:, i].min() < 20 or rating[i] < 38:
        return
    return {
        "width": int(size[i]),
        "inset": int(inset[i]),
        "setback": int(setback[i]),
        "contrast": votes[:, i].round(1).tolist(),
    }


def attach(plan, part):
    if not part:
        return
    l, r, y, depth, _ = plan["decks"][0]
    bottom = plan["decks"][1][2]
    w = part["width"]
    z = depth * 100 - part["setback"]
    result = copy.deepcopy(plan)
    result["posts"] = False
    blocks = result.setdefault("details", [])
    for x in (l + part["inset"], r - part["inset"]):
        if (
            "entry" in plan
            and abs(x - plan["entry"][0]) <= (w + 6 + plan["entry"][1]) / 2
        ):
            return
        for top, end, size in [
            (y + 26, bottom - 12, w),
            (y + 18, y + 26, w + 6),
            (bottom - 12, bottom, w + 6),
        ]:
            blocks.append([x, (top + end) / 2, size, end - top, z, size, plan["trim"]])
    return result


SEALED = Path(__file__).with_name("kit_columns_fits.json")


def replay(rows, base, fits):
    from neighbourhood import kit, kit_trial
    from neighbourhood import kit_district as dk

    frozen = dk.read(SEALED)
    if frozen["decks"] != kit.signature([base, fits]):
        raise ValueError("Gallery elevations have changed")
    return kit_trial.verify(rows, frozen)


if __name__ == "__main__":
    from neighbourhood import kit, kit_crop, kit_ledge
    from neighbourhood.kit_probe import WORK
    from neighbourhood.kit_screen import snapshot

    os.umask(0o077)
    cv.setNumThreads(2)
    rows, base, fits = kit_ledge.replay()
    results = {}
    for k, row in rows.items():
        plan = fits[k] or base[k]["plan"]
        results[k] = None
        if plan and plan.get("entry"):
            part = fit(kit_crop.expand(row), plan["decks"])
            if part and attach(plan, part):
                results[k] = part
    snapshot(
        WORK / SEALED.name,
        {
            "source": kit.signature(rows),
            "decks": kit.signature([base, fits]),
            "signature": kit.signature(results),
            "results": results,
        },
    )
